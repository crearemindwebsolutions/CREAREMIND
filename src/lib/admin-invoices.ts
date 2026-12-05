import { supabasePublic } from "@/lib/supabase-public";

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  rate: number;
  amount: number;
}

export type InvoiceStatus = "Paid" | "Pending" | "Partial" | "Overdue" | "Draft";
export type InvoiceType = "Tax Invoice" | "Formal Quotation" | "Proforma Invoice";

export interface AdminInvoice {
  id: string; // e.g. "CM-INV-2026-081"
  type: InvoiceType;
  invoiceNumber: string;
  clientName: string;
  clientCompany?: string;
  clientEmail: string;
  clientPhone: string;
  clientGst?: string;
  issueDate: string; // YYYY-MM-DD
  dueDate: string;
  status: InvoiceStatus;
  items: InvoiceItem[];
  subtotal: number;
  gstPercent: number; // 18 or 0
  gstAmount: number;
  total: number;
  amountPaid: number;
  currency: "INR" | "USD" | "EUR";
  notes?: string;
  paymentBankDetails?: string;
  upiId?: string;
  createdAt: number;
}

const STORAGE_KEY = "creare_admin_invoices";

const FAKE_INVOICE_IDS = new Set(["CM-INV-2026-001", "CM-INV-2026-002"]);

export function isFakeInvoice(item: any): boolean {
  if (!item) return true;
  const id = String(item.id || "").trim();
  const num = String(item.invoiceNumber || "").trim();
  const client = String(item.clientName || "").toLowerCase();
  if (FAKE_INVOICE_IDS.has(id)) return true;
  if (num === "CM/2026/089" || num === "CM/QT-2026/042") return true;
  if (client.includes("royal textiles") || client.includes("aura haute")) return true;
  return false;
}

export function getStoredInvoices(): AdminInvoice[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        // Strip out any fake/sample items from previous versions
        const genuine = parsed.filter((inv) => !isFakeInvoice(inv));
        if (genuine.length !== parsed.length) {
          saveInvoicesList(genuine);
        }
        return genuine;
      }
    }
  } catch (e) {
    console.warn("Failed to load admin invoices from localStorage:", e);
  }
  return [];
}

export function saveInvoicesList(invoices: AdminInvoice[]): void {
  if (typeof window === "undefined") return;
  try {
    const realOnly = invoices.filter((inv) => !isFakeInvoice(inv));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(realOnly));
    window.dispatchEvent(new CustomEvent("creare_invoices_updated", { detail: realOnly }));
  } catch (e) {
    console.error("Failed to save admin invoices to localStorage:", e);
  }
}

/**
 * Synchronize full invoices collection to cloud
 */
export async function syncAllInvoicesToCloud(invoices: AdminInvoice[]): Promise<void> {
  try {
    for (const inv of invoices) {
      await saveInvoiceToCloud(inv);
    }
  } catch (e) {
    console.warn("Failed to sync invoices to cloud:", e);
  }
}

/**
 * Fetch all invoices from Supabase cloud database
 */
export async function fetchInvoicesFromCloud(): Promise<AdminInvoice[]> {
  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url, created_at")
      .eq("resource_type", "admin_invoice")
      .order("created_at", { ascending: false });

    const cloudInvoices: AdminInvoice[] = [];
    const seenIds = new Set<string>();
    const deletedIds = new Set<string>(getDeletedInvoiceIds());
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        try {
          if (row.url) {
            const parsed = JSON.parse(row.url) as AdminInvoice & { isDeleted?: boolean };
            if (parsed && parsed.id) {
              const id = String(parsed.id).trim();
              if (seenIds.has(id)) continue;
              seenIds.add(id);
              if (parsed.isDeleted) {
                deletedIds.add(id);
                continue;
              }
              if (!deletedIds.has(id) && !isFakeInvoice(parsed)) {
                cloudInvoices.push(parsed);
              }
            }
          }
        } catch {}
      }
    }

    const local = getStoredInvoices();
    const map = new Map<string, AdminInvoice>();
    for (const inv of [...cloudInvoices, ...local]) {
      const id = String(inv.id || "").trim();
      if (id && !deletedIds.has(id) && !map.has(id) && !isFakeInvoice(inv)) {
        map.set(id, inv);
      }
    }
    const combined = Array.from(map.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    saveInvoicesList(combined);
    return combined;
  } catch (err) {
    console.warn("Could not fetch invoices from Supabase cloud:", err);
    return getStoredInvoices();
  }
}

/**
 * Save an invoice to Supabase cloud database
 */
export async function saveInvoiceToCloud(invoice: AdminInvoice): Promise<boolean> {
  try {
    const invKey = `CREARE_INVOICE_${invoice.id}`;
    await supabasePublic.from("media").delete().eq("public_id", invKey);
    const { error } = await supabasePublic.from("media").insert({
      public_id: invKey,
      resource_type: "admin_invoice",
      url: JSON.stringify(invoice),
      original_filename: invoice.invoiceNumber,
    });

    const current = getStoredInvoices();
    const updated = [invoice, ...current.filter((i) => i.id !== invoice.id)];
    saveInvoicesList(updated);

    return !error;
  } catch (err) {
    console.warn("Could not save invoice to cloud:", err);
    return false;
  }
}

const DELETED_INVOICES_KEY = "creare_deleted_invoices";

function getDeletedInvoiceIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DELETED_INVOICES_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function addDeletedInvoiceId(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const next = Array.from(new Set([id.trim(), ...getDeletedInvoiceIds()])).slice(0, 500);
    localStorage.setItem(DELETED_INVOICES_KEY, JSON.stringify(next));
  } catch {}
}

/**
 * Delete an invoice from Supabase cloud database
 */
export async function deleteInvoiceFromCloud(invoiceId: string): Promise<boolean> {
  const cleanId = invoiceId.trim();
  addDeletedInvoiceId(cleanId);
  const current = getStoredInvoices();
  saveInvoicesList(current.filter((i) => i.id !== cleanId));

  try {
    const invKey = `CREARE_INVOICE_${cleanId}`;
    await supabasePublic.from("media").delete().eq("public_id", invKey);
    const { error } = await supabasePublic.from("media").insert({
      public_id: `CREARE_INVOICE_DEL_${cleanId}_${Date.now()}`,
      resource_type: "admin_invoice",
      url: JSON.stringify({ id: cleanId, isDeleted: true }),
      original_filename: `DELETED_${cleanId}`,
    });

    return !error;
  } catch (err) {
    console.warn("Could not delete invoice from cloud:", err);
    return false;
  }
}
