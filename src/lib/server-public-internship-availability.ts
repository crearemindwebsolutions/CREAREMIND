import { getCloudSqlPool } from "./server-gcp-db";
import type { PublicInternshipAvailability } from "./public-internship-availability";

const response = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const normalize = (name: string) => name.trim().toLowerCase();
const MAX_ROWS = 10_000;

export function summarizeAvailability(configRows: Array<{ url: string; resource_type: string }>, appRows: Array<{ url: string }>): PublicInternshipAvailability {
  if (appRows.length > MAX_ROWS) throw Error("Availability exceeds safe limit");
  const domainRow = configRows.find(r => r.resource_type === "internship_domains_config");
  const portalRow = configRows.find(r => r.resource_type === "internship_portal_config");
  if (!domainRow || !portalRow) throw Error("Availability configuration unavailable");
  const domains = JSON.parse(domainRow.url);
  const portal = JSON.parse(portalRow.url);
  if (!Array.isArray(domains) || domains.length > 200 || typeof portal?.isOpen !== "boolean") throw Error("Invalid configuration");
  const seen = new Set<string>();
  const counts = new Map<string, number>();
  for (const row of appRows) {
    const item = JSON.parse(row.url);
    if (!item || typeof item.id !== "string" || !item.id) throw Error("Invalid application");
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    if (item.isDeleted) continue;
    if (typeof item.domain !== "string") throw Error("Invalid application");
    const domain = normalize(item.domain);
    counts.set(domain, (counts.get(domain) || 0) + 1);
  }
  return {
    intakeOpen: portal.isOpen,
    // Required private resume storage and authenticated submit path are not yet verified.
    acceptingApplications: false,
    domains: domains.map(d => {
      if (!d || typeof d.name !== "string" || d.name.length > 120 || !d.name.trim() || typeof d.id !== "string" || d.id.length > 120 ||
        typeof d.isOpen !== "boolean" || !(d.maxApplications === null || Number.isSafeInteger(d.maxApplications))) throw Error("Invalid domain");
      const currentCount = counts.get(normalize(d.name)) || 0;
      const maxApplications = d.maxApplications > 0 ? d.maxApplications : null;
      const remaining = maxApplications === null ? null : Math.max(0, maxApplications - currentCount);
      return { id: d.id, name: d.name, description: typeof d.description === "string" ? d.description.slice(0,1000) : "",
        updatedAt: 0, maxApplications, isOpen: d.isOpen, featured: d.featured === true, badge: typeof d.badge === "string" ? d.badge.slice(0,80) : "",
        currentCount, remaining, isFull: remaining === 0 };
    }),
  };
}

export async function handlePublicInternshipAvailability(request: Request, env?: Record<string, unknown>): Promise<Response> {
  if (request.method !== "GET") return response({ error: "Method not allowed" },405);
  try {
    const pool = getCloudSqlPool(env);
    if (!pool) throw Error("Unavailable");
    const config = await pool.query("SELECT DISTINCT ON (resource_type) resource_type, url FROM public.media WHERE (resource_type = $1 AND public_id = $2) OR (resource_type = $3 AND public_id = $4) ORDER BY resource_type, created_at DESC, id DESC", ["internship_domains_config","CREARE_INTERN_DOMAINS_V1","internship_portal_config","CREARE_INTERN_PORTAL_CONFIG_V1"]);
    const apps = await pool.query("SELECT url FROM public.media WHERE resource_type = $1 ORDER BY created_at DESC, id DESC LIMIT $2", ["internship_application", MAX_ROWS + 1]);
    return response(summarizeAvailability(config.rows, apps.rows));
  } catch { return response({ error: "Internship availability temporarily unavailable" },503); }
}
