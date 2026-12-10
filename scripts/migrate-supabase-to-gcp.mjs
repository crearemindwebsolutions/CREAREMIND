import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Pool } = pg;

const SUPABASE_PROJECT_REF = process.env.SUPABASE_PROJECT_REF || "nlmzvgnaghqbfacjviyf";
const SUPABASE_ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN || "";

const GCP_DATABASE_URL = process.env.GCP_DATABASE_URL || "";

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
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase SQL error (${res.status}): ${text}`);
  }
  return res.json();
}

async function main() {
  const pool = new Pool({
    connectionString: GCP_DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });

  try {
    console.log("1. Connecting to Cloud SQL & applying schema...");
    await pool.query(`DROP TABLE IF EXISTS public.profiles;`);
    const schemaSql = fs.readFileSync(
      path.resolve(process.cwd(), "scripts/gcp-schema.sql"),
      "utf8"
    );
    await pool.query(schemaSql);
    console.log("   Schema applied successfully.");

    console.log("2. Migrating public.profiles...");
    const profiles = await supabaseSql(
      `SELECT id, full_name, plan, billing, plan_selected_at, created_at, updated_at FROM public.profiles ORDER BY created_at ASC`
    );
    console.log(`   Fetched ${profiles.length} profiles from Supabase.`);

    const pIds = [];
    const pNames = [];
    const pPlans = [];
    const pBillings = [];
    const pSelectedAts = [];
    const pCreatedAts = [];
    const pUpdatedAts = [];

    for (const p of profiles) {
      pIds.push(p.id);
      pNames.push(p.full_name || null);
      pPlans.push(p.plan || null);
      pBillings.push(p.billing || null);
      pSelectedAts.push(p.plan_selected_at || null);
      pCreatedAts.push(p.created_at || new Date().toISOString());
      pUpdatedAts.push(p.updated_at || new Date().toISOString());
    }

    if (pIds.length > 0) {
      await pool.query(
        `INSERT INTO public.profiles (id, full_name, plan, billing, plan_selected_at, created_at, updated_at)
         SELECT * FROM unnest($1::uuid[], $2::text[], $3::text[], $4::text[], $5::timestamptz[], $6::timestamptz[], $7::timestamptz[])
         ON CONFLICT (id) DO UPDATE SET
           full_name = EXCLUDED.full_name,
           plan = EXCLUDED.plan,
           billing = EXCLUDED.billing,
           plan_selected_at = EXCLUDED.plan_selected_at,
           updated_at = EXCLUDED.updated_at`,
        [pIds, pNames, pPlans, pBillings, pSelectedAts, pCreatedAts, pUpdatedAts]
      );
    }
    console.log(`   Upserted ${pIds.length} profiles into Cloud SQL.`);

    console.log("3. Migrating public.media in batches...");
    const [{ total }] = await supabaseSql(`SELECT COUNT(*)::int AS total FROM public.media`);
    console.log(`   Total public.media rows in Supabase: ${total}`);

    const BATCH = 1000;
    let offset = 0;
    let totalMigrated = 0;

    while (offset < total) {
      const rows = await supabaseSql(
        `SELECT id, public_id, resource_type, url, original_filename, created_at
         FROM public.media
         ORDER BY created_at ASC, id ASC
         LIMIT ${BATCH} OFFSET ${offset}`
      );
      if (!Array.isArray(rows) || rows.length === 0) break;

      const ids = [];
      const publicIds = [];
      const resourceTypes = [];
      const urls = [];
      const filenames = [];
      const createdAts = [];

      for (const r of rows) {
        ids.push(r.id);
        publicIds.push(r.public_id || "");
        resourceTypes.push(r.resource_type || "unknown");
        urls.push(r.url || "");
        filenames.push(r.original_filename || null);
        createdAts.push(r.created_at || new Date().toISOString());
      }

      await pool.query(
        `INSERT INTO public.media (id, public_id, resource_type, url, original_filename, created_at)
         SELECT * FROM unnest($1::uuid[], $2::text[], $3::text[], $4::text[], $5::text[], $6::timestamptz[])
         ON CONFLICT (id) DO NOTHING`,
        [ids, publicIds, resourceTypes, urls, filenames, createdAts]
      );

      totalMigrated += rows.length;
      offset += BATCH;
      console.log(`   Migrated ${totalMigrated}/${total} media rows...`);
    }

    const verifyRes = await pool.query(
      `SELECT (SELECT COUNT(*)::int FROM public.profiles) AS profiles_count, (SELECT COUNT(*)::int FROM public.media) AS media_count`
    );
    console.log("4. Cloud SQL verification:", verifyRes.rows[0]);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
