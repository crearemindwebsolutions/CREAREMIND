import React, { useEffect, useMemo, useState } from "react";
import {
  UserCheck,
  Search,
  RefreshCw,
  Download,
  Check,
  CheckCircle2,
  Mail,
  Phone,
  GraduationCap,
  Calendar,
  FileText,
  Award,
  Briefcase,
  RotateCcw,
  Users,
  Plus,
  Edit3,
  Trash2,
  X,
  Eye,
} from "lucide-react";
import { toast } from "sonner";
import { nextRosterRevision } from "@/lib/team-acceptance";
import { FernlyRiseTitle } from "@/components/admin/corbel-theme";
import {
  fetchOfferLettersFromCloud,
  undoOfferLetterAcceptance,
  type OfferLetterRecord,
} from "@/lib/offer-letters";
import {
  fetchInternTeamsFromCloud,
  getStoredInternTeams,
  saveInternTeamToCloud,
  deleteInternTeamFromCloud,
  findAssignedTeamForMember,
  type InternTeam,
} from "@/lib/intern-teams";
import {
  fetchApplicationsFromCloud,
  getStoredApplications,
  openOrDownloadResume,
  type InternshipApplication,
} from "@/lib/intern-applications";
import {
  fetchCloudInternProfile,
  fetchInternWorkspaceSnapshot,
  type CloudInternProfile,
  type CloudInternTask,
} from "@/lib/intern-cloud";
import { formatLocalDateTime, getLocalIsoDate } from "@/lib/date-time";
import { generateUniqueId } from "@/lib/user-id";
import { recordAdminLog } from "@/lib/admin-logs";
import { sanitizeExternalUrl } from "@/lib/url-safety";

interface AdminApprovedInternsViewProps {
  offerLetters: OfferLetterRecord[];
  onOfferLettersChange: (next: OfferLetterRecord[]) => void;
  teams?: InternTeam[];
  onTeamsChange?: (next: InternTeam[]) => void;
  adminEmail?: string;
}

