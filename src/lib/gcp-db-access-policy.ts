// Fail-closed emergency containment. Do not expose original_filename, arbitrary
// filters, sort keys, or private resource types through the public catalog.
interface GatewayShape { action?: unknown; table?: unknown; columns?: string; filters?: Array<{op?: unknown; column?: unknown; value?: unknown}>; order?:unknown; limit?:unknown; range?:unknown; single?:unknown; payload?:unknown }
export function publicCatalogTypes(body: GatewayShape): string[] | null {
  if (body.action !== 'select' || body.table !== 'media' || body.payload !== undefined || body.single || body.range || !Array.isArray(body.filters) || body.filters.length !== 1) return null;
  const f = body.filters[0];
  if (f.column !== 'resource_type') return null;
  const values = f.op === 'eq' ? [f.value] : f.op === 'in' && Array.isArray(f.value) ? f.value : [];
  if (!values.length || values.some(x => !['image','video','deleted'].includes(String(x)))) return null;
  const safe = [...new Set(values.filter(x => x === 'image' || x === 'video'))] as string[];
  // Tombstones can contain former sensitive file names; do not return them.
  return safe.length ? safe : null;
}
const OWN_FIELDS = ['id','full_name','plan','billing','plan_selected_at','created_at','updated_at'];
export function ownProfileColumns(body: GatewayShape): string[] | null {
  if (body.action !== 'select' || body.table !== 'profiles' || body.payload !== undefined) return null;
  if (body.filters && (!Array.isArray(body.filters) || body.filters.some(f=>f.op !== 'eq' || f.column !== 'id'))) return null;
  const cols = !body.columns || body.columns === '*' ? OWN_FIELDS : body.columns.split(',').map(c=>c.trim());
  return cols.length && cols.every(c=>OWN_FIELDS.includes(c)) ? cols : null;
}
