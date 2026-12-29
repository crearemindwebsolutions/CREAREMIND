import { SITE_CONFIG_ID, SITE_CONFIG_TYPE } from "./site-content-policy";
import { isAdmin } from "./admin";
import { publicCatalogTypes, ownProfileColumns } from "./gcp-db-access-policy";
import crypto from "node:crypto";
import { Storage } from "@google-cloud/storage";
import pg from "pg";
import { attachDatabasePool } from "@vercel/functions";

const { Pool } = pg;

type EnvMap = Record<string, unknown> | undefined;

function readEnv(env: EnvMap, key: string): string {
  const fromEnv = env && typeof env[key] === "string" ? String(env[key]) : "";
  if (fromEnv) return fromEnv;
  if (typeof process !== "undefined" && process.env?.[key]) {
    return String(process.env[key]);
  }
  return "";
}

let cachedPool: pg.Pool | null = null;
let cachedPoolUrl = "";

export function getCloudSqlPool(env?: EnvMap): pg.Pool | null {
  const url =
    readEnv(env, "GCP_DATABASE_URL") ||
    readEnv(env, "DATABASE_URL");
  if (!url) return null;
  if (cachedPool && cachedPoolUrl === url) return cachedPool;
  const previousPool = cachedPool;
  const isVercel = readEnv(env, "VERCEL") === "1";
  const pool = new Pool({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
    max: isVercel ? 5 : 10,
    idleTimeoutMillis: isVercel ? 5_000 : 30_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on("error", (error) => console.warn("[Cloud SQL] Idle connection closed:", (error as Error & { code?: string }).code ?? "unknown"));
  if (isVercel) attachDatabasePool(pool);
  cachedPoolUrl = url;
  cachedPool = pool;
  if (previousPool) void previousPool.end().catch(() => {});
  return pool;
}

const TABLE_COLUMNS: Record<string, Set<string>> = {
  media: new Set(["id", "public_id", "resource_type", "url", "original_filename", "created_at"]),
  profiles: new Set([
    "id",
    "full_name",
    "plan",
    "billing",
    "plan_selected_at",
    "created_at",
    "updated_at",
  ]),
};

function sanitizeColumns(table: string, cols?: string): string[] {
  const allowed = TABLE_COLUMNS[table];
  if (!allowed) throw new Error(`Unsupported table: ${table}`);
  if (!cols || cols.trim() === "*") return Array.from(allowed);
  const parsed = cols
    .split(",")
    .map((c) => c.trim())
    .filter((c) => allowed.has(c));
  return parsed.length > 0 ? parsed : Array.from(allowed);
}

type FilterOp =
  | "eq"
  | "in"
  | "neq"
  | "ilike"
  | "like"
  | "is"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "or";

interface FilterSpec {
  op: FilterOp;
  column: string;
  value: unknown;
}

interface DbRequestBody {
  action: "select" | "insert" | "upsert" | "update" | "delete";
  table: "media" | "profiles";
  columns?: string;
  filters?: FilterSpec[];
  order?: { column: string; ascending: boolean } | null;
  limit?: number | null;
  range?: { from: number; to: number } | null;
  payload?: unknown;
  single?: boolean;
}

function splitTopLevelCommas(expr: string): string[] {
  const parts: string[] = [];
  let current = "";
  let parenDepth = 0;
  let inQuotes = false;

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (ch === '"' && expr[i - 1] !== "\\") {
      inQuotes = !inQuotes;
      current += ch;
      continue;
    }
    if (!inQuotes) {
      if (ch === "(") parenDepth++;
      else if (ch === ")" && parenDepth > 0) parenDepth--;
      else if (ch === "," && parenDepth === 0) {
        if (current.trim()) parts.push(current.trim());
        current = "";
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function unquotePostgrestValue(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"');
  }
  return trimmed;
}

function buildPredicateSql(
  allowed: Set<string>,
  op: FilterOp,
  column: string,
  value: unknown,
  values: unknown[]
): string | null {
  if (!allowed.has(column)) return null;
  const colSql = `"${column}"`;

  switch (op) {
    case "eq":
      values.push(value);
      return `${colSql} = $${values.length}`;
    case "neq":
      values.push(value);
      return `${colSql} IS DISTINCT FROM $${values.length}`;
    case "in":
      if (!Array.isArray(value)) return null;
      values.push(value);
      return `${colSql} = ANY($${values.length})`;
    case "ilike":
      values.push(String(value ?? ""));
      return `${colSql}::text ILIKE $${values.length}`;
    case "like":
      values.push(String(value ?? ""));
      return `${colSql}::text LIKE $${values.length}`;
    case "gt":
      values.push(value);
      return `${colSql} > $${values.length}`;
    case "gte":
      values.push(value);
      return `${colSql} >= $${values.length}`;
    case "lt":
      values.push(value);
      return `${colSql} < $${values.length}`;
    case "lte":
      values.push(value);
      return `${colSql} <= $${values.length}`;
    case "is":
      if (value === null) return `${colSql} IS NULL`;
      if (value === true) return `${colSql} IS TRUE`;
      if (value === false) return `${colSql} IS FALSE`;
      return null;
    default:
      return null;
  }
}

function parseOrPredicate(
  allowed: Set<string>,
  term: string,
  values: unknown[]
): string | null {
  const firstDot = term.indexOf(".");
  if (firstDot <= 0) return null;
  const secondDot = term.indexOf(".", firstDot + 1);
  if (secondDot <= firstDot + 1) return null;

  const column = term.slice(0, firstDot).trim();
  const op = term.slice(firstDot + 1, secondDot).trim().toLowerCase() as FilterOp;
  const rawVal = term.slice(secondDot + 1);

  let parsedVal: unknown = unquotePostgrestValue(rawVal);
  if (op === "is") {
    const lower = String(parsedVal).toLowerCase();
    parsedVal = lower === "null" ? null : lower === "true" ? true : lower === "false" ? false : parsedVal;
  } else if (op === "in") {
    const trimmed = rawVal.trim();
    const inner = trimmed.startsWith("(") && trimmed.endsWith(")") ? trimmed.slice(1, -1) : trimmed;
    parsedVal = splitTopLevelCommas(inner).map(unquotePostgrestValue);
  }

  return buildPredicateSql(allowed, op, column, parsedVal, values);
}

export function buildWhereClause(
  table: string,
  filters: FilterSpec[] = [],
  startIndex = 1
): { sql: string; values: unknown[] } {
  const allowed = TABLE_COLUMNS[table];
  const clauses: string[] = [];
  const values: unknown[] = new Array(Math.max(0, startIndex - 1));

  for (const f of filters) {
    if (f.op === "or" && typeof f.value === "string") {
      const orClauses = splitTopLevelCommas(f.value)
        .map((term) => parseOrPredicate(allowed, term, values))
        .filter((c): c is string => Boolean(c));
      if (orClauses.length > 0) {
        clauses.push(`(${orClauses.join(" OR ")})`);
      }
      continue;
    }

    const predicate = buildPredicateSql(allowed, f.op, f.column, f.value, values);
    if (predicate) clauses.push(predicate);
  }

  return {
    sql: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "",
    values: values.slice(Math.max(0, startIndex - 1)),
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "vary": "Authorization" },
  });
}

export async function handleGcpDbRequest(request: Request, env?: EnvMap): Promise<Response> {
  if (request.method !== "POST") {
    return jsonResponse({ data: null, error: { message: "Method not allowed" } }, 405);
  }

  const pool = getCloudSqlPool(env);
  if (!pool) {
    return jsonResponse(
      { data: null, error: { message: "GCP_DATABASE_URL is not configured on server" } },
      500
    );
  }

  try {
    const body = (await request.json()) as DbRequestBody;
    const table = body.table;
    if (!TABLE_COLUMNS[table]) {
      return jsonResponse({ data: null, error: { message: `Invalid table: ${table}` } }, 400);
    }
    const allowed = TABLE_COLUMNS[table];
    // Anonymous access is limited to a dedicated, fixed public site-media catalog.
    // Never let an untrusted query filter, project, or sort by a private filename.
    const catalogTypes = publicCatalogTypes(body);
    const authHeader = request.headers.get("authorization");
    const session = authHeader ? await (await import("./server-email")).verifySessionUser(request, env) : null;
    const actor = session && "user" in session ? session.user : null;
    const administrator = isAdmin(actor);
    if (!administrator) {
      if (catalogTypes) {
        const bucket = readEnv(env, "GCP_BUCKET_NAME") || "crearemind-media-prod";
        const result = await pool.query(`SELECT id, public_id, resource_type, url, NULL::text AS original_filename, created_at
          FROM public.media WHERE resource_type = ANY($1::text[])
          AND public_id LIKE 'site-media/uploads/%'
          AND url = $2 || public_id ORDER BY created_at DESC LIMIT 200`,
          [catalogTypes, `https://storage.googleapis.com/${bucket}/`]);
        return jsonResponse({ data: result.rows, error: null });
      }
      if (!actor) {
        return jsonResponse({ data: null, error: { message: "Authentication required" } }, session && "status" in session ? session.status : 401);
      }
      // A user's authenticated UUID is authoritative, not client filters or media-backed roles.
      const profileColumns = ownProfileColumns(body);
      if (actor.id && profileColumns) {
        const cols = profileColumns.map((c) => `"${c}"`).join(", ");
        const result = await pool.query(`SELECT ${cols} FROM public.profiles WHERE id = $1 LIMIT 1`, [actor.id]);
        return jsonResponse({ data: body.single ? result.rows[0] ?? null : result.rows, error: null });
      }
      // Legacy full-snapshot and delete+insert mutations require purpose-built scoped APIs.
      // Reject rather than trust self-editable media payloads or client-side filtering.
      return jsonResponse({ data: null, error: { message: "This operation requires verified administrator access" } }, 403);
    }
    // Site config publishing has a dedicated authenticated CAS/append endpoint.
    // Protect reserved versions even from broad/legacy public media mutations.
    const protectedMedia = `"public_id" IS DISTINCT FROM 'GLOBAL_SITE_CONTENT_CONFIG_V1' AND "resource_type" IS DISTINCT FROM 'site_config'`;
    const protectWhere = (where: string) => table === "media"
      ? (where ? where.replace(/^WHERE /, "WHERE (") + ") AND " + protectedMedia : "WHERE " + protectedMedia)
      : where;
    const isConfig = (row: unknown) => !!row && typeof row === "object" &&
      ((row as Record<string,unknown>)["public_id"] === SITE_CONFIG_ID || (row as Record<string,unknown>)["resource_type"] === SITE_CONFIG_TYPE);
    if (table === "media" && ["insert","upsert","update"].includes(body.action) &&
        (Array.isArray(body.payload) ? body.payload : [body.payload]).some(isConfig)) {
      return jsonResponse({data:null,error:{message:"Use the authenticated site content endpoint"}},403);
    }

    if (body.action === "select") {
      const cols = sanitizeColumns(table, body.columns).map((c) => `"${c}"`).join(", ");
      const where = buildWhereClause(table, body.filters, 1);
      let orderSql = "";
      if (body.order && allowed.has(body.order.column)) {
        orderSql = `ORDER BY "${body.order.column}" ${body.order.ascending ? "ASC" : "DESC"}`;
      }
      let limitSql = "";
      if (body.range && typeof body.range.from === "number" && typeof body.range.to === "number") {
        const limit = Math.max(1, body.range.to - body.range.from + 1);
        const offset = Math.max(0, body.range.from);
        limitSql = `LIMIT ${limit} OFFSET ${offset}`;
      } else if (typeof body.limit === "number" && body.limit > 0) {
        limitSql = `LIMIT ${Math.min(10_000, Math.floor(body.limit))}`;
      }

      const sql = `SELECT ${cols} FROM public."${table}" ${where.sql} ${orderSql} ${limitSql}`;
      const result = await pool.query(sql, where.values);
      const data = body.single ? result.rows[0] ?? null : result.rows;
      return jsonResponse({ data, error: null });
    }

    if (body.action === "insert" || body.action === "upsert") {
      const rows = Array.isArray(body.payload) ? body.payload : [body.payload];
      const inserted: unknown[] = [];

      for (const rawRow of rows) {
        if (!rawRow || typeof rawRow !== "object") continue;
        const row = rawRow as Record<string, unknown>;
        const keys = Object.keys(row).filter((k) => allowed.has(k) && row[k] !== undefined);
        if (keys.length === 0) continue;
        const colsSql = keys.map((k) => `"${k}"`).join(", ");
        const placeholders = keys.map((_, i) => `$${i + 1}`).join(", ");
        const vals = keys.map((k) => row[k]);

        let conflictSql = "";
        if (body.action === "upsert" && keys.includes("id")) {
          const updates = keys
            .filter((k) => k !== "id")
            .map((k) => `"${k}" = EXCLUDED."${k}"`)
            .join(", ");
          conflictSql = updates
            ? `ON CONFLICT ("id") DO UPDATE SET ${updates}${table === "media" ? " WHERE public.media.public_id IS DISTINCT FROM 'GLOBAL_SITE_CONTENT_CONFIG_V1' AND public.media.resource_type IS DISTINCT FROM 'site_config'" : ""}`
            : `ON CONFLICT ("id") DO NOTHING`;
        }

        const sql = `INSERT INTO public."${table}" (${colsSql}) VALUES (${placeholders}) ${conflictSql} RETURNING *`;
        const res = await pool.query(sql, vals);
        if (res.rows[0]) inserted.push(res.rows[0]);
      }

      return jsonResponse({
        data: body.single ? inserted[0] ?? null : inserted,
        error: null,
      });
    }

    if (body.action === "update") {
      const row = (body.payload || {}) as Record<string, unknown>;
      const keys = Object.keys(row).filter((k) => allowed.has(k) && row[k] !== undefined);
      if (keys.length === 0) {
        return jsonResponse({ data: [], error: null });
      }
      const setSql = keys.map((k, i) => `"${k}" = $${i + 1}`).join(", ");
      const setVals = keys.map((k) => row[k]);
      const where = buildWhereClause(table, body.filters, keys.length + 1);
      const sql = `UPDATE public."${table}" SET ${setSql} ${protectWhere(where.sql)} RETURNING *`;
      const res = await pool.query(sql, [...setVals, ...where.values]);
      return jsonResponse({ data: res.rows, error: null });
    }

    if (body.action === "delete") {
      const where = buildWhereClause(table, body.filters, 1);
      if (!where.sql) {
        return jsonResponse(
          { data: null, error: { message: "Delete requires at least one filter" } },
          400
        );
      }
      const sql = `DELETE FROM public."${table}" ${protectWhere(where.sql)}`;
      await pool.query(sql, where.values);
      return jsonResponse({ data: [], error: null });
    }

    return jsonResponse({ data: null, error: { message: "Unsupported action" } }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database operation failed";
    const code = (err as { code?: string } | null)?.code;
    console.error("[/api/gcp-db] error:", message);
    if (code === "53300") {
      return jsonResponse({ data: null, error: { message: "Database is temporarily busy. Please retry." } }, 503);
    }
    return jsonResponse({ data: null, error: { message: "Database operation failed" } }, 500);
  }
}

let cachedStorage: Storage | null = null;
let cachedCredKey = "";

export function getGcsClient(env?: EnvMap): { storage: Storage; bucketName: string } | null {
  const bucketName = readEnv(env, "GCP_BUCKET_NAME") || "crearemind-media-prod";
  const rawJson = readEnv(env, "GCP_SERVICE_ACCOUNT_JSON");
  const credPath = readEnv(env, "GOOGLE_APPLICATION_CREDENTIALS");

  if (!rawJson && !credPath) return null;

  const keyFingerprint = rawJson ? rawJson.slice(0, 64) : credPath;
  if (!cachedStorage || cachedCredKey !== keyFingerprint) {
    cachedCredKey = keyFingerprint;
    if (rawJson) {
      const credentials = JSON.parse(rawJson);
      cachedStorage = new Storage({
        projectId: credentials.project_id,
        credentials,
      });
    } else {
      cachedStorage = new Storage({ keyFilename: credPath });
    }
  }
  return { storage: cachedStorage, bucketName };
}

async function gcsHmacRequest(
  method: "PUT" | "DELETE",
  bucketName: string,
  objectKey: string,
  accessKey: string,
  secretKey: string,
  body?: Buffer,
  contentType = "application/octet-stream",
  cacheControl = "public, max-age=31536000"
): Promise<Response> {
  const host = "storage.googleapis.com";
  const region = "auto";
  const service = "s3";
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payload = body || Buffer.alloc(0);
  const payloadHash = crypto.createHash("sha256").update(payload).digest("hex");
  const encodedKey = objectKey
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const canonicalUri = `/${bucketName}/${encodedKey}`;

  const headerEntries: Array<[string, string]> =
    method === "PUT"
      ? [
          ["cache-control", cacheControl],
          ["content-type", contentType],
          ["host", host],
          ["x-amz-content-sha256", payloadHash],
          ["x-amz-date", amzDate],
        ]
      : [
          ["host", host],
          ["x-amz-content-sha256", payloadHash],
          ["x-amz-date", amzDate],
        ];

  const canonicalHeaders = headerEntries.map(([k, v]) => `${k}:${v}\n`).join("");
  const signedHeaders = headerEntries.map(([k]) => k).join(";");
  const canonicalRequest = `${method}\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${credentialScope}\n${crypto
    .createHash("sha256")
    .update(canonicalRequest)
    .digest("hex")}`;

  const hmac = (k: Buffer | string, d: string) => crypto.createHmac("sha256", k).update(d).digest();
  const kDate = hmac(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const reqHeaders: Record<string, string> = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: authorization,
  };
  if (method === "PUT") {
    reqHeaders["Cache-Control"] = cacheControl;
    reqHeaders["Content-Type"] = contentType;
  }

  return fetch(`https://${host}${canonicalUri}`, {
    method,
    headers: reqHeaders,
    body: method === "PUT" ? payload : undefined,
  });
}

export async function uploadBufferToGcs(
  env: EnvMap,
  folder: string,
  objectPath: string,
  buffer: Buffer,
  contentType = "application/octet-stream",
  cacheControl = "public, max-age=31536000"
): Promise<string | null> {
  const bucketName = readEnv(env, "GCP_BUCKET_NAME") || "crearemind-media-prod";
  const accessKey = readEnv(env, "GCP_STORAGE_ACCESS_KEY");
  const secretKey = readEnv(env, "GCP_STORAGE_SECRET_KEY");
  if (!accessKey || !secretKey) return null;

  const cleanFolder = folder.replace(/[^a-zA-Z0-9_-]/g, "_");
  const cleanPath = objectPath.replace(/^\/+/, "");
  const fullPath = cleanPath.startsWith(`${cleanFolder}/`)
    ? cleanPath
    : `${cleanFolder}/${cleanPath}`;

  const res = await gcsHmacRequest(
    "PUT",
    bucketName,
    fullPath,
    accessKey,
    secretKey,
    buffer,
    contentType,
    cacheControl
  );
  if (!res.ok) {
    throw new Error(`GCS PUT failed (${res.status}): ${await res.text()}`);
  }
  return `https://storage.googleapis.com/${bucketName}/${fullPath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

/** Only trusted admins may manage public task images; sensitive uploads are paused. */
export async function handleGcpStorageRequest(
  request: Request,
  env?: EnvMap
): Promise<Response> {
  const error = (message: string, status: number) => jsonResponse({ data: null, error: { message } }, status);
  if (request.method !== "POST") return error("Method not allowed", 405);
  const { verifyAdminRequest } = await import("./server-email");
  const auth = await verifyAdminRequest(request, env);
  if (!auth.authorized) return error(auth.reason, auth.status);
  // Exact keys only: no normalization of attacker-controlled paths or arbitrary prefixes.
  const folder = "intern-task-images";
  const parsePath = (value: unknown): string | null => {
    if (typeof value !== "string") return null;
    const path = value.startsWith(folder + "/") ? value : folder + "/" + value;
    return /^intern-task-images\/tasks\/[A-Za-z0-9_-]{1,180}\.(png|jpg|webp)$/.test(path) ? path : null;
  };
  try {
    const form = await request.formData();
    if (form.get("folder") !== folder) return error("Private document storage is temporarily unavailable", 503);
    const action = form.get("action") || "upload";
    let paths: string[] = [];
    let buffer: Buffer | undefined;
    let type = "";
    if (action === "upload") {
      const path = parsePath(form.get("path"));
      const file = form.get("file");
      if (!path || !(file instanceof Blob) || !file.size || file.size > 4 * 1024 * 1024) {
        return error("Invalid task image", 400);
      }
      buffer = Buffer.from(await file.arrayBuffer());
      const ext = path.split(".").pop();
      if (ext === "png" && buffer.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) type = "image/png";
      if (ext === "jpg" && buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) type = "image/jpeg";
      if (ext === "webp" && buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") type = "image/webp";
      if (!type) return error("Invalid task image format", 400);
      paths = [path];
    } else if (action === "remove") {
      let values: unknown;
      try { values = JSON.parse(String(form.get("paths") || "[]")); } catch { return error("Invalid paths", 400); }
      if (!Array.isArray(values) || values.length < 1 || values.length > 20) return error("Invalid paths", 400);
      const validated = values.map(parsePath);
      if (validated.some(path => path === null)) return error("Invalid task image path", 400);
      paths = validated as string[];
    } else {
      return error("Unsupported storage action", 400);
    }
    const bucketName = readEnv(env, "GCP_BUCKET_NAME") || "crearemind-media-prod";
    const accessKey = readEnv(env, "GCP_STORAGE_ACCESS_KEY");
    const secretKey = readEnv(env, "GCP_STORAGE_SECRET_KEY");
    const gcs = accessKey && secretKey ? null : getGcsClient(env);
    if (!(accessKey && secretKey) && !gcs) return error("Task image storage unavailable", 503);
    if (action === "upload" && buffer) {
      const path = paths[0];
      const cacheControl = "public, max-age=31536000";
      if (accessKey && secretKey) {
        const response = await gcsHmacRequest("PUT", bucketName, path, accessKey, secretKey, buffer, type, cacheControl);
        if (!response.ok) return error("Task image upload failed", 502);
      } else if (gcs) {
        await gcs.storage.bucket(gcs.bucketName).file(path).save(buffer, { resumable: false, contentType: type, metadata: { cacheControl } });
      }
      const publicUrl = `https://storage.googleapis.com/${bucketName}/${path.split("/").map(encodeURIComponent).join("/")}`;
      return jsonResponse({ data: { path, publicUrl }, error: null });
    }
    for (const path of paths) {
      if (accessKey && secretKey) {
        const response = await gcsHmacRequest("DELETE", bucketName, path, accessKey, secretKey);
        if (!response.ok && response.status !== 404) return error("Task image removal failed", 502);
      } else if (gcs) {
        await gcs.storage.bucket(gcs.bucketName).file(path).delete({ ignoreNotFound: true });
      }
    }
    return jsonResponse({ data: { removed: paths.length }, error: null });
  } catch {
    return error("Task image storage operation failed", 500);
  }
}

// Presence uses a separately testable security boundary.
export { handleGcpPresenceRequest } from "./server-presence";
