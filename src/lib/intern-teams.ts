import { supabasePublic } from "@/lib/supabase-public";
import {
  addLocalDeletedId,
  deleteCloudMediaRecord,
  getLocalDeletedIds,
} from "@/lib/deletion-sync";

export interface InternTeamMember {
  offerId: string;
  internId?: string;
  name: string;
  email: string;
  domain: string;
  roleTitle: string;
}

export interface InternTeam {
  id: string; // e.g. "TEAM-1042"
  name: string;
  projectTitle?: string;
  leadEmail?: string;
  mentorName?: string;
  notes?: string;
  members: InternTeamMember[];
  createdAt: number;
  updatedAt: number;
  isDeleted?: boolean;
  rosterRevision?: string | undefined;
}

const STORAGE_KEY = "creare_intern_teams";
const DELETED_TEAMS_KEY = "creare_deleted_intern_teams";

export function getStoredInternTeams(): InternTeam[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as InternTeam[];
    const deleted = new Set(getLocalDeletedIds(DELETED_TEAMS_KEY));
    return Array.isArray(parsed)
      ? parsed.filter((t) => t && !t.isDeleted && !deleted.has(t.id))
      : [];
  } catch {
    return [];
  }
}

export function saveStoredInternTeams(teams: InternTeam[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(teams));
  } catch {
    // Ignore storage quota errors
  }
}

const TEAMS_CACHE_TTL_MS = 30_000;
let inFlightTeamsFetch: Promise<InternTeam[]> | null = null;
let cachedTeamsResult: { data: InternTeam[]; at: number } | null = null;

export async function fetchInternTeamsFromCloud(force = false): Promise<InternTeam[]> {
  const isTestEnv = typeof import.meta !== "undefined" && (import.meta as any).env?.MODE === "test";
  if (!isTestEnv && !force && cachedTeamsResult && Date.now() - cachedTeamsResult.at < TEAMS_CACHE_TTL_MS) {
    return cachedTeamsResult.data;
  }
  if (!force && inFlightTeamsFetch) {
    return inFlightTeamsFetch;
  }

  inFlightTeamsFetch = (async () => {
    try {
      let { data, error } = await supabasePublic
        .from("media")
        .select("url, created_at")
        .eq("resource_type", "intern_team")
        .order("created_at", { ascending: false });

      if (error) {
        await new Promise((r) => setTimeout(r, 350));
        ({ data, error } = await supabasePublic
          .from("media")
          .select("url, created_at")
          .eq("resource_type", "intern_team")
          .order("created_at", { ascending: false }));
      }
      if (error) {
        throw new Error(error.message || "Failed to fetch intern teams");
      }

      const seen = new Set<string>();
      const localDeleted = new Set(getLocalDeletedIds(DELETED_TEAMS_KEY));
      const cloudDeleted = new Set<string>();
      const candidates: InternTeam[] = [];

      if (!error && Array.isArray(data)) {
        for (const row of data) {
          if (!row.url) continue;
          try {
            const parsed = JSON.parse(row.url) as InternTeam;
            if (!parsed?.id) continue;
            if (parsed.isDeleted) {
              cloudDeleted.add(parsed.id);
              addLocalDeletedId(DELETED_TEAMS_KEY, parsed.id);
              continue;
            }
            if (!seen.has(parsed.id)) {
              seen.add(parsed.id);
              candidates.push(parsed);
            }
          } catch {
            // Ignore malformed team JSON
          }
        }
      }

      // Self-heal: if a team was deleted locally before cloud tombstone sync existed,
      // push its tombstone to cloud now so other admins also stop seeing it.
      for (const t of candidates) {
        if (localDeleted.has(t.id) && !cloudDeleted.has(t.id)) {
          void deleteCloudMediaRecord(supabasePublic, {
            publicId: `CREARE_TEAM_${t.id}`,
            resourceType: "intern_team",
            payload: { id: t.id, isDeleted: true, deletedAt: Date.now() },
            deletedFilename: `deleted-team-${t.id}`,
          });
        }
      }

      const list = candidates.filter((t) => !localDeleted.has(t.id) && !cloudDeleted.has(t.id));

      const sorted = list.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
      saveStoredInternTeams(sorted);
      cachedTeamsResult = { data: sorted, at: Date.now() };
      return sorted;
    } catch {
      return getStoredInternTeams();
    } finally {
      inFlightTeamsFetch = null;
    }
  })();

  return inFlightTeamsFetch;
}

export async function saveInternTeamToCloud(team: InternTeam): Promise<InternTeam> {
  cachedTeamsResult = null;
  const updated: InternTeam = {
    ...team,
    name: team.name.trim(),
    updatedAt: Date.now(),
  };

  const current = getStoredInternTeams();
  saveStoredInternTeams([updated, ...current.filter((t) => t.id !== updated.id)]);

  try {
    const pubId = `CREARE_TEAM_${updated.id}`;
    try {
      const delQuery = supabasePublic.from("media").delete?.();
      if (delQuery?.eq) await delQuery.eq("public_id", pubId);
    } catch {
      // Ignore delete error before insert
    }
    const insertRes = await supabasePublic.from("media").insert({
      public_id: pubId,
      resource_type: "intern_team",
      url: JSON.stringify(updated),
      original_filename: updated.name,
    });
    if (insertRes?.error) {
      throw new Error(insertRes.error.message || "Failed to save intern team to cloud");
    }
  } catch (err) {
    console.warn("Failed to save intern team to cloud:", err);
    throw err;
  }

  return updated;
}

export function markInternTeamDeletedLocally(teamId: string): void {
  cachedTeamsResult = null;
  const cleanId = teamId.trim();
  if (!cleanId) return;
  addLocalDeletedId(DELETED_TEAMS_KEY, cleanId);
  const current = getStoredInternTeams().filter((t) => t.id !== cleanId);
  saveStoredInternTeams(current);
}

export async function deleteInternTeamFromCloud(teamId: string): Promise<void> {
  const cleanId = teamId.trim();
  markInternTeamDeletedLocally(cleanId);
  await deleteCloudMediaRecord(supabasePublic, {
    publicId: `CREARE_TEAM_${cleanId}`,
    resourceType: "intern_team",
    payload: { id: cleanId, isDeleted: true, deletedAt: Date.now() },
    deletedFilename: `deleted-team-${cleanId}`,
  });
}

/** Returns the existing team an intern belongs to (by offerId or email), excluding `excludeTeamId`. */
export function findAssignedTeamForMember(
  teams: InternTeam[],
  offerId: string,
  email: string,
  excludeTeamId?: string | null
): InternTeam | undefined {
  const cleanEmail = email.trim().toLowerCase();
  return teams.find(
    (t) =>
      (!excludeTeamId || t.id !== excludeTeamId) &&
      t.members.some(
        (m) =>
          (Boolean(offerId) && m.offerId === offerId) ||
          (cleanEmail && (m.email || "").trim().toLowerCase() === cleanEmail)
      )
  );
}
