import React, { useMemo, useRef, useState } from "react";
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
  Download,
  Image as ImageIcon,
  FileEdit,
  Ban,
} from "lucide-react";
import { toast } from "sonner";
import { FernlyRiseTitle } from "@/components/admin/corbel-theme";
import { format8DigitUserId, resolveSingleInternId } from "@/lib/user-id";
import {
  fetchOfferLettersFromCloud,
  issueAndSendOfferLetter,
  reviseOfferLetter,
  updateOfferLetterStatus,
  updateOfferLetterEmailStatus,
  dispatchOfferLetterEmail,
  syncOfferLetterEmailStatusesFromResend,
  deleteOfferLetterFromCloud,
  getOfferLetterPublicUrl,
  buildOfferLetterGmailUrl,
  buildOfferLetterWhatsAppUrl,
  saveStoredOfferLetters,
  CAREER_SENDER_EMAIL,
  type OfferLetterLifecycleStatus,
  type OfferLetterRecord,
} from "@/lib/offer-letters";
import {
  INTERNSHIP_DOMAINS,
  type InternshipApplication,
} from "@/lib/intern-applications";
import { OfferLetterPreview } from "@/components/admin/OfferLetterPreview";
import {
  DURATION_PRESETS,
  formatOfferPeriodDate,
  getTodayKolkataIsoDate,
  suggestEndDateIso,
  toDateInputValue,
} from "@/lib/offer-letter.utils";
import { exportOfferLetterPdf, exportOfferLetterPng } from "@/lib/offer-letter.export";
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
  const [domainFilter, setDomainFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "issued" | "draft" | "revoked">("ALL");
  const [mailFilter, setMailFilter] = useState<"ALL" | "sent" | "not_sent">("ALL");
  const [onlyMultiEmail, setOnlyMultiEmail] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingResend, setSyncingResend] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [revisingRecord, setRevisingRecord] = useState<OfferLetterRecord | null>(null);
  const [previewRecord, setPreviewRecord] = useState<OfferLetterRecord | null>(null);
  const [sending, setSending] = useState(false);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"pdf" | "png" | null>(null);
  const previewDocRef = useRef<HTMLDivElement>(null);

  // Generator Form State
  const todayIso = getTodayKolkataIsoDate();
  const defaultStartIso = "2026-12-10";
  const [internId, setInternId] = useState("");
  const [candidateName, setCandidateName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [candidatePhone, setCandidatePhone] = useState("");
  const [collegeName, setCollegeName] = useState("");
  const [domain, setDomain] = useState("Generative AI");
  const [roleTitle, setRoleTitle] = useState("Generative AI Intern");
  const [durationPreset, setDurationPreset] = useState<string>("1 Month");
  const [customDuration, setCustomDuration] = useState("");
  const [startDateIso, setStartDateIso] = useState(defaultStartIso);
  const [endDateIso, setEndDateIso] = useState(() => suggestEndDateIso(defaultStartIso, "1 Month"));
  const [issuedDateIso, setIssuedDateIso] = useState(todayIso);
  const [stipend, setStipend] = useState("(Performance based)");
  const [workMode, setWorkMode] = useState("Virtual");
  const [mentorName, setMentorName] = useState("Gowthaman PR");
  const [customNote, setCustomNote] = useState("");
  const [selectedAppId, setSelectedAppId] = useState("");
  const [appSearch, setAppSearch] = useState("");

  const activeDuration =
    durationPreset === "Custom Duration" ? customDuration.trim() || "1 Month" : durationPreset;

  const livePreviewDraft: OfferLetterRecord = useMemo(
    () => ({
      id: revisingRecord ? `${revisingRecord.id} (Rev)` : "CM-OFR-PREVIEW",
      internId: internId.trim() || undefined,
      candidateName: candidateName.trim() || "Candidate Name",
      candidateEmail: candidateEmail.trim() || "candidate@example.com",
      candidatePhone: candidatePhone.trim() || "—",
      collegeName: collegeName.trim() || "—",
      domain,
      roleTitle: roleTitle.trim() || `${domain} Intern`,
      duration: activeDuration,
      startDate: formatOfferPeriodDate(startDateIso),
      endDate: formatOfferPeriodDate(endDateIso),
      stipend: stipend.trim() || "(Performance based)",
      workMode: workMode.trim() || "Virtual",
      mentorName: mentorName.trim() || "Gowthaman PR",
      issuedDate: issuedDateIso || todayIso,
      applicationId: selectedAppId || undefined,
      emailStatus: "Draft",
      status: "draft",
      customNote: customNote.trim() || undefined,
      timestamp: Date.now(),
    }),
    [
      revisingRecord,
      internId,
      candidateName,
      candidateEmail,
      candidatePhone,
      collegeName,
      domain,
      roleTitle,
      activeDuration,
      startDateIso,
      endDateIso,
      stipend,
      workMode,
      mentorName,
      issuedDateIso,
      todayIso,
      selectedAppId,
      customNote,
    ]
  );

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

  const handleSyncResend = async () => {
    setSyncingResend(true);
    try {
      const res = await syncOfferLetterEmailStatusesFromResend();
      if (!res.ok) {
        toast.error(res.reason || "Failed to sync email statuses from Resend");
        return;
      }
      const live = await fetchOfferLettersFromCloud();
      onOfferLettersChange(live);
      toast.success(
        `Resend sync complete: ${res.updated ?? 0} updated to Mail Sent (${res.alreadySent ?? 0} already sent, ${res.unmatched ?? 0} not sent/bounced).`
      );
    } catch {
      toast.error("Failed to sync email statuses from Resend");
    } finally {
      setSyncingResend(false);
    }
  };

  const handlePrefillFromApplication = (appId: string) => {
    setSelectedAppId(appId);
    const app = applications.find((a) => a.id === appId);
    if (!app) return;
    setInternId(app.status === "Approved as Intern" ? format8DigitUserId(app.email) : "");
    setCandidateName(app.fullName);
    setCandidateEmail(app.email);
    setCandidatePhone(app.contactNumber);
    setCollegeName(app.collegeName);
    setDomain(app.domain);
    setRoleTitle(`${app.domain} Intern`);
  };

  const handleDurationChange = (nextPreset: string) => {
    setDurationPreset(nextPreset);
    if (nextPreset !== "Custom Duration") {
      const suggested = suggestEndDateIso(startDateIso, nextPreset);
      if (suggested) setEndDateIso(suggested);
    }
  };

  const handleStartDateChange = (nextStart: string) => {
    setStartDateIso(nextStart);
    const suggested = suggestEndDateIso(nextStart, activeDuration);
    if (suggested) setEndDateIso(suggested);
  };

  const openGeneratorForNew = () => {
    setRevisingRecord(null);
    setShowCreateModal(true);
  };

  const openGeneratorForRevision = (rec: OfferLetterRecord) => {
    setRevisingRecord(rec);
    setInternId(resolveSingleInternId(rec.candidateEmail, rec.internId));
    setSelectedAppId(rec.applicationId || "");
    setCandidateName(rec.candidateName);
    setCandidateEmail(rec.candidateEmail);
    setCandidatePhone(rec.candidatePhone === "—" ? "" : rec.candidatePhone);
    setCollegeName(rec.collegeName === "—" ? "" : rec.collegeName);
    setDomain(rec.domain);
    setRoleTitle(rec.roleTitle);
    const isPreset = DURATION_PRESETS.includes(rec.duration as (typeof DURATION_PRESETS)[number]);
    setDurationPreset(isPreset ? rec.duration : "Custom Duration");
    if (!isPreset) setCustomDuration(rec.duration);
    setStartDateIso(toDateInputValue(rec.startDate));
    setEndDateIso(toDateInputValue(rec.endDate));
    setIssuedDateIso(getTodayKolkataIsoDate());
    setWorkMode(rec.workMode || "Virtual");
    setStipend(rec.stipend || "(Performance based)");
    setMentorName(rec.mentorName || "Gowthaman PR");
    setCustomNote(rec.customNote || "");
    setShowCreateModal(true);
  };

  const handleGenerate = async (lifecycleStatus: OfferLetterLifecycleStatus, sendEmail: boolean) => {
    if (!candidateName.trim() || !candidateEmail.trim()) {
      toast.error("Candidate name and email are required.");
      return;
    }

    setSending(true);
    try {
      const payload = {
        internId: resolveSingleInternId(candidateEmail, internId),
        candidateName,
        candidateEmail,
        candidatePhone,
        collegeName,
        domain,
        roleTitle,
        duration: activeDuration,
        startDate: startDateIso,
        endDate: endDateIso,
        issuedDate: issuedDateIso,
        stipend,
        workMode,
        mentorName,
        applicationId: selectedAppId || undefined,
        customNote,
        status: lifecycleStatus,
        createdBy: adminEmail,
        sendEmail: lifecycleStatus === "issued" && sendEmail,
      };

      const { record, emailSent, emailError } = revisingRecord
        ? await reviseOfferLetter(revisingRecord, payload, adminEmail)
        : await issueAndSendOfferLetter(payload);

      onOfferLettersChange([record, ...offerLetters.filter((o) => o.id !== record.id)]);
      setShowCreateModal(false);
      setRevisingRecord(null);
      setPreviewRecord(record);
      recordAdminLog(
        adminEmail,
        revisingRecord ? "Revised Offer Letter" : "Issued Offer Letter",
        "Offer Letters",
        `${lifecycleStatus === "draft" ? "Saved draft" : "Issued"} ${record.id} (v${record.version || 1}) for ${record.candidateEmail}`
      );

      if (lifecycleStatus === "draft") {
        toast.success(`Draft ${record.id} saved!`);
      } else if (emailSent) {
        toast.success(`Offer Letter ${record.id} issued & emailed to ${record.candidateEmail}!`);
      } else {
        toast.info(
          `Offer Letter ${record.id} issued! (${emailError || "Click Email / Gmail to send"})`
        );
      }
    } catch {
      toast.error("Failed to generate offer letter.");
    } finally {
      setSending(false);
    }
  };

  const handleResendEmail = async (record: OfferLetterRecord) => {
    setResendingId(record.id);
    try {
      const result = await dispatchOfferLetterEmail(record);
      const nextStatus: OfferLetterRecord["emailStatus"] = result.sent ? "Sent" : "Pending Activation";
      const persisted = await updateOfferLetterEmailStatus(record.id, nextStatus);
      const updated = offerLetters.map((o) =>
        o.id === record.id ? persisted || { ...o, emailStatus: nextStatus } : o
      );
      onOfferLettersChange(updated);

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

  const handleLifecycleChange = async (
    record: OfferLetterRecord,
    nextStatus: OfferLetterLifecycleStatus
  ) => {
    const updated = await updateOfferLetterStatus(record.id, nextStatus);
    if (!updated) return;
    onOfferLettersChange(offerLetters.map((o) => (o.id === record.id ? updated : o)));
    toast.success(`Offer Letter ${record.id} marked as ${nextStatus}`);
  };

  const handleDelete = async (record: OfferLetterRecord) => {
    if (!confirm(`Delete Offer Letter ${record.id} for ${record.candidateName}?`)) return;
    onOfferLettersChange(offerLetters.filter((o) => o.id !== record.id));
    await deleteOfferLetterFromCloud(record.id);
    toast.success(`Deleted Offer Letter ${record.id}`);
  };

  const handleExportPdf = async (rec: OfferLetterRecord) => {
    if (!previewDocRef.current) return;
    setExporting("pdf");
    try {
      await exportOfferLetterPdf(previewDocRef.current, rec.candidateName);
      toast.success("Downloaded A4 PDF!");
    } catch {
      toast.error("Failed to export PDF.");
    } finally {
      setExporting(null);
    }
  };

  const handleExportPng = async (rec: OfferLetterRecord) => {
    if (!previewDocRef.current) return;
    setExporting("png");
    try {
      await exportOfferLetterPng(previewDocRef.current, rec.candidateName);
      toast.success("Downloaded high-res PNG (2480×3508)!");
    } catch {
      toast.error("Failed to export PNG.");
    } finally {
      setExporting(null);
    }
  };

  const filteredApplications = applications.filter((a) => {
    if (!appSearch.trim()) return true;
    const q = appSearch.toLowerCase();
    return (
      a.fullName.toLowerCase().includes(q) ||
      a.email.toLowerCase().includes(q) ||
      a.domain.toLowerCase().includes(q) ||
      a.id.toLowerCase().includes(q)
    );
  });

  const emailOfferCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of offerLetters) {
      const em = (o.candidateEmail || "").trim().toLowerCase();
      if (!em) continue;
      map.set(em, (map.get(em) || 0) + 1);
    }
    return map;
  }, [offerLetters]);

  const multiEmailUsersCount = useMemo(() => {
    let count = 0;
    for (const n of emailOfferCounts.values()) {
      if (n > 1) count++;
    }
    return count;
  }, [emailOfferCounts]);

  const domainCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of offerLetters) {
      if (!o.domain) continue;
      map.set(o.domain, (map.get(o.domain) || 0) + 1);
    }
    return map;
  }, [offerLetters]);

  const uniqueDomains = useMemo(
    () => Array.from(new Set(offerLetters.map((o) => o.domain).filter(Boolean))).sort(),
    [offerLetters]
  );

  const filtered = useMemo(() => {
    const list = offerLetters.filter((o) => {
      const em = (o.candidateEmail || "").trim().toLowerCase();
      if (onlyMultiEmail && (emailOfferCounts.get(em) || 0) <= 1) {
        return false;
      }
      if (domainFilter !== "ALL" && o.domain !== domainFilter) {
        return false;
      }
      const lifecycle = o.status || "issued";
      if (statusFilter !== "ALL" && lifecycle !== statusFilter) {
        return false;
      }
      const isMailSent = o.emailStatus === "Sent";
      if (mailFilter === "sent" && !isMailSent) return false;
      if (mailFilter === "not_sent" && isMailSent) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        o.candidateName.toLowerCase().includes(q) ||
        o.candidateEmail.toLowerCase().includes(q) ||
        o.domain.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q)
      );
    });
    if (onlyMultiEmail) {
      return [...list].sort((a, b) =>
        (a.candidateEmail || "").toLowerCase().localeCompare((b.candidateEmail || "").toLowerCase())
      );
    }
    return list;
  }, [offerLetters, onlyMultiEmail, emailOfferCounts, domainFilter, statusFilter, mailFilter, search]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fy-soft)] border border-[var(--fy-400)]/35 px-2.5 py-0.5 text-[10px] font-semibold text-[var(--fy-text)] mb-1.5">
            <FileCheck2 className="h-3 w-3" />
            OFFICIAL CREDENTIALS · OFFER LETTERS
          </div>
          <div className="mt-1">
            <FernlyRiseTitle text="Internship Offer Letters" />
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            Dispatched from <span className="font-mono font-semibold text-neutral-800">{CAREER_SENDER_EMAIL}</span> — generate, preview A4 PDF/PNG, publish to intern workspace, or revise.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncResend}
            disabled={syncingResend}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-60 cursor-pointer"
          >
            {syncingResend ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Mail className="h-3.5 w-3.5" />
            )}
            Sync Resend Status
          </button>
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
            onClick={openGeneratorForNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Generate Offer Letter
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search offer letters by name, email, domain, or ID..."
            className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8.5 pr-3 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
          />
        </div>
        <select
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value)}
          className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700"
        >
          <option value="ALL">All Domains ({offerLetters.length})</option>
          {uniqueDomains.map((d) => (
            <option key={d} value={d}>
              {d} ({domainCounts.get(d) || 0})
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700"
        >
          <option value="ALL">All Statuses</option>
          <option value="issued">Issued</option>
          <option value="draft">Draft</option>
          <option value="revoked">Revoked</option>
        </select>

        <select
          aria-label="Filter by mail status"
          value={mailFilter}
          onChange={(e) => setMailFilter(e.target.value as "ALL" | "sent" | "not_sent")}
          className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700"
        >
          <option value="ALL">All Mail Status</option>
          <option value="sent">Mail Sent</option>
          <option value="not_sent">Mail Not Sent</option>
        </select>
        <button
          type="button"
          onClick={() => setOnlyMultiEmail((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
            onlyMultiEmail
              ? "border-blue-600 bg-blue-600 text-white"
              : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
          }`}
        >
          <span>Multiple Internships (Same Email)</span>
          <span
            className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
              onlyMultiEmail ? "bg-white/20 text-white" : "bg-neutral-100 text-neutral-600"
            }`}
          >
            {multiEmailUsersCount}
          </span>
        </button>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-12 text-center">
          <FileCheck2 className="h-9 w-9 text-neutral-300 mx-auto mb-2.5" />
          <p className="text-sm font-semibold text-neutral-800">No offer letters issued yet</p>
          <p className="text-xs text-neutral-500 mt-1">
            Click "Generate Offer Letter" above or approve any applicant in Intern Applications to auto-send an offer letter.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((rec) => {
            const lifecycle = rec.status || "issued";
            return (
              <div
                key={rec.id}
                className="rounded-xl border border-neutral-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-neutral-300 transition-colors"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[10px] font-semibold text-neutral-500">{rec.id}</span>
                    {rec.version && rec.version > 1 && (
                      <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-mono font-semibold text-indigo-700">
                        v{rec.version}
                      </span>
                    )}
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                      {rec.roleTitle}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        lifecycle === "issued"
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : lifecycle === "draft"
                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                          : "bg-red-50 text-red-700 border border-red-200"
                      }`}
                    >
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      {lifecycle}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        rec.emailStatus === "Sent"
                          ? "bg-sky-50 text-sky-700 border border-sky-200"
                          : "bg-amber-50 text-amber-700 border border-amber-200"
                      }`}
                    >
                      <Mail className="h-2.5 w-2.5" />
                      {rec.emailStatus === "Sent" ? "Mail Sent" : "Mail Not Sent"}
                    </span>
                    <span className="text-[11px] text-neutral-400">Issued {rec.issuedDate}</span>
                  </div>
                  <h4 className="text-sm font-bold text-neutral-900">{rec.candidateName}</h4>
                  <p className="text-xs text-neutral-500">
                    {rec.candidateEmail} · {rec.duration} ({rec.startDate} – {rec.endDate}) · {rec.workMode}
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
                  {lifecycle === "draft" && (
                    <button
                      type="button"
                      onClick={() => handleLifecycleChange(rec, "issued")}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 cursor-pointer"
                    >
                      Publish
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openGeneratorForRevision(rec)}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                    title="Create Revised Version"
                  >
                    <FileEdit className="h-3.5 w-3.5" />
                    Revise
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
                  {lifecycle === "issued" && (
                    <button
                      type="button"
                      onClick={() => handleLifecycleChange(rec, "revoked")}
                      className="rounded-lg border border-neutral-200 p-1.5 text-neutral-400 hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700 cursor-pointer"
                      title="Revoke Offer Letter"
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </button>
                  )}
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
            );
          })}
        </div>
      )}

      {/* MODAL: OFFER LETTER GENERATOR WITH LIVE A4 PREVIEW */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-xs overflow-y-auto p-3 sm:p-6">
          <div className="mx-auto max-w-6xl rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold text-neutral-900">
                  {revisingRecord
                    ? `Revise Offer Letter (${revisingRecord.id} → v${(revisingRecord.version || 1) + 1})`
                    : "Dynamic Offer Letter Generator"}
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Live A4 preview updates as you edit. Issue &amp; publish to intern dashboard or save as draft.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowCreateModal(false);
                  setRevisingRecord(null);
                }}
                className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left: Form */}
              <div className="lg:col-span-5 p-5 space-y-4 border-b lg:border-b-0 lg:border-r border-neutral-200 max-h-[82vh] overflow-y-auto">
                {applications.length > 0 && (
                  <div className="space-y-2 rounded-xl bg-neutral-50 border border-neutral-200 p-3">
                    <label className="text-[11px] font-semibold text-neutral-700 block">
                      Search &amp; Select Intern / Applicant
                    </label>
                    <input
                      type="text"
                      value={appSearch}
                      onChange={(e) => setAppSearch(e.target.value)}
                      placeholder="Filter applicants by name, email, domain..."
                      className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <select
                      value={selectedAppId}
                      onChange={(e) => handlePrefillFromApplication(e.target.value)}
                      className="w-full rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs"
                    >
                      <option value="">— Enter manually or pick an applicant —</option>
                      {filteredApplications.map((a) => (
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
                    <label className="text-xs font-semibold text-neutral-700">Intern ID (8-Digit)</label>
                    <input
                      value={internId}
                      onChange={(e) => setInternId(e.target.value)}
                      placeholder="Auto-generated from email"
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
                    <label className="text-xs font-semibold text-neutral-700">Domain</label>
                    <select
                      value={domain}
                      onChange={(e) => {
                        setDomain(e.target.value);
                        setRoleTitle(`${e.target.value} Intern`);
                      }}
                      className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs"
                    >
                      {INTERNSHIP_DOMAINS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700">Position *</label>
                    <input
                      value={roleTitle}
                      onChange={(e) => setRoleTitle(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700">Duration</label>
                    <select
                      value={durationPreset}
                      onChange={(e) => handleDurationChange(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs"
                    >
                      {DURATION_PRESETS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  {durationPreset === "Custom Duration" ? (
                    <div>
                      <label className="text-xs font-semibold text-neutral-700">Custom Duration</label>
                      <input
                        value={customDuration}
                        onChange={(e) => setCustomDuration(e.target.value)}
                        placeholder="e.g. 6 Weeks"
                        className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="text-xs font-semibold text-neutral-700">Location</label>
                      <select
                        value={workMode}
                        onChange={(e) => setWorkMode(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs"
                      >
                        <option value="Virtual">Virtual</option>
                        <option value="Remote">Remote</option>
                        <option value="Hybrid">Hybrid</option>
                        <option value="On-site">On-site</option>
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="text-xs font-semibold text-neutral-700">Start Date</label>
                    <input
                      type="date"
                      value={startDateIso}
                      onChange={(e) => handleStartDateChange(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700">End Date</label>
                    <input
                      type="date"
                      value={endDateIso}
                      onChange={(e) => setEndDateIso(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700">Issue Date (IST)</label>
                    <input
                      type="date"
                      value={issuedDateIso}
                      onChange={(e) => setIssuedDateIso(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-neutral-700">Stipend</label>
                    <input
                      value={stipend}
                      onChange={(e) => setStipend(e.target.value)}
                      placeholder="(Performance based)"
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
                    placeholder="Any special note..."
                    className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>

                <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-neutral-100">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleGenerate("draft", false)}
                    className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => handleGenerate("issued", true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 cursor-pointer"
                  >
                    {sending ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Generating...
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        {revisingRecord ? "Publish Revision & Email" : "Generate & Publish Offer"}
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Right: Live A4 Preview */}
              <div className="lg:col-span-7 bg-[#FAF8F5] p-4 sm:p-6 max-h-[82vh] overflow-y-auto">
                <p className="text-[10px] font-mono uppercase tracking-wider text-neutral-500 mb-3">
                  Live A4 Preview (864 × 1226)
                </p>
                <OfferLetterPreview record={livePreviewDraft} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: PREVIEW, EXPORT PDF/PNG & PRINT */}
      {previewRecord && (
        <div className="fixed inset-0 z-50 bg-neutral-950/60 backdrop-blur-xs overflow-y-auto p-4 sm:p-8 print:bg-white print:p-0">
          <div className="no-print mx-auto max-w-[864px] mb-4 flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-white px-3 py-1 text-xs font-mono font-semibold text-neutral-800 shadow-xs">
              Offer Letter · {previewRecord.id}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => handleExportPng(previewRecord)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 disabled:opacity-60 cursor-pointer"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                {exporting === "png" ? "Exporting PNG..." : "Download PNG"}
              </button>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => handleExportPdf(previewRecord)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {exporting === "pdf" ? "Exporting PDF..." : "Download PDF"}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print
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

          <OfferLetterPreview record={previewRecord} documentRef={previewDocRef} />
        </div>
      )}
    </div>
  );
}
