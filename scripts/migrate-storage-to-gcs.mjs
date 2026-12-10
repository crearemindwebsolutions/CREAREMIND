import crypto from "node:crypto";
import pg from "pg";

const { Pool } = pg;

const SUPABASE_PROJECT_REF = process.env.SUPABASE_PROJECT_REF || "nlmzvgnaghqbfacjviyf";
const SUPABASE_URL = process.env.SUPABASE_URL || "https://nlmzvgnaghqbfacjviyf.supabase.co";
const SUPABASE_ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN || "";

const GCP_DATABASE_URL = process.env.GCP_DATABASE_URL || "";

const GCS_BUCKET = process.env.GCP_BUCKET_NAME || "crearemind-media-prod";
const GCS_ACCESS_KEY = process.env.GCP_STORAGE_ACCESS_KEY || "";
const GCS_SECRET = process.env.GCP_STORAGE_SECRET_KEY || "";

async function supabaseSql(query) {
  const res = await fetch(
    `https://api.supabase.com/v1/projects/${SUPABASE_PROJECT_REF}/database/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${SUPABASE_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ query }),
    }
  );
  if (!res.ok) throw new Error(`Supabase SQL error (${res.status}): ${await res.text()}`);
  return res.json();
}

async function gcsPutObject(objectKey, buffer, contentType, cacheControl = "public, max-age=31536000") {
  const host = "storage.googleapis.com";
  const region = "auto";
  const service = "s3";
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = crypto.createHash("sha256").update(buffer).digest("hex");
  const encodedKey = objectKey
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const canonicalUri = `/${GCS_BUCKET}/${encodedKey}`;
  const canonicalHeaders =
    `cache-control:${cacheControl}\n` +
    `content-type:${contentType}\n` +
    `host:${host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "cache-control;content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = `PUT\n${canonicalUri}\n\n${canonicalHeaders}\n${signedHeaders}\n${payloadHash}`;
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = `AWS4-HMAC-SHA256\n${amzDate}\n${credentialScope}\n${crypto
    .createHash("sha256")
    .update(canonicalRequest)
    .digest("hex")}`;

  const hmac = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
  const kDate = hmac("AWS4" + GCS_SECRET, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");
  const authorization = `AWS4-HMAC-SHA256 Credential=${GCS_ACCESS_KEY}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(`https://${host}${canonicalUri}`, {
    method: "PUT",
    headers: {
      "Cache-Control": cacheControl,
      "Content-Type": contentType,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      Authorization: authorization,
    },
    body: buffer,
  });
  if (!res.ok) {
    throw new Error(`GCS PUT ${objectKey} failed (${res.status}): ${await res.text()}`);
  }
}

async function main() {
  console.log("1. Fetching Supabase storage object list...");
  const objects = await supabaseSql(
    `SELECT bucket_id, name, metadata->>'mimetype' AS mimetype
     FROM storage.objects
     WHERE bucket_id IN ('resumes', 'intern-task-images', 'intern-submissions')
     ORDER BY bucket_id, name`
  );
  console.log(`   Found ${objects.length} storage object(s) to migrate.`);

  let done = 0;
  let failed = 0;
  const CONCURRENCY = 6;

  for (let i = 0; i < objects.length; i += CONCURRENCY) {
    const batch = objects.slice(i, i + CONCURRENCY);
    await Promise.all(
      batch.map(async (obj) => {
        const srcUrl = `${SUPABASE_URL}/storage/v1/object/public/${obj.bucket_id}/${obj.name
          .split("/")
          .map(encodeURIComponent)
          .join("/")}`;
        const destKey = `${obj.bucket_id}/${obj.name}`;
        try {
          const resp = await fetch(srcUrl);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          const buf = Buffer.from(await resp.arrayBuffer());
          const mime = obj.mimetype || resp.headers.get("content-type") || "application/octet-stream";
          await gcsPutObject(destKey, buf, mime);
          done += 1;
        } catch (err) {
          failed += 1;
          console.warn(`   [warn] Failed ${destKey}:`, err.message);
        }
      })
    );
    if ((i + CONCURRENCY) % 60 === 0 || i + CONCURRENCY >= objects.length) {
      console.log(`   Progress: ${done}/${objects.length} uploaded (${failed} failed)...`);
    }
  }

  console.log("2. Rewriting Supabase Storage URLs in Cloud SQL public.media...");
  const pool = new Pool({
    connectionString: GCP_DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  try {
    const oldPrefix = `${SUPABASE_URL}/storage/v1/object/public/`;
    const newPrefix = `https://storage.googleapis.com/${GCS_BUCKET}/`;
    const upd = await pool.query(
      `UPDATE public.media
       SET url = replace(url, $1, $2)
       WHERE url LIKE '%' || $1 || '%'`,
      [oldPrefix, newPrefix]
    );
    console.log(`   Updated ${upd.rowCount} media row(s) to point to GCS URLs.`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Storage migration failed:", err);
  process.exit(1);
});
