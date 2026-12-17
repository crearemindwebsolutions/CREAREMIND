import { getCloudSqlPool } from "./server-gcp-db";
import { verifyAdminRequest, verifySessionUser } from "./server-email";
import type { InternTeam } from "./intern-teams";
import { readTeams } from "./server-intern-team-acceptance";

const normalize = (v: unknown) => typeof v === "string" ? v.trim().toLowerCase() : "";
type Member = InternTeam["members"][number];

function safeAvatar(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 600_000) return null;
  const src = value.trim();
  if (/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(src)) return src;
  try {
    const url = new URL(src);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

// Rows are newest first. A profile for another domain/account must never
// replace the roster member's image. Generic profiles are legacy-only fallbacks.
export function resolveTeamPhotos(
  members: readonly Member[],
  rows: readonly { url: string }[],
): Record<string, string | null> {
  const exact = new Map<string, string | null>();
  const legacy = new Map<string, string | null>();
  for (const row of rows) {
    try {
      const p = JSON.parse(row.url);
      const email = normalize(p?.email);
      if (!email || !Object.hasOwn(p, "avatarUrl")) continue;
      const domain = normalize(p?.domain);
      const key = JSON.stringify([email, domain]);
      const map = domain ? exact : legacy;
      if (!map.has(key)) map.set(key, safeAvatar(p.avatarUrl));
    } catch {
      // An unreadable profile row shouldn't affect other teammates.
    }
  }

  const photos: Array<[string, string | null]> = [];
  for (const member of members) {
    const email = normalize(member.email);
    const key = JSON.stringify([email, normalize(member.domain)]);
    const src = exact.has(key) ? exact.get(key) : legacy.get(JSON.stringify([email, ""]));
    if (src !== undefined) photos.push([member.offerId, src]);
  }
  return Object.fromEntries(photos);
}

export async function handleInternTeamPhotos(request: Request, env?: unknown): Promise<Response> {
  const reply = (body: unknown, status = 200) => Response.json(body, {
    // These roster-scoped photo responses must stay out of shared caches.
    status, headers: { "Cache-Control": "private, no-store", Vary: "Authorization" },
  });
  if (request.method !== "GET" && request.method !== "POST") return reply({}, 405);
  const params = new URL(request.url).searchParams;
  const id = params.get("teamId") ?? "";
  if (!/^TEAM-\d{1,12}$/.test(id)) {
    return reply({}, 400);
  }

  try {
    let caller: string;
    if (request.method === "POST") {
      const auth = await verifyAdminRequest(request, env);
      if ("status" in auth) return reply({}, auth.status);
      const raw = await request.text();
      if (raw.length > 512) return reply({}, 400);
      try {
        caller = normalize(JSON.parse(raw)?.targetEmail);
      } catch {
        return reply({}, 400);
      }
      if (caller.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(caller)) return reply({}, 400);
    } else {
      const auth = await verifySessionUser(request, env);
      if ("status" in auth) return reply({}, auth.status);
      caller = normalize(auth.user.email);
    }

    const pool = getCloudSqlPool(env as Record<string, unknown> | undefined);
    if (!pool) return reply({}, 503);
    const teams = await pool.query<{ url: string }>(
      `SELECT url FROM public.media WHERE resource_type = 'intern_team'
       AND (public_id = $1 OR left(public_id, length($1) + 6) = $1 || '__DEL_')
       ORDER BY created_at DESC, id DESC`, [`CREARE_TEAM_${id}`],
    );
    const team = readTeams(teams.rows).get(id);
    if (!caller || !team?.members.some(m => normalize(m.email) === caller)) return reply({}, 403);

    const emails = [...new Set(team.members.map(m => normalize(m.email)).filter(Boolean))];
    const profiles = await pool.query<{ url: string }>(
      `SELECT url FROM public.media WHERE resource_type = 'intern_profile'
       AND original_filename = ANY($1::text[])
       ORDER BY created_at DESC, id DESC`, [emails],
    );
    return reply({ photos: resolveTeamPhotos(team.members, profiles.rows) });
  } catch {
    return reply({}, 503);
  }
}
