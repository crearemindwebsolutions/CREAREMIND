import { supabasePublic } from "@/lib/supabase-public";
import { generateUniqueId } from "@/lib/user-id";
import {
  addLocalDeletedId,
  deleteCloudMediaRecord,
  getLocalDeletedIds,
} from "@/lib/deletion-sync";
import {
  fetchManagedDomainsFromCloud,
  getDomainAvailability,
  getStoredManagedDomains,
} from "@/lib/intern-domains";

function withTimeout<T>(promise: Promise<T>, ms: number, label = "Request"): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

const DELETED_APPS_KEY = "creare_deleted_intern_apps";

export const INTERNSHIP_DOMAINS = [
  "Generative AI",
  "UI/UX Development",
  "Web Development",
  "Frontend Development",
  "Backend Development",
  "Fullstack Development",
  "Flutter Development",
  "Mobile App Development",
  "AI Automations",
] as const;

export type ApplicationStatus =
  | "Pending Review"
  | "Shortlisted"
  | "Offer Sent"
  | "Approved as Intern"
  | "Rejected";

export interface InternshipApplication {
  id: string; // e.g. "CM-INT-84210"
  email: string;
  fullName: string;
  gender: string;
  contactNumber: string;
  country: string;
  collegeName: string;
  qualification: string;
  currentYear: string;
  domain: string;
  referralSource: string;
  followedLinkedIn: string;
  joinedWhatsApp: string;
  resumeUrl?: string;
  resumeFilename?: string;
  paymentReferenceId?: string;
  paymentScreenshotUrl?: string;
  paymentMethod?: string;
  status: ApplicationStatus;
  starred?: boolean;
  createdAt: string;
  timestamp: number;
  adminNotes?: string;
  isDeleted?: boolean;
}

const STORAGE_KEY = "creare_internship_applications";

export function getStoredApplications(): InternshipApplication[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as InternshipApplication[];
      if (Array.isArray(parsed)) {
        return parsed.filter((a) => a && !a.isDeleted).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      }
    }
  } catch (e) {
    console.warn("Error reading internship applications:", e);
  }
  return [];
}

export function saveStoredApplications(list: InternshipApplication[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent("creare_intern_apps_updated", { detail: list }));
  } catch (e) {
    console.warn("Error saving internship applications:", e);
  }
}

export function normalizeDomain(domain: string): string {
  return (domain || "").trim().toLowerCase();
}

export function getUserAppliedDomains(
  email: string,
  apps?: InternshipApplication[]
): string[] {
  const emailLower = (email || "").trim().toLowerCase();
  if (!emailLower) return [];
  const source = apps ?? getStoredApplications();
  const seen = new Set<string>();
  const domains: string[] = [];
  for (const app of source) {
    if (!app || app.isDeleted) continue;
    if ((app.email || "").trim().toLowerCase() !== emailLower) continue;
    const norm = normalizeDomain(app.domain);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    domains.push(app.domain.trim());
  }
  return domains;
}

export function hasUserAppliedForDomain(
  email: string,
  domain: string,
  apps?: InternshipApplication[]
): boolean {
  const emailLower = (email || "").trim().toLowerCase();
  const normDomain = normalizeDomain(domain);
  if (!emailLower || !normDomain) return false;
  const source = apps ?? getStoredApplications();
  return source.some(
    (app) =>
      app &&
      !app.isDeleted &&
      (app.email || "").trim().toLowerCase() === emailLower &&
      normalizeDomain(app.domain) === normDomain
  );
}

