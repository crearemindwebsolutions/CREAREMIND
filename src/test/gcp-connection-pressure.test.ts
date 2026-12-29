import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const query = vi.fn();
  const on = vi.fn();
  const end = vi.fn().mockResolvedValue(undefined);
  const attach = vi.fn();
  const Pool = vi.fn(function () { return { query, on, end }; });
  return { query, on, end, attach, Pool };
});

vi.mock("pg", () => ({ default: { Pool: mocks.Pool } }));
vi.mock("@vercel/functions", () => ({ attachDatabasePool: mocks.attach }));
vi.mock("../lib/server-email", () => ({verifySessionUser: async (req: Request) => {
 const token = req.headers.get('authorization');
 if (token === 'Bearer synthetic-admin') return {user:{id:'synthetic-admin',email:'admin@example.invalid',app_metadata:{role:'admin'}}};
 if (token === 'Bearer synthetic-owner') return {user:{id:'synthetic-owner',email:'owner@example.invalid',user_metadata:{role:'admin'},app_metadata:{}}};
 return {status:401,reason:'invalid synthetic token'};
}}));

import { getCloudSqlPool, handleGcpDbRequest } from "../lib/server-gcp-db";

const env = { GCP_DATABASE_URL: "postgres://synthetic-task-incident/fixture", VERCEL: "1" };
const readTasks = () => new Request("http://example.test/api/gcp-db", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer synthetic-admin" },
  body: JSON.stringify({
    action: "select", table: "media", columns: "resource_type,url",
    filters: [{ op: "eq", column: "resource_type", value: "intern_task" }],
  }),
});

afterEach(() => vi.restoreAllMocks());

describe("workspace database pressure", () => {
  it("attaches one shared Vercel pool and reuses it with a short idle timeout", () => {
    const pool = getCloudSqlPool(env);
    expect(getCloudSqlPool(env)).toBe(pool);
    expect(mocks.Pool).toHaveBeenCalledTimes(1);
    expect(mocks.Pool).toHaveBeenCalledWith(expect.objectContaining({ max: 5, idleTimeoutMillis: 5000 }));
    expect(mocks.attach).toHaveBeenCalledExactlyOnceWith(pool);
    expect(mocks.on).toHaveBeenCalledWith("error", expect.any(Function));
  });

  it("does not pass failed task reads off as empty lists, and returns tasks on the next successful read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const overCapacity = Object.assign(new Error("remaining connection slots are reserved"), { code: "53300" });
    const row = { resource_type: "intern_task", url: JSON.stringify({ id: "synthetic-task", status: "Completed" }) };
    mocks.query.mockRejectedValueOnce(overCapacity).mockResolvedValueOnce({ rows: [row] });

    const failed = await handleGcpDbRequest(readTasks(), env);
    expect(failed.status).toBe(503);
    expect(await failed.json()).toEqual({ data: null, error: { message: "Database is temporarily busy. Please retry." } });

    const retried = await handleGcpDbRequest(readTasks(), env);
    expect(retried.status).toBe(200);
    expect(await retried.json()).toEqual({ data: [row], error: null });
  });
});

describe("protect global site configuration through generic media API",()=>{
 const req=(body:unknown)=>new Request("http://example.test/api/gcp-db",{method:"POST", headers:{Authorization:"Bearer synthetic-admin"},body:JSON.stringify(body)});
 it("blocks legacy config inserts and prevents broad mutation from deleting/updating protected versions",async()=>{
  mocks.query.mockClear().mockResolvedValue({rows:[]});
  expect((await handleGcpDbRequest(req({table:"media",action:"insert",payload:{public_id:"GLOBAL_SITE_CONTENT_CONFIG_V1",resource_type:"site_config",url:"{}"}}),env)).status).toBe(403);
  expect(mocks.query).not.toHaveBeenCalled();
  expect((await handleGcpDbRequest(req({table:"media",action:"delete",filters:[{op:"eq",column:"public_id",value:"GLOBAL_SITE_CONTENT_CONFIG_V1"}]}),env)).status).toBe(200);
  expect(mocks.query.mock.calls[0]?.[0]).toContain('"public_id" IS DISTINCT FROM');
  expect((await handleGcpDbRequest(req({table:"media",action:"update",payload:{url:"new"},filters:[{op:"eq",column:"id",value:"some-id"}]}),env)).status).toBe(200);
  expect(mocks.query.mock.calls[1]?.[0]).toContain('"resource_type" IS DISTINCT FROM');
  expect((await handleGcpDbRequest(req({table:"media",action:"insert",payload:{public_id:"ordinary-media",resource_type:"image",url:"https://example.test/img"}}),env)).status).toBe(200);
  expect(mocks.query.mock.calls[2]?.[0]).toMatch(/^INSERT/);
 });
});


describe('gateway access containment (synthetic DB)', () => {
 const req=(body:unknown,token?:string)=>new Request('https://example.invalid/api/gcp-db',{method:'POST',headers: token ? {Authorization:`Bearer ${token}`} : undefined,body:JSON.stringify(body)});
 it('denies anonymous and non-admin private read/write without querying DB',async()=>{
   mocks.query.mockClear();
   for (const action of ['select','insert','upsert','update','delete']) {
     const body={action,table:'media',filters:[{op:'eq',column:'resource_type',value:'intern_profile'}]};
     expect((await handleGcpDbRequest(req(body),env)).status).toBe(401);
     expect((await handleGcpDbRequest(req(body,'synthetic-owner'),env)).status).toBe(403);
   }
   expect(mocks.query).not.toHaveBeenCalled();
 });
 it('scopes exact public catalog to site-media prefix and hides original_filename in SQL',async()=>{
   mocks.query.mockClear().mockResolvedValueOnce({rows:[]});
   const result=await handleGcpDbRequest(req({action:'select',table:'media',filters:[{op:'in',column:'resource_type',value:['image','video','deleted']}]}),env);
   expect(result.status).toBe(200);
   expect(result.headers.get('cache-control')).toBe('no-store');
   expect(mocks.query.mock.calls[0][0]).toContain("public_id LIKE 'site-media/uploads/%'");
   expect(mocks.query.mock.calls[0][0]).toContain('NULL::text AS original_filename');
   expect(mocks.query.mock.calls[0][1][0]).toEqual(['image','video']);
 });
 it('ignores forged owner identity and scopes self profiles to verified ID',async()=>{
   mocks.query.mockClear().mockResolvedValueOnce({rows:[]});
   const result=await handleGcpDbRequest(req({action:'select',table:'profiles',columns:'full_name',filters:[{op:'eq',column:'id',value:'other-id'}]},'synthetic-owner'),env);
   expect(result.status).toBe(200);
   expect(mocks.query.mock.calls[0][1]).toEqual(['synthetic-owner']);
 });
});
