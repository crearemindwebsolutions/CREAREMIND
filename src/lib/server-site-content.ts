import { getCloudSqlPool } from "./server-gcp-db";
import { verifyAdminRequest } from "./server-email";
import { applyMediaRestore, isCompleteSiteContent, SITE_CONFIG_ID, SITE_CONFIG_TYPE } from "./site-content-policy";

const latestSql = "SELECT id, url FROM public.media WHERE public_id = $1 AND resource_type = $2 ORDER BY created_at DESC, id DESC LIMIT 1";
const params = [SITE_CONFIG_ID, SITE_CONFIG_TYPE];
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: {"Cache-Control":"no-store", Vary:"Authorization"} });

export async function handleSiteContent(request: Request, env?: unknown): Promise<Response> {
  if (!["GET","POST"].includes(request.method)) return reply({},405);
  try {
    const pool = getCloudSqlPool(env as Record<string,unknown> | undefined);
    if (!pool) return reply({error:"Site content unavailable"},503);
    if (request.method === "GET") {
      const result = await pool.query(latestSql, params);
      const row = result.rows[0];
      if (!row) return reply({error:"No published site config"},404);
      const content = JSON.parse(row.url);
      if (!isCompleteSiteContent(content)) return reply({error:"Published site config is incomplete"},503);
      return reply({content,revision:String(row.id)});
    }
    const auth = await verifyAdminRequest(request,env);
    if (!auth.authorized) return reply({error:"Administrator privileges required"},auth.status);
    const raw = await request.text();
    if (raw.length > 2_000_000) return reply({error:"Content too large"},413);
    const {content,expectedRevision,mediaChanges} = JSON.parse(raw);
    if (typeof expectedRevision !== "string" || !expectedRevision || (mediaChanges === undefined && !isCompleteSiteContent(content))) return reply({error:"Complete content and baseline revision required"},400);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))",[SITE_CONFIG_ID]);
      const latest = (await client.query(latestSql,params)).rows[0];
      if (!latest || String(latest.id) !== expectedRevision) {
        await client.query("ROLLBACK");
        return reply({error:"Site content changed. Refresh before editing."},409);
      }
      const original = JSON.parse(latest.url);
      if (!isCompleteSiteContent(original)) {
        await client.query("ROLLBACK");
        return reply({error:"Published config is incomplete; recover it before editing."},409);
      }
      let next = content;
      if (mediaChanges !== undefined) {
        try { next = applyMediaRestore(original,mediaChanges).content; }
        catch (err) { await client.query("ROLLBACK"); return reply({error:err instanceof Error ? err.message : "Invalid restore file"},409); }
      }
      const serialized = JSON.stringify(next);
      if (serialized === JSON.stringify(original)) {
        await client.query("COMMIT");
        return reply({revision:String(latest.id),content:original});
      }
      const inserted = await client.query("INSERT INTO public.media (public_id,resource_type,url,original_filename) VALUES ($1,$2,$3,$4) RETURNING id", [...params,serialized,"config_"+Date.now()]);
      const id = inserted.rows[0]?.id;
      if (!id) throw new Error("Insert did not return a revision");
      await client.query("COMMIT");
      return reply({revision:String(id),content:next});
    } catch {
      await client.query("ROLLBACK").catch(()=>{});
      return reply({error:"Could not save site content; previous revision preserved."},503);
    } finally { client.release(); }
  } catch {
    return reply({error:"Could not load or save site configuration"},503);
  }
}
