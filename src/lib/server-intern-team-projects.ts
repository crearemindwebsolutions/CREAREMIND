import { getCloudSqlPool } from "./server-gcp-db";
import { verifyAdminRequest, verifySessionUser } from "./server-email";
import { decryptProjectBrief, matchingProjectBrief } from "./server-project-briefs";
import type { AssignedTeamProject } from "./assigned-team-projects";

const normalize = (value: unknown): string =>
  typeof value === "string" ? value.trim().toLowerCase() : "";

/** Project titles are released only for the authenticated member's current team(s). */
export function resolveAssignedTeamProjects(
  rows: readonly { url: string }[],
  email: string,
): AssignedTeamProject[] {
  const caller = normalize(email);
  if (!caller) return [];
  // Reserve the newest record for each team even if its unrelated metadata
  // is incomplete. Never use an older roster to resurrect membership.
  const latest = new Map<string, { id: string; name?: unknown; projectTitle?: unknown; members?: unknown }>();
  const deleted = new Set<string>();
  for (const row of rows) {
    try {
      const team = JSON.parse(row.url);
      if (typeof team?.id !== "string" || !/^TEAM-\d{1,12}$/.test(team.id)) continue;
      if (team.isDeleted) deleted.add(team.id);
      if (!latest.has(team.id)) latest.set(team.id, team);
    } catch { /* invalid row */ }
  }
  return [...latest.values()].flatMap((team) => {
    if (deleted.has(team.id) || typeof team.projectTitle !== "string" ||
        !team.projectTitle.trim() || !Array.isArray(team.members) ||
        !team.members.some((member) => normalize(member?.email) === caller)) return [];
    return [{ teamId: team.id, teamName: typeof team.name === "string" ? team.name : "",
      projectTitle: team.projectTitle.trim() }];
  });
}

export async function handleInternTeamProjects(request: Request, env?: unknown): Promise<Response> {
  const reply = (body: unknown, status = 200) =>
    Response.json(body, {
      status,
      headers: { "Cache-Control": "private, no-store", Vary: "Authorization" },
    });
  if (request.method !== "GET" && request.method !== "POST") return reply({}, 405);
  const url = new URL(request.url);
  const brief = url.pathname === "/api/intern-team-project-brief";
  const teamId = url.searchParams.get("teamId") ?? "";
  if (brief && !/^TEAM-\d{1,12}$/.test(teamId)) return reply({}, 400);

  try {
    let caller: string;
    if (request.method === "POST") {
      // Only an authenticated administrator can see a different intern's assignments
      // through the existing read-only preview.
      const auth = await verifyAdminRequest(request, env);
      if ("status" in auth) return reply({}, auth.status);
      const raw = await request.text();
      if (raw.length > 512) return reply({}, 400);
      caller = normalize(JSON.parse(raw)?.targetEmail);
      if (caller.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(caller)) {
        return reply({}, 400);
      }
    } else {
      const auth = await verifySessionUser(request, env);
      if ("status" in auth) return reply({}, auth.status);
      caller = normalize(auth.user.email);
      if (!caller) return reply({}, 401);
    }

    const pool = getCloudSqlPool(env as Record<string, unknown> | undefined);
    if (!pool) return reply({}, 503);
    // Resolve the current roster (including tombstones) on the server; never send
    // other teams, member details, notes, or fabricated workspace data to the client.
    const result = await pool.query<{ url: string }>(
      "SELECT url FROM public.media WHERE resource_type = 'intern_team' ORDER BY created_at DESC, id DESC",
    );
    const teamProjects = resolveAssignedTeamProjects(result.rows, caller);
    if (!brief) return reply({ teamProjects });
    const team = teamProjects.find((item) => item.teamId === teamId);
    // The requested team and current project must both match the original brief.
    const record = team && matchingProjectBrief(team.teamId, team.projectTitle);
    if (!record) return reply({ error: "Project PDF unavailable for this assignment." }, 404);
    const key = (env as Record<string, unknown> | undefined)?.["INTERN_PROJECT_BRIEF_KEY"] ?? process.env["INTERN_PROJECT_BRIEF_KEY"];
    if (typeof key !== "string" || !key) return reply({}, 503);
    const pdf = decryptProjectBrief(teamId, record, key);
    return new Response(new Uint8Array(pdf), { headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${teamId.slice(5)}.pdf"`,
      "Cache-Control": "private, no-store",
      Vary: "Authorization",
      "X-Content-Type-Options": "nosniff",
    }});
  } catch (error) {
    return reply({}, error instanceof SyntaxError ? 400 : 503);
  }
}
