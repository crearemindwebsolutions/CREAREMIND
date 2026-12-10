import { verifyAdminRequest } from "@/lib/server-email";
import { getCloudSqlPool, getGcsClient } from "@/lib/server-gcp-db";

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
  source: "management_api" | "gcp_hybrid";
  provider?: "gcp_hybrid" | "supabase";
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
  gcpSql?: {
    connected: boolean;
    databaseName: string;
    postgresVersion: string;
    latencyMs: number;
    dbBytes: number;
    dbMaxBytes: number;
    mediaRows: number;
    duplicateRows: number;
    onlineSessions: number;
    activeTasks: number;
  };
  gcpStorage?: {
    configured: boolean;
    bucketName: string;
    objectsCount: number;
    totalBytes: number;
    maxBytes: number;
    mode: "service_account" | "hmac" | "unconfigured";
  };
  supabaseAuth?: {
    configured: boolean;
    projectId: string;
    region: string;
    totalUsers: number;
    mauThisMonth: number;
    authMaxUsers: number;
    authRequests: number;
  };
  resend?: {
    configured: boolean;
    status: "healthy" | "restricted" | "limit_reached" | "error" | "unconfigured";
    domainName?: string;
    domainStatus?: string;
    sentToday: number;
    deliveredToday: number;
    bouncedToday: number;
    dailyLimit: number;
    monthlyLimit: number;
    recentCheckedCount: number;
    reason?: string;
  };
  cloudinary?: {
    cloudName: string;
    cdnStatus: "online" | "blocked" | "unknown";
    cdnLatencyMs?: number;
    hasAdminApiKey: boolean;
    plan?: string;
    creditsUsed?: number;
    creditsLimit?: number;
    storageBytes?: number;
    bandwidthBytes?: number;
    transformationsUsed?: number;
    trackedAssetsCount?: number;
  };
}

