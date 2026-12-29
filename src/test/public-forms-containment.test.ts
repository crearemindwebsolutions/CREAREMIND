import { beforeEach, describe, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ getPool: vi.fn(), q: vi.fn(), release: vi.fn(), connect: vi.fn() }));
vi.mock("../lib/server-gcp-db", () => ({ getCloudSqlPool: mock.getPool }));
import { handlePublicInquiry } from "../lib/server-public-inquiry";
import { handlePublicInternshipAvailability, summarizeAvailability } from "../lib/server-public-internship-availability";

const inquiry = { name: "Synthetic Person", phone: "+91 9876543210", email: "synthetic@example.invalid", service: "Web Application & SaaS", brief: "Synthetic test" };
const request = (data: unknown, method = "POST") => new Request("https://example.invalid/api/public-inquiry", { method, headers: { "content-type": "application/json" }, ...(method === "POST" ? { body: JSON.stringify(data) } : {}) });
beforeEach(() => {
  vi.resetAllMocks();
  mock.getPool.mockReturnValue({ connect: mock.connect, query: mock.q });
  mock.connect.mockResolvedValue({ query: mock.q, release: mock.release });
  mock.q.mockResolvedValue({ rows: [] });
});
describe("dedicated inquiry endpoint", () => {
  it("inserts only server-owned identity/status and returns no customer detail", async () => {
    const res = await handlePublicInquiry(request(inquiry));
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(["id","success"]);
    expect(body.id).toMatch(/^CM-REQ-/);
    const insertion = mock.q.mock.calls.find(([sql]) => sql.startsWith("INSERT"));
    expect(insertion?.[1][0]).toBe("CREARE_INQUIRY_" + body.id);
    expect(JSON.parse(insertion?.[1][2]).status).toBe("New");
    expect(mock.q.mock.calls.at(-1)?.[0]).toBe("COMMIT");
  });
  it.each([{...inquiry, status:"Completed"}, {...inquiry, role:"Admin"}, {...inquiry, id:"overwrite"}, {...inquiry, brief:"x".repeat(8200)}, {...inquiry, email:"bad"}])("rejects malformed or unauthorized payload before DB", async data => {
    expect((await handlePublicInquiry(request(data))).status).toBe(400);
    expect(mock.getPool).not.toHaveBeenCalled();
  });
  it("no private reads", async () => {
    expect((await handlePublicInquiry(request(null,"GET"))).status).toBe(405);
    expect(mock.getPool).not.toHaveBeenCalled();
  });
  it("persistent global and repeat caps", async () => {
    mock.q.mockImplementation(async sql => ({ rows: sql.startsWith("SELECT url") ? Array(3).fill({url: JSON.stringify(inquiry)}) : [] }));
    expect((await handlePublicInquiry(request(inquiry))).status).toBe(429);
    expect(mock.q.mock.calls.some(([sql]) => sql.startsWith("INSERT"))).toBe(false);
    mock.q.mockImplementation(async sql => ({ rows: sql.startsWith("SELECT url") ? Array(60).fill({url: "{}"}) : [] }));
    expect((await handlePublicInquiry(request(inquiry))).status).toBe(429);
  });
  it("failed inserts never return success", async () => {
    mock.q.mockImplementation(async sql => { if (sql.startsWith("INSERT")) throw Error("private SQL issue"); return {rows:[]}; });
    const result = await handlePublicInquiry(request(inquiry));
    expect(result.status).toBe(503);
    expect(await result.text()).not.toContain("private SQL issue");
    expect(mock.q.mock.calls.at(-1)?.[0]).toBe("ROLLBACK");
  });
});
const configs = [
  { resource_type: "internship_domains_config", url: JSON.stringify([{id:"domain1", name:"Web Development", isOpen:true, maxApplications:2, internal:"secret"}]) },
  { resource_type: "internship_portal_config", url: JSON.stringify({isOpen:true,secret:"not public"}) },
];
const applications = [
  {url:JSON.stringify({id:"1",domain:"Web Development",email:"private@example.invalid"})},
  {url:JSON.stringify({id:"1",domain:"Web Development",email:"private@example.invalid"})},
  {url:JSON.stringify({id:"2",domain:"Web Development",isDeleted:true})},
  {url:JSON.stringify({id:"2",domain:"Web Development"})},
];
describe("public availability", () => {
  it("aggregates current distinct nondeleted rows, whitelists fields and keeps submissions paused", () => {
    const summary = summarizeAvailability(configs, applications);
    expect(summary.domains[0]).toMatchObject({currentCount:1,remaining:1,isFull:false});
    expect(summary.intakeOpen).toBe(true);
    expect(summary.acceptingApplications).toBe(false);
    expect(JSON.stringify(summary)).not.toMatch(/private@|secret|internal/);
  });
  it("returns only aggregates; database failures are explicit", async () => {
    mock.q.mockResolvedValueOnce({rows:configs}).mockResolvedValueOnce({rows:applications});
    const req = new Request("https://example.invalid/api/public-internship-availability");
    const result = await handlePublicInternshipAvailability(req);
    expect(result.status).toBe(200);
    expect(await result.text()).not.toContain("private@example");
    mock.q.mockRejectedValueOnce(Error("bad"));
    expect((await handlePublicInternshipAvailability(req)).status).toBe(503);
  });
  it("missing config is unavailable rather than inventing defaults", () => {
    expect(() => summarizeAvailability([], applications)).toThrow();
  });
});