export function AdminApprovedInternsView({
  offerLetters,
  onOfferLettersChange,
  teams: externalTeams,
  onTeamsChange,
  adminEmail = "admin@crearemind.in",
}: AdminApprovedInternsViewProps) {
  const [search, setSearch] = useState("");
  const [domainFilter, setDomainFilter] = useState("ALL");
  const [collegeFilter, setCollegeFilter] = useState("ALL");
  const [referralFilter, setReferralFilter] = useState("ALL");
  const [genderFilter, setGenderFilter] = useState("ALL");
  const [countryFilter, setCountryFilter] = useState("ALL");
  const [taskFilter, setTaskFilter] = useState<"ALL" | "COMPLETED" | "NOT_COMPLETED">("ALL");
  const [applicationsList, setApplicationsList] = useState<InternshipApplication[]>(() =>
    getStoredApplications()
  );
  const [refreshing, setRefreshing] = useState(false);
  const [undoingId, setUndoingId] = useState<string | null>(null);
  const [selectedOffer, setSelectedOffer] = useState<OfferLetterRecord | null>(null);
  const [cloudProfiles, setCloudProfiles] = useState<Record<string, CloudInternProfile>>({});
  const [cloudTasks, setCloudTasks] = useState<CloudInternTask[]>([]);
  const [selectedLiveProfile, setSelectedLiveProfile] = useState<CloudInternProfile | null>(null);
  const [previewAvatar, setPreviewAvatar] = useState<{
    url: string;
    name: string;
    role?: string;
  } | null>(null);
  const [internalTeams, setInternalTeams] = useState<InternTeam[]>(() => getStoredInternTeams());
  const teams = externalTeams ?? internalTeams;
  const updateTeams = (next: InternTeam[]) => {
    setInternalTeams(next);
    onTeamsChange?.(next);
  };
  const [selectedOfferIds, setSelectedOfferIds] = useState<string[]>([]);
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamName, setTeamName] = useState("");
  const [teamProject, setTeamProject] = useState("");
  const [teamMentor, setTeamMentor] = useState("Gowthaman PR");
  const [teamLeadEmail, setTeamLeadEmail] = useState("");
  const [teamMemberIds, setTeamMemberIds] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [savingTeam, setSavingTeam] = useState(false);

  useEffect(() => {
    fetchInternWorkspaceSnapshot({ includeProfiles: false, includeActivities: false })
      .then((snap) => {
        if (snap?.tasks?.length) setCloudTasks(snap.tasks);
      })
      .catch(() => {});
    fetchInternWorkspaceSnapshot()
      .then((snap) => {
        setCloudProfiles(snap.profiles || {});
        setCloudTasks(snap.tasks || []);
      })
      .catch(() => {});
    fetchApplicationsFromCloud()
      .then((apps) => setApplicationsList(apps))
      .catch(() => {});
    if (offerLetters.length === 0) {
      fetchOfferLettersFromCloud(true)
        .then((offers) => {
          if (offers.length > 0) onOfferLettersChange(offers);
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (!selectedOffer) {
      setSelectedLiveProfile(null);
      return;
    }
    let active = true;
    fetchCloudInternProfile(selectedOffer.candidateEmail, selectedOffer.domain)
      .then((prof) => {
        if (active) setSelectedLiveProfile(prof);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedOffer?.id, selectedOffer?.candidateEmail, selectedOffer?.domain]);

  const getMergedInternDetails = (
    offer: OfferLetterRecord,
    extraCloud?: CloudInternProfile | null
  ) => {
    const emailLower = (offer.candidateEmail || "").trim().toLowerCase();
    const domLower = (offer.domain || "").trim().toLowerCase();
    const profKey = domLower ? `${emailLower}__${domLower}` : emailLower;
    const liveFromSnap = cloudProfiles[profKey] || cloudProfiles[emailLower];
    const snap = offer.acceptedInternSnapshot;
    const merged: Record<string, any> = { ...(snap || {}) };
    for (const source of [liveFromSnap, extraCloud]) {
      if (!source) continue;
      for (const [k, v] of Object.entries(source)) {
        if (v === undefined || v === null) continue;
        if (typeof v === "string" && (!v.trim() || v.trim() === "—")) continue;
        if (Array.isArray(v) && v.length === 0) continue;
        merged[k] = v;
      }
    }
    if (!merged.college && (liveFromSnap?.institutionName || extraCloud?.institutionName)) {
      merged.college = extraCloud?.institutionName || liveFromSnap?.institutionName;
    }
    return merged as NonNullable<OfferLetterRecord["acceptedInternSnapshot"]>;
  };

  useEffect(() => {
    if (externalTeams !== undefined) return;
    fetchInternTeamsFromCloud()
      .then((list) => updateTeams(list))
      .catch(() => {});
  }, [externalTeams]);

  const toggleSelectOffer = (offerId: string) => {
    setSelectedOfferIds((prev) =>
      prev.includes(offerId) ? prev.filter((id) => id !== offerId) : [...prev, offerId]
    );
  };

  const openCreateTeamModal = (preselectedIds?: string[]) => {
    setEditingTeamId(null);
    setTeamName("");
    setTeamProject("");
    setTeamMentor("Gowthaman PR");
    const rawIds = preselectedIds ?? selectedOfferIds;
    const eligibleIds = rawIds.filter((id) => {
      const offer = acceptedInterns.find((o) => o.id === id);
      return offer ? !findAssignedTeamForMember(teams, offer.id, offer.candidateEmail) : false;
    });
    if (rawIds.length > eligibleIds.length) {
      toast.info("Interns already assigned to another team were skipped (1 team per intern).");
    }
    setTeamMemberIds(eligibleIds);
    const firstMember = acceptedInterns.find((o) => eligibleIds.includes(o.id));
    setTeamLeadEmail(firstMember?.candidateEmail || "");
    setMemberSearch("");
    setShowTeamModal(true);
  };

  const openEditTeamModal = (team: InternTeam) => {
    setEditingTeamId(team.id);
    setTeamName(team.name);
    setTeamProject(team.projectTitle || "");
    setTeamMentor(team.mentorName || "Gowthaman PR");
    setTeamLeadEmail(team.leadEmail || "");
    setTeamMemberIds(team.members.map((m) => m.offerId));
    setMemberSearch("");
    setShowTeamModal(true);
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) {
      toast.error("Please enter a Team Name.");
      return;
    }
    if (teamMemberIds.length === 0) {
      toast.error("Select at least one Approved Intern for the team.");
      return;
    }
    const conflictingOffer = acceptedInterns.find(
      (o) =>
        teamMemberIds.includes(o.id) &&
        Boolean(findAssignedTeamForMember(teams, o.id, o.candidateEmail, editingTeamId))
    );
    if (conflictingOffer) {
      const existingTeam = findAssignedTeamForMember(
        teams,
        conflictingOffer.id,
        conflictingOffer.candidateEmail,
        editingTeamId
      );
      toast.error(
        `${conflictingOffer.candidateName} is already in "${existingTeam?.name}". Remove them from that team first.`
      );
      return;
    }
    setSavingTeam(true);
    try {
      const members = acceptedInterns
        .filter((o) => teamMemberIds.includes(o.id))
        .map((o) => ({
          offerId: o.id,
          internId: o.internId,
          name: o.candidateName,
          email: o.candidateEmail,
          domain: o.domain,
          roleTitle: o.roleTitle,
        }));

      const existing = editingTeamId ? teams.find((t) => t.id === editingTeamId) : null;
      const teamRecord: InternTeam = {
        id: existing?.id || generateUniqueId("TEAM-", teams.map((t) => t.id), 5),
        name: teamName.trim(),
        projectTitle: teamProject.trim() || undefined,
        mentorName: teamMentor.trim() || undefined,
        leadEmail: members.some((m) => m.email === teamLeadEmail)
          ? teamLeadEmail
          : members[0]?.email,
        members,
        createdAt: existing?.createdAt || Date.now(),
        updatedAt: Date.now(),
      };

      teamRecord.rosterRevision = nextRosterRevision(existing ?? null, teamRecord);
      const saved = await saveInternTeamToCloud(teamRecord);
      updateTeams([saved, ...teams.filter((t) => t.id !== saved.id)]);
      recordAdminLog(
        adminEmail,
        editingTeamId ? "Updated Intern Team" : "Assigned Intern Team",
        "Approved Interns",
        `${saved.name} (${saved.members.length} members)`
      );
      toast.success(
        `${editingTeamId ? "Updated" : "Assigned"} team "${saved.name}" with ${saved.members.length} intern(s).`
      );
      setShowTeamModal(false);
      setSelectedOfferIds([]);
    } catch {
      toast.error("Failed to save team assignment.");
    } finally {
      setSavingTeam(false);
    }
  };

  const handleDeleteTeam = async (team: InternTeam) => {
    if (!confirm(`Delete team "${team.name}"?`)) return;
    updateTeams(teams.filter((t) => t.id !== team.id));
    await deleteInternTeamFromCloud(team.id);
    recordAdminLog(adminEmail, "Deleted Intern Team", "Approved Interns", `Deleted ${team.name}`);
    toast.success(`Deleted team "${team.name}"`);
  };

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

  const appLookup = useMemo(() => {
    const byId = new Map<string, InternshipApplication>();
    const byEmail = new Map<string, InternshipApplication>();
    for (const app of applicationsList) {
      if (!app || app.isDeleted) continue;
      if (app.id && !byId.has(app.id)) byId.set(app.id, app);
      const em = (app.email || "").trim().toLowerCase();
      if (em && !byEmail.has(em)) byEmail.set(em, app);
    }
    return { byId, byEmail };
  }, [applicationsList]);

  const getInternFilterMeta = (o: OfferLetterRecord) => {
    const merged = getMergedInternDetails(o) as Record<string, any>;
    const emailLower = (o.candidateEmail || "").trim().toLowerCase();
    const matchedApp =
      (o.applicationId ? appLookup.byId.get(o.applicationId) : undefined) ||
      appLookup.byEmail.get(emailLower);
    return {
      domain: (o.domain || "").trim(),
      college: String(merged?.college || o.collegeName || matchedApp?.college || "").trim(),
      referralSource: String(merged?.referralSource || matchedApp?.referralSource || "").trim(),
      gender: String(merged?.gender || matchedApp?.gender || "").trim(),
      country: String(merged?.country || matchedApp?.country || "").trim(),
    };
  };

  const domains = useMemo(
    () => Array.from(new Set(acceptedInterns.map((o) => o.domain).filter(Boolean))).sort(),
    [acceptedInterns]
  );

  const collegeOptions = useMemo(
    () =>
      Array.from(
        new Set(acceptedInterns.map((o) => getInternFilterMeta(o).college).filter(Boolean))
      ).sort(),
    [acceptedInterns, cloudProfiles, appLookup]
  );

  const referralOptions = useMemo(
    () =>
      Array.from(
        new Set(acceptedInterns.map((o) => getInternFilterMeta(o).referralSource).filter(Boolean))
      ).sort(),
    [acceptedInterns, cloudProfiles, appLookup]
  );

  const genderOptions = useMemo(
    () =>
      Array.from(
        new Set(acceptedInterns.map((o) => getInternFilterMeta(o).gender).filter(Boolean))
      ).sort(),
    [acceptedInterns, cloudProfiles, appLookup]
  );

  const countryOptions = useMemo(
    () =>
      Array.from(
        new Set(acceptedInterns.map((o) => getInternFilterMeta(o).country).filter(Boolean))
      ).sort(),
    [acceptedInterns, cloudProfiles, appLookup]
  );

  const completedTasksLookup = useMemo(() => {
    const byEmailDomain = new Map<string, number | null>();
    const byEmailAny = new Map<string, number | null>();
    for (const t of cloudTasks) {
      if (!t || t.isDeleted || t.status !== "Completed") continue;
      const em = (t.assignedTo || "").trim().toLowerCase();
      if (!em) continue;
      const dom = (t.domain || "").trim().toLowerCase();
      const rating = typeof t.feedback?.rating === "number" ? t.feedback.rating : null;
      if (dom) {
        const key = `${em}__${dom}`;
        const prev = byEmailDomain.get(key);
        if (prev === undefined || (rating !== null && (prev === null || rating > prev))) {
          byEmailDomain.set(key, rating);
        }
      } else {
        const prev = byEmailAny.get(em);
        if (prev === undefined || (rating !== null && (prev === null || rating > prev))) {
          byEmailAny.set(em, rating);
        }
      }
    }
    return { byEmailDomain, byEmailAny };
  }, [cloudTasks]);

  const getInternTaskCompletion = (o: OfferLetterRecord) => {
    const em = (o.candidateEmail || "").trim().toLowerCase();
    const dom = (o.domain || "").trim().toLowerCase();
    if (completedTasksLookup.byEmailDomain.has(`${em}__${dom}`)) {
      return {
        completed: true,
        rating: completedTasksLookup.byEmailDomain.get(`${em}__${dom}`) ?? null,
      };
    }
    if (completedTasksLookup.byEmailAny.has(em)) {
      return {
        completed: true,
        rating: completedTasksLookup.byEmailAny.get(em) ?? null,
      };
    }
    return { completed: false, rating: null as number | null };
  };

  const isInternTaskCompleted = (o: OfferLetterRecord) => getInternTaskCompletion(o).completed;

  const taskCompletedCount = useMemo(
    () => acceptedInterns.filter((o) => isInternTaskCompleted(o)).length,
    [acceptedInterns, completedTasksLookup]
  );

  const hasActiveFilters =
    domainFilter !== "ALL" ||
    collegeFilter !== "ALL" ||
    referralFilter !== "ALL" ||
    genderFilter !== "ALL" ||
    countryFilter !== "ALL" ||
    taskFilter !== "ALL" ||
    search.trim() !== "";

  const resetFilters = () => {
    setSearch("");
    setDomainFilter("ALL");
    setCollegeFilter("ALL");
    setReferralFilter("ALL");
    setGenderFilter("ALL");
    setCountryFilter("ALL");
    setTaskFilter("ALL");
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return acceptedInterns.filter((o) => {
      const meta = getInternFilterMeta(o);
      if (domainFilter !== "ALL" && o.domain !== domainFilter) return false;
      if (collegeFilter !== "ALL" && meta.college !== collegeFilter) return false;
      if (referralFilter !== "ALL" && meta.referralSource !== referralFilter) return false;
      if (genderFilter !== "ALL" && meta.gender !== genderFilter) return false;
      if (countryFilter !== "ALL" && meta.country !== countryFilter) return false;
      if (taskFilter === "COMPLETED" && !isInternTaskCompleted(o)) return false;
      if (taskFilter === "NOT_COMPLETED" && isInternTaskCompleted(o)) return false;
      if (!q) return true;
      return (
        o.candidateName.toLowerCase().includes(q) ||
        o.candidateEmail.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        (o.internId || "").toLowerCase().includes(q) ||
        o.domain.toLowerCase().includes(q) ||
        meta.college.toLowerCase().includes(q) ||
        meta.country.toLowerCase().includes(q)
      );
    });
  }, [
    acceptedInterns,
    domainFilter,
    collegeFilter,
    referralFilter,
    genderFilter,
    countryFilter,
    taskFilter,
    search,
    cloudProfiles,
    appLookup,
    completedTasksLookup,
  ]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const [live, snap, liveTeams] = await Promise.all([
        fetchOfferLettersFromCloud(true),
        fetchInternWorkspaceSnapshot().catch(() => null),
        fetchInternTeamsFromCloud(true).catch(() => null),
      ]);
      onOfferLettersChange(live);
      if (snap?.profiles) setCloudProfiles(snap.profiles);
      if (snap?.tasks) setCloudTasks(snap.tasks);
      if (liveTeams) updateTeams(liveTeams);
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
            disabled={acceptedInterns.length === 0}
            onClick={() => openCreateTeamModal()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Users className="h-3.5 w-3.5" />
            {selectedOfferIds.length > 0
              ? `Assign Team (${selectedOfferIds.length})`
              : "Assign Team"}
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
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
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
            Assigned Teams
          </p>
          <p className="text-2xl font-bold text-indigo-700 mt-1">{teams.length}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
            Resumes Attached
          </p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">{resumeCount}</p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by intern name, email, offer ID, domain, college, or country..."
              className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8.5 pr-3 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
            />
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-50 cursor-pointer shrink-0"
            >
              <X className="h-3.5 w-3.5" />
              Reset Filters
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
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

          <select
            aria-label="Filter approved interns by college"
            value={collegeFilter}
            onChange={(e) => setCollegeFilter(e.target.value)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700 max-w-[260px]"
          >
            <option value="ALL">All Colleges / Universities ({collegeOptions.length})</option>
            {collegeOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter approved interns by referral source"
            value={referralFilter}
            onChange={(e) => setReferralFilter(e.target.value)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700"
          >
            <option value="ALL">All Referral Sources ({referralOptions.length})</option>
            {referralOptions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter approved interns by gender"
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700"
          >
            <option value="ALL">All Genders ({genderOptions.length})</option>
            {genderOptions.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter approved interns by country"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700"
          >
            <option value="ALL">All Countries ({countryOptions.length})</option>
            {countryOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter approved interns by task completion"
            value={taskFilter}
            onChange={(e) =>
              setTaskFilter(e.target.value as "ALL" | "COMPLETED" | "NOT_COMPLETED")
            }
            className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-800"
          >
            <option value="ALL">All Task Statuses</option>
            <option value="COMPLETED">Task Completed ({taskCompletedCount})</option>
            <option value="NOT_COMPLETED">
              Task Not Completed ({acceptedInterns.length - taskCompletedCount})
            </option>
          </select>
        </div>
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
            const snap = getMergedInternDetails(offer);
            const phone = snap?.phone || offer.candidatePhone;
            const college = snap?.college || offer.collegeName;
            const initials = (offer.candidateName || "IN")
              .split(" ")
              .filter(Boolean)
              .map((n) => n[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();

            const assignedTeams = teams.filter((t) =>
              t.members.some((m) => m.offerId === offer.id)
            );
            const isSelected = selectedOfferIds.includes(offer.id);
            const hasCompletedTask = isInternTaskCompleted(offer);

            return (
              <div
                key={offer.id}
                className={`rounded-xl border bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                  isSelected
                    ? "border-indigo-400 bg-indigo-50/15"
                    : "border-neutral-200 hover:border-neutral-300"
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelectOffer(offer.id)}
                    aria-label={`Select ${offer.candidateName} for team assignment`}
                    className="mt-1.5 h-4 w-4 rounded border-neutral-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
                  />
                  <div className="relative shrink-0">
                    {snap?.avatarUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewAvatar({
                            url: snap.avatarUrl!,
                            name: offer.candidateName,
                            role: offer.roleTitle,
                          })
                        }
                        title="Click to enlarge photo"
                        aria-label={`Enlarge profile image of ${offer.candidateName}`}
                        className="shrink-0 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-zoom-in"
                      >
                        <img
                          src={snap.avatarUrl}
                          alt={offer.candidateName}
                          className="h-12 w-12 rounded-xl object-cover border border-neutral-200 hover:opacity-90 transition-opacity"
                        />
                      </button>
                    ) : (
                      <div className="grid h-12 w-12 place-items-center rounded-xl bg-neutral-900 text-white text-sm font-bold font-mono shrink-0">
                        {initials}
                      </div>
                    )}
                    {hasCompletedTask && (
                      <span
                        title="Task Completed"
                        aria-label={`Task Completed badge for ${offer.candidateName}`}
                        className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-emerald-600 text-white ring-2 ring-white shadow-xs"
                      >
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-bold text-neutral-900 inline-flex items-center gap-1.5">
                        {offer.candidateName}
                        {hasCompletedTask && (
                          <CheckCircle2
                            className="h-4 w-4 text-emerald-600 shrink-0"
                            aria-label="Task Completed"
                          />
                        )}
                      </h4>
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
                      {assignedTeams.map((t) => (
                        <span
                          key={t.id}
                          className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-semibold text-indigo-700"
                        >
                          <Users className="h-3 w-3" />
                          {t.name}
                          {t.leadEmail === offer.candidateEmail ? " (Lead)" : ""}
                        </span>
                      ))}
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
                        {sanitizeExternalUrl(snap.githubUrl) && (
                          <a href={sanitizeExternalUrl(snap.githubUrl)} target="_blank" rel="noopener noreferrer" className="text-neutral-700 underline hover:text-neutral-900">
                            GitHub
                          </a>
                        )}
                        {sanitizeExternalUrl(snap.linkedinUrl) && (
                          <a href={sanitizeExternalUrl(snap.linkedinUrl)} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline hover:text-blue-900">
                            LinkedIn
                          </a>
                        )}
                        {sanitizeExternalUrl(snap.portfolioUrl) && (
                          <a href={sanitizeExternalUrl(snap.portfolioUrl)} target="_blank" rel="noopener noreferrer" className="text-emerald-700 underline hover:text-emerald-900">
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
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedOffer(offer)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 px-3 py-1.5 text-xs font-semibold text-neutral-800 transition-colors cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View Details
                    </button>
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
              </div>
            );
          })}
        </div>
      )}

      {/* MODAL: ASSIGN TEAM FROM APPROVED INTERNS */}
      {showTeamModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <form
            onSubmit={handleSaveTeam}
            className="w-full max-w-lg rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-neutral-900 flex items-center gap-2">
                  <Users className="h-4 w-4 text-indigo-600" />
                  {editingTeamId ? "Edit Intern Team" : "Assign Team (Approved Interns)"}
                </h3>
                <p className="text-[11px] text-neutral-500">
                  Group offer-accepted interns into a team and optionally designate a Team Lead.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTeamModal(false)}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Team Name *
                </label>
                <input
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. Alpha Backend Squad"
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Assigned Mentor
                </label>
                <input
                  type="text"
                  value={teamMentor}
                  onChange={(e) => setTeamMentor(e.target.value)}
                  placeholder="e.g. Gowthaman PR"
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Project / Sprint Focus (Optional)
                </label>
                <input
                  type="text"
                  value={teamProject}
                  onChange={(e) => setTeamProject(e.target.value)}
                  placeholder="e.g. SaaS API Migration & Testing"
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
                />
              </div>
            </div>

            {/* Select Approved Interns */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-neutral-700">
                  Select Team Members ({teamMemberIds.length} selected)
                </label>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setTeamMemberIds(
                        acceptedInterns
                          .filter(
                            (o) =>
                              !findAssignedTeamForMember(
                                teams,
                                o.id,
                                o.candidateEmail,
                                editingTeamId
                              )
                          )
                          .map((o) => o.id)
                      )
                    }
                    className="text-indigo-600 hover:underline cursor-pointer"
                  >
                    Select available
                  </button>
                  <button
                    type="button"
                    onClick={() => setTeamMemberIds([])}
                    className="text-neutral-500 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Filter approved interns by name or domain..."
                className="w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
              />

              <div className="max-h-48 overflow-y-auto rounded-xl border border-neutral-200 divide-y divide-neutral-100">
                {acceptedInterns
                  .filter((o) => {
                    const q = memberSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      o.candidateName.toLowerCase().includes(q) ||
                      o.domain.toLowerCase().includes(q) ||
                      o.candidateEmail.toLowerCase().includes(q)
                    );
                  })
                  .map((o) => {
                    const checked = teamMemberIds.includes(o.id);
                    const assignedElsewhere = findAssignedTeamForMember(
                      teams,
                      o.id,
                      o.candidateEmail,
                      editingTeamId
                    );
                    const disabled = Boolean(assignedElsewhere);
                    const { completed: hasCompletedTask, rating: taskRating } =
                      getInternTaskCompletion(o);
                    return (
                      <label
                        key={o.id}
                        className={`flex items-center justify-between gap-3 px-3 py-2 text-xs ${
                          disabled
                            ? "bg-neutral-50/70 opacity-60 cursor-not-allowed"
                            : "hover:bg-neutral-50 cursor-pointer"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={() => {
                              if (disabled) return;
                              setTeamMemberIds((prev) =>
                                prev.includes(o.id)
                                  ? prev.filter((id) => id !== o.id)
                                  : [...prev, o.id]
                              );
                            }}
                            className="h-3.5 w-3.5 rounded border-neutral-300 text-indigo-600"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <p className="font-semibold text-neutral-900 truncate">
                                {o.candidateName}
                              </p>
                              {hasCompletedTask && (
                                <CheckCircle2
                                  className="h-3.5 w-3.5 text-emerald-600 shrink-0"
                                  title="Task Completed"
                                />
                              )}
                              {hasCompletedTask && taskRating !== null && (
                                <span
                                  className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 shrink-0"
                                  title={`Task Grade: ${taskRating}/5`}
                                >
                                  ★ {taskRating}/5
                                </span>
                              )}
                            </div>
                            <p className="text-[10.5px] text-neutral-500 truncate">
                              {o.domain} · {o.candidateEmail}
                            </p>
                          </div>
                        </div>
                        {assignedElsewhere ? (
                          <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800 shrink-0">
                            In {assignedElsewhere.name}
                          </span>
                        ) : (
                          checked && (
                            <button
                              type="button"
                              onClick={(ev) => {
                                ev.preventDefault();
                                setTeamLeadEmail(o.candidateEmail);
                              }}
                              className={`rounded-md px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                teamLeadEmail === o.candidateEmail
                                  ? "bg-indigo-600 text-white"
                                  : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
                              }`}
                            >
                              {teamLeadEmail === o.candidateEmail ? "Team Lead" : "Make Lead"}
                            </button>
                          )
                        )}
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => setShowTeamModal(false)}
                className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingTeam}
                className="rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {savingTeam
                  ? "Saving..."
                  : editingTeamId
                  ? "Save Team Changes"
                  : "Create Team"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: FULL APPROVED INTERN DETAILS */}
      {selectedOffer && (() => {
        const detailSnap = getMergedInternDetails(selectedOffer, selectedLiveProfile);
        const termText = [selectedOffer.startDate, selectedOffer.endDate]
          .filter((v) => Boolean(v && v.trim() && v.trim() !== "—"))
          .join(" – ");
        return (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-neutral-100 pb-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {detailSnap.avatarUrl ? (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewAvatar({
                        url: detailSnap.avatarUrl!,
                        name: selectedOffer.candidateName,
                        role: detailSnap.headline || selectedOffer.roleTitle,
                      })
                    }
                    title="Click to enlarge photo"
                    className="shrink-0 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-zoom-in"
                  >
                    <img
                      src={detailSnap.avatarUrl}
                      alt={selectedOffer.candidateName}
                      className="h-14 w-14 rounded-2xl object-cover border border-neutral-200 hover:opacity-90 transition-opacity"
                    />
                  </button>
                ) : (
                  <div className="grid h-14 w-14 place-items-center rounded-2xl bg-neutral-900 text-white text-base font-bold font-mono shrink-0">
                    {(selectedOffer.candidateName || "IN")
                      .split(" ")
                      .filter(Boolean)
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-neutral-900 truncate">
                    {selectedOffer.candidateName}
                  </h3>
                  <p className="text-xs text-neutral-500 truncate">
                    {detailSnap.headline || selectedOffer.roleTitle}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-1">
                    <span className="font-mono text-[10px] rounded bg-indigo-50 border border-indigo-200 px-1.5 py-0.5 text-indigo-700">
                      {selectedOffer.id}
                    </span>
                    {selectedOffer.internId && (
                      <span className="font-mono text-[10px] rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-600">
                        #{selectedOffer.internId}
                      </span>
                    )}
                    <span className="text-[11px] text-emerald-700 font-semibold">
                      Accepted {selectedOffer.acceptedAt ? formatLocalDateTime(selectedOffer.acceptedAt) : ""}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOffer(null)}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {(detailSnap.githubUrl || detailSnap.linkedinUrl || detailSnap.portfolioUrl || detailSnap.resumeUrl) && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {sanitizeExternalUrl(detailSnap.githubUrl) && (
                  <a
                    href={sanitizeExternalUrl(detailSnap.githubUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-neutral-50 hover:bg-neutral-100 px-2.5 py-1 font-semibold text-neutral-800"
                  >
                    GitHub
                  </a>
                )}
                {sanitizeExternalUrl(detailSnap.linkedinUrl) && (
                  <a
                    href={sanitizeExternalUrl(detailSnap.linkedinUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 font-semibold text-blue-700"
                  >
                    LinkedIn
                  </a>
                )}
                {sanitizeExternalUrl(detailSnap.portfolioUrl) && (
                  <a
                    href={sanitizeExternalUrl(detailSnap.portfolioUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 font-semibold text-emerald-700"
                  >
                    Portfolio
                  </a>
                )}
                {detailSnap.resumeUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      openOrDownloadResume(
                        detailSnap.resumeUrl!,
                        detailSnap.resumeFilename || `${selectedOffer.candidateName}-Resume.pdf`
                      ).catch((err) => {
                        toast.error(err instanceof Error ? err.message : "Could not open resume.");
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-neutral-900 hover:bg-neutral-800 px-2.5 py-1 font-semibold text-white cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {detailSnap.resumeFilename ? `Resume: ${detailSnap.resumeFilename}` : "View Resume"}
                  </button>
                )}
              </div>
            )}

            {detailSnap.bio && (
              <div className="rounded-xl bg-neutral-50 border border-neutral-200/70 p-3">
                <span className="text-[10px] font-mono uppercase text-neutral-400 block mb-1">
                  Professional Bio
                </span>
                <p className="text-xs text-neutral-700 leading-relaxed">
                  {detailSnap.bio}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {[
                ["Official Email", selectedOffer.candidateEmail],
                ["Phone", detailSnap.phone || selectedOffer.candidatePhone],
                ["Profile Headline", detailSnap.headline],
                ["Date of Birth", detailSnap.dateOfBirth],
                ["Gender", detailSnap.gender],
                ["Languages", detailSnap.languages],
                [
                  "Location",
                  [detailSnap.city, detailSnap.state, detailSnap.country]
                    .filter(Boolean)
                    .join(", "),
                ],
                ["PIN / Postal Code", detailSnap.pincode],
                ["Address", detailSnap.address],
                [
                  "Emergency Contact",
                  [
                    detailSnap.emergencyContactName,
                    detailSnap.emergencyRelation ? `(${detailSnap.emergencyRelation})` : "",
                    detailSnap.emergencyContact,
                  ]
                    .filter((v) => Boolean(v && String(v).trim() && String(v).trim() !== "—"))
                    .join(" "),
                ],
                ["College / University", detailSnap.college || selectedOffer.collegeName],
                ["Degree", detailSnap.degree],
                ["Specialization", detailSnap.specialization],
                ["Academic Year", detailSnap.academicYear],
                ["Graduation Year", detailSnap.graduationYear],
                ["CGPA / %", detailSnap.cgpa],
                ["Domain", selectedOffer.domain],
                ["Role Title", selectedOffer.roleTitle],
                ["Assigned Mentor", selectedOffer.mentorName],
                ["Internship Term", termText],
                ["Work Mode", detailSnap.workModePreference || selectedOffer.workMode],
                ["Daily Availability", detailSnap.availabilityHours],
                ["Stipend", selectedOffer.stipend],
                ["Device & OS", detailSnap.deviceSpec],
                ["Internet", detailSnap.internetStatus],
                ["T-Shirt Size", detailSnap.tshirtSize],
                ["Tools & Software", detailSnap.tools],
                ["Certifications", detailSnap.certifications],
              ]
                .filter(([, val]) => Boolean(val && String(val).trim() && String(val).trim() !== "—"))
                .map(([label, val]) => (
                  <div key={label} className="rounded-lg bg-neutral-50 border border-neutral-200/60 p-2.5">
                    <span className="text-[10px] font-mono uppercase text-neutral-400 block">
                      {label}
                    </span>
                    <span className="font-semibold text-neutral-800 break-words">{val}</span>
                  </div>
                ))}
            </div>

            {detailSnap.skills?.length ? (
              <div>
                <span className="text-[10px] font-mono uppercase text-neutral-400 block mb-1.5">
                  Technical Skills
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {detailSnap.skills.map((s) => (
                    <span
                      key={s}
                      className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-medium text-neutral-700"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {(detailSnap.featuredProjectTitle ||
              detailSnap.featuredProjectUrl ||
              detailSnap.featuredProjectDesc) && (
              <div className="rounded-xl border border-neutral-200 p-3 space-y-1">
                <span className="text-[10px] font-mono uppercase text-neutral-400 block">
                  Featured Project
                </span>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-neutral-900">
                    {detailSnap.featuredProjectTitle || "Project Showcase"}
                  </p>
                  {sanitizeExternalUrl(detailSnap.featuredProjectUrl) && (
                    <a
                      href={sanitizeExternalUrl(detailSnap.featuredProjectUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-semibold text-blue-600 underline"
                    >
                      Open Link
                    </a>
                  )}
                </div>
                {detailSnap.featuredProjectDesc && (
                  <p className="text-xs text-neutral-600">
                    {detailSnap.featuredProjectDesc}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-neutral-100">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {sanitizeExternalUrl(detailSnap.githubUrl) && (
                  <a
                    href={sanitizeExternalUrl(detailSnap.githubUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-neutral-800 underline"
                  >
                    GitHub
                  </a>
                )}
                {sanitizeExternalUrl(detailSnap.linkedinUrl) && (
                  <a
                    href={sanitizeExternalUrl(detailSnap.linkedinUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-blue-700 underline"
                  >
                    LinkedIn
                  </a>
                )}
                {sanitizeExternalUrl(detailSnap.portfolioUrl) && (
                  <a
                    href={sanitizeExternalUrl(detailSnap.portfolioUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-emerald-700 underline"
                  >
                    Portfolio
                  </a>
                )}
                {detailSnap.resumeUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      openOrDownloadResume(
                        detailSnap.resumeUrl!,
                        detailSnap.resumeFilename ||
                          `${selectedOffer.candidateName}-Resume.pdf`
                      ).catch((err) => {
                        toast.error(err instanceof Error ? err.message : "Could not open resume.");
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-neutral-100 hover:bg-neutral-200 px-2.5 py-1 text-xs font-semibold text-neutral-800 cursor-pointer"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    View Resume
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedOffer(null)}
                className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* LIGHTBOX: ENLARGED PROFILE IMAGE */}
      {previewAvatar && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Profile photo of ${previewAvatar.name}`}
          onClick={() => setPreviewAvatar(null)}
          className="fixed inset-0 z-[60] bg-neutral-950/75 backdrop-blur-xs grid place-items-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-2xl bg-white p-4 shadow-2xl border border-neutral-200 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-sm font-bold text-neutral-900 truncate">
                  {previewAvatar.name}
                </h4>
                {previewAvatar.role && (
                  <p className="text-[11px] text-neutral-500 truncate">
                    {previewAvatar.role}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close enlarged photo"
                onClick={() => setPreviewAvatar(null)}
                className="rounded-lg p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-800 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewAvatar.url}
              alt={previewAvatar.name}
              className="w-full aspect-square rounded-xl object-cover border border-neutral-200"
            />
          </div>
        </div>
      )}
    </div>
  );
}
