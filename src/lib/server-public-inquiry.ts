import { randomUUID } from "node:crypto";
import { getCloudSqlPool } from "./server-gcp-db";

const services = new Set([
  "Web Application & SaaS", "Mobile Apps (iOS & Android)", "Shop Billing & POS Counters",
  "E-Commerce & Online Stores", "Video Editing & Social Growth", "Custom Software & Business ERP",
]);
const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function readBoundedJson(request: Request, max = 8192): Promise<unknown> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) throw Error("bad");
  const reader = request.body?.getReader();
  if (!reader) throw Error("bad");
  let length = 0;
  const parts: Uint8Array[] = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > max) { await reader.cancel(); throw Error("bad"); }
      parts.push(value);
    }
    return JSON.parse(Buffer.concat(parts).toString("utf8"));
  } finally { reader.releaseLock(); }
}

export function validateInquiry(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw Error("bad");
  const raw = input as Record<string, unknown>;
  if (Object.keys(raw).some(k => !["name","phone","email","service","brief"].includes(k))) throw Error("bad");
  const field = (key: string, max: number, required = false) => {
    const value = raw[key] ?? "";
    if (typeof value !== "string" || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) throw Error("bad");
    const trimmed = value.trim();
    if (required && !trimmed) throw Error("bad");
    return trimmed;
  };
  const name = field("name", 120, true);
  const phone = field("phone", 32, true);
  const phoneDigits = phone.replace(/\D/g, "");
  const email = field("email", 254).toLowerCase();
  const service = field("service", 80, true);
  const brief = field("brief", 2000);
  if (phoneDigits.length < 7 || phoneDigits.length > 15 || !/^[+\d\s().-]+$/.test(phone) ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || !services.has(service)) throw Error("bad");
  return { name, phone, email: email || "Not provided", service, brief: brief || "Requested project kickoff & consultation" };
}

// Database transaction serializes the bounded public write across instances. No caller-supplied ID,
// status, role, recipient, or read capability. Do not create user/account records from public input.
export async function handlePublicInquiry(request: Request, env?: Record<string, unknown>): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin)
    return json({ error: "Forbidden" }, 403);
  let data: ReturnType<typeof validateInquiry>;
  try { data = validateInquiry(await readBoundedJson(request)); } catch { return json({ error: "Invalid inquiry details" }, 400); }
  const pool = getCloudSqlPool(env);
  if (!pool) return json({ error: "Inquiry service temporarily unavailable" }, 503);
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '3s'");
    await client.query("SET LOCAL statement_timeout = '5s'");
    await client.query("SELECT pg_advisory_xact_lock($1)", [7619221]);
    const recent = await client.query("SELECT url FROM public.media WHERE resource_type = $1 AND created_at >= NOW() - INTERVAL '1 hour' ORDER BY created_at DESC LIMIT 60", ["client_inquiry"]);
    const phone = data.phone.replace(/\D/g, "");
    const repeats = recent.rows.filter(row => {
      try { const prior = JSON.parse(row.url); return String(prior.phone || "").replace(/\D/g, "") === phone ||
        (data.email !== "Not provided" && String(prior.email || "").toLowerCase() === data.email); } catch { return false; }
    }).length;
    if (recent.rows.length >= 60 || repeats >= 3) {
      await client.query("ROLLBACK");
      return json({ error: "Too many inquiries. Please try again later." }, 429);
    }
    const now = new Date();
    const id = "CM-REQ-" + randomUUID();
    const createdAt = now.toISOString();
    const record = { ...data, id, status: "New", createdAt, timestamp: now.getTime() };
    await client.query("INSERT INTO public.media (public_id, resource_type, url, original_filename) VALUES ($1, $2, $3, $4)",
      ["CREARE_INQUIRY_" + id, "client_inquiry", JSON.stringify(record), data.name]);
    await client.query("COMMIT");
    return json({ success: true, id }, 201);
  } catch {
    if (client) await client.query("ROLLBACK").catch(() => {});
    return json({ error: "Inquiry service temporarily unavailable" }, 503);
  } finally { client?.release(); }
}
