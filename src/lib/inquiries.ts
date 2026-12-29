import { supabasePublic } from "@/lib/supabase-public";
import { formatLocalDateTime, getLocalIsoDate } from "@/lib/date-time";

export interface ClientInquiry {
  id: string; // e.g. "CM-REQ-84920"
  name: string;
  phone: string;
  email: string;
  service: string;
  brief: string;
  status: "New" | "Contacted" | "In Progress" | "Completed" | "Archived";
  createdAt: string;
  timestamp: number;
  notes?: string;
}

const STORAGE_KEY = "creare_client_inquiries";
const LEGACY_STORAGE_KEY = "creare_callback_requests";
export const ADMIN_NOTIFICATION_EMAIL = "crearemindwebsolutions@gmail.com";

const FAKE_SAMPLE_IDS = new Set(["CM-REQ-92418", "CM-REQ-71042", "CM-REQ-52809"]);
const FAKE_SAMPLE_NAMES = new Set([
  "arun kumar",
  "priya sharma",
  "karthik raja",
  "sample",
  "test",
  "dummy",
]);

/**
 * Identify if an inquiry was a dummy/sample item so it gets automatically pruned
 */
export function isFakeInquiry(item: any): boolean {
  if (!item) return true;
  if (item.isDeleted || item.status === "Deleted") return true;
  const id = String(item.id || "").trim();
  const name = String(item.name || "").trim().toLowerCase();
  const email = String(item.email || "").trim().toLowerCase();

  if (FAKE_SAMPLE_IDS.has(id) || id.includes("99999")) return true;
  if (FAKE_SAMPLE_NAMES.has(name) || name.includes("test client")) return true;
  if (name.includes("arun kumar") || name.includes("priya sharma") || name.includes("karthik raja")) return true;
  if (email.includes("arun.kumar") || email.includes("priya@boutique") || email.includes("innovatetech.com")) return true;

  return false;
}

/**
 * Retrieve all genuine inquiries from localStorage. Absolutely NO fake data.
 */
export function getStoredInquiries(): ClientInquiry[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ClientInquiry[];
      if (Array.isArray(parsed)) {
        // Strip out any fake/sample records
        const realOnly = parsed.filter((item) => !isFakeInquiry(item));
        if (realOnly.length !== parsed.length) {
          saveInquiriesList(realOnly);
        }
        return realOnly.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
      }
    }

    // Clean legacy storage key if it had fake data
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacyRaw) {
      try {
        const legacyParsed = JSON.parse(legacyRaw);
        if (Array.isArray(legacyParsed)) {
          const realLegacy = legacyParsed.filter((item) => !isFakeInquiry(item));
          if (realLegacy.length > 0) {
            const migrated: ClientInquiry[] = realLegacy.map((item: any, idx: number) => ({
              id: item.id || `CM-REQ-${Math.floor(10000 + Math.random() * 90000)}`,
              name: item.name || "Client",
              phone: item.phone || "—",
              email: item.email || "Not provided",
              service: item.service || "General Inquiry",
              brief: item.brief || "Requested consultation",
              status: "New",
              createdAt: item.createdAt || "Recently",
              timestamp: Date.now() - idx * 60000,
            }));
            saveInquiriesList(migrated);
            return migrated;
          } else {
            localStorage.removeItem(LEGACY_STORAGE_KEY);
          }
        }
      } catch {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
    }

    return [];
  } catch (err) {
    console.error("Failed to load inquiries from localStorage:", err);
    return [];
  }
}

/**
 * Save list to localStorage and trigger custom event for live cross-tab / cross-component sync
 */
export function saveInquiriesList(list: ClientInquiry[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    // Also keep legacy key synced for backward compatibility
    localStorage.setItem(
      LEGACY_STORAGE_KEY,
      JSON.stringify(
        list.map((q) => ({
          id: q.id,
          name: q.name,
          phone: q.phone,
          email: q.email,
          service: q.service,
          brief: q.brief,
          createdAt: q.createdAt,
        }))
      )
    );
    window.dispatchEvent(new CustomEvent("creare_inquiries_updated", { detail: list }));
  } catch (err) {
    console.error("Failed to save inquiries to localStorage:", err);
  }
}

/**
 * Send inquiry notification email to admin email and persist to admin inquiries
 */
export async function submitContactInquiry(data: {
  name: string;
  phone: string;
  email?: string;
  service: string;
  brief?: string;
}): Promise<{ success: boolean; id: string; emailSent: boolean }> {
  const response = await fetch("/api/public-inquiry", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || body?.success !== true || typeof body.id !== "string") {
    throw new Error(response.status === 429 ? "Too many requests. Please try again later." : "Unable to submit your inquiry. Please try again or contact us on WhatsApp.");
  }
  return { success: true, id: body.id, emailSent: false };
}

/**
 * Export inquiries to downloadable CSV
 */
