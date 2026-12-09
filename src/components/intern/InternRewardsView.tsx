import { useEffect, useMemo, useState } from "react";
import { Award, Sparkles, Star, Trophy, RefreshCw } from "lucide-react";
import {
  fetchRewardsForIntern,
  type InternReward,
} from "@/lib/intern-rewards";
import { supabasePublic } from "@/lib/supabase-public";
import { formatLocalDateTime } from "@/lib/date-time";
import { FernlyRiseTitle } from "./fernly-theme";

interface InternRewardsViewProps {
  email: string;
}

const CATEGORY_STYLES: Record<string, string> = {
  Badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Points: "bg-amber-50 text-amber-800 border-amber-200",
  Certificate: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Stipend Bonus": "bg-purple-50 text-purple-700 border-purple-200",
  Shoutout: "bg-sky-50 text-sky-700 border-sky-200",
};

export function InternRewardsView({ email }: InternRewardsViewProps) {
  const cleanEmail = email.trim().toLowerCase();
  const [rewards, setRewards] = useState<InternReward[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadRewards = async () => {
    if (!cleanEmail) {
      setLoading(false);
      return;
    }
    try {
      const list = await fetchRewardsForIntern(cleanEmail);
      setRewards(list);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadRewards();
    if (!cleanEmail) return;

    const channel = supabasePublic
      .channel(`intern_rewards_${cleanEmail.replace(/[^a-z0-9]/g, "_")}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "media",
          filter: "resource_type=eq.intern_reward",
        },
        () => {
          loadRewards();
        }
      )
      .subscribe();

    return () => {
      supabasePublic.removeChannel(channel);
    };
  }, [cleanEmail]);

  const totalPoints = useMemo(
    () => rewards.reduce((sum, r) => sum + (Number(r.points) || 0), 0),
    [rewards]
  );

  return (
    <div className="space-y-6 w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <FernlyRiseTitle text="My Rewards" />
          <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
            Badges, bonus points, certificates, and recognitions awarded by Creare Mind admins.
          </p>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={() => {
            setRefreshing(true);
            loadRewards();
          }}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
              Total Points
            </span>
            <Star className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 text-3xl font-bold text-neutral-900 tabular-nums">
            {totalPoints}
          </p>
          <p className="mt-1 text-xs text-amber-700">Earned across tasks &amp; sprints</p>
        </div>

        <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-br from-blue-50 to-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-blue-800">
              Rewards Earned
            </span>
            <Trophy className="h-4 w-4 text-[#1951fc]" />
          </div>
          <p className="mt-2 text-3xl font-bold text-neutral-900 tabular-nums">
            {rewards.length}
          </p>
          <p className="mt-1 text-xs text-blue-700">Official awards &amp; shoutouts</p>
        </div>

        <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Latest Award
            </span>
            <Sparkles className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-base font-bold text-neutral-900 truncate">
            {rewards[0]?.title || "None yet"}
          </p>
          <p className="mt-1 text-xs text-neutral-500 truncate">
            {rewards[0] ? `By ${rewards[0].awardedBy}` : "Keep shipping great work"}
          </p>
        </div>
      </div>

      {/* Rewards Grid */}
      <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-xs">
        {loading ? (
          <div className="py-12 text-center text-xs text-neutral-500">
            Loading your rewards...
          </div>
        ) : rewards.length === 0 ? (
          <div className="py-14 text-center">
            <Award className="h-10 w-10 text-neutral-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-neutral-800">No rewards received yet</p>
            <p className="text-xs text-neutral-500 mt-1 max-w-md mx-auto">
              When an Admin or Mentor sends you a badge, bonus points, or certificate, it will appear here right away.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rewards.map((reward) => (
              <div
                key={reward.id}
                className="rounded-xl border border-neutral-200 bg-neutral-50/50 p-4 space-y-2.5 hover:border-[#1951fc]/40 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-9 w-9 place-items-center rounded-xl bg-amber-100 text-amber-700 shrink-0">
                      <Trophy className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-neutral-900">{reward.title}</h4>
                      <span
                        className={`mt-0.5 inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                          CATEGORY_STYLES[reward.category] || CATEGORY_STYLES.Badge
                        }`}
                      >
                        {reward.category}
                      </span>
                    </div>
                  </div>
                  {reward.points > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 shrink-0">
                      +{reward.points} pts
                    </span>
                  )}
                </div>

                {reward.message && (
                  <p className="text-xs text-neutral-700 leading-relaxed bg-white rounded-lg border border-neutral-200/70 p-3">
                    {reward.message}
                  </p>
                )}

                <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-1">
                  <span>
                    Awarded by <strong className="text-neutral-700">{reward.awardedBy}</strong>
                  </span>
                  <span className="font-mono">{formatLocalDateTime(reward.awardedAt)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
