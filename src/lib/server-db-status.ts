function readEnvValue(env: unknown, key: string): string | undefined {
  if (env && typeof env === "object" && key in env) {
    const val = (env as Record<string, unknown>)[key];
    if (typeof val === "string" && val.trim()) return val.trim();
  }
  if (typeof process !== "undefined" && process.env?.[key]?.trim()) {
    return process.env[key]!.trim();
  }
  return undefined;
}

export interface ServerDbBreakdownRow {
  resourceType: string;
  count: number;
  bytes: number;
}

export interface ServerDbStatusResponse {
  source: "management_api";
  projectId: string;
  projectStatus: string;
  region: string;
  postgresVersion: string;
  latencyMs: number;
  dbBytes: number;
  dbMaxBytes: number;
  authUsers: number;
  authMaxUsers: number;
  mediaRows: number;
  duplicateRows: number;
  breakdown: ServerDbBreakdownRow[];
  recentRequests: {
    rest: number;
    auth: number;
    realtime: number;
    storage: number;
  };
}

/**
 * Server-only handler that queries Supabase Management API for exact database size,
 * auth user count, per-category storage breakdown, and recent API request counts.
 */
export async function handleDbStatusRequest(
  _request: Request,
  env: unknown
): Promise<Response> {
  const token = readEnvValue(env, "SUPABASE_ACCESS_TOKEN");
  const projectId =
    readEnvValue(env, "SUPABASE_PROJECT_ID") ||
    readEnvValue(env, "VITE_SUPABASE_PROJECT_ID") ||
    "efgpjbprgwojatmrklzm";

  if (!token) {
    return Response.json(
      { error: "SUPABASE_ACCESS_TOKEN not configured" },
      { status: 501 }
    );
  }

  const start = Date.now();
  const headers = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };

  try {
    const [projRes, summaryRes, breakdownRes, countsRes] = await Promise.all([
      fetch(`https://api.supabase.com/v1/projects/${projectId}`, { headers }),
      fetch(`https://api.supabase.com/v1/projects/${projectId}/database/query`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          query: `
            SELECT
              pg_database_size(current_database())::bigint AS db_bytes,
              (SELECT count(*)::int FROM auth.users) AS auth_users,
              (SELECT count(*)::int FROM public.media) AS media_rows,
              (SELECT count(*)::int - count(DISTINCT public_id)::int FROM public.media WHERE public_id IS NOT NULL) AS duplicate_rows;
          `,
        }),
      }),
      fetch(`https://api.supabase.com/v1/projects/${projectId}/database/query`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          query: `
            SELECT
              COALESCE(resource_type, 'unknown') AS resource_type,
              count(*)::int AS count,
              COALESCE(sum(pg_column_size(url) + COALESCE(length(public_id), 0) + 64), 0)::bigint AS bytes
            FROM public.media
            GROUP BY resource_type
            ORDER BY bytes DESC;
          `,
        }),
      }),
      fetch(
        `https://api.supabase.com/v1/projects/${projectId}/analytics/endpoints/usage.api-counts`,
        { headers }
      ),
    ]);

    const latencyMs = Date.now() - start;

    const projJson = projRes.ok ? ((await projRes.json()) as any) : null;
    const summaryJson = summaryRes.ok ? ((await summaryRes.json()) as any[]) : [];
    const breakdownJson = breakdownRes.ok ? ((await breakdownRes.json()) as any[]) : [];
    const countsJson = countsRes.ok ? ((await countsRes.json()) as { result?: any[] }) : null;

    const summary = summaryJson?.[0] || {};
    const recent = { rest: 0, auth: 0, realtime: 0, storage: 0 };
    if (Array.isArray(countsJson?.result)) {
      for (const item of countsJson.result) {
        recent.rest += Number(item.total_rest_requests || 0);
        recent.auth += Number(item.total_auth_requests || 0);
        recent.realtime += Number(item.total_realtime_requests || 0);
        recent.storage += Number(item.total_storage_requests || 0);
      }
    }

    const payload: ServerDbStatusResponse = {
      source: "management_api",
      projectId,
      projectStatus: projJson?.status || (summaryRes.ok ? "ACTIVE_HEALTHY" : "UNKNOWN"),
      region: projJson?.region || "ap-northeast-2",
      postgresVersion: projJson?.database?.version || "17",
      latencyMs,
      dbBytes: Number(summary.db_bytes || 0),
      dbMaxBytes: 500 * 1024 * 1024,
      authUsers: Number(summary.auth_users || 0),
      authMaxUsers: 50_000,
      mediaRows: Number(summary.media_rows || 0),
      duplicateRows: Math.max(0, Number(summary.duplicate_rows || 0)),
      breakdown: Array.isArray(breakdownJson)
        ? breakdownJson.map((r) => ({
            resourceType: String(r.resource_type || "unknown"),
            count: Number(r.count || 0),
            bytes: Number(r.bytes || 0),
          }))
        : [],
      recentRequests: recent,
    };

    return Response.json(payload, { status: 200 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to query Supabase API" },
      { status: 502 }
    );
  }
}
