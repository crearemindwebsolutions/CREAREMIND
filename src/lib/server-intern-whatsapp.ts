import { getCloudSqlPool } from "./server-gcp-db";
import { verifyAdminRequest } from "./server-email";

type Env = Record<string, unknown> | undefined;
type CompletedTaskRow = { url: string };

function envValue(env: Env, key: string): string {
  const value = env?.[key] || (typeof process !== "undefined" ? process.env[key] : "");
  return typeof value === "string" ? value : "";
}

export function verifiedWhatsAppInvite(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.origin === "https://chat.whatsapp.com" &&
      !url.username && !url.password && !url.search && !url.hash &&
      /^\/[A-Za-z0-9]{20,32}$/.test(url.pathname) ? url.href : null;
  } catch {
    return null;
  }
}

export function hasCompletedInternTask(rows: readonly CompletedTaskRow[], email: string): boolean {
  const owner = email.trim().toLowerCase();
  if (!owner) return false;
  return rows.some(({ url }) => {
    try {
      const task = JSON.parse(url);
      return task?.isDeleted !== true && task?.status === "Completed" &&
        typeof task.assignedTo === "string" && task.assignedTo.trim().toLowerCase() === owner;
    } catch {
      return false;
    }
  });
}

export async function handleInternWhatsAppRequest(request: Request, environment?: unknown): Promise<Response> {
  const reply = (invite: string | null, status = 200, previewEligible?: boolean) =>
    Response.json(previewEligible === undefined ? { invite } : { invite, previewEligible }, { status, headers: { "Cache-Control": "private, no-store, max-age=0", Vary: "Authorization" } });
  if (request.method === "POST") {
    const admin = await verifyAdminRequest(request, environment);
    if (!admin.authorized) return reply(null, admin.status, false);
    try {
      const raw = await request.text();
      if (raw.length > 1024) return reply(null, 400, false);
      const body = JSON.parse(raw) as { targetEmail?: unknown } | null;
      const email = typeof body?.targetEmail === "string" ? body.targetEmail.trim().toLowerCase() : "";
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(null, 400, false);
      const pool = getCloudSqlPool(environment as Env);
      if (!pool) return reply(null, 503, false);
      const tasks = await pool.query<CompletedTaskRow>(
        "SELECT url FROM public.media WHERE resource_type = 'intern_task' AND lower(trim(original_filename)) = $1",
        [email],
      );
      return reply(null, 200, hasCompletedInternTask(tasks.rows, email));
    } catch {
      return reply(null, 503, false);
    }
  }
  if (request.method !== "GET") return reply(null, 405);
  const token = request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_.-]{20,4096})$/)?.[1];
  if (!token) return reply(null, 401);
  const env = environment as Env;
  const authUrl = envValue(env, "SUPABASE_URL") || envValue(env, "VITE_SUPABASE_URL") || "https://nlmzvgnaghqbfacjviyf.supabase.co";
  const key = envValue(env, "SUPABASE_PUBLISHABLE_KEY") || envValue(env, "VITE_SUPABASE_PUBLISHABLE_KEY") || "sb_publishable_WRtxVxpsaL2ubSXPACevbg_cMrCYFjA";
  try {
    const auth = await fetch(authUrl.replace(/\/+$/, "") + "/auth/v1/user", {
      headers: { apikey: key, Authorization: "Bearer " + token },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!auth.ok) return reply(null, 401);
    const user = (await auth.json()) as { email?: unknown };
    const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
    if (!email) return reply(null, 401);
    const pool = getCloudSqlPool(env);
    if (!pool) return reply(null, 503);
    const tasks = await pool.query<CompletedTaskRow>(
      "SELECT url FROM public.media WHERE resource_type = 'intern_task' AND lower(trim(original_filename)) = $1",
      [email],
    );
    if (!hasCompletedInternTask(tasks.rows, email)) return reply(null);
    const configured = envValue(env, "INTERN_WHATSAPP_ANNOUNCEMENT_URL");
    if (configured) return reply(verifiedWhatsAppInvite(configured));
    // This table is outside the public catalog and is not exposed through the generic data API.
    const data = await pool.query<{ value: string }>(
      "SELECT value FROM crearemind_private.intern_settings WHERE key = 'whatsapp_announcements_invite'",
    );
    return reply(verifiedWhatsAppInvite(data.rows[0]?.value));
  } catch {
    return reply(null, 503);
  }
}