export function exportInquiriesToCsv(inquiries: ClientInquiry[]): void {
  if (typeof window === "undefined" || inquiries.length === 0) return;

  const headers = ["Ticket ID", "Name", "Phone", "Email", "Service", "Status", "Date", "Brief", "Notes"];
  const csvCell = (value: unknown) => {
    const text = String(value ?? "");
    // Public form input is untrusted: neutralize spreadsheet formulas as well as CSV delimiters.
    const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const rows = inquiries.map(q => [
    q.id, q.name, q.phone, q.email, q.service, q.status,
    q.timestamp ? formatLocalDateTime(q.timestamp, q.createdAt) : q.createdAt,
    q.brief, q.notes,
  ].map(csvCell));

  const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `creare-mind-inquiries-${getLocalIsoDate()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Fetch all client inquiries from Supabase cloud database
 */
export async function fetchInquiriesFromCloud(): Promise<ClientInquiry[]> {
  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url, created_at")
      .eq("resource_type", "client_inquiry")
      .order("created_at", { ascending: false });

    const cloudInquiries: ClientInquiry[] = [];
    const seenInquiryIds = new Set<string>();
    const deletedIds = new Set<string>(getDeletedInquiryIds());
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        try {
          if (row.url) {
            const parsed = JSON.parse(row.url) as ClientInquiry & { isDeleted?: boolean };
            if (parsed && parsed.id) {
              const id = String(parsed.id).trim();
              if (seenInquiryIds.has(id)) continue;
              seenInquiryIds.add(id);
              if (parsed.isDeleted || (parsed as any).status === "Deleted") {
                deletedIds.add(id);
                continue;
              }
              if (deletedIds.has(id) || isFakeInquiry(parsed)) continue;

              cloudInquiries.push({
                id,
                name: String(parsed.name || "Client").trim(),
                phone: String(parsed.phone || "—").trim(),
                email: String(parsed.email || "Not provided").trim(),
                service: String(parsed.service || "General Inquiry").trim(),
                brief: String(parsed.brief || "").trim(),
                status: parsed.status || "New",
                createdAt: String(parsed.createdAt || "Recently"),
                timestamp: Number(parsed.timestamp) || Date.now(),
                notes: parsed.notes ? String(parsed.notes) : undefined,
              });
            }
          }
        } catch {}
      }
    }

    const local = getStoredInquiries();
    const map = new Map<string, ClientInquiry>();
    for (const inq of [...cloudInquiries, ...local]) {
      const id = String(inq.id || "").trim();
      if (id && !deletedIds.has(id) && !map.has(id) && !isFakeInquiry(inq)) {
        map.set(id, {
          id: String(inq.id).trim(),
          name: String(inq.name || "Client").trim(),
          phone: String(inq.phone || "—").trim(),
          email: String(inq.email || "Not provided").trim(),
          service: String(inq.service || "General Inquiry").trim(),
          brief: String(inq.brief || "").trim(),
          status: inq.status || "New",
          createdAt: String(inq.createdAt || "Recently"),
          timestamp: Number(inq.timestamp) || Date.now(),
          notes: inq.notes ? String(inq.notes) : undefined,
        });
      }
    }
    const combined = Array.from(map.values()).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    saveInquiriesList(combined);
    return combined;
  } catch (err) {
    console.warn("Could not fetch inquiries from Supabase cloud:", err);
    return getStoredInquiries();
  }
}

/**
 * Update an inquiry in Supabase cloud database (e.g. status change or notes)
 */
export async function updateInquiryInCloud(inquiry: ClientInquiry): Promise<boolean> {
  try {
    const inqKey = `CREARE_INQUIRY_${inquiry.id}`;
    await supabasePublic.from("media").delete().eq("public_id", inqKey);
    const { error } = await supabasePublic.from("media").insert({
      public_id: inqKey,
      resource_type: "client_inquiry",
      url: JSON.stringify(inquiry),
      original_filename: inquiry.name,
    });

    const current = getStoredInquiries();
    const updated = current.map((q) => (q.id === inquiry.id ? inquiry : q));
    saveInquiriesList(updated);

    return !error;
  } catch (err) {
    console.warn("Could not update inquiry in cloud:", err);
    return false;
  }
}

const DELETED_INQUIRIES_KEY = "creare_deleted_inquiries";

function getDeletedInquiryIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DELETED_INQUIRIES_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function addDeletedInquiryId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const next = Array.from(new Set([id.trim(), ...getDeletedInquiryIds()])).slice(0, 500);
    localStorage.setItem(DELETED_INQUIRIES_KEY, JSON.stringify(next));
  } catch {}
}

/**
 * Delete an inquiry from Supabase cloud database
 */
export async function deleteInquiryFromCloud(inquiryId: string): Promise<boolean> {
  const cleanId = inquiryId.trim();
  addDeletedInquiryId(cleanId);
  const current = getStoredInquiries();
  saveInquiriesList(current.filter((q) => q.id !== cleanId));

  try {
    const inqKey = `CREARE_INQUIRY_${cleanId}`;
    await supabasePublic.from("media").delete().eq("public_id", inqKey);
    // Insert deletion tombstone with unique public_id so unique constraints never block it
    const { error } = await supabasePublic.from("media").insert({
      public_id: `CREARE_INQUIRY_DEL_${cleanId}_${Date.now()}`,
      resource_type: "client_inquiry",
      url: JSON.stringify({ id: cleanId, isDeleted: true }),
      original_filename: `DELETED_${cleanId}`,
    });

    return !error;
  } catch (err) {
    console.warn("Could not delete inquiry from cloud:", err);
    return false;
  }
}
