import { getCloudSqlPool } from "./server-gcp-db";
import { verifyAdminRequest, verifySessionUser } from "./server-email";
import { readTeams } from "./server-intern-team-acceptance";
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
  return [...readTeams(rows).values()]
    .filter(
      (team) =>
        typeof team.projectTitle === "string" &&
        team.projectTitle.trim() !== "" &&
        team.members.some((member) => normalize(member.email) === caller),
    )
    .map((team) => ({
      teamId: team.id,
      teamName: typeof team.name === "string" ? team.name : "",
      projectTitle: team.projectTitle!.trim(),
    }));
}

export async function handleInternTeamProjects(request: Request, env?: unknown): Promise<Response> {
  const reply = (body: unknown, status = 200) =>
    Response.json(body, {
      status,
      headers: { "Cache-Control": "private, no-store", Vary: "Authorization" },
    });
  if (request.method !== "GET" && request.method !== "POST") return reply({}, 405);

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
    return reply({ teamProjects: resolveAssignedTeamProjects(result.rows, caller) });
  } catch (error) {
    return reply({}, error instanceof SyntaxError ? 400 : 503);
  }
}
