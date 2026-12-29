import { describe, expect, it, vi } from "vitest";
const auth=vi.hoisted(()=>({getSession:vi.fn(),onAuthStateChange:vi.fn()}));
vi.mock("@/integrations/supabase/client",()=>({supabase:{auth}}));
describe("live-presence browser client",()=>{
  it("keeps body anonymous, authenticates roster requests, clears on forbidden response",async()=>{
    const fake=vi.fn().mockImplementation(async(_url:string,init:RequestInit)=>
      new Response(JSON.stringify(init.method==="GET"?{error:"denied"}:{ok:true}),{status:init.method==="GET"?403:200}));
    vi.stubGlobal("fetch",fake);
    auth.getSession.mockResolvedValue({data:{session:{access_token:"synthetic-bearer"}}});
    const { trackLivePresence,subscribeLivePresence } = await import("@/lib/live-presence");
    trackLivePresence({path:"/intern",email:"ignored@example.invalid",name:"Ignored Name",role:"Super Admin"});
    await vi.waitFor(()=>expect(fake).toHaveBeenCalled());
    const heartbeat=fake.mock.calls.find(([,i])=>i.method==="POST")![1];
    const body=JSON.parse(String(heartbeat.body));
    expect(Object.keys(body).sort()).toEqual(["action","key","path"]);
    expect(body.path).toBe("/intern");
    expect(JSON.stringify(body)).not.toContain("ignored@example.invalid");
    const listener=vi.fn();
    const unsub=subscribeLivePresence(listener);
    await vi.waitFor(()=>expect(fake.mock.calls.some(([,i])=>i.method==="GET")).toBe(true));
    const get=fake.mock.calls.find(([,i])=>i.method==="GET")![1];
    expect(get.headers.Authorization).toBe("Bearer synthetic-bearer");
    expect(get.cache).toBe("no-store");
    await vi.waitFor(()=>expect(listener).toHaveBeenLastCalledWith([]));
    unsub();
    vi.unstubAllGlobals();
  });
});
