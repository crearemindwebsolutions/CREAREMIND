import { supabase } from "@/integrations/supabase/client";
import { supabasePublic } from "@/lib/supabase-public";
import { buildWhatsAppLink } from "@/lib/admin-comms";
import {
  formatOfferIssueDate,
  formatOfferPeriodDate,
  getTodayKolkataIsoDate,
  suggestEndDateIso,
} from "@/lib/offer-letter.utils";

import { resolveSingleInternId } from "./user-id";
import {
  addLocalDeletedId,
  deleteCloudMediaRecord,
  getLocalDeletedIds,
} from "@/lib/deletion-sync";

const DELETED_OFFERS_KEY = "creare_deleted_offer_letters";

export const CAREER_SENDER_EMAIL = "career@crearemind.in";

export type OfferLetterLifecycleStatus = "draft" | "issued" | "revoked";

export interface OfferLetterRecord {
  id: string; // e.g. "CM-OFR-904F00"
  internId?: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone: string;
  collegeName: string;
  domain: string;
  roleTitle: string;
  duration: string;
  startDate: string;
  endDate: string;
  stipend: string;
  workMode: string;
  mentorName: string;
  issuedDate: string;
  sentFrom?: string;
  applicationId?: string;
  emailStatus: "Sent" | "Pending Activation" | "Draft";
  status?: OfferLetterLifecycleStatus;
  version?: number;
  parentOfferId?: string;
  createdBy?: string;
  customNote?: string;
  acceptedByIntern?: boolean;
  acceptedAt?: number;
  acceptedInternSnapshot?: {
    phone?: string;
    college?: string;
    avatarUrl?: string;
    githubUrl?: string;
    linkedinUrl?: string;
    portfolioUrl?: string;
    resumeUrl?: string;
    resumeFilename?: string;
    headline?: string;
    dateOfBirth?: string;
    gender?: string;
    languages?: string;
    bio?: string;
    emergencyContactName?: string;
    emergencyRelation?: string;
    emergencyContact?: string;
    city?: string;
    state?: string;
    country?: string;
    pincode?: string;
    address?: string;
    degree?: string;
    specialization?: string;
    academicYear?: string;
    graduationYear?: string;
    cgpa?: string;
    workModePreference?: string;
    availabilityHours?: string;
    deviceSpec?: string;
    internetStatus?: string;
    tshirtSize?: string;
    skills?: string[];
    tools?: string;
    certifications?: string;
    featuredProjectTitle?: string;
    featuredProjectUrl?: string;
    featuredProjectDesc?: string;
  };
  timestamp: number;
  isDeleted?: boolean;
}

const STORAGE_KEY = "creare_intern_offer_letters";

const PUBLIC_SITE_ORIGIN = "https://crearemind.in";

export function getOfferLetterPublicUrl(id: string): string {
  const rawOrigin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "";
  const isOfficialDomain = /^https:\/\/([a-z0-9-]+\.)*crearemind\.in$/i.test(rawOrigin);
  const origin = isOfficialDomain ? rawOrigin : PUBLIC_SITE_ORIGIN;
  return `${origin}/offer-letter?id=${encodeURIComponent(id)}`;
}

export function getStoredOfferLetters(): OfferLetterRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OfferLetterRecord[];
      if (Array.isArray(parsed)) {
        return parsed
          .filter((o) => o && !o.isDeleted)
          .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      }
    }
  } catch (e) {
    console.warn("Error reading offer letters:", e);
  }
  return [];
}

