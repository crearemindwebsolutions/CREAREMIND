import React, { useEffect, useMemo, useState } from "react";
import {
  FileSpreadsheet,
  Search,
  RefreshCw,
  CheckCircle2,
  UserPlus,
  Trash2,
  Eye,
  X,
  GraduationCap,
  Phone,
  Mail,
  Globe,
  Download,
  Star,
  Lock,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import { FernlyRiseTitle } from "@/components/admin/corbel-theme";
import {
  fetchApplicationsFromCloud,
  updateApplicationInCloud,
  deleteApplicationFromCloud,
  openOrDownloadResume,
  type InternshipApplication,
  type ApplicationStatus,
} from "@/lib/intern-applications";
import { saveUserToCloud, type ManagedUser } from "@/lib/admin-users";
import { format8DigitUserId } from "@/lib/user-id";
import { formatLocalDateTime, getLocalIsoDate } from "@/lib/date-time";
import { isAdminEmail } from "@/lib/admin";
import { recordAdminLog } from "@/lib/admin-logs";
import {
  issueAndSendOfferLetter,
  dispatchOfferLetterEmail,
  getStoredOfferLetters,
  saveStoredOfferLetters,
  type OfferLetterRecord,
} from "@/lib/offer-letters";
import {
  getStoredMultiDomainHold,
  fetchMultiDomainHoldFromCloud,
  saveMultiDomainHoldToCloud,
  MULTI_DOMAIN_HOLD_EVENT,
} from "@/lib/intern-domains";

interface AdminInternApplicationsViewProps {
  applications: InternshipApplication[];
  onApplicationsChange: (next: InternshipApplication[]) => void;
  onAppointInternUser: (user: ManagedUser) => void;
  onOfferLetterIssued?: (record: OfferLetterRecord) => void;
  adminEmail: string;
}

function buildFilterOptions(
  applications: InternshipApplication[],
  getValue: (app: InternshipApplication) => string | undefined
): Array<{ value: string; count: number }> {
  const counts = new Map<string, number>();
  for (const app of applications) {
    const raw = (getValue(app) || "").trim();
    if (!raw) continue;
    counts.set(raw, (counts.get(raw) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([value, count]) => ({ value, count }));
}

export function AdminInternApplicationsView({
  applications,
  onApplicationsChange,
  onAppointInternUser,
  onOfferLetterIssued,
  adminEmail,
}: AdminInternApplicationsViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | ApplicationStatus>("ALL");
  const [domainFilter, setDomainFilter] = useState("ALL");
  const [collegeFilter, setCollegeFilter] = useState("ALL");
  const [referralFilter, setReferralFilter] = useState("ALL");
  const [genderFilter, setGenderFilter] = useState("ALL");
  const [countryFilter, setCountryFilter] = useState("ALL");
  const [onlyMultiEmail, setOnlyMultiEmail] = useState(false);
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [selectedApp, setSelectedApp] = useState<InternshipApplication | null>(null);
  const [multiDomainHold, setMultiDomainHold] = useState<boolean>(() => getStoredMultiDomainHold());
  const [togglingHold, setTogglingHold] = useState(false);

  useEffect(() => {
    let active = true;
    fetchMultiDomainHoldFromCloud()
      .then((held) => {
        if (active) setMultiDomainHold(held);
      })
      .catch(() => {});
    const onHoldEvent = (e: Event) => {
      if (e instanceof CustomEvent && typeof e.detail === "boolean") {
        setMultiDomainHold(e.detail);
      }
    };
    window.addEventListener(MULTI_DOMAIN_HOLD_EVENT, onHoldEvent);
    return () => {
      active = false;
      window.removeEventListener(MULTI_DOMAIN_HOLD_EVENT, onHoldEvent);
    };
  }, []);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const [live, liveHold] = await Promise.all([
        fetchApplicationsFromCloud(),
        fetchMultiDomainHoldFromCloud(),
      ]);
      onApplicationsChange(live);
      setMultiDomainHold(liveHold);
      toast.success(`Synced ${live.length} internship application(s)`);
    } catch {
      toast.error("Failed to sync applications");
    } finally {
      setRefreshing(false);
    }
  };

  const handleToggleMultiDomainHold = async () => {
    const nextHeld = !multiDomainHold;
    setMultiDomainHold(nextHeld);
    setTogglingHold(true);
    const ok = await saveMultiDomainHoldToCloud(nextHeld);
    setTogglingHold(false);
    recordAdminLog(
      adminEmail,
      nextHeld ? "Held Multi-Domain Accounts" : "Released Multi-Domain Hold",
      "Users",
      nextHeld
        ? "Placed all interns with 2+ domain/role applications on dashboard hold"
        : "Released dashboard hold for multi-domain intern accounts"
    );
    if (!ok) {
      toast.warning("Saved locally, but cloud sync failed.");
      return;
    }
    toast.success(
      nextHeld
        ? "Multi-domain intern accounts are now on hold and prompted to contact Admin on WhatsApp."
        : "Multi-domain intern account hold released."
    );
  };

  const handleStatusChange = async (app: InternshipApplication, status: ApplicationStatus) => {
    const updated = { ...app, status };
    onApplicationsChange(applications.map((a) => (a.id === app.id ? updated : a)));
    if (selectedApp?.id === app.id) setSelectedApp(updated);
    await updateApplicationInCloud(updated);
    recordAdminLog(adminEmail, "Updated Application", "Intern Applications", `${app.id} marked as ${status}`);
    toast.success(`Application ${app.id} marked as ${status}`);
  };

  const handleToggleStar = async (app: InternshipApplication) => {
    const nextStarred = !app.starred;
    const updated: InternshipApplication = { ...app, starred: nextStarred };
    onApplicationsChange(applications.map((a) => (a.id === app.id ? updated : a)));
    if (selectedApp?.id === app.id) setSelectedApp(updated);
    await updateApplicationInCloud(updated);
    toast.success(
      nextStarred
        ? `Starred ${app.fullName} for quick access`
        : `Removed star from ${app.fullName}`
    );
  };

  const handleApproveAndAppoint = async (app: InternshipApplication) => {
    if (approvingId === app.id) return;
    const emailLower = app.email.trim().toLowerCase();
    if (isAdminEmail(emailLower)) {
      toast.error("Super Admins cannot be appointed as Interns. They can test /intern in 0-data mode.");
      return;
    }
    setApprovingId(app.id);
    const newIntern: ManagedUser = {
      id: format8DigitUserId(emailLower),
      name: app.fullName,
      email: emailLower,
      phone: app.contactNumber || "—",
      provider: "Google OAuth",
      role: "Intern",
      joinedDate: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      company: "Creare Mind Intern",
      internDetails: {
        roleTitle: `${app.domain} Intern`,
        college: app.collegeName,
        department: app.domain,
        mentorName: "Gowthaman PR",
      },
    };

    // Optimistic instant UI update so approval never feels frozen
    const updatedApp: InternshipApplication = { ...app, status: "Approved as Intern" };
    onApplicationsChange(applications.map((a) => (a.id === app.id ? updatedApp : a)));
    if (selectedApp?.id === app.id) setSelectedApp(updatedApp);
    onAppointInternUser(newIntern);

    try {
      // Persist intern, application status, and offer letter record in parallel without blocking on PDF email generation
      const [, , offerResult] = await Promise.all([
        saveUserToCloud(newIntern),
        updateApplicationInCloud(updatedApp),
        issueAndSendOfferLetter({
          internId: newIntern.id,
          candidateName: app.fullName,
          candidateEmail: emailLower,
          candidatePhone: app.contactNumber,
          collegeName: app.collegeName,
          domain: app.domain,
          roleTitle: `${app.domain} Intern`,
          applicationId: app.id,
          sendEmail: false,
        }),
      ]);

      const { record } = offerResult;
      onOfferLetterIssued?.(record);
      recordAdminLog(
        adminEmail,
        "Approved Intern",
        "Intern Applications",
        `${app.fullName} (${app.id}) approved with Offer ID ${record.id}`
      );
      toast.success(
        `${app.fullName} approved as Intern (${record.id})! Sending offer letter email in background...`
      );
      setApprovingId(null);

      // Dispatch PDF + email in background so the UI stays instant
      dispatchOfferLetterEmail(record)
        .then((res) => {
          if (res.sent) {
            const sentRecord: OfferLetterRecord = { ...record, emailStatus: "Sent" };
            const current = getStoredOfferLetters();
            saveStoredOfferLetters([sentRecord, ...current.filter((o) => o.id !== sentRecord.id)]);
            onOfferLetterIssued?.(sentRecord);
            toast.success(`Offer Letter (${record.id}) emailed to ${app.fullName}!`);
          } else {
            toast.info(
              `Offer Letter (${record.id}) saved! Open Offer Letters tab to send via Gmail / Email.`
            );
          }
        })
        .catch(() => {
          toast.info(`Offer Letter (${record.id}) saved! Open Offer Letters tab to send email.`);
        });
    } catch {
      setApprovingId(null);
      toast.error(`Failed to save approval for ${app.fullName}. Please try again.`);
    }
  };

  const handleDelete = async (app: InternshipApplication) => {
    if (!confirm(`Delete internship application from ${app.fullName} (${app.id})?`)) return;
    onApplicationsChange(applications.filter((a) => a.id !== app.id));
    if (selectedApp?.id === app.id) setSelectedApp(null);
    await deleteApplicationFromCloud(app.id);
    toast.success(`Deleted application ${app.id}`);
  };

  const handleExportCsv = () => {
    if (applications.length === 0) return;
    const headers = [
      "ID",
      "Full Name",
      "Email",
      "Gender",
      "Contact",
      "Country",
      "College",
      "Qualification",
      "Year",
      "Domain",
      "Source",
      "LinkedIn",
      "WhatsApp",
      "Status",
      "Submitted",
    ];
    const rows = applications.map((a) => [
      a.id,
      a.fullName,
      a.email,
      a.gender,
      a.contactNumber,
      a.country,
      a.collegeName,
      a.qualification,
      a.currentYear,
      a.domain,
      a.referralSource,
      a.followedLinkedIn,
      a.joinedWhatsApp,
      a.status,
      a.timestamp ? formatLocalDateTime(a.timestamp, a.createdAt) : a.createdAt,
    ].map((v) => `"${String(v || "").replace(/"/g, '""')}"`).join(","));

    const csv = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csv);
    link.download = `creare-mind-internship-applications-${getLocalIsoDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Exported internship applications to CSV");
  };

  const emailAppCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of applications) {
      const em = (a.email || "").trim().toLowerCase();
      if (!em) continue;
      map.set(em, (map.get(em) || 0) + 1);
    }
    return map;
  }, [applications]);

  const multiEmailCount = useMemo(() => {
    let count = 0;
    for (const n of emailAppCounts.values()) {
      if (n > 1) count++;
    }
    return count;
  }, [emailAppCounts]);

  const domainOptions = useMemo(
    () => buildFilterOptions(applications, (a) => a.domain),
    [applications]
  );
  const collegeOptions = useMemo(
    () => buildFilterOptions(applications, (a) => a.collegeName),
    [applications]
  );
  const referralOptions = useMemo(
    () => buildFilterOptions(applications, (a) => a.referralSource),
    [applications]
  );
  const genderOptions = useMemo(
    () => buildFilterOptions(applications, (a) => a.gender),
    [applications]
  );
  const countryOptions = useMemo(
    () => buildFilterOptions(applications, (a) => a.country),
    [applications]
  );

  const starredCount = useMemo(
    () => applications.filter((a) => Boolean(a.starred)).length,
    [applications]
  );

  const hasActiveFilters =
    Boolean(search.trim()) ||
    statusFilter !== "ALL" ||
    domainFilter !== "ALL" ||
    collegeFilter !== "ALL" ||
    referralFilter !== "ALL" ||
    genderFilter !== "ALL" ||
    countryFilter !== "ALL" ||
    onlyMultiEmail ||
    onlyStarred;

  const clearAllFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setDomainFilter("ALL");
    setCollegeFilter("ALL");
    setReferralFilter("ALL");
    setGenderFilter("ALL");
    setCountryFilter("ALL");
    setOnlyMultiEmail(false);
    setOnlyStarred(false);
  };

  const scopedApplications = useMemo(() => {
    return applications.filter((a) => {
      if (domainFilter !== "ALL" && (a.domain || "").trim() !== domainFilter) return false;
      if (collegeFilter !== "ALL" && (a.collegeName || "").trim() !== collegeFilter) return false;
      if (referralFilter !== "ALL" && (a.referralSource || "").trim() !== referralFilter) return false;
      if (genderFilter !== "ALL" && (a.gender || "").trim() !== genderFilter) return false;
      if (countryFilter !== "ALL" && (a.country || "").trim() !== countryFilter) return false;
      return true;
    });
  }, [applications, domainFilter, collegeFilter, referralFilter, genderFilter, countryFilter]);

  const filtered = useMemo(() => {
    const list = scopedApplications.filter((a) => {
      const em = (a.email || "").trim().toLowerCase();
      if (onlyStarred && !a.starred) return false;
      if (onlyMultiEmail && (emailAppCounts.get(em) || 0) <= 1) return false;
      if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          a.fullName.toLowerCase().includes(q) ||
          a.email.toLowerCase().includes(q) ||
          a.collegeName.toLowerCase().includes(q) ||
          a.domain.toLowerCase().includes(q) ||
          a.country.toLowerCase().includes(q) ||
          a.referralSource.toLowerCase().includes(q) ||
          a.id.toLowerCase().includes(q) ||
          a.contactNumber.includes(q)
        );
      }
      return true;
    });
    if (onlyMultiEmail) {
      return [...list].sort((a, b) =>
        (a.email || "").toLowerCase().localeCompare((b.email || "").toLowerCase())
      );
    }
    return list;
  }, [scopedApplications, onlyStarred, onlyMultiEmail, emailAppCounts, statusFilter, search]);

  const hasAttributeFilters =
    domainFilter !== "ALL" ||
    collegeFilter !== "ALL" ||
    referralFilter !== "ALL" ||
    genderFilter !== "ALL" ||
    countryFilter !== "ALL";

  const pendingCount = scopedApplications.filter((a) => a.status === "Pending Review").length;
  const shortlistedCount = scopedApplications.filter((a) => a.status === "Shortlisted" || a.status === "Offer Sent").length;
  const approvedCount = scopedApplications.filter((a) => a.status === "Approved as Intern").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fy-soft)] border border-[var(--fy-400)]/35 px-2.5 py-0.5 text-[10px] font-semibold text-[var(--fy-text)] mb-1.5">
            <GraduationCap className="h-3 w-3" />
            CAREERS INTAKE · LIVE APPLICATIONS
          </div>
          <div className="mt-1">
            <FernlyRiseTitle text="Internship Applications" />
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            Applications submitted from the /careers registration form. Approve candidates in 1 click to grant /intern access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMultiDomainHold}
            disabled={togglingHold}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
              multiDomainHold
                ? "border-rose-600 bg-rose-600 text-white hover:bg-rose-700"
                : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
            }`}
          >
            {multiDomainHold ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            {multiDomainHold ? "Release Multi Domain Hold" : "Hold Multi Domain Acc"}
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
            onClick={handleExportCsv}
            disabled={applications.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {multiDomainHold && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-rose-800">
            <Lock className="h-4 w-4 text-rose-600 shrink-0" />
            <span>
              <strong>Multi-Domain Hold Active:</strong> Interns who applied for 2 or more domains/roles cannot access their Intern Dashboard and are instructed to contact Admin on WhatsApp (<strong>+91 91235 99849</strong>).
            </span>
          </div>
          <button
            type="button"
            onClick={handleToggleMultiDomainHold}
            disabled={togglingHold}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer shrink-0"
          >
            <Unlock className="h-3.5 w-3.5" />
            Release Hold
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
            {hasAttributeFilters ? "Filtered Applications" : "Total Applications"}
          </p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">{scopedApplications.length}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-amber-700">Pending Review</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">{pendingCount}</p>
        </div>
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-indigo-700">Shortlisted / Offer</p>
          <p className="text-2xl font-bold text-indigo-700 mt-1">{shortlistedCount}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-700">Approved Interns</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{approvedCount}</p>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by applicant name, email, college, domain, country, or ID..."
              className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8.5 pr-3 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
            />
          </div>
          <select
            aria-label="Filter by Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as any)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Shortlisted">Shortlisted</option>
            <option value="Offer Sent">Offer Sent</option>
            <option value="Approved as Intern">Approved as Intern</option>
            <option value="Rejected">Rejected</option>
          </select>
          <button
            type="button"
            onClick={() => setOnlyStarred((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
              onlyStarred
                ? "border-amber-400 bg-amber-500 text-white shadow-[0_0_12px_rgba(245,158,11,0.45)]"
                : "border-neutral-200 bg-white text-neutral-700 hover:bg-amber-50/60 hover:border-amber-200"
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${
                onlyStarred ? "fill-white text-white" : "fill-amber-400 text-amber-500"
              }`}
            />
            <span>Starred</span>
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
                onlyStarred ? "bg-white/25 text-white" : "bg-amber-50 text-amber-700"
              }`}
            >
              {starredCount}
            </span>
          </button>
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
              {multiEmailCount}
            </span>
          </button>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              Clear Filters
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by Domain"
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700 max-w-[220px]"
          >
            <option value="ALL">All Domains ({applications.length})</option>
            {domainOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.value} ({opt.count})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by College / University"
            value={collegeFilter}
            onChange={(e) => setCollegeFilter(e.target.value)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700 max-w-[240px]"
          >
            <option value="ALL">All Colleges / Universities ({collegeOptions.length})</option>
            {collegeOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.value} ({opt.count})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Referral Source"
            value={referralFilter}
            onChange={(e) => setReferralFilter(e.target.value)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700 max-w-[210px]"
          >
            <option value="ALL">All Referral Sources ({referralOptions.length})</option>
            {referralOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.value} ({opt.count})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Gender"
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700 max-w-[180px]"
          >
            <option value="ALL">All Genders ({genderOptions.length})</option>
            {genderOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.value} ({opt.count})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Country"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700 max-w-[200px]"
          >
            <option value="ALL">All Countries ({countryOptions.length})</option>
            {countryOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.value} ({opt.count})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Applications List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-12 text-center">
          <FileSpreadsheet className="h-9 w-9 text-neutral-300 mx-auto mb-2.5" />
          <p className="text-sm font-semibold text-neutral-800">No internship applications found</p>
          <p className="text-xs text-neutral-500 mt-1">
            When students submit the "Apply for Internship" form on /careers, their full application will appear here live.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((app) => (
            <div
              key={app.id}
              className="rounded-xl border border-neutral-200 bg-white p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:border-neutral-300 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {app.status === "Approved as Intern" && (
                    <span className="font-mono text-[10px] font-semibold text-neutral-700">
                      Intern ID: #{format8DigitUserId(app.email)}
                    </span>
                  )}
                  <span className="font-mono text-[10px] text-neutral-400">App: {app.id}</span>
                  <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                    {app.domain}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      app.status === "Approved as Intern"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : app.status === "Shortlisted" || app.status === "Offer Sent"
                        ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                        : app.status === "Rejected"
                        ? "bg-red-50 text-red-700 border border-red-200"
                        : "bg-amber-50 text-amber-700 border border-amber-200"
                    }`}
                  >
                    {app.status}
                  </span>
                  <span className="text-[11px] text-neutral-400">
                    {formatLocalDateTime(app.timestamp, app.createdAt)}
                  </span>
                </div>

                <h4 className="text-sm font-bold text-neutral-900">
                  {app.fullName} <span className="font-normal text-neutral-500">({app.gender})</span>
                </h4>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
                  <span className="inline-flex items-center gap-1">
                    <Globe className="h-3 w-3 text-neutral-400" />
                    {app.country || "—"}
                  </span>
                  {app.resumeUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        openOrDownloadResume(app.resumeUrl!, app.resumeFilename).catch((err) =>
                          toast.error(err instanceof Error ? err.message : "Could not open resume.")
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100 cursor-pointer"
                    >
                      <Download className="h-3 w-3" />
                      Resume
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleStar(app)}
                  title={app.starred ? "Unstar candidate" : "Star candidate"}
                  aria-label={app.starred ? `Unstar ${app.fullName}` : `Star ${app.fullName}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 transition-transform duration-150 hover:scale-110 hover:text-amber-500 cursor-pointer"
                >
                  <Star
                    className={`h-3.5 w-3.5 transition-all duration-200 ${
                      app.starred
                        ? "fill-amber-400 text-amber-500 drop-shadow-[0_0_8px_rgba(251,191,36,0.95)]"
                        : ""
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedApp(app)}
                  className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  View Details
                </button>
                {app.status !== "Approved as Intern" && (
                  <button
                    type="button"
                    disabled={approvingId === app.id}
                    onClick={() => handleApproveAndAppoint(app)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    {approvingId === app.id ? "Approving..." : "Approve as Intern"}
                  </button>
                )}
                <select
                  value={app.status}
                  onChange={(e) => handleStatusChange(app, e.target.value as ApplicationStatus)}
                  className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-700"
                >
                  <option value="Pending Review">Pending Review</option>
                  <option value="Shortlisted">Shortlisted</option>
                  <option value="Offer Sent">Offer Sent</option>
                  <option value="Approved as Intern">Approved as Intern</option>
                  <option value="Rejected">Rejected</option>
                </select>
                <button
                  type="button"
                  onClick={() => handleDelete(app)}
                  className="rounded-lg border border-neutral-200 p-1.5 text-neutral-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                  title="Delete Application"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full Application Detail Modal */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <span className="font-mono text-[10px] text-neutral-500">
                  {selectedApp.status === "Approved as Intern"
                    ? `Intern ID: #${format8DigitUserId(selectedApp.email)} · `
                    : ""}
                  App: {selectedApp.id}
                </span>
                <h3 className="text-lg font-bold text-neutral-900">{selectedApp.fullName}</h3>
              </div>
              <button type="button" onClick={() => setSelectedApp(null)} className="text-neutral-400 hover:text-neutral-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-100">
                <p className="text-neutral-400 text-[10px] uppercase">Email ID</p>
                <p className="font-semibold text-neutral-900 break-all">{selectedApp.email}</p>
              </div>
              <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-100">
                <p className="text-neutral-400 text-[10px] uppercase">WhatsApp / Contact</p>
                <p className="font-semibold text-neutral-900">{selectedApp.contactNumber}</p>
              </div>
              <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-100">
                <p className="text-neutral-400 text-[10px] uppercase">Gender &amp; Country</p>
                <p className="font-semibold text-neutral-900">{selectedApp.gender} · {selectedApp.country}</p>
              </div>
              <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-100">
                <p className="text-neutral-400 text-[10px] uppercase">Internship Domain</p>
                <p className="font-semibold text-neutral-900">{selectedApp.domain}</p>
              </div>
              <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-100 sm:col-span-2">
                <p className="text-neutral-400 text-[10px] uppercase">College / University</p>
                <p className="font-semibold text-neutral-900">{selectedApp.collegeName}</p>
              </div>
              <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-100">
                <p className="text-neutral-400 text-[10px] uppercase">Qualification &amp; Year</p>
                <p className="font-semibold text-neutral-900">{selectedApp.qualification} · {selectedApp.currentYear}</p>
              </div>
              <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-100">
                <p className="text-neutral-400 text-[10px] uppercase">Referral Source</p>
                <p className="font-semibold text-neutral-900">{selectedApp.referralSource}</p>
              </div>
              <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-100">
                <p className="text-neutral-400 text-[10px] uppercase">LinkedIn Followed</p>
                <p className="font-semibold text-neutral-900">{selectedApp.followedLinkedIn}</p>
              </div>
              <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-100">
                <p className="text-neutral-400 text-[10px] uppercase">WhatsApp Joined</p>
                <p className="font-semibold text-neutral-900">{selectedApp.joinedWhatsApp}</p>
              </div>
              {selectedApp.resumeUrl && (
                <div className="rounded-lg bg-blue-50/70 p-3 border border-blue-200 sm:col-span-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-blue-700 text-[10px] font-bold uppercase tracking-wider">Uploaded Resume</p>
                    <p className="font-semibold text-neutral-900 truncate">
                      {selectedApp.resumeFilename || "Resume Document"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      openOrDownloadResume(selectedApp.resumeUrl!, selectedApp.resumeFilename).catch((err) =>
                        toast.error(err instanceof Error ? err.message : "Could not open resume.")
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shrink-0 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Open Resume
                  </button>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              {selectedApp.status !== "Approved as Intern" && (
                <button
                  type="button"
                  disabled={approvingId === selectedApp.id}
                  onClick={() => handleApproveAndAppoint(selectedApp)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {approvingId === selectedApp.id ? "Approving..." : "Approve & Appoint as Intern"}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="rounded-lg border border-neutral-200 px-4 py-2 text-xs font-medium text-neutral-700 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
