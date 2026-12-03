import { supabasePublic } from "@/lib/supabase-public";
import { buildWhatsAppLink } from "@/lib/admin-comms";

export const CAREER_SENDER_EMAIL = "career@crearemind.in";

export interface OfferLetterRecord {
  id: string; // e.g. "CM-OFR-48210"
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
  customNote?: string;
  timestamp: number;
  isDeleted?: boolean;
}

const STORAGE_KEY = "creare_intern_offer_letters";

export function getOfferLetterPublicUrl(id: string): string {
  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "https://crearemind.in";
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent("creare_offer_letters_updated", { detail: list }));
  } catch (e) {
    console.warn("Error saving offer letters:", e);
  }
}

export async function fetchOfferLettersFromCloud(): Promise<OfferLetterRecord[]> {
  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url, created_at")
      .eq("resource_type", "intern_offer_letter")
      .order("created_at", { ascending: false });

    const seen = new Set<string>();
    const list: OfferLetterRecord[] = [];

    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (!row.url) continue;
        try {
          const parsed = JSON.parse(row.url) as OfferLetterRecord;
          if (parsed?.id && !seen.has(parsed.id)) {
            seen.add(parsed.id);
            if (!parsed.isDeleted) list.push(parsed);
          }
        } catch {}
      }
    }

    const sorted = list.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    saveStoredOfferLetters(sorted);
    return sorted;
  } catch {
    return getStoredOfferLetters();
  }
}

export async function fetchOfferLetterById(id: string): Promise<OfferLetterRecord | null> {
  const cleanId = id.trim();
  if (!cleanId) return null;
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

  try {
    const res = await fetch("/api/send-offer-letter", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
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

export interface IssueOfferLetterInput {
  candidateName: string;
  candidateEmail: string;
  candidatePhone?: string;
  collegeName?: string;
  domain: string;
  roleTitle?: string;
  duration?: string;
  startDate?: string;
  endDate?: string;
  stipend?: string;
  workMode?: string;
  mentorName?: string;
  applicationId?: string;
  customNote?: string;
  sendEmail?: boolean;
}

export async function issueAndSendOfferLetter(
  input: IssueOfferLetterInput
): Promise<{ record: OfferLetterRecord; emailSent: boolean; emailError?: string }> {
  const id = `CM-OFR-${Math.floor(10000 + Math.random() * 90000)}`;
  const now = new Date();
  const issuedDate = now.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const defaultStart = new Date(Date.now() + 2 * 86400000).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  const defaultEnd = new Date(Date.now() + 32 * 86400000).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const record: OfferLetterRecord = {
    id,
    candidateName: input.candidateName.trim(),
    candidateEmail: input.candidateEmail.trim().toLowerCase(),
    candidatePhone: input.candidatePhone?.trim() || "—",
    collegeName: input.collegeName?.trim() || "—",
    domain: input.domain.trim(),
    roleTitle: input.roleTitle?.trim() || `${input.domain.trim()} Intern`,
    duration: input.duration?.trim() || "1 Month",
    startDate: input.startDate?.trim() || defaultStart,
    endDate: input.endDate?.trim() || defaultEnd,
    stipend: input.stipend?.trim() || "Performance-Based / Certification Track",
    workMode: input.workMode?.trim() || "Remote / Hybrid",
    mentorName: input.mentorName?.trim() || "Gowthaman PR",
    issuedDate,
    sentFrom: CAREER_SENDER_EMAIL,
    applicationId: input.applicationId,
    emailStatus: "Draft",
    customNote: input.customNote?.trim() || undefined,
    timestamp: Date.now(),
  };

  let emailSent = false;
  let emailError: string | undefined;
  if (input.sendEmail !== false && record.candidateEmail.includes("@")) {
    const dispatchResult = await dispatchOfferLetterEmail(record);
    emailSent = dispatchResult.sent;
    emailError = dispatchResult.reason;
    record.emailStatus = emailSent ? "Sent" : "Pending Activation";
  }

  // Persist to local cache
  const current = getStoredOfferLetters();
  saveStoredOfferLetters([record, ...current]);

  // Persist to Supabase cloud
  try {
    await supabasePublic.from("media").insert({
      public_id: `CREARE_OFFER_${record.id}`,
      resource_type: "intern_offer_letter",
      url: JSON.stringify(record),
      original_filename: record.candidateEmail,
    });
  } catch (err) {
    console.warn("Failed to save offer letter to cloud:", err);
  }

  return { record, emailSent, emailError };
}

export async function deleteOfferLetterFromCloud(id: string): Promise<boolean> {
  try {
    await supabasePublic.from("media").insert({
      public_id: `CREARE_OFFER_${id}`,
      resource_type: "intern_offer_letter",
      url: JSON.stringify({ id, isDeleted: true, timestamp: Date.now() }),
      original_filename: `DELETED_${id}`,
    });
    const current = getStoredOfferLetters();
    saveStoredOfferLetters(current.filter((o) => o.id !== id));
    return true;
  } catch {
    return false;
  }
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
    `Congratulations! We are pleased to offer you the position of ${record.roleTitle} (${record.domain}) at Creare Mind Studio & Engineering.`,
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
    `Access Your Intern Workspace:`,
    `https://crearemind.in/auth?redirect=/intern`,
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
  const msg = `🎉 Congratulations ${record.candidateName}! Your Official Creare Mind Internship Offer Letter (${record.id}) for *${record.roleTitle}* is ready!\n\n📄 View & Download Offer Letter:\n${offerUrl}\n\n💻 Intern Workspace Login:\nhttps://crearemind.in/auth?redirect=/intern`;
  return buildWhatsAppLink(record.candidatePhone || "", msg);
}