export function saveStoredOfferLetters(list: OfferLetterRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    // Strip large base64 data-URLs from localStorage cache to stay well under the 5 MB quota
    const compact = list.map((o) => {
      const av = o.acceptedInternSnapshot?.avatarUrl;
      if (av && av.startsWith("data:")) {
        return {
          ...o,
          acceptedInternSnapshot: { ...o.acceptedInternSnapshot, avatarUrl: "" },
        };
      }
      return o;
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    window.dispatchEvent(new CustomEvent("creare_offer_letters_updated", { detail: list }));
  } catch (e) {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    console.warn("Error saving offer letters:", e);
  }
}

const OFFERS_CACHE_TTL_MS = 30_000;
let inFlightOffersFetch: Promise<OfferLetterRecord[]> | null = null;
let cachedOffersResult: { data: OfferLetterRecord[]; at: number } | null = null;

export async function fetchOfferLettersFromCloud(force = false): Promise<OfferLetterRecord[]> {
  const isTestEnv = typeof import.meta !== "undefined" && (import.meta as any).env?.MODE === "test";
  if (!isTestEnv && !force && cachedOffersResult && Date.now() - cachedOffersResult.at < OFFERS_CACHE_TTL_MS) {
    return cachedOffersResult.data;
  }
  if (!force && inFlightOffersFetch) {
    return inFlightOffersFetch;
  }

  inFlightOffersFetch = (async () => {
    try {
      const PAGE_SIZE = 250;
      const allRows: Array<{ url?: string; created_at?: string }> = [];
      let offset = 0;

      while (true) {
        const baseQuery = supabasePublic
          .from("media")
          .select("url, created_at")
          .eq("resource_type", "intern_offer_letter")
          .order("created_at", { ascending: false }) as any;

        const hasRange = typeof baseQuery?.range === "function";
        const execPage = async () =>
          hasRange
            ? await baseQuery.range(offset, offset + PAGE_SIZE - 1)
            : await baseQuery;

        let res = await execPage();
        if (res?.error) {
          await new Promise((r) => setTimeout(r, 350));
          res = await execPage();
        }
        if (res?.error) {
          throw new Error(res.error.message || "Failed to fetch offer letters");
        }
        const batch = Array.isArray(res?.data) ? res.data : [];
        allRows.push(...batch);
        if (!hasRange || batch.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }

      const seen = new Set<string>();
      const deletedIds = new Set<string>(getLocalDeletedIds(DELETED_OFFERS_KEY));
      const list: OfferLetterRecord[] = [];

      for (const row of allRows) {
        if (!row.url) continue;
        try {
          const parsed = JSON.parse(row.url) as OfferLetterRecord;
          if (parsed?.id && !seen.has(parsed.id)) {
            seen.add(parsed.id);
            if (parsed.isDeleted) {
              deletedIds.add(parsed.id);
              continue;
            }
            if (!deletedIds.has(parsed.id)) {
              list.push(parsed);
            }
          }
        } catch {}
      }

      const sorted = list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      saveStoredOfferLetters(sorted);
      cachedOffersResult = { data: sorted, at: Date.now() };
      return sorted;
    } catch {
      return getStoredOfferLetters();
    } finally {
      inFlightOffersFetch = null;
    }
  })();

  return inFlightOffersFetch;
}

export async function fetchOfferLetterById(id: string): Promise<OfferLetterRecord | null> {
  const cleanId = id.trim();
  if (!cleanId) return null;
  if (typeof window !== "undefined") {
    const { data: { session } } = await supabase.auth.getSession();
    const { isAdmin } = await import("./admin");
    if (!session?.user?.email) return null;
    if (!isAdmin(session.user)) {
      const { fetchOwnInternEnrollment } = await import("./intern-enrollment-client");
      return (await fetchOwnInternEnrollment(session.user.email)).offerLetters.find(o=>o.id===cleanId) || null;
    }
  }
  try {
    const { data } = await supabasePublic
      .from("media")
      .select("url, created_at")
      .eq("resource_type", "intern_offer_letter")
      .eq("public_id", `CREARE_OFFER_${cleanId}`)
      .order("created_at", { ascending: false })
      .limit(1);

    if (data && data[0]?.url) {
      const parsed = JSON.parse(data[0].url) as OfferLetterRecord;
      if (parsed && !parsed.isDeleted) return parsed;
    }
  } catch {}
  return getStoredOfferLetters().find((o) => o.id === cleanId) || null;
}

export interface OfferEmailDispatchResult {
  sent: boolean;
  provider?: "resend";
  reason?: string;
}

export async function dispatchOfferLetterEmail(
  record: OfferLetterRecord
): Promise<OfferEmailDispatchResult> {
  const offerUrl = getOfferLetterPublicUrl(record.id);
  const workspaceUrl = "https://crearemind.in/auth?redirect=/intern";

  let pdfBase64: string | undefined;
  let pdfFilename: string | undefined;
  try {
    const { generateOfferLetterPdfBase64ForRecord } = await import("@/lib/offer-letter.export");
    const generated = await generateOfferLetterPdfBase64ForRecord(record);
    if (generated) {
      pdfBase64 = generated.base64;
      pdfFilename = generated.filename;
    }
  } catch {
    // Non-fatal: still send email with download link if offscreen PDF rendering is unavailable
  }

  let accessToken = "";
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    accessToken = sessionData.session?.access_token || "";
    if (!accessToken) {
      const { data: refreshed } = await supabase.auth.refreshSession();
      accessToken = refreshed.session?.access_token || "";
    }
  } catch {
    // Unauthenticated fallback will be rejected by server endpoint
  }

  try {
    const res = await fetch("/api/send-offer-letter", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({
        id: record.id,
        candidateName: record.candidateName,
        candidateEmail: record.candidateEmail.trim().toLowerCase(),
        roleTitle: record.roleTitle,
        domain: record.domain,
        collegeName: record.collegeName,
        duration: record.duration,
        startDate: record.startDate,
        endDate: record.endDate,
        workMode: record.workMode,
        mentorName: record.mentorName,
        offerUrl,
        workspaceUrl,
        customNote: record.customNote,
        pdfBase64,
        pdfFilename,
      }),
    });

    const data = (await res.json().catch(() => null)) as {
      sent?: unknown;
      provider?: "resend";
      reason?: string;
    } | null;

    if (res.ok && data?.sent === true) {
      return { sent: true, provider: data.provider };
    }

    return {
      sent: false,
      reason:
        typeof data?.reason === "string" && data.reason
          ? data.reason
          : "Automated server email delivery is not configured",
    };
  } catch (err) {
    console.warn("Offer letter email dispatch warning:", err);
    return {
      sent: false,
      reason: err instanceof Error ? err.message : "Email dispatch request failed",
    };
  }
}