function parseResendDate(raw?: string): Date | null {
  if (!raw) return null;
  const iso = String(raw).trim().replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

async function fetchResendStatus(resendKey?: string): Promise<ServerDbStatusResponse["resend"]> {
  if (!resendKey) {
    return {
      configured: false,
      status: "unconfigured",
      sentToday: 0,
      deliveredToday: 0,
      bouncedToday: 0,
      dailyLimit: 100,
      monthlyLimit: 3000,
      recentCheckedCount: 0,
      reason: "RESEND_API_KEY not configured",
    };
  }

  const headers = { Authorization: `Bearer ${resendKey}` };
  try {
    const [domRes, emailRes] = await Promise.all([
      fetch("https://api.resend.com/domains", { headers, signal: AbortSignal.timeout(8000) }),
      fetch("https://api.resend.com/emails?limit=100", { headers, signal: AbortSignal.timeout(8000) }),
    ]);

    const domJson = domRes.ok ? ((await domRes.json().catch(() => null)) as { data?: any[] } | null) : null;
    const primaryDomain = domJson?.data?.[0];

    if (!emailRes.ok) {
      const errJson = (await emailRes.json().catch(() => null)) as { message?: string; name?: string } | null;
      const isRestricted = emailRes.status === 401 && errJson?.name === "restricted_api_key";
      return {
        configured: true,
        status: isRestricted ? "restricted" : "error",
        domainName: primaryDomain?.name || "crearemind.in",
        domainStatus: primaryDomain?.status,
        sentToday: 0,
        deliveredToday: 0,
        bouncedToday: 0,
        dailyLimit: 100,
        monthlyLimit: 3000,
        recentCheckedCount: 0,
        reason: errJson?.message || `Resend returned ${emailRes.status}`,
      };
    }

    const emailJson = (await emailRes.json().catch(() => null)) as {
      data?: Array<{ created_at?: string; last_event?: string }>;
      has_more?: boolean;
    } | null;

    const allRecent = [...(emailJson?.data || [])];
    const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

    // If the oldest email in batch 1 is still from today and there are more, fetch batch 2
    if (emailJson?.has_more && allRecent.length > 0) {
      const lastDate = parseResendDate(allRecent[allRecent.length - 1]?.created_at);
      const lastDayIst = lastDate
        ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(lastDate)
        : "";
      if (lastDayIst === todayIst) {
        const lastId = (allRecent[allRecent.length - 1] as any)?.id;
        if (lastId) {
          const page2Res = await fetch(
            `https://api.resend.com/emails?limit=100&after=${encodeURIComponent(lastId)}`,
            { headers, signal: AbortSignal.timeout(8000) }
          );
          if (page2Res.ok) {
            const page2 = (await page2Res.json().catch(() => null)) as { data?: typeof allRecent } | null;
            if (page2?.data?.length) allRecent.push(...page2.data);
          }
        }
      }
    }

    let sentToday = 0;
    let deliveredToday = 0;
    let bouncedToday = 0;
    for (const item of allRecent) {
      const d = parseResendDate(item.created_at);
      if (!d) continue;
      const dayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(d);
      if (dayIst === todayIst) {
        sentToday++;
        const ev = String(item.last_event || "").toLowerCase();
        if (ev === "delivered") deliveredToday++;
        else if (ev === "bounced" || ev === "failed") bouncedToday++;
      }
    }

    return {
      configured: true,
      status: sentToday >= 100 ? "limit_reached" : "healthy",
      domainName: primaryDomain?.name || "crearemind.in",
      domainStatus: primaryDomain?.status || "verified",
      sentToday,
      deliveredToday,
      bouncedToday,
      dailyLimit: 100,
      monthlyLimit: 3000,
      recentCheckedCount: allRecent.length,
    };
  } catch (err) {
    return {
      configured: true,
      status: "error",
      sentToday: 0,
      deliveredToday: 0,
      bouncedToday: 0,
      dailyLimit: 100,
      monthlyLimit: 3000,
      recentCheckedCount: 0,
      reason: err instanceof Error ? err.message : "Failed to reach Resend API",
    };
  }
}

async function fetchCloudinaryStatus(
  env: unknown,
  trackedAssetsCount: number
): Promise<ServerDbStatusResponse["cloudinary"]> {
  const cloudName =
    readEnvValue(env, "VITE_CLOUDINARY_CLOUD_NAME") ||
    readEnvValue(env, "CLOUDINARY_CLOUD_NAME") ||
    "nf3aubag";
  const apiKey = readEnvValue(env, "CLOUDINARY_API_KEY");
  const apiSecret = readEnvValue(env, "CLOUDINARY_API_SECRET");
  const hasAdminApiKey = Boolean(apiKey && apiSecret);

  const probeStart = Date.now();
  let cdnStatus: "online" | "blocked" | "unknown" = "unknown";
  let cdnLatencyMs: number | undefined;
  try {
    const probeRes = await fetch(
      `https://res.cloudinary.com/${cloudName}/image/upload/v1793205843/zr4hg3h2hcrphavqc0i2.jpg`,
      { method: "HEAD", signal: AbortSignal.timeout(6000) }
    );
    cdnLatencyMs = Date.now() - probeStart;
    cdnStatus = probeRes.ok ? "online" : "blocked";
  } catch {
    cdnStatus = "unknown";
  }

  if (hasAdminApiKey && apiKey && apiSecret) {
    try {
      const auth = Buffer.from(`${apiKey}:${apiSecret}`).toString("base64");
      const usageRes = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/usage`, {
        headers: { Authorization: `Basic ${auth}` },
        signal: AbortSignal.timeout(8000),
      });
      if (usageRes.ok) {
        const u = (await usageRes.json().catch(() => null)) as any;
        return {
          cloudName,
          cdnStatus,
          cdnLatencyMs,
          hasAdminApiKey: true,
          plan: u?.plan || "Free",
          creditsUsed: Number(u?.credits?.usage ?? 0),
          creditsLimit: Number(u?.credits?.limit ?? 25),
          storageBytes: Number(u?.storage?.usage ?? 0),
          bandwidthBytes: Number(u?.bandwidth?.usage ?? 0),
          transformationsUsed: Number(u?.transformations?.usage ?? 0),
          trackedAssetsCount,
        };
      }
    } catch {
      // Fall back to CDN probe summary
    }
  }

  return {
    cloudName,
    cdnStatus,
    cdnLatencyMs,
    hasAdminApiKey,
    trackedAssetsCount,
  };
}

/**
 * Server-only handler that queries the live Google Cloud SQL database, Google Cloud Storage
 * bucket, Supabase Auth metrics, Resend email health, and Cloudinary CDN status.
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
    "nlmzvgnaghqbfacjviyf";

  const cloudSqlPool = getCloudSqlPool(env as Record<string, unknown>);
  if (!token && !cloudSqlPool) {
    return Response.json(
      { error: "Neither GCP_DATABASE_URL nor SUPABASE_ACCESS_TOKEN is configured" },
      { status: 501 }
    );
  }

  const start = Date.now();
  const supaHeaders = token
    ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }
    : null;

  try {
    // 1. Query Google Cloud SQL (primary database) if configured
    const gcpSqlPromise = (async () => {
      if (!cloudSqlPool) return null;
      const sqlStart = Date.now();
      const [summaryRes, breakdownRes] = await Promise.all([
        cloudSqlPool.query(`
          SELECT
            current_database() AS db_name,
            current_setting('server_version') AS pg_version,
            pg_database_size(current_database())::bigint AS db_bytes,
            (SELECT count(*)::int FROM public.media) AS media_rows,
            (SELECT count(*)::int - count(DISTINCT public_id)::int FROM public.media WHERE public_id IS NOT NULL) AS duplicate_rows,
            (SELECT count(*)::int FROM public.live_presence WHERE last_seen >= now() - interval '90 seconds') AS online_sessions,
            (SELECT count(*)::int FROM public.media WHERE resource_type = 'intern_task' AND coalesce(url::jsonb->>'isDeleted','false') <> 'true') AS active_tasks
        `),
        cloudSqlPool.query(`
          SELECT
            COALESCE(resource_type, 'unknown') AS resource_type,
            count(*)::int AS count,
            COALESCE(sum(pg_column_size(url) + COALESCE(length(public_id), 0) + 64), 0)::bigint AS bytes
          FROM public.media
          GROUP BY resource_type
          ORDER BY bytes DESC
        `),
      ]);
      const row = summaryRes.rows?.[0] || {};
      return {
        connected: true,
        databaseName: String(row.db_name || "crearemind"),
        postgresVersion: String(row.pg_version || "15"),
        latencyMs: Date.now() - sqlStart,
        dbBytes: Number(row.db_bytes || 0),
        dbMaxBytes: 10 * 1024 * 1024 * 1024, // 10 GB Cloud SQL SSD
        mediaRows: Number(row.media_rows || 0),
        duplicateRows: Math.max(0, Number(row.duplicate_rows || 0)),
        onlineSessions: Number(row.online_sessions || 0),
        activeTasks: Number(row.active_tasks || 0),
        breakdown: (breakdownRes.rows || []).map((r: any) => ({
          resourceType: String(r.resource_type || "unknown"),
          count: Number(r.count || 0),
          bytes: Number(r.bytes || 0),
        })),
      };
    })().catch(() => null);

    // 2. Query Google Cloud Storage bucket metrics if configured
    const gcpStoragePromise = (async () => {
      const bucketName = readEnvValue(env, "GCP_BUCKET_NAME") || "crearemind-media-prod";
      const hmacAccess = readEnvValue(env, "GCS_HMAC_ACCESS_KEY");
      const hmacSecret = readEnvValue(env, "GCS_HMAC_SECRET_KEY");
      const gcs = getGcsClient(env as Record<string, unknown>);
      if (!gcs) {
        return {
          configured: Boolean(hmacAccess && hmacSecret),
          bucketName,
          objectsCount: 0,
          totalBytes: 0,
          maxBytes: 5 * 1024 * 1024 * 1024, // 5 GB Always-Free standard storage
          mode: (hmacAccess && hmacSecret ? "hmac" : "unconfigured") as
            | "service_account"
            | "hmac"
            | "unconfigured",
        };
      }
      const [files] = await gcs.storage.bucket(gcs.bucketName).getFiles({ maxResults: 2000 });
      let totalBytes = 0;
      for (const f of files) {
        totalBytes += Number(f.metadata?.size || 0);
      }
      return {
        configured: true,
        bucketName: gcs.bucketName,
        objectsCount: files.length,
        totalBytes,
        maxBytes: 5 * 1024 * 1024 * 1024,
        mode: "service_account" as const,
      };
    })().catch(() => ({
      configured: Boolean(readEnvValue(env, "GCS_HMAC_ACCESS_KEY")),
      bucketName: readEnvValue(env, "GCP_BUCKET_NAME") || "crearemind-media-prod",
      objectsCount: 0,
      totalBytes: 0,
      maxBytes: 5 * 1024 * 1024 * 1024,
      mode: "hmac" as const,
    }));

    // 3. Query Supabase Auth (and fallback DB stats if Cloud SQL is not configured)
    const supaPromise = (async () => {
      if (!supaHeaders) return null;
      const [projRes, summaryRes, breakdownRes, countsRes, totalReqRes] = await Promise.all([
        fetch(`https://api.supabase.com/v1/projects/${projectId}`, {
          headers: supaHeaders,
          signal: AbortSignal.timeout(10000),
        }),
        fetch(`https://api.supabase.com/v1/projects/${projectId}/database/query`, {
          method: "POST",
          headers: supaHeaders,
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
        cloudSqlPool
          ? Promise.resolve(null)
          : fetch(`https://api.supabase.com/v1/projects/${projectId}/database/query`, {
              method: "POST",
              headers: supaHeaders,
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
          { headers: supaHeaders, signal: AbortSignal.timeout(10000) }
        ),
        fetch(
          `https://api.supabase.com/v1/projects/${projectId}/analytics/endpoints/usage.api-requests-count`,
          { headers: supaHeaders, signal: AbortSignal.timeout(10000) }
        ),
      ]);

      const projJson = projRes.ok ? ((await projRes.json()) as any) : null;
      const summaryJson = summaryRes.ok ? ((await summaryRes.json()) as any[]) : [];
      const breakdownJson =
        breakdownRes && breakdownRes.ok ? ((await breakdownRes.json()) as any[]) : [];
      const countsJson = countsRes.ok ? ((await countsRes.json()) as { result?: any[] }) : null;
      const totalReqJson = totalReqRes.ok ? ((await totalReqRes.json()) as { result?: any[] }) : null;

      return { projJson, summary: summaryJson?.[0] || {}, breakdownJson, countsJson, totalReqJson };
    })().catch(() => null);

    const [gcpSql, gcpStorage, supa] = await Promise.all([
      gcpSqlPromise,
      gcpStoragePromise,
      supaPromise,
    ]);

    const latencyMs = gcpSql ? gcpSql.latencyMs : Date.now() - start;
    const summary = supa?.summary || {};
    const recent = {
      rest: 0,
      auth: 0,
      realtime: 0,
      storage: 0,
      total: Number(supa?.totalReqJson?.result?.[0]?.count || 0),
    };
    if (Array.isArray(supa?.countsJson?.result)) {
      for (const item of supa.countsJson.result) {
        recent.rest += Number(item.total_rest_requests || 0);
        recent.auth += Number(item.total_auth_requests || 0);
        recent.realtime += Number(item.total_realtime_requests || 0);
        recent.storage += Number(item.total_storage_requests || 0);
      }
    }

    const isGcpHybrid = Boolean(gcpSql);
    const activeBreakdown: ServerDbBreakdownRow[] = gcpSql
      ? gcpSql.breakdown
      : Array.isArray(supa?.breakdownJson)
        ? supa.breakdownJson.map((r: any) => ({
            resourceType: String(r.resource_type || "unknown"),
            count: Number(r.count || 0),
            bytes: Number(r.bytes || 0),
          }))
        : [];

    const payload: ServerDbStatusResponse = {
      source: isGcpHybrid ? "gcp_hybrid" : "management_api",
      provider: isGcpHybrid ? "gcp_hybrid" : "supabase",
      projectId: isGcpHybrid ? gcpSql!.databaseName : projectId,
      projectStatus: isGcpHybrid
        ? "ACTIVE_HEALTHY"
        : supa?.projJson?.status || (supa ? "ACTIVE_HEALTHY" : "UNKNOWN"),
      region: isGcpHybrid
        ? readEnvValue(env, "GCP_REGION") || "asia-south1"
        : supa?.projJson?.region || "ap-northeast-1",
      postgresVersion: isGcpHybrid
        ? gcpSql!.postgresVersion
        : supa?.projJson?.database?.version || "17",
      latencyMs,
      dbBytes: isGcpHybrid ? gcpSql!.dbBytes : Number(summary.db_bytes || 0),
      dbMaxBytes: isGcpHybrid ? gcpSql!.dbMaxBytes : 500 * 1024 * 1024,
      authUsers: Number(summary.auth_users || 0),
      mauThisMonth: Number(summary.mau_this_month || 0),
      authMaxUsers: 50_000,
      storageBytes:
        gcpStorage.configured && gcpStorage.totalBytes > 0
          ? gcpStorage.totalBytes
          : Number(summary.storage_bytes || 0),
      storageMaxBytes: isGcpHybrid ? gcpStorage.maxBytes : 1024 * 1024 * 1024,
      storageObjects:
        gcpStorage.configured && gcpStorage.objectsCount > 0
          ? gcpStorage.objectsCount
          : Number(summary.storage_objects || 0),
      storageBuckets: isGcpHybrid ? 1 : Number(summary.storage_buckets || 0),
      egressMaxBytes: 5 * 1024 * 1024 * 1024,
      logIngestionMaxBytes: 1024 * 1024 * 1024,
      logQueryMaxBytes: 100 * 1024 * 1024 * 1024,
      mediaRows: isGcpHybrid ? gcpSql!.mediaRows : Number(summary.media_rows || 0),
      duplicateRows: isGcpHybrid
        ? gcpSql!.duplicateRows
        : Math.max(0, Number(summary.duplicate_rows || 0)),
      breakdown: activeBreakdown,
      recentRequests: recent,
      gcpSql: gcpSql
        ? {
            connected: true,
            databaseName: gcpSql.databaseName,
            postgresVersion: gcpSql.postgresVersion,
            latencyMs: gcpSql.latencyMs,
            dbBytes: gcpSql.dbBytes,
            dbMaxBytes: gcpSql.dbMaxBytes,
            mediaRows: gcpSql.mediaRows,
            duplicateRows: gcpSql.duplicateRows,
            onlineSessions: gcpSql.onlineSessions,
            activeTasks: gcpSql.activeTasks,
          }
        : undefined,
      gcpStorage,
      supabaseAuth: {
        configured: Boolean(supa),
        projectId,
        region: supa?.projJson?.region || "ap-northeast-1",
        totalUsers: Number(summary.auth_users || 0),
        mauThisMonth: Number(summary.mau_this_month || 0),
        authMaxUsers: 50_000,
        authRequests: recent.auth,
      },
    };

    const trackedCloudAssets = payload.breakdown
      .filter((b) => b.resourceType === "image" || b.resourceType === "video")
      .reduce((acc, b) => acc + b.count, 0);

    const [resend, cloudinary] = await Promise.all([
      fetchResendStatus(readEnvValue(env, "RESEND_API_KEY")),
      fetchCloudinaryStatus(env, trackedCloudAssets),
    ]);
    payload.resend = resend;
    payload.cloudinary = cloudinary;

    return Response.json(payload, { status: 200 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to query database status" },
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
    "nlmzvgnaghqbfacjviyf";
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
    const mimeByExt: Record<string, string> = {
      pdf: "application/pdf",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
    const safeContentType = mimeByExt[ext];
    if (!safeContentType) {
      return Response.json({ ok: false, reason: "Please upload a PDF, DOC, or DOCX resume." }, { status: 400 });
    }
    if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
      return Response.json({ ok: false, reason: "Resume file must be under 5 MB." }, { status: 400 });
    }

    const safeBase = file.name.replace(/[^a-zA-Z0-9._-]+/g, "_").slice(0, 80);
    const objectKey = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}_${safeBase}`;
    const bytes = await file.arrayBuffer();

    // Prefer Google Cloud Storage when HMAC credentials are configured
    const { uploadBufferToGcs } = await import("./server-gcp-db");
    const gcsUrl = await uploadBufferToGcs(
      env as Record<string, unknown>,
      "resumes",
      objectKey,
      Buffer.from(bytes),
      safeContentType
    );
    if (gcsUrl) {
      return Response.json(
        { ok: true, resumeUrl: gcsUrl, resumeFilename: file.name },
        { status: 200 }
      );
    }

    const serviceKey = await getServiceRoleKey(env, projectId);
    if (!serviceKey) {
      return Response.json({ ok: false, reason: "Storage credentials not configured" }, { status: 501 });
    }

    const upRes = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/resumes/${encodeURIComponent(objectKey)}`,
      {
        method: "POST",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
          "Content-Type": safeContentType,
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