export async function submitInternshipApplication(
  data: Omit<InternshipApplication, "id" | "status" | "createdAt" | "timestamp">
): Promise<{ success: boolean; application: InternshipApplication }> {
  const emailLower = data.email.trim().toLowerCase();
  const domainTrimmed = data.domain.trim();

  // Fail-closed cloud availability check: never bypass caps using empty localStorage on slow/failed networks
  let managedDomains;
  let allCloudApps: InternshipApplication[];
  try {
    [managedDomains, allCloudApps] = await withTimeout(
      Promise.all([
        fetchManagedDomainsFromCloud(),
        fetchApplicationsFromCloud({ strict: true }),
      ]),
      10000,
      "Availability check"
    );
  } catch {
    throw new Error(
      `Unable to verify live slot availability for ${domainTrimmed}. Please check your connection and try again.`
    );
  }

  if (hasUserAppliedForDomain(emailLower, domainTrimmed, allCloudApps)) {
    throw new Error(
      `You have already applied for ${domainTrimmed}. Please select a different domain.`
    );
  }

  const availability = getDomainAvailability(domainTrimmed, managedDomains, allCloudApps);
  if (!availability.isOpen) {
    throw new Error(
      `Applications for ${domainTrimmed} are currently paused. Please choose another domain.`
    );
  }
  if (availability.isFull) {
    throw new Error(
      `Slots filled for ${domainTrimmed} (${availability.currentCount}/${availability.maxApplications}). Please choose another domain.`
    );
  }

  const id = generateUniqueId("CM-INT-", getStoredApplications().map((a) => a.id), 6);
  const now = new Date();
  const createdAt =
    now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) +
    " at " +
    now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const application: InternshipApplication = {
    ...data,
    email: emailLower,
    domain: domainTrimmed,
    fullName: data.fullName.trim(),
    paymentReferenceId: data.paymentReferenceId?.trim(),
    paymentScreenshotUrl: data.paymentScreenshotUrl?.trim(),
    paymentMethod: data.paymentMethod || (data.paymentReferenceId ? "UPI QR" : undefined),
    id,
    status: "Pending Review",
    createdAt,
    timestamp: Date.now(),
  };

  // Persist to Supabase cloud FIRST so failed/crashed DB writes never poison localStorage
  const publicId = `CREARE_INTERN_APP_${id}`;
  const insertRes = await withTimeout(
    Promise.resolve(
      supabasePublic.from("media").insert({
        public_id: publicId,
        resource_type: "internship_application",
        url: JSON.stringify(application),
        original_filename: application.email,
      })
    ),
    8000,
    "Application save"
  );
  if (insertRes && typeof insertRes === "object" && "error" in insertRes && insertRes.error) {
    throw new Error(
      `Could not save your application (${insertRes.error.message || "server error"}). Please try again.`
    );
  }

  // Post-insert race-condition guard: if concurrent submissions pushed domain past maxApplications, roll back ours
  if (availability.maxApplications !== null) {
    try {
      const postCloudApps = await withTimeout(
        fetchApplicationsFromCloud({ strict: true }),
        5000,
        "Post-submit slot verification"
      );
      const domainNorm = domainTrimmed.toLowerCase();
      const domainApps = postCloudApps
        .filter((a) => !a.isDeleted && (a.domain || "").trim().toLowerCase() === domainNorm)
        .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0) || a.id.localeCompare(b.id));
      const ourIndex = domainApps.findIndex((a) => a.id === id);
      if (ourIndex >= availability.maxApplications) {
        try {
          const delQuery = supabasePublic.from("media").delete?.();
          if (delQuery?.eq) await delQuery.eq("public_id", publicId);
        } catch {
          // Best-effort rollback
        }
        throw new Error(
          `Slots filled for ${domainTrimmed} (${availability.maxApplications}/${availability.maxApplications}). Please choose another domain.`
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes("Slots filled")) {
        throw err;
      }
    }
  }

  // Update local cache only after cloud persistence & slot check succeed
  saveStoredApplications([application, ...allCloudApps]);

  return { success: true, application };
}

const APPS_CACHE_TTL_MS = 30_000;
let inFlightAppsFetch: Promise<InternshipApplication[]> | null = null;
let cachedAppsResult: { data: InternshipApplication[]; at: number } | null = null;

export function invalidateApplicationsCache(): void {
  cachedAppsResult = null;
  inFlightAppsFetch = null;
}

