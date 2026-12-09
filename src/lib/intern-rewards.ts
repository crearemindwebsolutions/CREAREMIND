import { supabasePublic } from "@/lib/supabase-public";
import { generateUniqueId } from "@/lib/user-id";

export type RewardCategory =
  | "Badge"
  | "Points"
  | "Certificate"
  | "Stipend Bonus"
  | "Shoutout";

export interface InternReward {
  id: string;
  recipientEmail: string; // lowercase email or "ALL"
  recipientName: string;
  domain?: string;
  title: string;
  category: RewardCategory;
  points: number;
  message: string;
  awardedBy: string;
  awardedAt: number;
  isDeleted?: boolean;
}

const STORAGE_KEY = "creare_intern_rewards_v1";

export function getStoredRewards(): InternReward[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as InternReward[];
    return Array.isArray(parsed) ? parsed.filter((r) => r && !r.isDeleted) : [];
  } catch {
    return [];
  }
}

export function saveStoredRewards(rewards: InternReward[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rewards));
  } catch {
    // ignore storage errors
  }
}

function dedupeRewards(rows: InternReward[]): InternReward[] {
  const seen = new Set<string>();
  const out: InternReward[] = [];
  for (const r of rows) {
    if (!r || !r.id) continue;
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    if (r.isDeleted) continue;
    out.push(r);
  }
  return out.sort((a, b) => (b.awardedAt || 0) - (a.awardedAt || 0));
}

export async function fetchAllRewardsFromCloud(): Promise<InternReward[]> {
  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url, created_at")
      .eq("resource_type", "intern_reward")
      .order("created_at", { ascending: false });

    if (!error && Array.isArray(data)) {
      const parsed: InternReward[] = [];
      for (const row of data) {
        if (!row?.url) continue;
        try {
          const obj = JSON.parse(row.url) as InternReward;
          if (obj?.id) parsed.push(obj);
        } catch {}
      }
      const deduped = dedupeRewards(parsed);
      saveStoredRewards(deduped);
      return deduped;
    }
  } catch {}
  return getStoredRewards();
}

export async function fetchRewardsForIntern(email: string): Promise<InternReward[]> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];
  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url, created_at")
      .eq("resource_type", "intern_reward")
      .in("original_filename", [cleanEmail, "all"])
      .order("created_at", { ascending: false });

    if (!error && Array.isArray(data)) {
      const parsed: InternReward[] = [];
      for (const row of data) {
        if (!row?.url) continue;
        try {
          const obj = JSON.parse(row.url) as InternReward;
          if (obj?.id) parsed.push(obj);
        } catch {}
      }
      return dedupeRewards(parsed);
    }
  } catch {}
  return getStoredRewards().filter(
    (r) => r.recipientEmail === cleanEmail || r.recipientEmail === "all"
  );
}

export async function saveInternRewardToCloud(
  input: Omit<InternReward, "id" | "awardedAt"> & { id?: string; awardedAt?: number }
): Promise<InternReward> {
  const existingIds = getStoredRewards().map((r) => r.id);
  const cleanEmail = input.recipientEmail.trim().toLowerCase();
  const reward: InternReward = {
    ...input,
    id: input.id || generateUniqueId("REW-", existingIds, 6),
    recipientEmail: cleanEmail,
    awardedAt: input.awardedAt || Date.now(),
  };

  try {
    await supabasePublic
      .from("media")
      .delete()
      .eq("public_id", `CREARE_REWARD_${reward.id}`);
  } catch {}

  try {
    await supabasePublic.from("media").insert({
      public_id: `CREARE_REWARD_${reward.id}`,
      resource_type: "intern_reward",
      url: JSON.stringify(reward),
      original_filename: cleanEmail,
    });
  } catch {}

  const current = getStoredRewards();
  saveStoredRewards(dedupeRewards([reward, ...current]));
  return reward;
}

export async function deleteInternRewardFromCloud(
  reward: InternReward
): Promise<void> {
  const cleanEmail = reward.recipientEmail.trim().toLowerCase();
  const tombstone: InternReward = {
    ...reward,
    isDeleted: true,
    awardedAt: Date.now(),
  };

  try {
    await supabasePublic
      .from("media")
      .delete()
      .eq("public_id", `CREARE_REWARD_${reward.id}`);
  } catch {}

  try {
    await supabasePublic.from("media").insert({
      public_id: `CREARE_REWARD_${reward.id}`,
      resource_type: "intern_reward",
      url: JSON.stringify(tombstone),
      original_filename: cleanEmail,
    });
  } catch {}

  const current = getStoredRewards().filter((r) => r.id !== reward.id);
  saveStoredRewards(current);
}
