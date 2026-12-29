import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks=vi.hoisted(()=>({query:vi.fn(),session:vi.fn(),role:vi.fn()}));
vi.mock("@/lib/server-gcp-db",()=>({getCloudSqlPool:()=>({query:mocks.query})}));
vi.mock("@/lib/server-email",()=>({verifySessionUser:mocks.session}));
vi.mock("@/lib/admin-users",()=>({getUserRoleAsync:mocks.role}));
import { handleGcpPresenceRequest } from "@/lib/server-presence";
const guestKey="anonymous-synthetic-session-key";
const req=(method:string, body?:unknown, token?:string)=>new Request("https://test.invalid/api/gcp-presence",{
  method,headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},
  ...(body===undefined?{}:{body:JSON.stringify(body)})
});
beforeEach(()=>{
  vi.clearAllMocks();
  mocks.query.mockResolvedValue({rows:[]});
  mocks.role.mockResolvedValue("Customer");
  mocks.session.mockResolvedValue({user:{id:"synthetic-user",email:"intern@example.invalid",app_metadata:{},user_metadata:{role:"admin"}}});
});
describe("presence security boundary",()=>{
  it("rejects unauthenticated GET before database access",async()=>{
    const r=await handleGcpPresenceRequest(req("GET"));
    expect(r.status).toBe(401);
    expect(r.headers.get("cache-control")).toMatch("no-store");
    expect(mocks.query).not.toHaveBeenCalled();
  });
  it("rejects ordinary users even if a legacy role lookup could claim Admin",async()=>{
    mocks.role.mockResolvedValue("Admin");
    const r=await handleGcpPresenceRequest(req("GET",undefined,"synthetic"));
    expect(r.status).toBe(403);
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.role).not.toHaveBeenCalled();
  });
  it("returns only a heartbeat acknowledgement and strips forged identity",async()=>{
    const r=await handleGcpPresenceRequest(req("POST",{action:"heartbeat",key:guestKey,user:{email:"other@example.invalid",name:"Forged",role:"Admin",path:"/intern?secret=abc"}}));
    expect(await r.json()).toEqual({ok:true});
    const insert=mocks.query.mock.calls.find(([q])=>q.includes("INSERT INTO"));
    const [key,raw]=insert![1];
    expect(key).toMatch(/^v2:[a-f0-9]{64}$/);
    expect(key).not.toContain(guestKey);
    const payload=JSON.parse(raw);
    expect(payload).toMatchObject({role:"Guest",path:"/"});
    expect(payload).not.toHaveProperty("email");
    expect(payload).not.toHaveProperty("name");
  });
  it("derives identity from verified auth and cannot fabricate privileged role",async()=>{
    mocks.role.mockResolvedValue("Admin");
    const r=await handleGcpPresenceRequest(req("POST",{action:"heartbeat",key:guestKey,path:"/intern",user:{email:"victim@example.invalid",role:"Super Admin"}},"synthetic"));
    expect(await r.json()).toEqual({ok:true});
    const insert=mocks.query.mock.calls.find(([q])=>q.includes("INSERT INTO"));
    expect(JSON.parse(insert![1][1])).toMatchObject({role:"Customer",path:"/intern",email:"intern@example.invalid"});
  });
  it("scopes anonymous leave and authenticated leave differently",async()=>{
    await handleGcpPresenceRequest(req("POST",{action:"leave",key:guestKey}));
    await handleGcpPresenceRequest(req("POST",{action:"leave",key:guestKey},"synthetic"));
    const deletes=mocks.query.mock.calls.filter(([q])=>q.startsWith("DELETE") && q.includes("session_key ="));
    expect(deletes).toHaveLength(2);
    expect(deletes[0][1][0]).not.toBe(deletes[1][1][0]);
  });
  it("authorized admin can read only the new server-verified records",async()=>{
    mocks.session.mockResolvedValue({user:{id:"trusted",email:"admin@example.invalid",app_metadata:{role:"admin"},user_metadata:{}}});
    mocks.query.mockImplementation(async(q:string)=>({rows:q.startsWith("SELECT")?[{payload:{id:"display",email:"user@example.invalid",role:"Intern",path:"/intern",onlineAt:10}}]:[]}));
    const r=await handleGcpPresenceRequest(req("GET",undefined,"synthetic"));
    expect(r.status).toBe(200);
    expect((await r.json()).users).toHaveLength(1);
    expect(mocks.query.mock.calls.find(([q])=>q.startsWith("SELECT"))?.[0]).toContain("session_key LIKE 'v2:%'");
    expect(r.headers.get("vary")).toBe("Authorization");
  });
  it("invalid authentication and malformed action fail closed",async()=>{
    mocks.session.mockResolvedValue({status:401,reason:"denied"});
    const r=await handleGcpPresenceRequest(req("POST",{action:"heartbeat",key:guestKey},"invalid"));
    expect(r.status).toBe(401);
    const r2=await handleGcpPresenceRequest(req("POST",{action:"anything",key:guestKey}));
    expect(r2.status).toBe(400);
    expect(mocks.query).not.toHaveBeenCalled();
  });
});
