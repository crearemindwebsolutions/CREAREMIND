import { supabasePublic } from "@/lib/supabase-public";

export interface AdminLogEntry {
  id: string;
  adminEmail: string;
  action: string;
  category: "Inquiries" | "Projects" | "Invoices" | "Content" | "Users" | "SEO" | "System";
  details: string;
  timestamp: number;
}

const STORAGE_KEY = "creare_admin_audit_logs";

export function getAdminLogs(): AdminLogEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // Filter out dummy/sample logs
        return parsed.filter(
          (log) =>
            log &&
            log.action !== "System Initialization" &&
            log.action !== "SEO Tags Deployed"
        );
      }
    }
  } catch (e) {
    console.warn("Failed to load admin logs:", e);
  }
  return [];
}

export function recordAdminLog(
  adminEmail: string,
  action: string,
  category: AdminLogEntry["category"],
  details: string
): void {
  if (typeof window === "undefined") return;
  try {
    const current = getAdminLogs();
    const newEntry: AdminLogEntry = {
      id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      adminEmail: adminEmail || "admin@crearemind.in",
      action,
      category,
      details,
      timestamp: Date.now(),
    };
    const updated = [newEntry, ...current].slice(0, 100); // Keep latest 100
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    supabasePublic
      .from("media")
      .insert({
        public_id: `CREARE_ADMIN_LOG_${newEntry.id}`,
        resource_type: "admin_audit_log",
        url: JSON.stringify(newEntry),
        original_filename: newEntry.adminEmail,
      })
      .then(() => {}, () => {});
  } catch (e) {
    console.error("Failed to record admin log:", e);
  }
}

export async function fetchAdminLogsFromCloud(): Promise<AdminLogEntry[]> {
  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url, created_at")
      .eq("resource_type", "admin_audit_log")
      .order("created_at", { ascending: false })
      .limit(100);

    const cloudLogs: AdminLogEntry[] = [];
    const seen = new Set<string>();
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (!row.url) continue;
        try {
          const parsed = JSON.parse(row.url) as AdminLogEntry;
          if (parsed?.id && !seen.has(parsed.id)) {
            seen.add(parsed.id);
            cloudLogs.push(parsed);
          }
        } catch {}
      }
    }

    const local = getAdminLogs();
    const map = new Map<string, AdminLogEntry>();
    for (const entry of [...cloudLogs, ...local]) {
      if (entry?.id && !map.has(entry.id)) {
        map.set(entry.id, entry);
      }
    }
    const combined = Array.from(map.values())
      .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0))
      .slice(0, 100);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(combined));
      } catch {}
    }
    return combined;
  } catch {
    return getAdminLogs();
  }
}
