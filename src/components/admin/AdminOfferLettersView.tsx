import React, { useState } from "react";
import {
  FileCheck2,
  Plus,
  Search,
  RefreshCw,
  Printer,
  Mail,
  MessageSquare,
  Copy,
  Trash2,
  Send,
  X,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import {
  fetchOfferLettersFromCloud,
  issueAndSendOfferLetter,
  dispatchOfferLetterEmail,
  deleteOfferLetterFromCloud,
  getOfferLetterPublicUrl,
  buildOfferLetterGmailUrl,
  buildOfferLetterWhatsAppUrl,
  saveStoredOfferLetters,
  CAREER_SENDER_EMAIL,
  type OfferLetterRecord,
} from "@/lib/offer-letters";
import type { InternshipApplication } from "@/lib/intern-applications";
import { OfferLetterDocument } from "@/components/admin/OfferLetterDocument";
import { recordAdminLog } from "@/lib/admin-logs";

interface AdminOfferLettersViewProps {
  offerLetters: OfferLetterRecord[];
  onOfferLettersChange: (next: OfferLetterRecord[]) => void;
  applications: InternshipApplication[];
  adminEmail: string;
}

export function AdminOfferLettersView({
  offerLetters,
  onOfferLettersChange,
  applications,
  adminEmail,
}: AdminOfferLettersViewProps) {
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [previewRecord, setPreviewRecord] = useState<OfferLetterRecord | null>(null);
  const [sending, setSending] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);

  // Manual Form State
  const [candidateName, setCandidateName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [candidatePhone, setCandidatePhone] = useState("");
  const [collegeName, setCollegeName] = useState("");
  const [domain, setDomain] = useState("Fullstack Development");
  const [roleTitle, setRoleTitle] = useState("Fullstack Development Intern");
  const [duration, setDuration] = useState("1 Month");
  const [startDate, setStartDate] = useState(() =>
    new Date(Date.now() + 2 * 86400000).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
  );
  const [endDate, setEndDate] = useState(() =>
    new Date(Date.now() + 32 * 86400000).toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    })
  );
  const [stipend, setStipend] = useState("Performance-Based / Certification Track");
  const [workMode, setWorkMode] = useState("Remote / Hybrid");
  const [mentorName, setMentorName] = useState("Gowthaman PR");
  const [customNote, setCustomNote] = useState("");
  const [selectedAppId, setSelectedAppId] = useState("");

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const live = await fetchOfferLettersFromCloud();
      onOfferLettersChange(live);
      toast.success(`Synced ${live.length} offer letter(s)`);
    } catch {
      toast.error("Failed to sync offer letters");
    } finally {
      setRefreshing(false);
    }
  };

  const handlePrefillFromApplication = (appId: string) => {
    setSelectedAppId(appId);
    const app = applications.find((a) => a.id === appId);
    if (!app) return;
    setCandidateName(app.fullName);
    setCandidateEmail(app.email);
    setCandidatePhone(app.contactNumber);
    setCollegeName(app.collegeName);
    setDomain(app.domain);
    setRoleTitle(`${app.domain} Intern`);
  };

  const handleCreateAndSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidateName.trim() || !candidateEmail.trim()) {
      toast.error("Candidate name and email are required.");
      return;
    }

    setSending(true);
    try {
      const { record, emailSent, emailError } = await issueAndSendOfferLetter({
        candidateName,
        candidateEmail,
        candidatePhone,
        collegeName,
        domain,
        roleTitle,
        duration,
        startDate,
        endDate,
        stipend,
        workMode,
        mentorName,
        applicationId: selectedAppId || undefined,
        customNote,
        sendEmail: true,
      });

      onOfferLettersChange([record, ...offerLetters]);
      setShowCreateModal(false);
      setPreviewRecord(record);
      recordAdminLog(
        adminEmail,
        "Issued Offer Letter",
        "Offer Letters",
        `Issued ${record.id} to ${record.candidateEmail}`
      );
      if (emailSent) {
        toast.success(`Offer Letter ${record.id} issued & emailed to ${record.candidateEmail}!`);
      } else {
        toast.info(
          `Offer Letter ${record.id} created! Click "Gmail" to send to ${record.candidateEmail} (${emailError || "auto-mailer not configured"}).`
        );
      }
    } catch {
      toast.error("Failed to issue offer letter.");
    } finally {
      setSending(false);
    }
  };

  const handleResendEmail = async (record: OfferLetterRecord) => {
    setResendingId(record.id);
    try {
      const result = await dispatchOfferLetterEmail(record);
      const nextStatus: OfferLetterRecord["emailStatus"] = result.sent ? "Sent" : "Pending Activation";
      const updated = offerLetters.map((o) =>
        o.id === record.id ? { ...o, emailStatus: nextStatus } : o
      );
      onOfferLettersChange(updated);
      saveStoredOfferLetters(updated);

      if (result.sent) {
        toast.success(`Offer Letter email sent to ${record.candidateEmail}`);
      } else {
        toast.info(
          `Auto-email server not configured (${result.reason || "missing RESEND_API_KEY"}). Opening Gmail compose for ${record.candidateEmail}.`
        );
        window.open(buildOfferLetterGmailUrl(record), "_blank", "noopener,noreferrer");
      }
    } finally {
      setResendingId(null);
    }
  };

  const handleDelete = async (record: OfferLetterRecord) => {
    if (!confirm(`Delete Offer Letter ${record.id} for ${record.candidateName}?`)) return;
    onOfferLettersChange(offerLetters.filter((o) => o.id !== record.id));
    await deleteOfferLetterFromCloud(record.id);
    toast.success(`Deleted Offer Letter ${record.id}`);
  };

  const filtered = offerLetters.filter((o) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      o.candidateName.toLowerCase().includes(q) ||
      o.candidateEmail.toLowerCase().includes(q) ||
      o.domain.toLowerCase().includes(q) ||
      o.id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-mono font-semibold text-indigo-700 mb-1.5">
            <FileCheck2 className="h-3 w-3" />
            OFFICIAL CREDENTIALS · OFFER LETTERS
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-900">
            Internship Offer Letters
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            Dispatched from <span className="font-mono font-semibold text-neutral-800">{CAREER_SENDER_EMAIL}</span> — send manually or automatically upon approving candidates in Intern Applications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Send Manual Offer Letter
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search offer letters by name, email, domain, or ID..."
          className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8.5 pr-3 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
        />
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-12 text-center">
          <FileCheck2 className="h-9 w-9 text-neutral-300 mx-auto mb-2.5" />
          <p className="text-sm font-semibold text-neutral-800">No offer letters issued yet</p>
          <p className="text-xs text-neutral-500 mt-1">
            Click "Send Manual Offer Letter" above or approve any applicant in Intern Applications to auto-send an offer letter.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rec) => (
            <div
              key={rec.id}
              className="rounded-xl border border-neutral-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-neutral-300 transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-semibold text-neutral-500">{rec.id}</span>
                  <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                    {rec.roleTitle}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      rec.emailStatus === "Sent"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-amber-50 text-amber-700 border border-amber-200"
                    }`}
                  >
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    {rec.emailStatus === "Sent" ? "Email Dispatched" : "Ready to Share"}
                  </span>
                  <span className="text-[11px] text-neutral-400">Issued {rec.issuedDate}</span>
                </div>
                <h4 className="text-sm font-bold text-neutral-900">{rec.candidateName}</h4>
                <p className="text-xs text-neutral-500">
                  {rec.candidateEmail} · {rec.duration} ({rec.startDate} – {rec.endDate})
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setPreviewRecord(rec)}
                  className="inline-flex items-center gap-1 rounded-lg bg-neutral-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Preview / PDF
                </button>
                <button
                  type="button"
                  disabled={resendingId === rec.id}
                  onClick={() => handleResendEmail(rec)}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-60 cursor-pointer"
                >
                  {resendingId === rec.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  {resendingId === rec.id ? "Sending..." : "Send Email"}
                </button>
                <a
                  href={buildOfferLetterGmailUrl(rec)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100"
                >
                  <Send className="h-3.5 w-3.5" />
                  Gmail
                </a>
                {rec.candidatePhone && rec.candidatePhone !== "—" && (
                  <a
                    href={buildOfferLetterWhatsAppUrl(rec)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    WhatsApp
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(getOfferLetterPublicUrl(rec.id));
                    toast.success("Copied Official Offer Letter link!");
                  }}
                  className="rounded-lg border border-neutral-200 p-1.5 text-neutral-500 hover:bg-neutral-50 cursor-pointer"
                  title="Copy Offer Letter Link"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(rec)}
                  className="rounded-lg border border-neutral-200 p-1.5 text-neutral-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  title="Delete Offer Letter"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODAL: MANUAL OFFER LETTER */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <form
            onSubmit={handleCreateAndSend}
            className="w-full max-w-xl rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">
                Issue &amp; Send Internship Offer Letter
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-neutral-400 hover:text-neutral-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {applications.length > 0 && (
              <div className="space-y-1 rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                <label className="text-[11px] font-semibold text-neutral-700">
                  Prefill from Intern Application (Optional)
                </label>
                <select
                  value={selectedAppId}
                  onChange={(e) => handlePrefillFromApplication(e.target.value)}
                  className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">— Enter manually or pick an applicant —</option>
                  {applications.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName} ({a.domain}) — {a.email}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-neutral-700">Candidate Name *</label>
                <input
                  required
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  placeholder="Full Name"
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-700">Candidate Email *</label>
                <input
                  type="email"
                  required
                  value={candidateEmail}
                  onChange={(e) => setCandidateEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-700">Phone / WhatsApp</label>
                <input
                  value={candidatePhone}
                  onChange={(e) => setCandidatePhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-700">College / University</label>
                <input
                  value={collegeName}
                  onChange={(e) => setCollegeName(e.target.value)}
                  placeholder="Institution name"
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-700">Domain</label>
                <select
                  value={domain}
                  onChange={(e) => {
                    setDomain(e.target.value);
                    setRoleTitle(`${e.target.value} Intern`);
                  }}
                  className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs"
                >
                  <option value="UI/UX Development">UI/UX Development</option>
                  <option value="Frontend Development">Frontend Development</option>
                  <option value="Backend Development">Backend Development</option>
                  <option value="Fullstack Development">Fullstack Development</option>
                  <option value="AI Automations">AI Automations</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-700">Role Title</label>
                <input
                  value={roleTitle}
                  onChange={(e) => setRoleTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-700">Start Date</label>
                <input
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-700">End Date</label>
                <input
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-700">Duration</label>
                <input
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-700">Work Mode</label>
                <input
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-700">Stipend / Track</label>
                <input
                  value={stipend}
                  onChange={(e) => setStipend(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-neutral-700">Mentor Name</label>
                <input
                  value={mentorName}
                  onChange={(e) => setMentorName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-neutral-700">Custom Note (Optional)</label>
              <textarea
                rows={2}
                value={customNote}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="Any special onboarding note for the candidate..."
                className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg border border-neutral-200 px-4 py-2 text-xs font-medium text-neutral-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 cursor-pointer"
              >
                {sending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    Generate &amp; Send Offer Letter
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PREVIEW & PRINT OFFER LETTER */}
      {previewRecord && (
        <div className="fixed inset-0 z-50 bg-neutral-950/60 backdrop-blur-xs overflow-y-auto p-4 sm:p-8 print:bg-white print:p-0">
          <div className="no-print mx-auto max-w-3xl mb-4 flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-white px-3 py-1 text-xs font-mono font-semibold text-neutral-800 shadow-xs">
              Offer Letter Preview · {previewRecord.id}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setPreviewRecord(null)}
                className="rounded-lg bg-white p-2 text-neutral-700 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <OfferLetterDocument record={previewRecord} />
        </div>
      )}
    </div>
  );
}
