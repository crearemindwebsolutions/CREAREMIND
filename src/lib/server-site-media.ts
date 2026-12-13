import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { verifyAdminRequest } from "./server-email";
import {
  SITE_MEDIA_PREFIX,
  SITE_MEDIA_TYPES,
  allowedSiteMediaSize,
  isSiteMediaContentType,
  type SiteMediaContentType,
} from "./site-media-policy";

const GCS = "https://storage.googleapis.com";

type StorageConfig = { bucket: string; accessKey: string; secret: string };
type Receipt = { objectKey: string; contentType: SiteMediaContentType; size: number; expires: number };

const hmac = (key: string | Buffer, text: string) =>
  createHmac("sha256", key).update(text).digest();

export function makeSiteMediaGrant(
  config: StorageConfig,
  contentType: SiteMediaContentType,
  size: number,
  actor: string,
  now = new Date(),
) {
  if (!isSiteMediaContentType(contentType) || !allowedSiteMediaSize(contentType, size)) {
    throw new Error("Unsupported media type or size.");
  }
  const objectKey = SITE_MEDIA_PREFIX + randomUUID() + "." + SITE_MEDIA_TYPES[contentType];
  const expires = now.getTime() + 15 * 60_000;
  const formExpiry = new Date(now.getTime() + 5 * 60_000).toISOString();
  const timestamp = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const date = timestamp.slice(0, 8);
  const scope = `${date}/auto/storage/goog4_request`;
  const fields = {
    key: objectKey,
    "Content-Type": contentType,
    "Cache-Control": "public, max-age=31536000, immutable",
    success_action_status: "204",
    "x-goog-algorithm": "GOOG4-HMAC-SHA256",
    "x-goog-credential": `${config.accessKey}/${scope}`,
    "x-goog-date": timestamp,
  };
  const conditions = [{ bucket: config.bucket }, ...Object.entries(fields).map(([k, v]) => ({ [k]: v })), ["content-length-range", size, size]];
  const policy = Buffer.from(JSON.stringify({ expiration: formExpiry, conditions })).toString("base64");
  const policyKey = hmac(hmac(hmac(hmac(`GOOG4${config.secret}`, date), "auto"), "storage"), "goog4_request");
  const encoded = Buffer.from(JSON.stringify({ objectKey, contentType, size, expires } satisfies Receipt)).toString("base64url");
  const proof = hmac(config.secret, `site-media-receipt:v1:${actor.toLowerCase()}:${encoded}`).toString("base64url");
  return {
    action: `${GCS}/${config.bucket}`,
    fields: { ...fields, policy, "x-goog-signature": hmac(policyKey, policy).toString("hex") },
    receipt: `${encoded}.${proof}`,
  };
}

export function readSiteMediaReceipt(token: unknown, secret: string, actor: string, now = Date.now()): Receipt | null {
  if (typeof token !== "string" || !/^[\w-]{1,700}\.[\w-]{43}$/.test(token)) return null;
  const [encoded, supplied] = token.split(".");
  if (!encoded || !supplied) return null;
  const expected = hmac(secret, `site-media-receipt:v1:${actor.toLowerCase()}:${encoded}`);
  const actual = Buffer.from(supplied, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const r = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Receipt;
    if (!/^site-media\/uploads\/[0-9a-f-]{36}\.[a-z0-9]+$/.test(r.objectKey) ||
        !isSiteMediaContentType(r.contentType) || !allowedSiteMediaSize(r.contentType, r.size) ||
        !Number.isSafeInteger(r.expires) || r.expires <= now ||
        !r.objectKey.endsWith("." + SITE_MEDIA_TYPES[r.contentType])) return null;
    return r;
  } catch {
    return null;
  }
}

function read(env: Record<string, unknown> | undefined, key: string) {
  const value = env?.[key] || (typeof process !== "undefined" ? process.env[key] : undefined);
  return typeof value === "string" ? value : "";
}

export async function handleSiteMediaUploadRequest(request: Request, environment?: unknown): Promise<Response> {
  const fail = (message: string, status: number) => Response.json({ error: message }, { status });
  if (request.method !== "POST") return fail("Method not allowed", 405);
  const auth = await verifyAdminRequest(request, environment);
  if (!auth.authorized) return fail(auth.reason, auth.status);
  const env = environment as Record<string, unknown> | undefined;
  const config = {
    bucket: read(env, "GCP_BUCKET_NAME") || "crearemind-media-prod",
    accessKey: read(env, "GCP_STORAGE_ACCESS_KEY"),
    secret: read(env, "GCP_STORAGE_SECRET_KEY"),
  };
  if (!/^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$/.test(config.bucket) || !config.accessKey || !config.secret) {
    return fail("Google Cloud website uploads are not configured.", 503);
  }

  let body: { action?: unknown; contentType?: unknown; size?: unknown; receipt?: unknown };
  try {
    const raw = await request.text();
    if (raw.length > 4096) return fail("Upload request is too large.", 413);
    body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) return fail("Invalid upload request.", 400);
  } catch {
    return fail("Invalid upload request.", 400);
  }

  if (body.action === "create") {
    if (!isSiteMediaContentType(body.contentType) || !allowedSiteMediaSize(body.contentType, body.size)) {
      return fail("Unsupported media type or size.", 400);
    }
    return Response.json(makeSiteMediaGrant(config, body.contentType, body.size, auth.email));
  }

  if (body.action === "verify") {
    const r = readSiteMediaReceipt(body.receipt, config.secret, auth.email);
    if (!r) return fail("This upload has expired. Choose the file again.", 400);
    const publicUrl = `${GCS}/${config.bucket}/${r.objectKey}`;
    try {
      const head = await fetch(publicUrl, {
        method: "HEAD",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!head.ok || Number(head.headers.get("content-length")) !== r.size ||
          head.headers.get("content-type")?.split(";")[0] !== r.contentType ||
          !head.headers.get("x-goog-generation")) {
        return fail("Google Cloud did not confirm this file. No media record was added.", 409);
      }
      return Response.json({ publicUrl, objectKey: r.objectKey });
    } catch {
      return fail("Could not verify the upload with Google Cloud. No media record was added.", 502);
    }
  }
  return fail("Invalid upload action.", 400);
}