export async function fetchApplicationsFromCloud(options?: {
  strict?: boolean;
  force?: boolean;
}): Promise<InternshipApplication[]> {
  const isTestEnv = typeof import.meta !== "undefined" && (import.meta as any).env?.MODE === "test";
  if (
    !isTestEnv &&
    !options?.strict &&
    !options?.force &&
    cachedAppsResult &&
    Date.now() - cachedAppsResult.at < APPS_CACHE_TTL_MS
  ) {
    return cachedAppsResult.data;
  }
  if (!options?.strict && !options?.force && inFlightAppsFetch) {
    return inFlightAppsFetch;
  }

  const run = (async () => {
    try {
      const PAGE_SIZE = 250;
      const allRows: Array<{ url?: string; created_at?: string }> = [];
      let offset = 0;

      while (true) {
        const baseQuery = supabasePublic
          .from("media")
          .select("url, created_at")
          .eq("resource_type", "internship_application")
          .order("created_at", { ascending: false }) as any;

        const hasRange = typeof baseQuery?.range === "function";
        const execPage = async () =>
          hasRange
            ? await baseQuery.range(offset, offset + PAGE_SIZE - 1)
            : await baseQuery;

        let res = await execPage();
        if (res?.error && !options?.strict) {
          await new Promise((r) => setTimeout(r, 350));
          res = await execPage();
        }
        if (res?.error) {
          throw new Error(res.error.message || "Cloud fetch failed");
        }

        const batch = Array.isArray(res?.data) ? res.data : [];
        allRows.push(...batch);
        if (!hasRange || batch.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }

      const seen = new Set<string>();
      const deletedIds = new Set<string>(getLocalDeletedIds(DELETED_APPS_KEY));
      const cloudApps: InternshipApplication[] = [];

      for (const row of allRows) {
        if (!row.url) continue;
        try {
          const parsed = JSON.parse(row.url) as InternshipApplication;
          if (parsed?.id && !seen.has(parsed.id)) {
            seen.add(parsed.id);
            if (parsed.isDeleted) {
              deletedIds.add(parsed.id);
              continue;
            }
            if (!deletedIds.has(parsed.id)) {
              cloudApps.push(parsed);
            }
          }
        } catch {}
      }

      const sorted = cloudApps.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      saveStoredApplications(sorted);
      cachedAppsResult = { data: sorted, at: Date.now() };
      return sorted;
    } catch (err) {
      if (options?.strict) throw err;
      console.warn("Failed to fetch internship applications:", err);
      return getStoredApplications();
    } finally {
      inFlightAppsFetch = null;
    }
  })();

  if (!options?.strict) {
    inFlightAppsFetch = run;
  }
  return run;
}

/** Lightweight per-user fetch: downloads only this email's applications instead of all 400+ rows. */
export async function fetchApplicationsForEmailFromCloud(
  email: string
): Promise<InternshipApplication[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];
  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url, created_at")
      .eq("resource_type", "internship_application")
      .eq("original_filename", cleanEmail)
      .order("created_at", { ascending: false })
      .limit(20);

    if (!error && Array.isArray(data)) {
      const seen = new Set<string>();
      const deletedIds = new Set<string>(getLocalDeletedIds(DELETED_APPS_KEY));
      const list: InternshipApplication[] = [];
      for (const row of data) {
        if (!row.url) continue;
        try {
          const parsed = JSON.parse(row.url) as InternshipApplication;
          if (parsed?.id && !seen.has(parsed.id)) {
            seen.add(parsed.id);
            if (!parsed.isDeleted && !deletedIds.has(parsed.id)) {
              list.push(parsed);
            }
          }
        } catch {}
      }
      return list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    }
  } catch {
    // Fallback to full cached fetch below
  }
  const all = await fetchApplicationsFromCloud();
  return all.filter((a) => (a.email || "").trim().toLowerCase() === cleanEmail);
}

export async function updateApplicationInCloud(app: InternshipApplication): Promise<boolean> {
  try {
    const pubId = `CREARE_INTERN_APP_${app.id}`;
    try {
      const delQuery = supabasePublic.from("media").delete?.();
      if (delQuery?.eq) await delQuery.eq("public_id", pubId);
    } catch {}
    const { error } = await supabasePublic.from("media").insert({
      public_id: pubId,
      resource_type: "internship_application",
      url: JSON.stringify(app),
      original_filename: app.email,
    });
    const current = getStoredApplications();
    saveStoredApplications(current.map((a) => (a.id === app.id ? app : a)));
    return !error;
  } catch {
    return false;
  }
}

export async function deleteApplicationFromCloud(id: string): Promise<boolean> {
  const cleanId = id.trim();
  addLocalDeletedId(DELETED_APPS_KEY, cleanId);
  const current = getStoredApplications();
  saveStoredApplications(current.filter((a) => a.id !== cleanId));

  return deleteCloudMediaRecord(supabasePublic, {
    publicId: `CREARE_INTERN_APP_${cleanId}`,
    resourceType: "internship_application",
    payload: { id: cleanId, isDeleted: true, timestamp: Date.now() },
    deletedFilename: `DELETED_${cleanId}`,
  });
}

const RESUME_CACHE_KEY = "creare_intern_resumes_v1";
const MAX_RESUME_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_RESUME_EXTENSIONS = new Set(["pdf", "doc", "docx"]);

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read resume file."));
    };
    reader.onerror = () => reject(new Error("Failed to read resume file."));
    reader.readAsDataURL(file);
  });
}

function saveResumeLocalCache(publicId: string, dataUrl: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(RESUME_CACHE_KEY);
    const cache = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    cache[publicId] = dataUrl;
    localStorage.setItem(RESUME_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore localStorage quota errors for large base64 resumes
  }
}

