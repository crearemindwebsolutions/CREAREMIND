import { useEffect, useMemo, useState } from "react";
import { Award, Plus, RefreshCw, Search, Send, Trash2, Trophy } from "lucide-react";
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
import { formatLocalDateTime } from "@/lib/date-time";
import { recordAdminLog } from "@/lib/admin-logs";

interface AdminRewardsViewProps {
  users: ManagedUser[];
  offerLetters: OfferLetterRecord[];
  adminName?: string;
  adminEmail?: string;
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
  adminName = "Gowthaman PR",
  adminEmail = "admin@crearemind.in",
}: AdminRewardsViewProps) {
  const [rewards, setRewards] = useState<InternReward[]>(() => getStoredRewards());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState("");

  // Form state
  const [recipientEmail, setRecipientEmail] = useState("ALL");
  const [category, setCategory] = useState<RewardCategory>("Badge");
  const [title, setTitle] = useState("");
  const [points, setPoints] = useState("100");
  const [message, setMessage] = useState("");

  const internOptions = useMemo(() => {
    const map = new Map<string, { email: string; name: string; domain: string }>();
    for (const o of offerLetters) {
      if (o.isDeleted || o.status === "revoked") continue;
      const email = (o.candidateEmail || "").trim().toLowerCase();
      if (!email || map.has(email)) continue;
      map.set(email, {
        email,
        name: o.candidateName || email.split("@")[0],
        domain: o.domain || "Intern",
      });
    }
    for (const u of users) {
      if (u.role !== "Intern") continue;
      const email = (u.email || "").trim().toLowerCase();
      if (!email || map.has(email)) continue;
      map.set(email, {
        email,
        name: u.name || email.split("@")[0],
        domain: u.internDetails?.domain || "Intern",
      });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [offerLetters, users]);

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
    setSending(true);
    try {
      const target =
        recipientEmail === "ALL"
          ? { email: "all", name: "All Interns", domain: "All Domains" }
          : internOptions.find((i) => i.email === recipientEmail) || {
              email: recipientEmail,
              name: recipientEmail.split("@")[0],
              domain: "Intern",
            };

      const saved = await saveInternRewardToCloud({
        recipientEmail: target.email,
        recipientName: target.name,
        domain: target.domain,
        title: title.trim(),
        category,
        points: Math.max(0, Number(points) || 0),
        message: message.trim(),
        awardedBy: adminName,
      });

      setRewards((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
      recordAdminLog(
        adminEmail,
        "Sent Intern Reward",
        "Users",
        `Awarded "${saved.title}" (+${saved.points} pts) to ${saved.recipientName}`
      );
      toast.success(`Reward "${saved.title}" sent to ${saved.recipientName}`);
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rewards;
    return rewards.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.recipientName.toLowerCase().includes(q) ||
        r.recipientEmail.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
    );
  }, [rewards, search]);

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
        <div className="flex items-center gap-2 border-b border-neutral-100 pb-3">
          <Plus className="h-4 w-4 text-neutral-800" />
          <h3 className="text-sm font-bold text-neutral-900">Send New Reward</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
              Recipient Intern
            </label>
            <select
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-800"
            >
              <option value="ALL">All Interns ({internOptions.length})</option>
              {internOptions.map((i) => (
                <option key={i.email} value={i.email}>
                  {i.name} ({i.email})
                </option>
              ))}
            </select>
          </div>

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
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sent rewards by title, intern, or category..."
            className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8.5 pr-3 text-xs text-neutral-900"
          />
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