export interface ResendEmailSyncSummary {
  ok: boolean;
  reason?: string;
  totalResend?: number;
  totalOffers?: number;
  updated?: number;
  alreadySent?: number;
  unmatched?: number;
}

export async function syncOfferLetterEmailStatusesFromResend(): Promise<ResendEmailSyncSummary> {
  let accessToken = "";
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    accessToken = sessionData.session?.access_token || "";
    if (!accessToken) {
      const { data: refreshed } = await supabase.auth.refreshSession();
      accessToken = refreshed.session?.access_token || "";
    }
  } catch {}

  try {
    const res = await fetch("/api/sync-offer-email-status", {
      method: "POST",
      headers: {
        Accept: "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });
    const data = (await res.json().catch(() => null)) as ResendEmailSyncSummary | null;
    if (data && typeof data.ok === "boolean") {
      return data;
    }
    return { ok: false, reason: `Unexpected response (${res.status})` };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : "Failed to sync from Resend",
    };
  }
}

export interface IssueOfferLetterInput {
  internId?: string;
  candidateName: string;
  candidateEmail: string;
  candidatePhone?: string;
  collegeName?: string;
  domain: string;
  roleTitle?: string;
  duration?: string;
  startDate?: string;
  endDate?: string;
  issuedDate?: string;
  stipend?: string;
  workMode?: string;
  mentorName?: string;
  applicationId?: string;
  customNote?: string;
  status?: OfferLetterLifecycleStatus;
  version?: number;
  parentOfferId?: string;
  createdBy?: string;
  sendEmail?: boolean;
}

function randomHexSegment(length: number): string {
  const bytes = new Uint8Array(Math.ceil(length / 2));
  if (typeof globalThis.crypto !== "undefined" && typeof globalThis.crypto.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, length)
    .toUpperCase();
}

export async function generateUniqueOfferId(): Promise<string> {
  const existingIds = new Set<string>(getStoredOfferLetters().map((o) => o.id));
  try {
    const { data } = await supabasePublic
      .from("media")
      .select("public_id")
      .eq("resource_type", "intern_offer_letter");
    if (Array.isArray(data)) {
      for (const row of data) {
        if (typeof row.public_id === "string" && row.public_id.startsWith("CREARE_OFFER_")) {
          existingIds.add(row.public_id.slice("CREARE_OFFER_".length));
        }
      }
    }
  } catch {
    // Fall back to local cache + cryptographic randomness when offline
  }

  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = `CM-OFR-${randomHexSegment(6)}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }

  // Guaranteed unique fallback using timestamp + crypto suffix
  return `CM-OFR-${Date.now().toString(36).toUpperCase()}-${randomHexSegment(4)}`;
}

export async function findExistingOfferForApplication(
  applicationId?: string,
  candidateEmail?: string,
  domain?: string
): Promise<OfferLetterRecord | null> {
  const emailLower = candidateEmail?.trim().toLowerCase() || "";
  const domainTrim = domain?.trim().toLowerCase() || "";
  const local = getStoredOfferLetters();

  if (applicationId) {
    const byApp = local.find(
      (o) => o.applicationId === applicationId && o.status !== "revoked"
    );
    if (byApp) return byApp;
  }
  if (emailLower) {
    const byEmail = local.find(
      (o) =>
        o.candidateEmail.trim().toLowerCase() === emailLower &&
        (!domainTrim || o.domain.trim().toLowerCase() === domainTrim) &&
        o.status !== "revoked"
    );
    if (byEmail) return byEmail;
  }

  if (emailLower) {
    try {
      const { data } = await supabasePublic
        .from("media")
        .select("url")
        .eq("resource_type", "intern_offer_letter")
        .eq("original_filename", emailLower)
        .order("created_at", { ascending: false })
        .limit(10);
      if (Array.isArray(data)) {
        for (const row of data) {
          if (!row.url) continue;
          try {
            const parsed = JSON.parse(row.url) as OfferLetterRecord;
            if (!parsed || parsed.isDeleted || parsed.status === "revoked") continue;
            if (applicationId && parsed.applicationId === applicationId) return parsed;
            if (
              parsed.candidateEmail?.trim().toLowerCase() === emailLower &&
              (!domainTrim || parsed.domain?.trim().toLowerCase() === domainTrim)
            ) {
              return parsed;
            }
          } catch {}
        }
      }
    } catch {}
  }

  return null;
}

export async function issueAndSendOfferLetter(
  input: IssueOfferLetterInput
): Promise<{ record: OfferLetterRecord; emailSent: boolean; emailError?: string }> {
  const candidateEmailLower = input.candidateEmail.trim().toLowerCase();
  const existing = !input.parentOfferId
    ? await findExistingOfferForApplication(
        input.applicationId,
        candidateEmailLower,
        input.domain
      )
    : null;

  const id = existing ? existing.id : await generateUniqueOfferId();
  const durationVal = input.duration?.trim() || existing?.duration || "1 Month";
  const issuedDate = existing?.issuedDate || formatOfferIssueDate(input.issuedDate || getTodayKolkataIsoDate());
  const rawStart = input.startDate?.trim() || "2026-12-10";
  const startDate = input.startDate ? formatOfferPeriodDate(rawStart) : (existing?.startDate || formatOfferPeriodDate(rawStart));
  const rawEnd =
    input.endDate?.trim() ||
    suggestEndDateIso(rawStart, durationVal) ||
    "2027-01-10";
  const endDate = input.endDate ? formatOfferPeriodDate(rawEnd) : (existing?.endDate || formatOfferPeriodDate(rawEnd));
  const lifecycleStatus: OfferLetterLifecycleStatus = input.status || existing?.status || "issued";

  const record: OfferLetterRecord = {
    id,
    internId: resolveSingleInternId(candidateEmailLower, input.internId || existing?.internId),
    candidateName: input.candidateName.trim(),
    candidateEmail: candidateEmailLower,
    candidatePhone: input.candidatePhone?.trim() || existing?.candidatePhone || "—",
    collegeName: input.collegeName?.trim() || existing?.collegeName || "—",
    domain: input.domain.trim(),
    roleTitle: input.roleTitle?.trim() || `${input.domain.trim()} Intern`,
    duration: durationVal,
    startDate,
    endDate,
    stipend: input.stipend?.trim() || existing?.stipend || "(Performance based)",
    workMode: input.workMode?.trim() || existing?.workMode || "Virtual",
    mentorName: input.mentorName?.trim() || existing?.mentorName || "Gowthaman PR",
    issuedDate,
    sentFrom: CAREER_SENDER_EMAIL,
    applicationId: input.applicationId || existing?.applicationId,
    emailStatus:
      existing?.emailStatus === "Sent"
        ? "Sent"
        : lifecycleStatus === "draft"
          ? "Draft"
          : "Pending Activation",
    status: lifecycleStatus,
    version: input.version || existing?.version || 1,
    parentOfferId: input.parentOfferId,
    createdBy: input.createdBy || existing?.createdBy,
    customNote: input.customNote?.trim() || existing?.customNote || undefined,
    timestamp: Date.now(),
  };

  let emailSent = false;
  let emailError: string | undefined;
  if (lifecycleStatus === "issued" && input.sendEmail !== false && record.candidateEmail.includes("@")) {
    const dispatchResult = await dispatchOfferLetterEmail(record);
    emailSent = dispatchResult.sent;
    emailError = dispatchResult.reason;
    record.emailStatus = emailSent ? "Sent" : existing?.emailStatus || "Pending Activation";
  }

  // Persist to local cache (deduplicated by Offer ID)
  const current = getStoredOfferLetters();
  saveStoredOfferLetters([record, ...current.filter((o) => o.id !== record.id)]);

  // Persist to Supabase cloud (replace prior row for same Offer ID)
  try {
    const pubId = `CREARE_OFFER_${record.id}`;
    try {
      const delQuery = supabasePublic.from("media").delete?.();
      if (delQuery?.eq) await delQuery.eq("public_id", pubId);
    } catch {}
    await supabasePublic.from("media").insert({
      public_id: pubId,
      resource_type: "intern_offer_letter",
      url: JSON.stringify(record),
      original_filename: record.candidateEmail,
    });
  } catch (err) {
    console.warn("Failed to save offer letter to cloud:", err);
  }

  return { record, emailSent, emailError };
}

export async function updateOfferLetterStatus(
  id: string,
  status: OfferLetterLifecycleStatus
): Promise<OfferLetterRecord | null> {
  const list = getStoredOfferLetters();
  const target = list.find((o) => o.id === id) || (await fetchOfferLetterById(id));
  if (!target) return null;

  const updated: OfferLetterRecord = {
    ...target,
    status,
    emailStatus: status === "draft" ? "Draft" : target.emailStatus === "Draft" ? "Pending Activation" : target.emailStatus,
    timestamp: Date.now(),
  };

  const nextList = [updated, ...list.filter((o) => o.id !== id)];
  saveStoredOfferLetters(nextList);

  try {
    const pubId = `CREARE_OFFER_${updated.id}`;
    try {
      const delQuery = supabasePublic.from("media").delete?.();
      if (delQuery?.eq) await delQuery.eq("public_id", pubId);
    } catch {}
    await supabasePublic.from("media").insert({
      public_id: pubId,
      resource_type: "intern_offer_letter",
      url: JSON.stringify(updated),
      original_filename: updated.candidateEmail,
    });
  } catch (err) {
    console.warn("Failed to update offer letter status in cloud:", err);
  }
  return updated;
}

export async function updateOfferLetterEmailStatus(
  id: string,
  emailStatus: OfferLetterRecord["emailStatus"]
): Promise<OfferLetterRecord | null> {
  const list = getStoredOfferLetters();
  const target = list.find((o) => o.id === id) || (await fetchOfferLetterById(id));
  if (!target) return null;

  const updated: OfferLetterRecord = {
    ...target,
    emailStatus,
    timestamp: Date.now(),
  };

  const nextList = [updated, ...list.filter((o) => o.id !== id)];
  saveStoredOfferLetters(nextList);

  try {
    const pubId = `CREARE_OFFER_${updated.id}`;
    try {
      const delQuery = supabasePublic.from("media").delete?.();
      if (delQuery?.eq) await delQuery.eq("public_id", pubId);
    } catch {}
    await supabasePublic.from("media").insert({
      public_id: pubId,
      resource_type: "intern_offer_letter",
      url: JSON.stringify(updated),
      original_filename: updated.candidateEmail,
    });
  } catch (err) {
    console.warn("Failed to update offer letter email status in cloud:", err);
  }
  return updated;
}

async function persistOfferLetterUpdate(updated: OfferLetterRecord): Promise<void> {
  const list = getStoredOfferLetters();
  const nextList = [updated, ...list.filter((o) => o.id !== updated.id)];
  saveStoredOfferLetters(nextList);

  try {
    const pubId = `CREARE_OFFER_${updated.id}`;
    try {
      const delQuery = supabasePublic.from("media").delete?.();
      if (delQuery?.eq) await delQuery.eq("public_id", pubId);
    } catch {
      // Ignore delete failure before insert
    }
    await supabasePublic.from("media").insert({
      public_id: pubId,
      resource_type: "intern_offer_letter",
      url: JSON.stringify(updated),
      original_filename: updated.candidateEmail,
    });
  } catch (err) {
    console.warn("Failed to sync offer letter update to cloud:", err);
  }
}

/** Records intern acceptance of an issued offer letter and syncs to Supabase so Admin's Approved Interns updates live. */
export async function acceptOfferLetterByIntern(
  id: string,
  snapshot?: OfferLetterRecord["acceptedInternSnapshot"],
  fallbackRecord?: OfferLetterRecord
): Promise<OfferLetterRecord | null> {
  const list = getStoredOfferLetters();
  const target =
    list.find((o) => o.id === id) ||
    (await fetchOfferLetterById(id)) ||
    fallbackRecord;
  if (!target) return null;

  const now = Date.now();
  const updated: OfferLetterRecord = {
    ...target,
    acceptedByIntern: true,
    acceptedAt: target.acceptedAt || now,
    acceptedInternSnapshot: snapshot
      ? { ...(target.acceptedInternSnapshot || {}), ...snapshot }
      : target.acceptedInternSnapshot,
    timestamp: now,
  };

  await persistOfferLetterUpdate(updated);
  // Promote any "Not Started" tasks for this intern to "In Progress" once offer is accepted
  try {
    const cleanEmail = (updated.candidateEmail || "").trim().toLowerCase();
    if (cleanEmail) {
      const { fetchInternWorkspaceSnapshot, saveCloudInternTask } = await import("@/lib/intern-cloud");
      const snap = await fetchInternWorkspaceSnapshot();
      const toPromote = snap.tasks.filter(
        (t) =>
          !t.isDeleted &&
          (t.assignedTo || "").trim().toLowerCase() === cleanEmail &&
          t.status === "Not Started"
      );
      await Promise.all(
        toPromote.map((t) => saveCloudInternTask({ ...t, status: "In Progress" }))
      );
    }
  } catch {
    // Non-blocking: offer acceptance still succeeds even if task promotion fails
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("creare:offer-status-changed"));
  }
  return updated;
}

/** Allows Admin to undo an intern's offer acceptance and remove them from Approved Interns. */
export async function undoOfferLetterAcceptance(
  id: string
): Promise<OfferLetterRecord | null> {
  const list = getStoredOfferLetters();
  const target = list.find((o) => o.id === id) || (await fetchOfferLetterById(id));
  if (!target) return null;

  const updated: OfferLetterRecord = {
    ...target,
    acceptedByIntern: false,
    acceptedAt: undefined,
    timestamp: Date.now(),
  };

  await persistOfferLetterUpdate(updated);
  // Promote any "Not Started" tasks for this intern to "In Progress" once offer is accepted
  try {
    const cleanEmail = (updated.candidateEmail || "").trim().toLowerCase();
    if (cleanEmail) {
      const { fetchInternWorkspaceSnapshot, saveCloudInternTask } = await import("@/lib/intern-cloud");
      const snap = await fetchInternWorkspaceSnapshot();
      const toPromote = snap.tasks.filter(
        (t) =>
          !t.isDeleted &&
          (t.assignedTo || "").trim().toLowerCase() === cleanEmail &&
          t.status === "Not Started"
      );
      await Promise.all(
        toPromote.map((t) => saveCloudInternTask({ ...t, status: "In Progress" }))
      );
    }
  } catch {
    // Non-blocking: offer acceptance still succeeds even if task promotion fails
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("creare:offer-status-changed"));
  }
  return updated;
}

export async function reviseOfferLetter(
  previous: OfferLetterRecord,
  updates: Partial<IssueOfferLetterInput>,
  createdBy?: string
): Promise<{ record: OfferLetterRecord; emailSent: boolean; emailError?: string }> {
  return issueAndSendOfferLetter({
    internId: updates.internId ?? previous.internId,
    candidateName: updates.candidateName ?? previous.candidateName,
    candidateEmail: updates.candidateEmail ?? previous.candidateEmail,
    candidatePhone: updates.candidatePhone ?? previous.candidatePhone,
    collegeName: updates.collegeName ?? previous.collegeName,
    domain: updates.domain ?? previous.domain,
    roleTitle: updates.roleTitle ?? previous.roleTitle,
    duration: updates.duration ?? previous.duration,
    startDate: updates.startDate ?? previous.startDate,
    endDate: updates.endDate ?? previous.endDate,
    issuedDate: updates.issuedDate ?? getTodayKolkataIsoDate(),
    stipend: updates.stipend ?? previous.stipend,
    workMode: updates.workMode ?? previous.workMode,
    mentorName: updates.mentorName ?? previous.mentorName,
    applicationId: updates.applicationId ?? previous.applicationId,
    customNote: updates.customNote ?? previous.customNote,
    status: updates.status ?? "issued",
    version: (previous.version || 1) + 1,
    parentOfferId: previous.id,
    createdBy: createdBy ?? previous.createdBy,
    sendEmail: updates.sendEmail ?? false,
  });
}

/** Fetches only published/issued offer letters belonging to the specified intern. */
export async function fetchOfferLettersForIntern(
  email: string,
  internId?: string
): Promise<OfferLetterRecord[]> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanInternId = internId?.trim().replace(/^#/, "");
  if (typeof window !== "undefined") {
    // Normal intern calls cannot fall back to a cached global offer directory.
    const { data: { session } } = await supabase.auth.getSession();
    const { isAdmin } = await import("./admin");
    if (!session?.user) return [];
    if (!isAdmin(session.user)) {
      if (session.user.email?.trim().toLowerCase() !== cleanEmail) return [];
      const { fetchOwnInternEnrollment } = await import("./intern-enrollment-client");
      return (await fetchOwnInternEnrollment(cleanEmail)).offerLetters;
    }
  }

  if (cleanEmail) {
    try {
      const { data, error } = await supabasePublic
        .from("media")
        .select("url, created_at")
        .eq("resource_type", "intern_offer_letter")
        .eq("original_filename", cleanEmail)
        .order("created_at", { ascending: false })
        .limit(20);

      if (!error && Array.isArray(data)) {
        const seen = new Set<string>();
        const deletedIds = new Set<string>(getLocalDeletedIds(DELETED_OFFERS_KEY));
        const direct: OfferLetterRecord[] = [];
        for (const row of data) {
          if (!row.url) continue;
          try {
            const parsed = JSON.parse(row.url) as OfferLetterRecord;
            if (parsed?.id && !seen.has(parsed.id)) {
              seen.add(parsed.id);
              if (parsed.isDeleted || deletedIds.has(parsed.id)) continue;
              if ((parsed.status || "issued") === "issued") {
                direct.push(parsed);
              }
            }
          } catch {}
        }
        if (direct.length > 0 || !cleanInternId) {
          return direct.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
        }
      }
    } catch {
      // Fallback to cached full list below
    }
  }

  const all = await fetchOfferLettersFromCloud();
  return all.filter((rec) => {
    const lifecycle = rec.status || "issued";
    if (lifecycle !== "issued") return false;
    const emailMatch = cleanEmail && rec.candidateEmail.trim().toLowerCase() === cleanEmail;
    return Boolean(emailMatch);
  });
}

export async function deleteOfferLetterFromCloud(id: string): Promise<boolean> {
  const cleanId = id.trim();
  addLocalDeletedId(DELETED_OFFERS_KEY, cleanId);
  const current = getStoredOfferLetters();
  saveStoredOfferLetters(current.filter((o) => o.id !== cleanId));

  return deleteCloudMediaRecord(supabasePublic, {
    publicId: `CREARE_OFFER_${cleanId}`,
    resourceType: "intern_offer_letter",
    payload: { id: cleanId, isDeleted: true, timestamp: Date.now() },
    deletedFilename: `DELETED_${cleanId}`,
  });
}

function buildOfferLetterEmailContent(record: OfferLetterRecord): {
  subject: string;
  body: string;
} {
  const offerUrl = getOfferLetterPublicUrl(record.id);
  const subject = `Official Internship Offer Letter — ${record.roleTitle} at Creare Mind (${record.id})`;
  const body = [
    `Dear ${record.candidateName},`,
    ``,
    `Congratulations! We are pleased to offer you the position of ${record.roleTitle} (${record.domain}) at Creare Mind Engineering.`,
    ``,
    `Offer Details:`,
    `• Reference ID: ${record.id}`,
    `• Duration: ${record.duration} (${record.startDate} – ${record.endDate})`,
    `• Work Mode: ${record.workMode}`,
    `• Assigned Mentor: ${record.mentorName}`,
    ``,
    `Download / View Your Official Offer Letter:`,
    `${offerUrl}`,
    ``,
    `Note (Mandatory): Please share your offer letter post on LinkedIn and mention/tag @CREARE MIND.`,
    ``,
    `Warm regards,`,
    `Creare Mind Careers (${CAREER_SENDER_EMAIL})`,
    `Gowthaman PR — Founder & Head of Engineering, Creare Mind (crearemind.in)`,
  ].join("\n");

  return { subject, body };
}

export function buildOfferLetterMailtoUrl(record: OfferLetterRecord): string {
  const { subject, body } = buildOfferLetterEmailContent(record);
  return `mailto:${encodeURIComponent(record.candidateEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Builds a Gmail Web Compose URL prefilled with the offer letter details for instant delivery. */
export function buildOfferLetterGmailUrl(record: OfferLetterRecord): string {
  const { subject, body } = buildOfferLetterEmailContent(record);
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(record.candidateEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildOfferLetterWhatsAppUrl(record: OfferLetterRecord): string {
  const offerUrl = getOfferLetterPublicUrl(record.id);
  const msg = `🎉 Congratulations ${record.candidateName}! Your Official Creare Mind Internship Offer Letter (${record.id}) for *${record.roleTitle}* is ready!\n\n📄 View & Download Offer Letter:\n${offerUrl}`;
  return buildWhatsAppLink(record.candidatePhone || "", msg);
}
