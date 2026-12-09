import { useEffect, useMemo, useState } from "react";
import { Award, Filter, Layers, Plus, RefreshCw, RotateCcw, Search, Send, Trash2, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { FernlyRiseTitle } from "@/components/admin/corbel-theme";
import {
  deleteInternRewardFromCloud,
  fetchAllRewardsFromCloud,
  getStoredRewards,
  saveInternRewardToCloud,
  type InternReward,
  type RewardCategory,
} from "@/lib/intern-rewards";
import type { ManagedUser } from "@/lib/admin-users";
import type { OfferLetterRecord } from "@/lib/offer-letters";
import type { InternTeam } from "@/lib/intern-teams";
import { formatLocalDateTime } from "@/lib/date-time";
import { recordAdminLog } from "@/lib/admin-logs";

interface AdminRewardsViewProps {
  users: ManagedUser[];
  offerLetters: OfferLetterRecord[];
  teams?: InternTeam[];
  adminName?: string;
  adminEmail?: string;
}

type TargetMode = "ALL" | "ROLE" | "TEAM" | "FILTERED";

interface InternOption {
  email: string;
  name: string;
  domain: string;
  roleTitle: string;
  isSuspended: boolean;
  teamIds: string[];
  teamNames: string[];
}

const CATEGORIES: RewardCategory[] = [
  "Badge",
  "Points",
  "Certificate",
  "Stipend Bonus",
  "Shoutout",
];

export function AdminRewardsView({
  users,
  offerLetters,
  teams = [],
  adminName = "Gowthaman PR",
  adminEmail = "admin@crearemind.in",
}: AdminRewardsViewProps) {
  const [rewards, setRewards] = useState<InternReward[]>(() => getStoredRewards());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);

  // Sent Rewards List Filters
  const [search, setSearch] = useState("");
  const [historyCategoryFilter, setHistoryCategoryFilter] = useState<"ALL" | RewardCategory>("ALL");
  const [historyDomainFilter, setHistoryDomainFilter] = useState("ALL");
  const [historyTargetFilter, setHistoryTargetFilter] = useState<"ALL" | "BROADCAST" | "INDIVIDUAL">("ALL");
  const [historyPointsFilter, setHistoryPointsFilter] = useState<"ALL" | "WITH_POINTS" | "ZERO_POINTS">("ALL");
  const [historySort, setHistorySort] = useState<"NEWEST" | "OLDEST" | "HIGHEST_POINTS">("NEWEST");

  // Send Reward Form state
  const [targetMode, setTargetMode] = useState<TargetMode>("ALL");
  const [selectedRole, setSelectedRole] = useState("ALL");
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [selectedEmails, setSelectedEmails] = useState<string[]>([]);

  // Recipient Filters (for Select Interns mode)
  const [recipientSearch, setRecipientSearch] = useState("");
  const [recipientRoleFilter, setRecipientRoleFilter] = useState("ALL");
  const [recipientTeamFilter, setRecipientTeamFilter] = useState("ALL");
  const [recipientStatusFilter, setRecipientStatusFilter] = useState<"ALL" | "ACTIVE" | "SUSPENDED">("ALL");
  const [recipientRewardedFilter, setRecipientRewardedFilter] = useState<"ALL" | "NEVER" | "REWARDED">("ALL");

  const [category, setCategory] = useState<RewardCategory>("Badge");
  const [title, setTitle] = useState("");
  const [points, setPoints] = useState("100");
  const [message, setMessage] = useState("");

  const activeTeams = useMemo(
    () => teams.filter((t) => t && !t.isDeleted),
    [teams]
  );

  const internOptions = useMemo<InternOption[]>(() => {
    const userByEmail = new Map<string, ManagedUser>();
    for (const u of users) {
      const email = (u.email || "").trim().toLowerCase();
      if (email) userByEmail.set(email, u);
    }

    const teamsByEmail = new Map<string, { ids: string[]; names: string[] }>();
    for (const t of activeTeams) {
      for (const m of t.members || []) {
        const email = (m.email || "").trim().toLowerCase();
        if (!email) continue;
        const entry = teamsByEmail.get(email) || { ids: [], names: [] };
        if (!entry.ids.includes(t.id)) {
          entry.ids.push(t.id);
          entry.names.push(t.name || t.id);
        }
        teamsByEmail.set(email, entry);
      }
    }

    const map = new Map<string, InternOption>();
    for (const o of offerLetters) {
      if (o.isDeleted || o.status === "revoked") continue;
      const email = (o.candidateEmail || "").trim().toLowerCase();
      if (!email || map.has(email)) continue;
      const u = userByEmail.get(email);
      const tInfo = teamsByEmail.get(email);
      map.set(email, {
        email,
        name: o.candidateName || u?.name || email.split("@")[0],
        domain: o.domain || u?.internDetails?.domain || "Intern",
        roleTitle: o.roleTitle || u?.internDetails?.roleTitle || o.domain || "Intern",
        isSuspended: Boolean(u?.isSuspended),
        teamIds: tInfo?.ids || [],
        teamNames: tInfo?.names || [],
      });
    }
    for (const u of users) {
      if (u.role !== "Intern") continue;
      const email = (u.email || "").trim().toLowerCase();
      if (!email || map.has(email)) continue;
      const tInfo = teamsByEmail.get(email);
      map.set(email, {
        email,
        name: u.name || email.split("@")[0],
        domain: u.internDetails?.domain || "Intern",
        roleTitle: u.internDetails?.roleTitle || u.internDetails?.domain || "Intern",
        isSuspended: Boolean(u.isSuspended),
        teamIds: tInfo?.ids || [],
        teamNames: tInfo?.names || [],
      });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [offerLetters, users, activeTeams]);

  const roleOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const i of internOptions) {
      const dom = (i.domain || "Intern").trim();
      counts.set(dom, (counts.get(dom) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([role, count]) => ({ role, count }))
      .sort((a, b) => a.role.localeCompare(b.role));
  }, [internOptions]);

  const rewardedEmailSet = useMemo(() => {
    const set = new Set<string>();
    for (const r of rewards) {
      const em = (r.recipientEmail || "").trim().toLowerCase();
      if (em && em !== "all") set.add(em);
    }
    return set;
  }, [rewards]);

  const filteredInternOptions = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    return internOptions.filter((i) => {
      if (q) {
        const hay = `${i.name} ${i.email} ${i.domain} ${i.roleTitle} ${i.teamNames.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (recipientRoleFilter !== "ALL" && i.domain !== recipientRoleFilter) return false;
      if (recipientTeamFilter === "ANY_TEAM" && i.teamIds.length === 0) return false;
      if (recipientTeamFilter === "NO_TEAM" && i.teamIds.length > 0) return false;
      if (
        recipientTeamFilter !== "ALL" &&
        recipientTeamFilter !== "ANY_TEAM" &&
        recipientTeamFilter !== "NO_TEAM" &&
        !i.teamIds.includes(recipientTeamFilter)
      ) {
        return false;
      }
      if (recipientStatusFilter === "ACTIVE" && i.isSuspended) return false;
      if (recipientStatusFilter === "SUSPENDED" && !i.isSuspended) return false;
      const hasReward = rewardedEmailSet.has(i.email);
      if (recipientRewardedFilter === "NEVER" && hasReward) return false;
      if (recipientRewardedFilter === "REWARDED" && !hasReward) return false;
      return true;
    });
  }, [
    internOptions,
    recipientSearch,
    recipientRoleFilter,
    recipientTeamFilter,
    recipientStatusFilter,
    recipientRewardedFilter,
    rewardedEmailSet,
  ]);

  const roleTargets = useMemo(() => {
    if (selectedRole === "ALL") return internOptions;
    return internOptions.filter((i) => i.domain === selectedRole);
  }, [internOptions, selectedRole]);

  const selectedTeam = useMemo(
    () => activeTeams.find((t) => t.id === selectedTeamId) || activeTeams[0] || null,
    [activeTeams, selectedTeamId]
  );

  const teamTargets = useMemo(() => {
    if (!selectedTeam) return [];
    const byEmail = new Map(internOptions.map((i) => [i.email, i]));
    const deduped = new Map<string, InternOption>();
    for (const m of selectedTeam.members || []) {
      const email = (m.email || "").trim().toLowerCase();
      if (!email || deduped.has(email)) continue;
      deduped.set(
        email,
        byEmail.get(email) || {
          email,
          name: m.name || email.split("@")[0],
          domain: m.domain || "Intern",
          roleTitle: m.roleTitle || m.domain || "Intern",
          isSuspended: false,
          teamIds: [selectedTeam.id],
          teamNames: [selectedTeam.name],
        }
      );
    }
    return Array.from(deduped.values());
  }, [selectedTeam, internOptions]);

  const hasRecipientFilters =
    recipientSearch.trim() !== "" ||
    recipientRoleFilter !== "ALL" ||
    recipientTeamFilter !== "ALL" ||
    recipientStatusFilter !== "ALL" ||
    recipientRewardedFilter !== "ALL";

  const resetRecipientFilters = () => {
    setRecipientSearch("");
    setRecipientRoleFilter("ALL");
    setRecipientTeamFilter("ALL");
    setRecipientStatusFilter("ALL");
    setRecipientRewardedFilter("ALL");
  };

  const loadRewards = async (showToast = false) => {
    try {
      const list = await fetchAllRewardsFromCloud();
      setRewards(list);
      if (showToast) toast.success(`Synced ${list.length} reward(s)`);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadRewards(false);
  }, []);

  const handleSendReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a Reward Title.");
      return;
    }

    const numericPoints = Math.max(0, Number(points) || 0);

    if (targetMode === "ALL") {
      setSending(true);
      try {
        const saved = await saveInternRewardToCloud({
          recipientEmail: "all",
          recipientName: "All Interns",
          domain: "All Domains",
          title: title.trim(),
          category,
          points: numericPoints,
          message: message.trim(),
          awardedBy: adminName,
        });
        setRewards((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
        recordAdminLog(
          adminEmail,
          "Sent Intern Reward",
          "Users",
          `Awarded "${saved.title}" (+${saved.points} pts) to All Interns`
        );
        toast.success(`Reward "${saved.title}" sent to All Interns`);
        setTitle("");
        setMessage("");
      } catch {
        toast.error("Failed to send reward");
      } finally {
        setSending(false);
      }
      return;
    }

    let targets: InternOption[] = [];
    let targetSummary = "";

    if (targetMode === "ROLE") {
      targets = roleTargets;
      targetSummary =
        selectedRole === "ALL"
          ? `All Roles (${targets.length} interns)`
          : `Role "${selectedRole}" (${targets.length} interns)`;
    } else if (targetMode === "TEAM") {
      targets = teamTargets;
      targetSummary = selectedTeam
        ? `Team "${selectedTeam.name}" (${targets.length} members)`
        : "Selected Team";
    } else {
      const byEmail = new Map(internOptions.map((i) => [i.email, i]));
      targets = selectedEmails
        .map((em) => byEmail.get(em))
        .filter((x): x is InternOption => Boolean(x));
      targetSummary = `${targets.length} selected intern(s)`;
    }

    if (targets.length === 0) {
      toast.error("No matching interns selected to receive this reward.");
      return;
    }

    setSending(true);
    try {
      const savedList = await Promise.all(
        targets.map((target) =>
          saveInternRewardToCloud({
            recipientEmail: target.email,
            recipientName: target.name,
            domain: target.domain,
            title: title.trim(),
            category,
            points: numericPoints,
            message: message.trim(),
            awardedBy: adminName,
          })
        )
      );

      setRewards((prev) => {
        const savedIds = new Set(savedList.map((s) => s.id));
        return [...savedList, ...prev.filter((r) => !savedIds.has(r.id))];
      });
      recordAdminLog(
        adminEmail,
        "Sent Intern Reward",
        "Users",
        `Awarded "${title.trim()}" (+${numericPoints} pts) to ${targetSummary}`
      );
      toast.success(`Reward "${title.trim()}" sent to ${targetSummary}`);
      setTitle("");
      setMessage("");
    } catch {
      toast.error("Failed to send reward");
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (reward: InternReward) => {
    await deleteInternRewardFromCloud(reward);
    setRewards((prev) => prev.filter((r) => r.id !== reward.id));
    toast.success(`Removed reward "${reward.title}"`);
  };

  const historyDomainOptions = useMemo(() => {
    return Array.from(
      new Set(rewards.map((r) => (r.domain || "").trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
  }, [rewards]);

  const hasHistoryFilters =
    search.trim() !== "" ||
    historyCategoryFilter !== "ALL" ||
    historyDomainFilter !== "ALL" ||
    historyTargetFilter !== "ALL" ||
    historyPointsFilter !== "ALL" ||
    historySort !== "NEWEST";

  const resetHistoryFilters = () => {
    setSearch("");
    setHistoryCategoryFilter("ALL");
    setHistoryDomainFilter("ALL");
    setHistoryTargetFilter("ALL");
    setHistoryPointsFilter("ALL");
    setHistorySort("NEWEST");
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rewards.filter((r) => {
      if (historyCategoryFilter !== "ALL" && r.category !== historyCategoryFilter) {
        return false;
      }
      if (historyDomainFilter !== "ALL" && (r.domain || "") !== historyDomainFilter) {
        return false;
      }
      const isBroadcast = (r.recipientEmail || "").trim().toLowerCase() === "all";
      if (historyTargetFilter === "BROADCAST" && !isBroadcast) return false;
      if (historyTargetFilter === "INDIVIDUAL" && isBroadcast) return false;
      if (historyPointsFilter === "WITH_POINTS" && (Number(r.points) || 0) <= 0) {
        return false;
      }
      if (historyPointsFilter === "ZERO_POINTS" && (Number(r.points) || 0) > 0) {
        return false;
      }
      if (q) {
        return (
          r.title.toLowerCase().includes(q) ||
          r.recipientName.toLowerCase().includes(q) ||
          r.recipientEmail.toLowerCase().includes(q) ||
          r.category.toLowerCase().includes(q) ||
          (r.domain || "").toLowerCase().includes(q) ||
          (r.message || "").toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (historySort === "OLDEST") return (a.awardedAt || 0) - (b.awardedAt || 0);
      if (historySort === "HIGHEST_POINTS") return (b.points || 0) - (a.points || 0);
      return (b.awardedAt || 0) - (a.awardedAt || 0);
    });
  }, [
    rewards,
    search,
    historyCategoryFilter,
    historyDomainFilter,
    historyTargetFilter,
    historyPointsFilter,
    historySort,
  ]);

  const totalPointsAwarded = useMemo(
    () => rewards.reduce((sum, r) => sum + (Number(r.points) || 0), 0),
    [rewards]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 mb-1.5">
            <Trophy className="h-3 w-3" />
            RECOGNITION &amp; REWARDS
          </div>
          <div className="mt-1">
            <FernlyRiseTitle text="Intern Rewards" />
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            Send badges, bonus points, certificates, and shoutouts directly to interns&apos; My Rewards tab.
          </p>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => {
            setRefreshing(true);
            loadRewards(true);
          }}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-amber-800">
            Total Rewards Sent
          </p>
          <p className="text-2xl font-bold text-amber-800 mt-1">{rewards.length}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
            Points Awarded
          </p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">{totalPointsAwarded}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4 col-span-2 lg:col-span-1">
          <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
            Eligible Interns
          </p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">{internOptions.length}</p>
        </div>
      </div>

      {/* Send Reward Form */}
      <form
        onSubmit={handleSendReward}
        className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-100 pb-3">
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-neutral-800" />
            <h3 className="text-sm font-bold text-neutral-900">Send New Reward</h3>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-neutral-200 bg-neutral-50 p-1">
            {(
              [
                { id: "ALL", label: `All Interns (${internOptions.length})` },
                { id: "ROLE", label: "By Role / Domain" },
                { id: "TEAM", label: `By Team (${activeTeams.length})` },
                { id: "FILTERED", label: `Filter & Select (${selectedEmails.length})` },
              ] as Array<{ id: TargetMode; label: string }>
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setTargetMode(mode.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                  targetMode === mode.id
                    ? "bg-neutral-900 text-white shadow-xs"
                    : "text-neutral-600 hover:text-neutral-900"
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Target Selector Area */}
        {targetMode === "ROLE" && (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-neutral-800">
                <Layers className="h-3.5 w-3.5 text-neutral-500" />
                Select Role / Domain
              </label>
              <span className="text-[11px] font-medium text-neutral-600">
                Will send to <strong>{roleTargets.length}</strong> intern(s)
              </span>
            </div>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value)}
              className="w-full sm:max-w-md rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-800"
            >
              <option value="ALL">All Roles / Domains ({internOptions.length} interns)</option>
              {roleOptions.map((opt) => (
                <option key={opt.role} value={opt.role}>
                  {opt.role} ({opt.count} intern{opt.count === 1 ? "" : "s"})
                </option>
              ))}
            </select>
            {roleTargets.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-1">
                {roleTargets.map((i) => (
                  <span
                    key={i.email}
                    className="rounded-md border border-neutral-200 bg-white px-2 py-0.5 text-[11px] text-neutral-700"
                  >
                    {i.name} ({i.domain})
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {targetMode === "TEAM" && (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-neutral-800">
                <Users className="h-3.5 w-3.5 text-neutral-500" />
                Select Intern Team
              </label>
              <span className="text-[11px] font-medium text-neutral-600">
                Will send to <strong>{teamTargets.length}</strong> team member(s)
              </span>
            </div>
            {activeTeams.length === 0 ? (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                No intern teams created yet. Create a team in the Intern Teams section first.
              </p>
            ) : (
              <>
                <select
                  value={selectedTeam?.id || ""}
                  onChange={(e) => setSelectedTeamId(e.target.value)}
                  className="w-full sm:max-w-md rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-800"
                >
                  {activeTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.id}) — {t.members?.length || 0} member(s)
                    </option>
                  ))}
                </select>
                {teamTargets.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pt-1">
                    {teamTargets.map((m) => (
                      <span
                        key={m.email}
                        className="rounded-md border border-neutral-200 bg-white px-2 py-0.5 text-[11px] text-neutral-700"
                      >
                        {m.name} ({m.domain})
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {targetMode === "FILTERED" && (
          <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Filter className="h-3.5 w-3.5 text-neutral-500" />
                <span className="text-xs font-bold text-neutral-800">
                  Filter &amp; Select Interns ({selectedEmails.length} selected · {filteredInternOptions.length} of {internOptions.length} shown)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {hasRecipientFilters && (
                  <button
                    type="button"
                    onClick={resetRecipientFilters}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset Filters
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedEmails(filteredInternOptions.map((i) => i.email))}
                  disabled={filteredInternOptions.length === 0}
                  className="rounded-lg bg-neutral-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-neutral-800 disabled:opacity-40 cursor-pointer"
                >
                  Select Filtered ({filteredInternOptions.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const filteredSet = new Set(filteredInternOptions.map((i) => i.email));
                    setSelectedEmails((prev) => prev.filter((em) => !filteredSet.has(em)));
                  }}
                  disabled={filteredInternOptions.length === 0}
                  className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                >
                  Deselect Filtered
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedEmails([])}
                  className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                >
                  Clear All
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              <div className="relative sm:col-span-2 lg:col-span-1">
                <Search className="h-3.5 w-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recipientSearch}
                  onChange={(e) => setRecipientSearch(e.target.value)}
                  placeholder="Search intern, email, team..."
                  className="w-full rounded-lg border border-neutral-200 bg-white pl-8 pr-2.5 py-1.5 text-xs text-neutral-800"
                />
              </div>

              <select
                value={recipientRoleFilter}
                onChange={(e) => setRecipientRoleFilter(e.target.value)}
                aria-label="Filter by Role"
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-700"
              >
                <option value="ALL">All Roles ({roleOptions.length})</option>
                {roleOptions.map((opt) => (
                  <option key={opt.role} value={opt.role}>
                    {opt.role} ({opt.count})
                  </option>
                ))}
              </select>

              <select
                value={recipientTeamFilter}
                onChange={(e) => setRecipientTeamFilter(e.target.value)}
                aria-label="Filter by Team"
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-700"
              >
                <option value="ALL">All Teams</option>
                <option value="ANY_TEAM">Assigned to Any Team</option>
                <option value="NO_TEAM">Not in Any Team</option>
                {activeTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.members?.length || 0})
                  </option>
                ))}
              </select>

              <select
                value={recipientStatusFilter}
                onChange={(e) => setRecipientStatusFilter(e.target.value as any)}
                aria-label="Filter by Account Status"
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-700"
              >
                <option value="ALL">All Account Status</option>
                <option value="ACTIVE">Active Accounts</option>
                <option value="SUSPENDED">On Hold / Suspended</option>
              </select>

              <select
                value={recipientRewardedFilter}
                onChange={(e) => setRecipientRewardedFilter(e.target.value as any)}
                aria-label="Filter by Reward History"
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-700"
              >
                <option value="ALL">All Reward History</option>
                <option value="NEVER">Never Rewarded Yet</option>
                <option value="REWARDED">Already Rewarded</option>
              </select>
            </div>

            {filteredInternOptions.length === 0 ? (
              <div className="rounded-lg border border-dashed border-neutral-300 bg-white p-4 text-center text-xs text-neutral-500">
                No interns match your filters.
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto pr-1">
                {filteredInternOptions.map((i) => {
                  const selected = selectedEmails.includes(i.email);
                  return (
                    <button
                      key={i.email}
                      type="button"
                      onClick={() =>
                        setSelectedEmails((prev) =>
                          selected ? prev.filter((x) => x !== i.email) : [...prev, i.email]
                        )
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                        selected
                          ? "bg-neutral-900 text-white border-neutral-900"
                          : "bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400"
                      }`}
                    >
                      {i.name} ({i.domain})
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Reward Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as RewardCategory)}
              className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-800"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Reward Title *
            </label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Sprint Top Performer"
              className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs text-neutral-900"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Bonus Points
            </label>
            <input
              type="number"
              min={0}
              value={points}
              onChange={(e) => setPoints(e.target.value)}
              placeholder="100"
              className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs text-neutral-900"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
            Message / Reason
          </label>
          <textarea
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write an appreciation note or achievement details..."
            className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs text-neutral-900"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            {sending ? "Sending..." : "Send Reward"}
          </button>
        </div>
      </form>

      {/* Sent Rewards List */}
      <div className="space-y-3">
        <div className="rounded-2xl border border-neutral-200 bg-white p-3.5 shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-neutral-800 flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-neutral-500" />
              Sent Rewards History ({filtered.length} of {rewards.length})
            </span>
            {hasHistoryFilters && (
              <button
                type="button"
                onClick={resetHistoryFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-600 hover:bg-neutral-100 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Filters
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
            <div className="relative sm:col-span-2 lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, intern, email, role..."
                className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8.5 pr-3 text-xs text-neutral-900"
              />
            </div>

            <select
              value={historyCategoryFilter}
              onChange={(e) => setHistoryCategoryFilter(e.target.value as any)}
              aria-label="Filter history by Category"
              className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-700"
            >
              <option value="ALL">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={historyDomainFilter}
              onChange={(e) => setHistoryDomainFilter(e.target.value)}
              aria-label="Filter history by Role"
              className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-700"
            >
              <option value="ALL">All Roles / Domains</option>
              {historyDomainOptions.map((dom) => (
                <option key={dom} value={dom}>
                  {dom}
                </option>
              ))}
            </select>

            <select
              value={historyTargetFilter}
              onChange={(e) => setHistoryTargetFilter(e.target.value as any)}
              aria-label="Filter history by Target Type"
              className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-700"
            >
              <option value="ALL">All Recipients</option>
              <option value="BROADCAST">Broadcast (All Interns)</option>
              <option value="INDIVIDUAL">Individual / Role / Team</option>
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={historyPointsFilter}
                onChange={(e) => setHistoryPointsFilter(e.target.value as any)}
                aria-label="Filter history by Points"
                className="rounded-lg border border-neutral-200 bg-white px-2 py-2 text-xs text-neutral-700"
              >
                <option value="ALL">All Points</option>
                <option value="WITH_POINTS">&gt; 0 Pts</option>
                <option value="ZERO_POINTS">0 Pts</option>
              </select>

              <select
                value={historySort}
                onChange={(e) => setHistorySort(e.target.value as any)}
                aria-label="Sort history"
                className="rounded-lg border border-neutral-200 bg-white px-2 py-2 text-xs text-neutral-700"
              >
                <option value="NEWEST">Newest</option>
                <option value="OLDEST">Oldest</option>
                <option value="HIGHEST_POINTS">Top Pts</option>
              </select>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-neutral-200 bg-white shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-xs text-neutral-500">
              Loading sent rewards...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center">
              <Award className="h-8 w-8 text-neutral-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-neutral-800">No rewards sent yet</p>
              <p className="text-xs text-neutral-500 mt-1">
                Use the form above to send a reward to any intern.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-neutral-100">
              {filtered.map((r) => (
                <div
                  key={r.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-50/70"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-neutral-900">{r.title}</span>
                      <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        {r.category}
                      </span>
                      {r.points > 0 && (
                        <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-800">
                          +{r.points} pts
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-neutral-600">
                      To: <strong className="text-neutral-900">{r.recipientName}</strong> ({r.recipientEmail}) &bull; {formatLocalDateTime(r.awardedAt)}
                    </p>
                    {r.message && <p className="text-xs text-neutral-500">{r.message}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(r)}
                    title="Remove reward"
                    className="self-start sm:self-center rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 p-2 text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
