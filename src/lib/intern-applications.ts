import { supabasePublic } from "@/lib/supabase-public";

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

export async function submitInternshipApplication(
  data: Omit<InternshipApplication, "id" | "status" | "createdAt" | "timestamp">
): Promise<{ success: boolean; application: InternshipApplication }> {
  const id = `CM-INT-${Math.floor(10000 + Math.random() * 90000)}`;
  const now = new Date();
  const createdAt =
    now.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) +
    " at " +
    now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const application: InternshipApplication = {
    ...data,
    email: data.email.trim().toLowerCase(),
    fullName: data.fullName.trim(),
    paymentReferenceId: data.paymentReferenceId?.trim(),
    paymentScreenshotUrl: data.paymentScreenshotUrl?.trim(),
    paymentMethod: data.paymentMethod || (data.paymentReferenceId ? "UPI QR" : undefined),
    id,
    status: "Pending Review",
    createdAt,
    timestamp: Date.now(),
  };

  // Local cache
  const current = getStoredApplications();
  saveStoredApplications([application, ...current]);

  // Supabase cloud sync
  try {
    await supabasePublic.from("media").insert({
      public_id: `CREARE_INTERN_APP_${id}`,
      resource_type: "internship_application",
      url: JSON.stringify(application),
      original_filename: application.email,
    });
  } catch (err) {
    console.warn("Failed to persist internship application to cloud:", err);
  }

  return { success: true, application };
}

export async function fetchApplicationsFromCloud(): Promise<InternshipApplication[]> {
  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url, created_at")
      .eq("resource_type", "internship_application")
      .order("created_at", { ascending: false });

    const seen = new Set<string>();
    const cloudApps: InternshipApplication[] = [];

    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (!row.url) continue;
        try {
          const parsed = JSON.parse(row.url) as InternshipApplication;
          if (parsed?.id && !seen.has(parsed.id)) {
            seen.add(parsed.id);
            if (!parsed.isDeleted) {
              cloudApps.push(parsed);
            }
          }
        } catch {}
      }
    }

    const sorted = cloudApps.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    saveStoredApplications(sorted);
    return sorted;
  } catch (err) {
    console.warn("Failed to fetch internship applications:", err);
    return getStoredApplications();
  }
}

export async function updateApplicationInCloud(app: InternshipApplication): Promise<boolean> {
  try {
    const { error } = await supabasePublic.from("media").insert({
      public_id: `CREARE_INTERN_APP_${app.id}`,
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
  try {
    const { error } = await supabasePublic.from("media").insert({
      public_id: `CREARE_INTERN_APP_${id}`,
      resource_type: "internship_application",
      url: JSON.stringify({ id, isDeleted: true, timestamp: Date.now() }),
      original_filename: `DELETED_${id}`,
    });
    const current = getStoredApplications();
    saveStoredApplications(current.filter((a) => a.id !== id));
    return !error;
  } catch {
    return false;
  }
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

/** Uploads an applicant's resume (PDF/DOC/DOCX up to 5 MB) directly to Supabase so it never hits Cloudinary PDF ACL blocks. */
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

  const dataUrl = await readFileAsDataUrl(file);
  const publicId = `CREARE_RESUME_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  saveResumeLocalCache(publicId, dataUrl);

  const { error } = await supabasePublic.from("media").insert({
    public_id: publicId,
    resource_type: "intern_resume",
    url: dataUrl,
    original_filename: file.name,
  });

  if (error) {
    console.warn("Supabase resume insert warning:", error.message);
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
