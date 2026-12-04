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