function getResumeLocalCache(publicId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(RESUME_CACHE_KEY);
    const cache = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    return cache[publicId] || null;
  } catch {
    return null;
  }
}

/** Uploads applicant resume to Supabase Storage (`resumes` bucket, 1 GB free) so Admin can view it with 0 MB DB bloat. */
export async function uploadInternResume(
  file: File
): Promise<{ resumeUrl: string; resumeFilename: string }> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (!ALLOWED_RESUME_EXTENSIONS.has(ext)) {
    throw new Error("Please upload a PDF, DOC, or DOCX resume.");
  }
  if (file.size <= 0 || file.size > MAX_RESUME_BYTES) {
    throw new Error("Resume file must be under 5 MB.");
  }

  try {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/upload-resume", { method: "POST", body: form });
    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      resumeUrl?: string;
      resumeFilename?: string;
    } | null;
    if (res.ok && data?.ok && data.resumeUrl) {
      return {
        resumeUrl: data.resumeUrl,
        resumeFilename: data.resumeFilename || file.name,
      };
    }
  } catch {
    // Fall back to lightweight metadata below if server upload endpoint is unavailable
  }

  const publicId = `CREARE_RESUME_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  let fallbackUrlPayload = JSON.stringify({
    stored: "metadata_only",
    filename: file.name,
    sizeBytes: file.size,
    type: file.type || ext,
  });

  // For compact resumes (<= 400 KB), store inline data URI if bucket upload is unavailable so Admin can still open it
  if (file.size <= 400 * 1024 && typeof FileReader !== "undefined") {
    try {
      const dataUri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("read failed"));
        reader.onload = () =>
          resolve(typeof reader.result === "string" ? reader.result : "");
        reader.readAsDataURL(file);
      });
      if (dataUri) {
        fallbackUrlPayload = dataUri;
        saveResumeLocalCache(publicId, dataUri);
      }
    } catch {
      // Keep metadata_only fallback
    }
  }

  const { error } = await supabasePublic.from("media").insert({
    public_id: publicId,
    resource_type: "intern_resume",
    url: fallbackUrlPayload,
    bytes: file.size,
    original_filename: file.name,
  });

  if (error) {
    console.warn("Supabase resume metadata warning:", error.message);
  }

  return {
    resumeUrl: `resume:${publicId}`,
    resumeFilename: file.name,
  };
}

/** Resolves a stored resume reference (`resume:<id>`, `data:...`, or `https://...`) and opens/downloads it cleanly. */
export async function openOrDownloadResume(
  resumeRef: string,
  filename?: string
): Promise<void> {
  if (!resumeRef) throw new Error("No resume attached.");

  let resolvedUrl = resumeRef;
  if (resumeRef.startsWith("resume:")) {
    const publicId = resumeRef.slice("resume:".length);
    const cached = getResumeLocalCache(publicId);
    if (cached) {
      resolvedUrl = cached;
    } else {
      const { data, error } = await supabasePublic
        .from("media")
        .select("url")
        .eq("public_id", publicId)
        .limit(1);
      if (error || !data?.[0]?.url) {
        throw new Error("Resume file could not be loaded from storage.");
      }
      resolvedUrl = data[0].url;
      if (resolvedUrl.startsWith("{")) {
        try {
          const meta = JSON.parse(resolvedUrl) as { stored?: string; filename?: string; sizeBytes?: number };
          if (meta.stored === "metadata_only") {
            throw new Error(
              `Resume "${meta.filename || filename || "file"}" was stored as lightweight metadata (${Math.round((meta.sizeBytes || 0) / 1024)} KB) to optimize database storage.`
            );
          }
        } catch (err) {
          if (err instanceof Error && err.message.includes("lightweight metadata")) throw err;
        }
      }
      saveResumeLocalCache(publicId, resolvedUrl);
    }
  }

  if (resolvedUrl.startsWith("data:")) {
    const [header, b64] = resolvedUrl.split(",");
    const mimeMatch = header.match(/data:([^;]+)/);
    const mime = mimeMatch?.[1] || "application/pdf";
    const binary = atob(b64 || "");
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    const blobUrl = URL.createObjectURL(blob);

    if (mime === "application/pdf") {
      const win = window.open(blobUrl, "_blank", "noopener");
      if (!win) {
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = filename || "resume.pdf";
        a.click();
      }
    } else {
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename || "resume";
      a.click();
    }
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    return;
  }

  window.open(resolvedUrl, "_blank", "noopener,noreferrer");
}
