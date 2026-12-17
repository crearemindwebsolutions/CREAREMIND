import React, { useEffect, useMemo, useState } from "react";
import {
  Users,
  Search,
  RefreshCw,
  Download,
  Plus,
  Edit3,
  Trash2,
  X,
  Briefcase,
  UserCheck,
  Mail,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { nextRosterRevision, REQUIRED_TEAM_ACCEPTANCES, teamRosterKey, type TeamAcceptance } from "@/lib/team-acceptance";
import { requestAdminTeamAcceptance } from "@/lib/team-acceptance-client";
import { FernlyRiseTitle } from "@/components/admin/corbel-theme";
import type { OfferLetterRecord } from "@/lib/offer-letters";
import {
  fetchInternWorkspaceSnapshot,
  type CloudInternTask,
} from "@/lib/intern-cloud";
import {
  fetchInternTeamsFromCloud,
  saveInternTeamToCloud,
  deleteInternTeamFromCloud,
  findAssignedTeamForMember,
  type InternTeam,
} from "@/lib/intern-teams";
import { formatLocalDateTime, getLocalIsoDate } from "@/lib/date-time";
import { generateUniqueId } from "@/lib/user-id";
import { recordAdminLog } from "@/lib/admin-logs";

interface AdminInternTeamsViewProps {
  teams: InternTeam[];
  onTeamsChange: (next: InternTeam[]) => void;
  offerLetters: OfferLetterRecord[];
  adminEmail?: string;
}

export function AdminInternTeamsView({
  teams,
  onTeamsChange,
  offerLetters,
  adminEmail = "admin@crearemind.in",
}: AdminInternTeamsViewProps) {
  const [search, setSearch] = useState("");
  const [acceptance, setAcceptance] = useState<Record<string, TeamAcceptance>>({});
  useEffect(() => {
    const controller = new AbortController();
    let running = false;
    const refresh = async () => {
      if (controller.signal.aborted || running || document.visibilityState === "hidden") return;
      running = true;
      try {
        const result = await requestAdminTeamAcceptance(controller.signal);
        if (!controller.signal.aborted) setAcceptance(result.teams);
      } catch {
        if (!controller.signal.aborted) setAcceptance({});
      } finally {
        running = false;
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [teams]);
  const [refreshing, setRefreshing] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamName, setTeamName] = useState("");
  const [teamProject, setTeamProject] = useState("");
  const [teamMentor, setTeamMentor] = useState("Gowthaman PR");
  const [teamLeadEmail, setTeamLeadEmail] = useState("");
  const [teamMemberIds, setTeamMemberIds] = useState<string[]>([]);
  const [memberSearch, setMemberSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [cloudTasks, setCloudTasks] = useState<CloudInternTask[]>([]);

  useEffect(() => {
    fetchInternWorkspaceSnapshot({ includeProfiles: false, includeActivities: false })
      .then((snap) => {
        if (snap?.tasks) setCloudTasks(snap.tasks);
      })
      .catch(() => {});
  }, []);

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

  const acceptedInterns = useMemo(
    () =>
      offerLetters.filter(
        (o) =>
          o &&
          !o.isDeleted &&
          o.status !== "revoked" &&
          Boolean(o.acceptedByIntern)
      ),
    [offerLetters]
  );

  const filteredTeams = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return teams;
    return teams.filter(
      (t) =>
        t.id.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        (t.projectTitle || "").toLowerCase().includes(q) ||
        (t.mentorName || "").toLowerCase().includes(q) ||
        t.members.some(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.email.toLowerCase().includes(q) ||
            m.domain.toLowerCase().includes(q)
        )
    );
  }, [teams, search]);

  const totalMembers = useMemo(
    () => teams.reduce((sum, t) => sum + t.members.length, 0),
    [teams]
  );
  const uniqueMentors = useMemo(
    () => new Set(teams.map((t) => (t.mentorName || "").trim()).filter(Boolean)).size,
    [teams]
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const live = await fetchInternTeamsFromCloud(true);
      onTeamsChange(live);
      toast.success(`Synced ${live.length} intern team(s)`);
    } catch {
      toast.error("Failed to sync intern teams");
    } finally {
      setRefreshing(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredTeams.length === 0) return;
    const headers = ["Team ID", "Team Name", "Project Focus", "Mentor", "Team Lead", "Members", "Updated At"];
    const rows = filteredTeams.map((t) =>
      [
        t.id,
        t.name,
        t.projectTitle || "",
        t.mentorName || "",
        t.leadEmail || "",
        t.members.map((m) => `${m.name} (${m.domain})`).join("; "),
        formatLocalDateTime(t.updatedAt || t.createdAt),
      ]
        .map((v) => `"${String(v || "").replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csv);
    link.download = `creare-mind-intern-teams-${getLocalIsoDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Exported Intern Teams to CSV");
  };

  const openCreateModal = () => {
    setEditingTeamId(null);
    setTeamName("");
    setTeamProject("");
    setTeamMentor("Gowthaman PR");
    setTeamMemberIds([]);
    setTeamLeadEmail("");
    setMemberSearch("");
    setShowModal(true);
  };

  const openEditModal = (team: InternTeam) => {
    setEditingTeamId(team.id);
    setTeamName(team.name);
    setTeamProject(team.projectTitle || "");
    setTeamMentor(team.mentorName || "Gowthaman PR");
    setTeamLeadEmail(team.leadEmail || "");
    setTeamMemberIds(team.members.map((m) => m.offerId));
    setMemberSearch("");
    setShowModal(true);
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) {
      toast.error("Please enter a Team Name.");
      return;
    }
    if (teamMemberIds.length === 0) {
      toast.error("Select at least one Approved Intern.");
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
    setSaving(true);
    try {
      const existing = editingTeamId ? teams.find((t) => t.id === editingTeamId) : null;
      const fromAccepted = acceptedInterns
        .filter((o) => teamMemberIds.includes(o.id))
        .map((o) => ({
          offerId: o.id,
          internId: o.internId,
          name: o.candidateName,
          email: o.candidateEmail,
          domain: o.domain,
          roleTitle: o.roleTitle,
        }));
      const preservedExisting = (existing?.members || []).filter(
        (m) => teamMemberIds.includes(m.offerId) && !fromAccepted.some((a) => a.offerId === m.offerId)
      );
      const members = [...fromAccepted, ...preservedExisting];

      const record: InternTeam = {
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

      record.rosterRevision = nextRosterRevision(existing ?? null, record);
      const saved = await saveInternTeamToCloud(record);
      onTeamsChange([saved, ...teams.filter((t) => t.id !== saved.id)]);
      recordAdminLog(
        adminEmail,
        editingTeamId ? "Updated Intern Team" : "Created Intern Team",
        "Intern Teams",
        `${saved.name} (${saved.members.length} members)`
      );
      toast.success(`${editingTeamId ? "Updated" : "Created"} team "${saved.name}"`);
      setShowModal(false);
    } catch {
      toast.error("Failed to save team.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTeam = async (team: InternTeam) => {
    if (!confirm(`Delete team "${team.name}"?`)) return;
    onTeamsChange(teams.filter((t) => t.id !== team.id));
    await deleteInternTeamFromCloud(team.id);
    recordAdminLog(adminEmail, "Deleted Intern Team", "Intern Teams", `Deleted ${team.name}`);
    toast.success(`Deleted team "${team.name}"`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-700 mb-1.5">
            <Users className="h-3 w-3" />
            SQUADS · TEAM MANAGEMENT
          </div>
          <div className="mt-1">
            <FernlyRiseTitle text="Intern Teams" />
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            All teams assigned from Approved Interns appear here for project coordination and lead tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={acceptedInterns.length === 0}
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Team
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
            disabled={filteredTeams.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-indigo-700">
            Total Teams
          </p>
          <p className="text-2xl font-bold text-indigo-700 mt-1">{teams.length}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-700">
            Assigned Members
          </p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{totalMembers}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
            Active Mentors
          </p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">{uniqueMentors}</p>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by team ID, name, project, mentor, or member..."
          className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8.5 pr-3 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
        />
      </div>

      {/* Teams List */}
      {filteredTeams.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-12 text-center">
          <Users className="h-9 w-9 text-neutral-300 mx-auto mb-2.5" />
          <p className="text-sm font-semibold text-neutral-800">No intern teams assigned yet</p>
          <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto">
            Assign teams from <span className="font-semibold text-neutral-700">Approved Interns</span> or click{" "}
            <span className="font-semibold text-neutral-700">Create Team</span> above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredTeams.map((team) => (
            <div
              key={team.id}
              className="rounded-xl border border-neutral-200 bg-white p-5 space-y-3 hover:border-neutral-300 transition-colors"
            >
              <div className="flex items-start justify-between gap-3 border-b border-neutral-100 pb-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-neutral-900">{team.name}</h3>
                    {acceptance[team.id]?.rosterKey === teamRosterKey(team) && (
                      acceptance[team.id]?.approved ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Approved
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-600">
                          {acceptance[team.id]?.count}/{REQUIRED_TEAM_ACCEPTANCES} accepted
                        </span>
                      )
                    )}
                    <span className="font-mono text-[10px] rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-600">
                      {team.id}
                    </span>
                    <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                      {team.members.length} {team.members.length === 1 ? "Member" : "Members"}
                    </span>
                  </div>
                  {team.projectTitle && (
                    <p className="text-xs text-neutral-600 mt-1 flex items-center gap-1.5">
                      <Briefcase className="h-3.5 w-3.5 text-neutral-400" />
                      {team.projectTitle}
                    </p>
                  )}
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    {team.mentorName ? `Mentor: ${team.mentorName} · ` : ""}
                    Updated {formatLocalDateTime(team.updatedAt || team.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(team)}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTeam(team)}
                    aria-label={`Delete team ${team.name}`}
                    className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {team.members.map((m) => (
                  <div
                    key={m.offerId}
                    className="flex items-center justify-between gap-3 rounded-lg bg-neutral-50 border border-neutral-200/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-neutral-900 truncate">{m.name}</span>
                        {team.leadEmail === m.email && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                            <UserCheck className="h-3 w-3" />
                            Lead
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-500 truncate flex items-center gap-1">
                        <Mail className="h-3 w-3 text-neutral-400" />
                        {m.email} · {m.domain}
                      </p>
                    </div>
                    <span className="font-mono text-[10px] text-neutral-400 shrink-0">
                      {m.offerId}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Team Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <form
            onSubmit={handleSaveTeam}
            className="w-full max-w-lg rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
              <h3 className="text-base font-bold text-neutral-900">
                {editingTeamId ? "Edit Intern Team" : "Create Intern Team"}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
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
                  placeholder="e.g. Alpha Squad"
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-xs"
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
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Project / Sprint Focus
                </label>
                <input
                  type="text"
                  value={teamProject}
                  onChange={(e) => setTeamProject(e.target.value)}
                  placeholder="e.g. Core API & Frontend Dashboard"
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-neutral-700">
                Members ({teamMemberIds.length} selected)
              </label>
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="Filter approved interns..."
                className="w-full rounded-lg border border-neutral-200 px-3 py-1.5 text-xs"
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
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <p className="font-semibold text-neutral-900 truncate">{o.candidateName}</p>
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
                                  : "bg-neutral-100 text-neutral-600"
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
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                {saving ? "Saving..." : editingTeamId ? "Save Changes" : "Create Team"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
