import { useState } from "react";
import { createPortal } from "react-dom";
import { FernlyRiseTitle } from "@/components/admin/corbel-theme";
import {
  DollarSign,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Printer,
  Share2,
  Edit3,
  Trash2,
  X,
  Check,
  FileText,
  AlertCircle,
  Copy,
  ExternalLink,
  Receipt,
  RefreshCw,
  Phone,
  Globe,
  Mail,
} from "lucide-react";
import { toast } from "sonner";
import { LogoMark } from "@/components/site/Logo";
import {
  type AdminInvoice,
  type InvoiceItem,
  type InvoiceStatus,
  type InvoiceType,
  saveInvoicesList,
  saveInvoiceToCloud,
  fetchInvoicesFromCloud,
  deleteInvoiceFromCloud,
} from "@/lib/admin-invoices";
import { recordAdminLog } from "@/lib/admin-logs";
import { generateUniqueId } from "@/lib/user-id";
import { buildWhatsAppLink } from "@/lib/admin-comms";

interface AdminInvoicesViewProps {
  invoices: AdminInvoice[];
  onInvoicesChange: (updated: AdminInvoice[]) => void;
  adminEmail: string;
}

export function AdminInvoicesView({
  invoices,
  onInvoicesChange,
  adminEmail,
}: AdminInvoicesViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<AdminInvoice | null>(null);
  const [editingInvoice, setEditingInvoice] = useState<AdminInvoice | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Form states
  const [formType, setFormType] = useState<InvoiceType>("Tax Invoice");
  const [formNumber, setFormNumber] = useState("");
  const [formClientName, setFormClientName] = useState("");
  const [formClientCompany, setFormClientCompany] = useState("");
  const [formClientEmail, setFormClientEmail] = useState("");
  const [formClientPhone, setFormClientPhone] = useState("");
  const [formClientGst, setFormClientGst] = useState("");
  const [formIssueDate, setFormIssueDate] = useState(new Date().toISOString().split("T")[0]);
  const [formDueDate, setFormDueDate] = useState("2026-12-05");
  const [formStatus, setFormStatus] = useState<InvoiceStatus>("Pending");
  const [formGstPercent, setFormGstPercent] = useState(18);
  const [formNotes, setFormNotes] = useState("Thank you for choosing Creare Mind. 100% bug-free warranty included.");
  const [formItems, setFormItems] = useState<InvoiceItem[]>([
    { id: "1", description: "Custom Software Engineering / Web Platform", quantity: 1, rate: 45000, amount: 45000 },
  ]);

  // Aggregate metrics
  const totalBilled = invoices.reduce((acc, inv) => acc + (inv.total || 0), 0);
  const totalCollected = invoices.reduce((acc, inv) => acc + (inv.amountPaid || 0), 0);
  const totalDue = totalBilled - totalCollected;

  const filteredInvoices = invoices.filter((inv) => {
    if (!inv) return false;
    const q = search.toLowerCase().trim();
    const matchesSearch =
      !q ||
      String(inv.invoiceNumber || "").toLowerCase().includes(q) ||
      String(inv.clientName || "").toLowerCase().includes(q) ||
      String(inv.clientCompany || "").toLowerCase().includes(q);
    const matchesStatus = statusFilter === "All" || inv.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const openNewModal = () => {
    setEditingInvoice(null);
    const randNum = Math.floor(100 + Math.random() * 900);
    setFormType("Tax Invoice");
    setFormNumber(`CM/2026/${randNum}`);
    setFormClientName("");
    setFormClientCompany("");
    setFormClientEmail("");
    setFormClientPhone("");
    setFormClientGst("");
    setFormIssueDate(new Date().toISOString().split("T")[0]);
    setFormDueDate("2026-12-05");
    setFormStatus("Pending");
    setFormGstPercent(18);
    setFormNotes("Thank you for partnering with Creare Mind.");
    setFormItems([
      { id: "1", description: "Web Platform Development & API Setup", quantity: 1, rate: 50000, amount: 50000 },
    ]);
    setIsModalOpen(true);
  };

  const openEditModal = (inv: AdminInvoice) => {
    setEditingInvoice(inv);
    setFormType(inv.type);
    setFormNumber(inv.invoiceNumber);
    setFormClientName(inv.clientName);
    setFormClientCompany(inv.clientCompany || "");
    setFormClientEmail(inv.clientEmail);
    setFormClientPhone(inv.clientPhone);
    setFormClientGst(inv.clientGst || "");
    setFormIssueDate(inv.issueDate);
    setFormDueDate(inv.dueDate);
    setFormStatus(inv.status);
    setFormGstPercent(inv.gstPercent);
    setFormNotes(inv.notes || "");
    setFormItems(inv.items);
    setIsModalOpen(true);
  };

  const handleAddItem = () => {
    setFormItems([
      ...formItems,
      {
        id: `item-${Date.now()}`,
        description: "Additional Milestone / Deliverable",
        quantity: 1,
        rate: 10000,
        amount: 10000,
      },
    ]);
  };

  const handleUpdateItem = (id: string, field: "description" | "quantity" | "rate", val: any) => {
    setFormItems(
      formItems.map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [field]: val };
        if (field === "quantity" || field === "rate") {
          updated.amount = Number(updated.quantity) * Number(updated.rate);
        }
        return updated;
      })
    );
  };

  const handleRemoveItem = (id: string) => {
    if (formItems.length <= 1) return;
    setFormItems(formItems.filter((i) => i.id !== id));
  };

  const handleSaveInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formClientName.trim() || !formNumber.trim()) {
      toast.error("Please provide client name and invoice number");
      return;
    }

    const subtotal = formItems.reduce((acc, i) => acc + (i.amount || 0), 0);
    const gstAmount = Math.round((subtotal * formGstPercent) / 100);
    const total = subtotal + gstAmount;
    const amountPaid = formStatus === "Paid" ? total : 0;

    if (editingInvoice) {
      const updated = invoices.map((inv) =>
        inv.id === editingInvoice.id
          ? {
              ...inv,
              type: formType,
              invoiceNumber: formNumber,
              clientName: formClientName,
              clientCompany: formClientCompany,
              clientEmail: formClientEmail,
              clientPhone: formClientPhone,
              clientGst: formClientGst,
              issueDate: formIssueDate,
              dueDate: formDueDate,
              status: formStatus,
              items: formItems,
              subtotal,
              gstPercent: formGstPercent,
              gstAmount,
              total,
              amountPaid: formStatus === "Paid" ? total : inv.amountPaid,
              notes: formNotes,
            }
          : inv
      );
      const updatedInvoiceObj = updated.find((i) => i.id === editingInvoice.id);
      onInvoicesChange(updated);
      saveInvoicesList(updated);
      if (updatedInvoiceObj) {
        saveInvoiceToCloud(updatedInvoiceObj).catch(() => {});
      }
      recordAdminLog(adminEmail, "Updated Invoice", "Invoices", `Updated ${formNumber} for ${formClientName}`);
      toast.success("Invoice updated successfully");
    } else {
      const newInv: AdminInvoice = {
        id: generateUniqueId("CM-INV-2026-", invoices.map((i) => i.id), 4),
        type: formType,
        invoiceNumber: formNumber,
        clientName: formClientName,
        clientCompany: formClientCompany,
        clientEmail: formClientEmail,
        clientPhone: formClientPhone,
        clientGst: formClientGst,
        issueDate: formIssueDate,
        dueDate: formDueDate,
        status: formStatus,
        items: formItems,
        subtotal,
        gstPercent: formGstPercent,
        gstAmount,
        total,
        amountPaid,
        currency: "INR",
        notes: formNotes,
        upiId: "6382068495@upi",
        createdAt: Date.now(),
      };
      const updated = [newInv, ...invoices];
      onInvoicesChange(updated);
      saveInvoicesList(updated);
      saveInvoiceToCloud(newInv).catch(() => {});
      recordAdminLog(adminEmail, "Generated Invoice", "Invoices", `Generated ${newInv.invoiceNumber} (₹${total.toLocaleString("en-IN")})`);
      toast.success("New invoice generated");
    }

    setIsModalOpen(false);
  };

  const handleDeleteInvoice = async (id: string, num: string) => {
    if (!confirm(`Delete invoice ${num}?`)) return;
    const updated = invoices.filter((i) => i.id !== id);
    onInvoicesChange(updated);
    saveInvoicesList(updated);
    await deleteInvoiceFromCloud(id).catch(() => false);
    recordAdminLog(adminEmail, "Deleted Invoice", "Invoices", `Deleted invoice ${num}`);
    toast.success("Invoice removed");
  };

  const handleWhatsAppInvoice = (inv: AdminInvoice) => {
    const text = `Hello ${inv.clientName}, your Creare Mind invoice ${inv.invoiceNumber} for ₹${inv.total.toLocaleString("en-IN")} is ready. You can complete settlement via UPI: 6382068495@upi or bank transfer. Contact: +91 63820 68495.`;
    const url = buildWhatsAppLink(inv.clientPhone, text);
    window.open(url, "_blank");
  };

  const formatCurrency = (amount: number, currency: AdminInvoice["currency"] = "INR") => {
    const symbol = currency === "USD" ? "$" : currency === "EUR" ? "€" : "₹";
    return `${symbol}${(amount || 0).toLocaleString("en-IN")}`;
  };

  const formatDisplayDate = (dateStr?: string) => {
    if (!dateStr) return "—";
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    if (match) {
      return `${match[3]}/${match[2]}/${match[1]}`;
    }
    return dateStr;
  };

  const handleTogglePreviewTax = (withTax: boolean) => {
    if (!previewInvoice) return;
    const nextGstPercent = withTax
      ? previewInvoice.gstPercent > 0
        ? previewInvoice.gstPercent
        : 18
      : 0;
    const subtotal = previewInvoice.subtotal || 0;
    const nextGstAmount = Math.round((subtotal * nextGstPercent) / 100);
    const nextTotal = subtotal + nextGstAmount;
    const updatedInvoice: AdminInvoice = {
      ...previewInvoice,
      gstPercent: nextGstPercent,
      gstAmount: nextGstAmount,
      total: nextTotal,
      amountPaid:
        previewInvoice.status === "Paid" ? nextTotal : previewInvoice.amountPaid,
    };
    const updatedList = invoices.map((inv) =>
      inv.id === updatedInvoice.id ? updatedInvoice : inv
    );
    setPreviewInvoice(updatedInvoice);
    onInvoicesChange(updatedList);
    saveInvoicesList(updatedList);
    saveInvoiceToCloud(updatedInvoice).catch(() => {});
    recordAdminLog(
      adminEmail,
      "Updated Invoice Tax",
      "Invoices",
      `${updatedInvoice.invoiceNumber} switched to ${
        withTax ? `With Tax (${nextGstPercent}%)` : "Without Tax"
      }`
    );
    toast.success(
      withTax
        ? `Invoice updated: With Tax (${nextGstPercent}%)`
        : "Invoice updated: Without Tax (0%)"
    );
  };

  const handlePrintInvoice = () => {
    if (typeof window === "undefined") return;
    document.body.classList.add("printing-invoice");
    const cleanup = () => {
      document.body.classList.remove("printing-invoice");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    setTimeout(() => {
      window.print();
      setTimeout(cleanup, 1500);
    }, 80);
  };

  return (
    <div className="space-y-6 text-neutral-900">
      {/* Top Banner */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-neutral-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800">
              <Receipt className="h-3 w-3 text-emerald-600" />
              Financial &amp; Billing Desk
            </span>
            <span className="text-xs text-neutral-400 font-mono">
              UPI 6382068495@upi Active
            </span>
          </div>
          <div className="mt-2">
            <FernlyRiseTitle text="Quotations & GST Invoices" />
          </div>
          <p className="mt-1 text-xs text-neutral-500">
            Generate printable GST tax invoices, formal quotations, and dispatch payment receipts.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={async () => {
              setIsRefreshing(true);
              try {
                const cloud = await fetchInvoicesFromCloud();
                onInvoicesChange(cloud);
                toast.success(`Invoices refreshed (${cloud.length} total)`);
              } finally {
                setIsRefreshing(false);
              }
            }}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 px-3 py-2 text-xs font-semibold text-neutral-700 shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-neutral-500 ${isRefreshing ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Invoice / Quote
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs">
          <span className="text-[10px] font-mono font-semibold text-neutral-400 uppercase">Total Invoiced</span>
          <div className="mt-1 text-2xl font-bold text-neutral-900">
            ₹{totalBilled.toLocaleString("en-IN")}
          </div>
          <p className="mt-0.5 text-xs text-neutral-500">{invoices.length} invoices generated</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs">
          <span className="text-[10px] font-mono font-semibold text-neutral-400 uppercase">Total Collected</span>
          <div className="mt-1 text-2xl font-bold text-emerald-700">
            ₹{totalCollected.toLocaleString("en-IN")}
          </div>
          <p className="mt-0.5 text-xs text-emerald-600 font-medium">Settled via UPI / Bank</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs">
          <span className="text-[10px] font-mono font-semibold text-neutral-400 uppercase">Pending Balance</span>
          <div className="mt-1 text-2xl font-bold text-amber-600">
            ₹{totalDue.toLocaleString("en-IN")}
          </div>
          <p className="mt-0.5 text-xs text-neutral-500">Awaiting milestone completion</p>
        </div>
      </div>

      {/* Filter / Search Strip */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
          <input
            type="text"
            placeholder="Search invoice number, client name, or company..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-xl border border-neutral-200 bg-white pl-9 pr-4 py-2 text-xs text-neutral-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {["All", "Paid", "Pending", "Partial", "Draft"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3 py-1 text-xs font-semibold transition-colors cursor-pointer border ${
                statusFilter === st
                  ? "bg-neutral-900 text-white border-neutral-900"
                  : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Invoices Table or Clean Empty State */}
      {invoices.length === 0 ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center shadow-xs space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
            <Receipt className="h-7 w-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-neutral-900">No Quotations or Invoices Created Yet</h3>
            <p className="mt-1 text-xs text-neutral-500 max-w-md mx-auto leading-relaxed">
              Generate official GST tax invoices, formal quotations, and printable payment receipts for your clients with automatic 18% GST calculation and UPI settlement info.
            </p>
          </div>
          <button
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 px-4 py-2.5 text-xs font-semibold text-white shadow-xs cursor-pointer transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Create First Invoice / Quote
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-200 bg-neutral-50 font-semibold text-neutral-500 uppercase text-[10px] tracking-wider">
                <tr>
                  <th className="px-4 py-3">Document #</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Issue Date</th>
                  <th className="px-4 py-3">Total Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-neutral-50/80 transition-colors">
                    <td className="px-4 py-3.5 font-mono font-bold text-neutral-900">
                      {inv.invoiceNumber}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-neutral-900">{inv.clientName}</div>
                      {inv.clientCompany && (
                        <div className="text-[11px] text-neutral-500">{inv.clientCompany}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-semibold text-neutral-700">
                        {inv.type}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-neutral-500">
                      {inv.issueDate}
                    </td>
                    <td className="px-4 py-3.5 font-mono font-bold text-neutral-900">
                      ₹{inv.total.toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          inv.status === "Paid"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : inv.status === "Pending"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-blue-50 text-blue-700 border border-blue-200"
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setPreviewInvoice(inv)}
                          className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                          title="Preview & Print Invoice"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleWhatsAppInvoice(inv)}
                          className="rounded-md p-1.5 text-emerald-600 hover:bg-emerald-50"
                          title="Send via WhatsApp"
                        >
                          <Share2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => openEditModal(inv)}
                          className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                          title="Edit Invoice"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteInvoice(inv.id, inv.invoiceNumber)}
                          className="rounded-md p-1.5 text-neutral-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete Invoice"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PRINTABLE / PREVIEW INVOICE MODAL (Mounted via Portal to document.body for flawless A4 Print) */}
      {previewInvoice &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            id="printable-invoice-portal"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto print:static print:inset-auto print:block print:bg-white print:p-0 print:m-0 print:overflow-visible"
          >
            <div className="relative w-full max-w-[840px] rounded-2xl border border-neutral-200 bg-neutral-100 text-neutral-900 shadow-2xl max-h-[94vh] flex flex-col overflow-hidden print:max-w-full print:w-full print:max-h-none print:rounded-none print:border-0 print:shadow-none print:bg-white print:block print:overflow-visible">
              {/* Modal Controls */}
              <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-white border-b border-neutral-200 shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-bold text-neutral-700 uppercase tracking-wider">
                    Invoice Document Preview
                  </span>
                  <span className="rounded-full bg-[#6B001A]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#6B001A]">
                    A4 Ready
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {/* Direct With Tax / Without Tax Toggle inside Invoice Preview */}
                  <div
                    role="group"
                    aria-label="Invoice Tax Mode"
                    className="inline-flex items-center rounded-lg border border-neutral-200 bg-neutral-100 p-0.5 text-[11px] font-semibold"
                  >
                    <button
                      type="button"
                      onClick={() => handleTogglePreviewTax(true)}
                      className={`rounded-md px-2.5 py-1 transition-all cursor-pointer ${
                        previewInvoice.gstPercent > 0
                          ? "bg-[#6B001A] text-white shadow-2xs"
                          : "text-neutral-600 hover:text-neutral-900"
                      }`}
                    >
                      With Tax ({previewInvoice.gstPercent > 0 ? previewInvoice.gstPercent : 18}%)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePreviewTax(false)}
                      className={`rounded-md px-2.5 py-1 transition-all cursor-pointer ${
                        previewInvoice.gstPercent === 0
                          ? "bg-neutral-900 text-white shadow-2xs"
                          : "text-neutral-600 hover:text-neutral-900"
                      }`}
                    >
                      Without Tax
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleWhatsAppInvoice(previewInvoice)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">WhatsApp</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintInvoice}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#6B001A] text-white px-3.5 py-1.5 text-xs font-semibold shadow-xs hover:bg-[#520014] cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print / Save PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewInvoice(null)}
                    className="rounded-lg p-1.5 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Sheet Wrapper */}
              <div
                id="printable-invoice-sheet-container"
                className="overflow-y-auto flex-1 p-4 sm:p-6 print:p-0 print:m-0 print:overflow-visible print:bg-white"
              >
                {/* Exact Creare Mind Maroon Invoice Sheet */}
                <div
                  id="printable-invoice-sheet"
                  style={{
                    fontFamily:
                      "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
                  }}
                  className="mx-auto w-full max-w-[760px] min-h-[1040px] bg-white text-neutral-900 shadow-lg flex flex-col justify-between print:shadow-none print:max-w-[210mm] print:w-[210mm] print:min-h-[296mm] print:m-0"
                >
                  {/* Top & Body Content */}
                  <div className="px-10 pt-10 pb-8 space-y-8">
                    {/* Top Brand Header: INVOICE (Left) + CM CREARE MIND (Right) */}
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h1 className="text-4xl sm:text-[42px] font-black tracking-tight text-[#6B001A] uppercase leading-none">
                          {previewInvoice.type === "Tax Invoice"
                            ? "INVOICE"
                            : previewInvoice.type.toUpperCase()}
                        </h1>
                      </div>

                      <div className="flex items-center gap-3">
                        <LogoMark variant="black" className="h-10 w-auto shrink-0" />
                        <div className="flex flex-col leading-tight">
                          <div className="flex items-baseline gap-1.5 text-xl sm:text-[22px] font-extrabold tracking-wide">
                            <span className="text-[#0A1628]">CREARE</span>
                            <span className="text-[#6B001A]">MIND</span>
                          </div>
                          <span className="text-[9.5px] font-medium text-neutral-700 tracking-tight">
                            Where Ideas Become Iconic Digital Products
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Metadata Rows: No / Date Issued / Billed to */}
                    <div className="space-y-4 text-xs sm:text-[13px] text-neutral-800 pt-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-4">
                        <div className="flex items-baseline gap-6">
                          <span className="font-semibold text-neutral-900 w-16 shrink-0">
                            No:
                          </span>
                          <span className="font-semibold text-neutral-800 tracking-wide">
                            {previewInvoice.invoiceNumber}
                          </span>
                        </div>

                        <div className="flex items-baseline gap-4">
                          <span className="font-semibold text-neutral-900">
                            Date Issued:
                          </span>
                          <span className="text-neutral-800 font-medium">
                            {formatDisplayDate(previewInvoice.issueDate)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-start gap-6">
                          <span className="font-semibold text-neutral-900 w-16 shrink-0">
                            Billed to:
                          </span>
                          <div className="space-y-0.5 text-neutral-800 leading-relaxed">
                            <p className="font-semibold text-neutral-900">
                              {previewInvoice.clientName}
                            </p>
                            {previewInvoice.clientCompany && (
                              <p>{previewInvoice.clientCompany}</p>
                            )}
                            {previewInvoice.clientPhone && (
                              <p>{previewInvoice.clientPhone}</p>
                            )}
                            {previewInvoice.clientEmail && (
                              <p>{previewInvoice.clientEmail}</p>
                            )}
                            {previewInvoice.clientGst && (
                              <p className="font-mono text-[11px] text-neutral-600">
                                GSTIN: {previewInvoice.clientGst}
                              </p>
                            )}
                          </div>
                        </div>

                        {previewInvoice.dueDate && (
                          <div className="flex items-baseline gap-4">
                            <span className="font-semibold text-neutral-900">
                              Due Date:
                            </span>
                            <span className="text-neutral-800 font-medium">
                              {formatDisplayDate(previewInvoice.dueDate)}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Items & Totals Table */}
                    <div className="pt-2 avoid-break-inside">
                      <table className="w-full border-collapse text-left text-xs sm:text-[13px]">
                        <thead>
                          <tr className="bg-[#6B001A] text-white">
                            <th className="py-3 px-5 font-bold uppercase tracking-wider text-[11px]">
                              DESCRIPTION
                            </th>
                            <th className="py-3 px-4 text-right font-bold uppercase tracking-wider text-[11px]">
                              RATE
                            </th>
                            <th className="py-3 px-4 text-center font-bold uppercase tracking-wider text-[11px]">
                              QUANTITY
                            </th>
                            <th className="py-3 px-5 text-right font-bold uppercase tracking-wider text-[11px]">
                              AMOUNT
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white">
                          {previewInvoice.items.map((item, idx) => (
                            <tr
                              key={item.id || idx}
                              className="border-b border-neutral-200"
                            >
                              <td className="py-3.5 px-5 text-neutral-700 font-normal">
                                {item.description}
                              </td>
                              <td className="py-3.5 px-4 text-right text-neutral-700 tabular-nums">
                                {formatCurrency(item.rate, previewInvoice.currency)}
                              </td>
                              <td className="py-3.5 px-4 text-center text-neutral-700 tabular-nums">
                                {item.quantity}
                              </td>
                              <td className="py-3.5 px-5 text-right text-neutral-800 font-medium tabular-nums">
                                {formatCurrency(item.amount, previewInvoice.currency)}
                              </td>
                            </tr>
                          ))}

                          {/* Sub-Total Row */}
                          <tr>
                            <td className="pt-4 pb-1.5 px-5 text-neutral-700 font-medium">
                              Sub-Total
                            </td>
                            <td />
                            <td />
                            <td className="pt-4 pb-1.5 px-5 text-right text-neutral-800 font-medium tabular-nums">
                              {formatCurrency(
                                previewInvoice.subtotal,
                                previewInvoice.currency
                              )}
                            </td>
                          </tr>

                          {/* Tax Row (if applicable) */}
                          {previewInvoice.gstPercent > 0 && (
                            <tr>
                              <td className="pt-1 pb-3.5 px-5 text-neutral-700 font-medium">
                                Tax ({previewInvoice.gstPercent}%)
                              </td>
                              <td />
                              <td />
                              <td className="pt-1 pb-3.5 px-5 text-right text-neutral-800 font-medium tabular-nums">
                                {formatCurrency(
                                  previewInvoice.gstAmount,
                                  previewInvoice.currency
                                )}
                              </td>
                            </tr>
                          )}

                          {/* TOTAL Row */}
                          <tr className="border-t border-b border-neutral-300">
                            <td className="py-3.5 px-5 font-black text-neutral-950 uppercase tracking-wider text-sm">
                              TOTAL
                            </td>
                            <td />
                            <td />
                            <td className="py-3.5 px-5 text-right font-black text-neutral-950 tabular-nums text-sm sm:text-base">
                              {formatCurrency(
                                previewInvoice.total,
                                previewInvoice.currency
                              )}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Bottom Details: PAYABLE TO & NOTES */}
                    <div className="grid grid-cols-2 gap-8 pt-2 text-xs sm:text-[13px] avoid-break-inside">
                      <div className="space-y-1.5">
                        <h3 className="font-black uppercase tracking-wider text-neutral-950 text-xs">
                          PAYABLE TO:
                        </h3>
                        <p className="font-bold text-neutral-900 pt-1">
                          Creare Mind
                        </p>
                        <div className="text-neutral-700 space-y-0.5 leading-relaxed">
                          <p>
                            UPI ID:{" "}
                            <span className="font-medium text-neutral-900">
                              {previewInvoice.upiId || "6382068495@upi"}
                            </span>
                          </p>
                          {previewInvoice.paymentBankDetails ? (
                            <p>{previewInvoice.paymentBankDetails}</p>
                          ) : (
                            <p>Contact: +91 63820 68495</p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <h3 className="font-black uppercase tracking-wider text-neutral-950 text-xs">
                          NOTES:
                        </h3>
                        <p className="text-neutral-700 pt-1 leading-relaxed whitespace-pre-line">
                          {previewInvoice.notes?.trim() ||
                            "Thank you for partnering with Creare Mind."}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Solid Maroon Footer Bar (Pinned to bottom of A4 sheet) */}
                  <div className="bg-[#6B001A] text-white px-10 py-4.5 flex flex-wrap items-center justify-between gap-4 text-xs font-medium avoid-break-inside">
                    <div className="flex items-center gap-2">
                      <Phone className="h-3.5 w-3.5 shrink-0" />
                      <span className="underline underline-offset-4">
                        +91 63820 68495
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Globe className="h-3.5 w-3.5 shrink-0" />
                      <span className="underline underline-offset-4">
                        www.crearemind.in
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Mail className="h-3.5 w-3.5 shrink-0" />
                      <span className="underline underline-offset-4">
                        support@crearemind.in
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* CREATE / EDIT INVOICE MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="relative w-full max-w-2xl rounded-2xl border border-neutral-200 bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-neutral-100">
              <h3 className="text-base font-bold text-neutral-900">
                {editingInvoice ? `Edit Invoice: ${editingInvoice.invoiceNumber}` : "Create Quotation or Tax Invoice"}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg p-1 text-neutral-400 hover:text-neutral-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveInvoice} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-neutral-800 block mb-1">Document Type</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as any)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
                  >
                    <option value="Tax Invoice">Tax Invoice</option>
                    <option value="Formal Quotation">Formal Quotation</option>
                    <option value="Proforma Invoice">Proforma Invoice</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-neutral-800 block mb-1">Invoice Number *</label>
                  <input
                    type="text"
                    required
                    placeholder="CM/2026/099"
                    value={formNumber}
                    onChange={(e) => setFormNumber(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-mono text-neutral-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-neutral-800 block mb-1">Client Contact Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Anand Sharma"
                    value={formClientName}
                    onChange={(e) => setFormClientName(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-neutral-800 block mb-1">Company / Store Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Royal Textiles Pvt Ltd"
                    value={formClientCompany}
                    onChange={(e) => setFormClientCompany(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-neutral-800 block mb-1">Phone Number</label>
                  <input
                    type="text"
                    placeholder="+91 98401 23456"
                    value={formClientPhone}
                    onChange={(e) => setFormClientPhone(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-neutral-800 block mb-1">Email</label>
                  <input
                    type="email"
                    placeholder="billing@client.com"
                    value={formClientEmail}
                    onChange={(e) => setFormClientEmail(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
                  />
                </div>
                <div>
                  <label className="font-bold text-neutral-800 block mb-1">GST Number (Optional)</label>
                  <input
                    type="text"
                    placeholder="33AAAAA0000A1Z5"
                    value={formClientGst}
                    onChange={(e) => setFormClientGst(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-mono text-neutral-900"
                  />
                </div>
              </div>

              {/* Items Builder */}
              <div className="border border-neutral-200 rounded-xl p-3 bg-neutral-50 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-neutral-900">Line Items</span>
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="inline-flex items-center gap-1 rounded-md bg-neutral-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800 cursor-pointer"
                  >
                    <Plus className="h-3 w-3" /> Add Item
                  </button>
                </div>

                {formItems.map((item, idx) => (
                  <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                    <div className="col-span-6">
                      <input
                        type="text"
                        placeholder="Deliverable description"
                        value={item.description}
                        onChange={(e) => handleUpdateItem(item.id, "description", e.target.value)}
                        className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-900"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        type="number"
                        min="1"
                        placeholder="Qty"
                        value={item.quantity}
                        onChange={(e) => handleUpdateItem(item.id, "quantity", Number(e.target.value))}
                        className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs text-center font-mono text-neutral-900"
                      />
                    </div>
                    <div className="col-span-3">
                      <input
                        type="number"
                        placeholder="Rate ₹"
                        value={item.rate}
                        onChange={(e) => handleUpdateItem(item.id, "rate", Number(e.target.value))}
                        className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs text-right font-mono text-neutral-900"
                      />
                    </div>
                    <div className="col-span-1 text-center">
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(item.id)}
                        className="p-1 rounded-md text-neutral-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-neutral-800 block mb-1">Status</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
                  >
                    <option value="Pending">Pending Payment</option>
                    <option value="Paid">Paid in Full</option>
                    <option value="Partial">Partially Paid</option>
                    <option value="Draft">Draft</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-neutral-800 block mb-1">Due Date</label>
                  <input
                    type="date"
                    value={formDueDate}
                    onChange={(e) => setFormDueDate(e.target.value)}
                    className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
                  />
                </div>
              </div>

              {/* Tax Option (With Tax / Without Tax) + Live Summary */}
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-neutral-800">Tax Option</span>
                  <div className="inline-flex items-center rounded-lg border border-neutral-200 bg-white p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setFormGstPercent(formGstPercent > 0 ? formGstPercent : 18)}
                      className={`rounded-md px-3 py-1 transition-all cursor-pointer ${
                        formGstPercent > 0
                          ? "bg-[#6B001A] text-white shadow-2xs"
                          : "text-neutral-600 hover:text-neutral-900"
                      }`}
                    >
                      With Tax
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormGstPercent(0)}
                      className={`rounded-md px-3 py-1 transition-all cursor-pointer ${
                        formGstPercent === 0
                          ? "bg-neutral-900 text-white shadow-2xs"
                          : "text-neutral-600 hover:text-neutral-900"
                      }`}
                    >
                      Without Tax
                    </button>
                  </div>
                </div>

                {formGstPercent > 0 && (
                  <div>
                    <label className="font-semibold text-neutral-700 block mb-1">Tax / GST Rate</label>
                    <select
                      value={formGstPercent}
                      onChange={(e) => setFormGstPercent(Number(e.target.value))}
                      className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
                    >
                      <option value={18}>18% GST (Standard)</option>
                      <option value={12}>12% GST</option>
                      <option value={5}>5% GST</option>
                    </select>
                  </div>
                )}

                {(() => {
                  const sub = formItems.reduce((acc, i) => acc + (i.amount || 0), 0);
                  const tax = Math.round((sub * formGstPercent) / 100);
                  const tot = sub + tax;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-200 text-[11px] text-neutral-700">
                      <span>Sub-Total: <strong className="font-mono text-neutral-900">₹{sub.toLocaleString("en-IN")}</strong></span>
                      <span>Tax ({formGstPercent}%): <strong className="font-mono text-neutral-900">₹{tax.toLocaleString("en-IN")}</strong></span>
                      <span>Total: <strong className="font-mono text-[#6B001A] text-xs">₹{tot.toLocaleString("en-IN")}</strong></span>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="font-bold text-neutral-800 block mb-1">Notes</label>
                <textarea
                  rows={2}
                  placeholder="Payment terms, warranty, or additional notes..."
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-neutral-200 bg-white hover:bg-neutral-50 px-4 py-2 font-semibold text-neutral-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-neutral-900 hover:bg-neutral-800 px-5 py-2 font-semibold text-white"
                >
                  {editingInvoice ? "Save Changes" : "Generate Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
