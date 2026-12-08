import React, { useMemo, useState } from "react";
import {
  UserCheck,
  Search,
  RefreshCw,
  Download,
  CheckCircle2,
  Mail,
  Phone,
  GraduationCap,
  Calendar,
  FileText,
  Award,
  Briefcase,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { FernlyRiseTitle } from "@/components/admin/corbel-theme";
import {
  fetchOfferLettersFromCloud,
  undoOfferLetterAcceptance,
  type OfferLetterRecord,
} from "@/lib/offer-letters";
import { openOrDownloadResume } from "@/lib/intern-applications";
import { formatLocalDateTime, getLocalIsoDate } from "@/lib/date-time";
import { recordAdminLog } from "@/lib/admin-logs";

interface AdminApprovedInternsViewProps {
  offerLetters: OfferLetterRecord[];
  onOfferLettersChange: (next: OfferLetterRecord[]) => void;
  adminEmail?: string;
}

export function AdminApprovedInternsView({
  offerLetters,
  onOfferLettersChange,
  adminEmail = "admin@crearemind.in",
}: AdminApprovedInternsViewProps) {
  const [search, setSearch] = useState("");
  const [domainFilter, setDomainFilter] = useState("ALL");
  const [refreshing, setRefreshing] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);

  const handleUndoAccept = async (offer: OfferLetterRecord) => {
    if (undoingId === offer.id) return;
    setUndoingId(offer.id);
    try {
      const updated = await undoOfferLetterAcceptance(offer.id);
      if (updated) {
        onOfferLettersChange([
          updated,
          ...offerLetters.filter((o) => o.id !== updated.id),
        ]);
        recordAdminLog(
          adminEmail,
          "Undid Offer Acceptance",
          "Approved Interns",
          `Reverted offer acceptance for ${offer.candidateName} (${offer.id})`
        );
        toast.success(`Undid offer acceptance for ${offer.candidateName}`);
      }
    } catch {
      toast.error("Failed to undo offer acceptance");
    } finally {
      setUndoingId(null);
    }
  };

  const acceptedInterns = useMemo(
    () =>
      offerLetters
        .filter(
          (o) =>
            o &&
            !o.isDeleted &&
            o.status !== "revoked" &&
            Boolean(o.acceptedByIntern)
        )
        .sort((a, b) => (b.acceptedAt || b.timestamp || 0) - (a.acceptedAt || a.timestamp || 0)),
    [offerLetters]
  );

  const domains = useMemo(
    () => Array.from(new Set(acceptedInterns.map((o) => o.domain).filter(Boolean))).sort(),
    [acceptedInterns]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return acceptedInterns.filter((o) => {
      if (domainFilter !== "ALL" && o.domain !== domainFilter) return false;
      if (!q) return true;
      const college = o.acceptedInternSnapshot?.college || o.collegeName || "";
      return (
        o.candidateName.toLowerCase().includes(q) ||
        o.candidateEmail.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        (o.internId || "").toLowerCase().includes(q) ||
        o.domain.toLowerCase().includes(q) ||
        college.toLowerCase().includes(q)
      );
    });
  }, [acceptedInterns, domainFilter, search]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const live = await fetchOfferLettersFromCloud();
      onOfferLettersChange(live);
      const count = live.filter((o) => !o.isDeleted && o.acceptedByIntern).length;
      toast.success(`Synced ${count} approved intern acceptance record(s)`);
    } catch {
      toast.error("Failed to sync approved interns");
    } finally {
      setRefreshing(false);
    }
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const headers = [
      "Offer ID",
      "Intern ID",
      "Name",
      "Email",
      "Phone",
      "College",
      "Domain",
      "Role",
      "Duration",
      "Start Date",
      "End Date",
      "Stipend",
      "Work Mode",
      "Mentor",
      "Accepted At",
    ];
    const rows = filtered.map((o) =>
      [
        o.id,
        o.internId || "",
        o.candidateName,
        o.candidateEmail,
        o.acceptedInternSnapshot?.phone || o.candidatePhone,
        o.acceptedInternSnapshot?.college || o.collegeName,
        o.domain,
        o.roleTitle,
        o.duration,
        o.startDate,
        o.endDate,
        o.stipend,
        o.workMode,
        o.mentorName,
        o.acceptedAt ? formatLocalDateTime(o.acceptedAt) : "",
      ]
        .map((v) => `"${String(v || "").replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csv);
    link.download = `creare-mind-approved-interns-${getLocalIsoDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Exported Approved Interns to CSV");
  };

  const resumeCount = acceptedInterns.filter((o) => Boolean(o.acceptedInternSnapshot?.resumeUrl)).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 mb-1.5">
            <UserCheck className="h-3 w-3" />
            OFFER ACCEPTED · ONBOARDED INTERNS
          </div>
          <div className="mt-1">
            <FernlyRiseTitle text="Approved Interns" />
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            Interns who reviewed their official Offer Letter terms and clicked Accept Offer Letter.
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
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-700">
            Accepted Offer Letters
          </p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{acceptedInterns.length}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
            Active Domains
          </p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">{domains.length}</p>
        </div>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-indigo-700">
            Resumes Attached
          </p>
          <p className="text-2xl font-bold text-indigo-700 mt-1">{resumeCount}</p>
        </div>
      </div>

      {/* Search & Domain Filter */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by intern name, email, offer ID, domain, or college..."
            className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8.5 pr-3 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
          />
        </div>
        <select
          aria-label="Filter approved interns by domain"
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value)}
          className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700"
        >
          <option value="ALL">All Domains ({acceptedInterns.length})</option>
          {domains.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {/* List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-12 text-center">
          <UserCheck className="h-9 w-9 text-neutral-300 mx-auto mb-2.5" />
          <p className="text-sm font-semibold text-neutral-800">No accepted offer letters yet</p>
          <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto">
            When an intern opens their Profile or Offer Letter tab and clicks{" "}
            <span className="font-semibold text-neutral-700">Accept Offer Letter</span>, their complete onboarding record will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((offer) => {
            const snap = offer.acceptedInternSnapshot;
            const phone = snap?.phone || offer.candidatePhone;
            const college = snap?.college || offer.collegeName;
            const initials = (offer.candidateName || "IN")
              .split(" ")
              .filter(Boolean)
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();

            return (
              <div
                key={offer.id}
                className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-neutral-300 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  {snap?.avatarUrl ? (
                    <img
                      src={snap.avatarUrl}
                      alt={offer.candidateName}
                      className="h-12 w-12 rounded-xl object-cover border border-neutral-200 shrink-0"
                    />
                  ) : (
                    <div className="grid h-12 w-12 place-items-center rounded-xl bg-neutral-900 text-white text-sm font-bold font-mono shrink-0">
                      {initials}
                    </div>
                  )}

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-neutral-900">{offer.candidateName}</h4>
                      {offer.internId && (
                        <span className="font-mono text-[10px] rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-600">
                          #{offer.internId}
                        </span>
                      )}
                      <span className="font-mono text-[10px] rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-indigo-700">
                        {offer.id}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        Offer Accepted
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3 w-3 text-neutral-400" />
                        {offer.candidateEmail}
                      </span>
                      {phone && phone !== "—" && (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3 text-neutral-400" />
                          {phone}
                        </span>
                      )}
                      {college && college !== "—" && (
                        <span className="inline-flex items-center gap-1">
                          <GraduationCap className="h-3 w-3 text-neutral-400" />
                          {college}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-500">
                      <span className="inline-flex items-center gap-1 font-medium text-neutral-700">
                        <Briefcase className="h-3 w-3 text-neutral-400" />
                        {offer.roleTitle} · {offer.domain}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-neutral-400" />
                        {offer.startDate} – {offer.endDate} ({offer.duration})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Award className="h-3 w-3 text-neutral-400" />
                        {offer.workMode} · {offer.stipend}
                      </span>
                    </div>

                    {(snap?.githubUrl || snap?.linkedinUrl || snap?.portfolioUrl || snap?.resumeUrl) && (
                      <div className="flex flex-wrap items-center gap-2.5 pt-0.5 text-[11px]">
                        {snap.githubUrl && (
                          <a href={snap.githubUrl} target="_blank" rel="noreferrer" className="text-neutral-700 underline hover:text-neutral-900">
                            GitHub
                          </a>
                        )}
                        {snap.linkedinUrl && (
                          <a href={snap.linkedinUrl} target="_blank" rel="noreferrer" className="text-blue-700 underline hover:text-blue-900">
                            LinkedIn
                          </a>
                        )}
                        {snap.portfolioUrl && (
                          <a href={snap.portfolioUrl} target="_blank" rel="noreferrer" className="text-emerald-700 underline hover:text-emerald-900">
                            Portfolio
                          </a>
                        )}
                        {snap.resumeUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              openOrDownloadResume(
                                snap.resumeUrl!,
                                snap.resumeFilename || `${offer.candidateName}-Resume.pdf`
                              ).catch((err) => {
                                toast.error(err instanceof Error ? err.message : "Could not open resume.");
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded bg-neutral-100 hover:bg-neutral-200 px-2 py-0.5 text-[10.5px] font-semibold text-neutral-800 cursor-pointer"
                          >
                            <FileText className="h-3 w-3" />
                            View Resume
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col items-start lg:items-end gap-2 shrink-0">
                  <div className="text-left lg:text-right">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 block">
                      Accepted At
                    </span>
                    <span className="text-xs font-semibold text-neutral-800">
                      {offer.acceptedAt ? formatLocalDateTime(offer.acceptedAt) : "—"}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={undoingId === offer.id}
                    onClick={() => handleUndoAccept(offer)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-rose-700 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {undoingId === offer.id ? "Undoing..." : "Undo Accept"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
