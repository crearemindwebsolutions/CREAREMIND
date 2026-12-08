import { verifyAdminRequest } from "@/lib/server-email";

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
  mauThisMonth: number;
  authMaxUsers: number;
  storageBytes: number;
  storageMaxBytes: number;
  storageObjects: number;
  storageBuckets: number;
  egressMaxBytes: number;
  logIngestionMaxBytes: number;
  logQueryMaxBytes: number;
  mediaRows: number;
  duplicateRows: number;
  breakdown: ServerDbBreakdownRow[];
  recentRequests: {
    rest: number;
    auth: number;
    realtime: number;
    storage: number;
    total: number;
  };
}

/**
 * Server-only handler that queries Supabase Management API for exact database size,
 * auth user count, per-category storage breakdown, and recent API request counts.
 */
export async function handleDbStatusRequest(
  request: Request,
  env: unknown
): Promise<Response> {
  const authCheck = await verifyAdminRequest(request, env);
  if (!authCheck.authorized) {
    return Response.json({ error: authCheck.reason }, { status: authCheck.status });
  }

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
    const [projRes, summaryRes, breakdownRes, countsRes, totalReqRes] = await Promise.all([
      fetch(`https://api.supabase.com/v1/projects/${projectId}`, { headers, signal: AbortSignal.timeout(10000) }),
      fetch(`https://api.supabase.com/v1/projects/${projectId}/database/query`, {
        method: "POST",
        headers,
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          query: `
            SELECT
              pg_database_size(current_database())::bigint AS db_bytes,
              (SELECT count(*)::int FROM auth.users) AS auth_users,
              (SELECT count(*)::int FROM auth.users WHERE last_sign_in_at >= date_trunc('month', now())) AS mau_this_month,
              (SELECT COALESCE(sum((metadata->>'size')::bigint), 0)::bigint FROM storage.objects) AS storage_bytes,
              (SELECT count(*)::int FROM storage.objects) AS storage_objects,
              (SELECT count(*)::int FROM storage.buckets) AS storage_buckets,
              (SELECT count(*)::int FROM public.media) AS media_rows,
              (SELECT count(*)::int - count(DISTINCT public_id)::int FROM public.media WHERE public_id IS NOT NULL) AS duplicate_rows;
          `,
        }),
      }),
      fetch(`https://api.supabase.com/v1/projects/${projectId}/database/query`, {
        method: "POST",
        headers,
        signal: AbortSignal.timeout(10000),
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
        { headers, signal: AbortSignal.timeout(10000) }
      ),
      fetch(
        `https://api.supabase.com/v1/projects/${projectId}/analytics/endpoints/usage.api-requests-count`,
        { headers, signal: AbortSignal.timeout(10000) }
      ),
    ]);

    const latencyMs = Date.now() - start;

    const projJson = projRes.ok ? ((await projRes.json()) as any) : null;
    const summaryJson = summaryRes.ok ? ((await summaryRes.json()) as any[]) : [];
    const breakdownJson = breakdownRes.ok ? ((await breakdownRes.json()) as any[]) : [];
    const countsJson = countsRes.ok ? ((await countsRes.json()) as { result?: any[] }) : null;
    const totalReqJson = totalReqRes.ok ? ((await totalReqRes.json()) as { result?: any[] }) : null;

    const summary = summaryJson?.[0] || {};
    const recent = {
      rest: 0,
      auth: 0,
      realtime: 0,
      storage: 0,
      total: Number(totalReqJson?.result?.[0]?.count || 0),
    };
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
      mauThisMonth: Number(summary.mau_this_month || 0),
      authMaxUsers: 50_000,
      storageBytes: Number(summary.storage_bytes || 0),
      storageMaxBytes: 1024 * 1024 * 1024,
      storageObjects: Number(summary.storage_objects || 0),
      storageBuckets: Number(summary.storage_buckets || 0),
      egressMaxBytes: 5 * 1024 * 1024 * 1024,
      logIngestionMaxBytes: 1024 * 1024 * 1024,
      logQueryMaxBytes: 100 * 1024 * 1024 * 1024,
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

let cachedServiceRoleKey: string | undefined;

async function getServiceRoleKey(env: unknown, projectId: string): Promise<string | undefined> {
  const direct = readEnvValue(env, "SUPABASE_SERVICE_ROLE_KEY");
  if (direct) return direct;
  if (cachedServiceRoleKey) return cachedServiceRoleKey;

  const token = readEnvValue(env, "SUPABASE_ACCESS_TOKEN");
  if (!token) return undefined;

  const res = await fetch(`https://api.supabase.com/v1/projects/${projectId}/api-keys`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) return undefined;
  const keys = (await res.json().catch(() => null)) as Array<{ name?: string; api_key?: string }> | null;
  const found = keys?.find((k) => k.name === "service_role")?.api_key;
  if (found) cachedServiceRoleKey = found;
  return found;
}

/** Uploads intern resume (PDF/DOC/DOCX <= 5 MB) to Supabase Storage `resumes` bucket (1 GB free, zero Postgres DB bloat). */
export async function handleUploadResumeRequest(
  request: Request,
  env: unknown
): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ ok: false, reason: "Method not allowed" }, { status: 405 });
  }

  const projectId =
    readEnvValue(env, "SUPABASE_PROJECT_ID") ||
    readEnvValue(env, "VITE_SUPABASE_PROJECT_ID") ||
    "efgpjbprgwojatmrklzm";
  const supabaseUrl =
    readEnvValue(env, "SUPABASE_URL") ||
    readEnvValue(env, "VITE_SUPABASE_URL") ||
    `https://${projectId}.supabase.co`;

  try {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return Response.json({ ok: false, reason: "Missing resume file" }, { status: 400 });
    }

    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["pdf", "doc", "docx"].includes(ext)) {
      return Response.json({ ok: false, reason: "Please upload a PDF, DOC, or DOCX resume." }, { status: 400 });
    }
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      return Response.json({ ok: false, reason: "Resume file must be under 5 MB." }, { status: 400 });
    }

    const serviceKey = await getServiceRoleKey(env, projectId);
    if (!serviceKey) {
      return Response.json({ ok: false, reason: "Storage credentials not configured" }, { status: 501 });
    }

    const safeBase = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80);
    const objectKey = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeBase}`;
    const bytes = await file.arrayBuffer();

    const upRes = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/resumes/${encodeURIComponent(objectKey)}`,
      {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": file.type || "application/pdf",
          "x-upsert": "true",
        },
        body: bytes,
        signal: AbortSignal.timeout(15000),
      }
    );

    if (!upRes.ok) {
      const errText = await upRes.text().catch(() => "");
      return Response.json(
        { ok: false, reason: errText || `Storage upload failed (${upRes.status})` },
        { status: 502 }
      );
    }

    const publicUrl = `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/resumes/${encodeURIComponent(objectKey)}`;
    return Response.json(
      { ok: true, resumeUrl: publicUrl, resumeFilename: file.name },
      { status: 200 }
    );
  } catch (err) {
    return Response.json(
      { ok: false, reason: err instanceof Error ? err.message : "Resume upload failed" },
      { status: 500 }
    );
  }
}
