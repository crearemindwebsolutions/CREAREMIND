import { createHash } from "node:crypto";
import type { Pool } from "pg";
import { getCloudSqlPool } from "./server-gcp-db";
import { verifyAdminRequest, verifySessionUser } from "./server-email";
import type { InternTeam } from "./intern-teams";
import { summarizeTeamAcceptance, teamRosterKey } from "./team-acceptance";

const path = "crearemind_private.intern_team_acceptances";
const initializations = new WeakMap<Pool, Promise<void>>();

function ensureTable(pool: Pool) {
  const cached = initializations.get(pool);
  if (cached) return cached;
  const promise = (async () => {
    const db = await pool.connect();
    try {
      const existing = await db.query("SELECT to_regclass($1) AS name", [path]);
      if (existing.rows[0]?.name) return;
      await db.query("BEGIN");
      await db.query("SELECT pg_advisory_xact_lock(910244175)");
      const schema = await db.query("SELECT to_regnamespace($1) AS name", ["crearemind_private"]);
      if (!schema.rows[0]?.name) await db.query("CREATE SCHEMA IF NOT EXISTS crearemind_private");
      await db.query(`CREATE TABLE IF NOT EXISTS ${path} (
        roster_hash text NOT NULL,
        email text NOT NULL,
        accepted_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (roster_hash, email)
      )`);
      await db.query("COMMIT");
    } catch (error) {
      await db.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      db.release();
    }
  })();
  initializations.set(pool, promise);
  void promise.catch(() => initializations.delete(pool));
  return promise;
}

function hash(team: InternTeam) {
  return createHash("sha256").update(teamRosterKey(team)).digest("hex");
}

export function readTeams(rows: readonly { url: string }[]) {
  const teams = new Map<string, InternTeam>();
  const deleted = new Set<string>();
  for (const { url } of rows) {
    try {
      const team = JSON.parse(url) as InternTeam;
      if (!team || typeof team.id !== "string") continue;
      if (team.isDeleted) deleted.add(team.id);
      else if (Array.isArray(team.members) && typeof team.createdAt === "number" &&
        team.members.every((m) => typeof m?.email === "string" && typeof m?.offerId === "string") &&
        !teams.has(team.id)) teams.set(team.id, team);
    } catch {
      // Ignore malformed team records, as the roster views do.
    }
  }
  for (const id of deleted) teams.delete(id);
  return teams;
}

export async function handleInternTeamAcceptance(request: Request, env?: unknown): Promise<Response> {
  const url = new URL(request.url);
  const adminView = url.searchParams.get("admin") === "1";
  const reply = (body: unknown, status = 200) => Response.json(body, {
    status, headers: { "Cache-Control": "private, no-store", Vary: "Authorization" },
  });
  if (request.method !== "GET" && (request.method !== "POST" || adminView)) {
    return reply({ error: "Method not allowed" }, 405);
  }
  const teamId = url.searchParams.get("teamId") ?? "";
  if (!adminView && !/^TEAM-\d{1,12}$/.test(teamId)) return reply({ error: "Invalid team" }, 400);
  try {
    let caller: string | undefined;
    if (adminView) {
      const auth = await verifyAdminRequest(request, env);
      if ("status" in auth) return reply({ error: auth.reason }, auth.status);
    } else {
      const auth = await verifySessionUser(request, env);
      if ("status" in auth) return reply({ error: auth.reason }, auth.status);
      caller = auth.user.email!.trim().toLowerCase();
    }
    let submittedKey: unknown;
    if (request.method === "POST") {
      const body = await request.text();
      if (body.length > 12000) return reply({ error: "Invalid request" }, 400);
      try {
        submittedKey = (JSON.parse(body) as { rosterKey?: unknown } | null)?.rosterKey;
      } catch {
        return reply({ error: "Invalid request" }, 400);
      }
      if (typeof submittedKey !== "string") return reply({ error: "Invalid roster" }, 400);
    }
    const pool = getCloudSqlPool(env as Record<string, unknown> | undefined);
    if (!pool) return reply({ error: "Team acceptance unavailable" }, 503);
    const result = adminView
      ? await pool.query<{ url: string }>(
          "SELECT url FROM public.media WHERE resource_type = 'intern_team' ORDER BY created_at DESC, id DESC",
        )
      : await pool.query<{ url: string }>(
          `SELECT url FROM public.media WHERE resource_type = 'intern_team'
           AND (public_id = $1 OR left(public_id, length($1) + 6) = $1 || '__DEL_')
           ORDER BY created_at DESC, id DESC`,
          [`CREARE_TEAM_${teamId}`],
        );
    const teams = readTeams(result.rows);
    const team = teams.get(teamId);
    if (!adminView && (!team || !caller || !team.members.some((m) => m.email.trim().toLowerCase() === caller))) {
      return reply({ error: "Team is not assigned to your account" }, 403);
    }
    if (request.method === "POST" && team && submittedKey !== teamRosterKey(team)) {
      return reply({ error: "Team changed. Refresh My Team and try again." }, 409);
    }
    await ensureTable(pool);
    if (request.method === "POST" && team && caller) {
      // Each authenticated member has an independent row. Retries and simultaneous votes never overwrite others.
      await pool.query(`INSERT INTO ${path} (roster_hash, email) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [
        hash(team), caller,
      ]);
    }
    const relevant = adminView ? [...teams.values()] : team ? [team] : [];
    const ids = relevant.map(hash);
    const votes = ids.length ? (await pool.query<{ roster_hash: string; email: string }>(
      `SELECT roster_hash, email FROM ${path} WHERE roster_hash = ANY($1::text[])`, [ids],
    )).rows : [];
    const byRoster = new Map<string, string[]>();
    for (const vote of votes) {
      const emails = byRoster.get(vote.roster_hash) ?? [];
      emails.push(vote.email);
      byRoster.set(vote.roster_hash, emails);
    }
    const view = (record: InternTeam) => summarizeTeamAcceptance(record, byRoster.get(hash(record)) ?? [], caller);
    return adminView
      ? reply({ teams: Object.fromEntries(relevant.map((record) => [record.id, view(record)])) })
      : reply(view(team!));
  } catch {
    return reply({ error: "Team acceptance unavailable. Try again shortly." }, 503);
  }
}
