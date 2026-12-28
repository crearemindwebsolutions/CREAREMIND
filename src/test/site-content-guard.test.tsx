import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import { DEFAULT_SITE_CONTENT, useSiteContent, filterPublicSiteContent } from "@/lib/site-content";
import { handleSiteContent } from "@/lib/server-site-content";
const mocks = vi.hoisted(()=>({ fetch:vi.fn(), save:vi.fn(), query:vi.fn(), tx:vi.fn(), release:vi.fn(), auth:vi.fn() }));
vi.mock("@/lib/cloudinary",()=>({fetchSiteContentFromCloud:mocks.fetch,syncSiteContentToCloud:mocks.save,fetchUserMedia:async()=>[],getDeletedMediaKeys:()=>new Set()}));
vi.mock("@/lib/server-gcp-db",()=>({getCloudSqlPool:()=>({query:mocks.query,connect:async()=>({query:mocks.tx,release:mocks.release})})}));
vi.mock("@/lib/server-email",()=>({verifyAdminRequest:mocks.auth}));
const custom={...DEFAULT_SITE_CONTENT,hero:{...DEFAULT_SITE_CONTENT.hero,heading:"Custom website",cards:[]},services:{items:[]}};
const baseline={content:custom,revision:"rev-1"};
const post=(content=custom,expectedRevision="rev-1")=>new Request("https://example.test/api/site-content",{method:"POST",body:JSON.stringify({content,expectedRevision})});
beforeEach(()=>{vi.clearAllMocks();localStorage.clear();mocks.fetch.mockResolvedValue(baseline);mocks.save.mockResolvedValue({...baseline,revision:"rev-2"});mocks.query.mockResolvedValue({rows:[{id:"rev-1",url:JSON.stringify(custom)}]});mocks.tx.mockImplementation(async(sql:string)=>sql.startsWith("SELECT id")?{rows:[{id:"rev-1",url:JSON.stringify(custom)}]}:sql.startsWith("INSERT")?{rows:[{id:"rev-2"}]}:{rows:[]});mocks.auth.mockResolvedValue({authorized:true,email:"admin@example.test"});});
afterEach(cleanup);
describe("published content persistence",()=>{
 it("reads without any write, including a failed cloud read",async()=>{
  mocks.fetch.mockResolvedValueOnce(null);
  const hook=renderHook(()=>useSiteContent());
  await waitFor(()=>expect(hook.result.current.status).toBe("error"));
  expect(mocks.save).not.toHaveBeenCalled();
  expect(hook.result.current.canEdit).toBe(false);
 });
 it("keeps custom empty arrays and never auto-publishes on admin mount",async()=>{
  const hook=renderHook(()=>useSiteContent({editable:true,accountEmail:"admin@example.test"}));
  await waitFor(()=>expect(hook.result.current.canEdit).toBe(true));
  expect(hook.result.current.content.hero.cards).toEqual([]);
  expect(hook.result.current.content.services.items).toEqual([]);
  expect(mocks.save).not.toHaveBeenCalled();
  act(()=>hook.result.current.updateSection("hero",{heading:"Updated"}));
  await waitFor(()=>expect(mocks.save).toHaveBeenCalledTimes(1),{timeout:2000});
  expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({hero:expect.objectContaining({heading:"Updated",cards:[]}),services:{items:[]}}),"rev-1","admin@example.test");
 });
 it("prevents edits if the verified load fails",async()=>{
  mocks.fetch.mockResolvedValueOnce(null);
  const hook=renderHook(()=>useSiteContent({editable:true,accountEmail:"admin@example.test"}));
  await waitFor(()=>expect(hook.result.current.status).toBe("error"));
  act(()=>hook.result.current.updateSection("hero",{heading:"Accidental"}));
  expect(mocks.save).not.toHaveBeenCalled();
 });
 it("GET never writes and preserves current content exactly",async()=>{
  const result=await handleSiteContent(new Request("https://example.test/api/site-content"));
  expect(await result.json()).toEqual(baseline);
  expect(mocks.tx).not.toHaveBeenCalled();
 });
 it("POST requires admin, rejects stale baseline, never deletes previous rows",async()=>{
  mocks.auth.mockResolvedValueOnce({authorized:false,status:403});
  expect((await handleSiteContent(post())).status).toBe(403);
  expect(mocks.tx).not.toHaveBeenCalled();
  expect((await handleSiteContent(post(custom,"stale"))).status).toBe(409);
  expect(mocks.tx.mock.calls.some(([sql])=>sql.startsWith("INSERT"))).toBe(false);
 });
 it("appends exactly one revision for an explicit change; unchanged save is a no-op",async()=>{
  expect((await handleSiteContent(post())).status).toBe(200);
  expect(mocks.tx.mock.calls.some(([sql])=>sql.startsWith("INSERT"))).toBe(false);
  const change={...custom,hero:{...custom.hero,heading:"New heading"}};
  expect((await handleSiteContent(post(change))).status).toBe(200);
  expect(mocks.tx.mock.calls.filter(([sql])=>sql.startsWith("INSERT"))).toHaveLength(1);
  expect(mocks.tx.mock.calls.some(([sql])=>sql.includes("DELETE"))).toBe(false);
 });
 it("rolls back failed insert and leaves original unchanged",async()=>{
  mocks.tx.mockImplementation(async(sql:string)=>{if(sql.startsWith("INSERT"))throw Error("write failed");return sql.startsWith("SELECT id")?{rows:[{id:"rev-1",url:JSON.stringify(custom)}]}:{rows:[]}});
  expect((await handleSiteContent(post({...custom,hero:{...custom.hero,heading:"New"}}))).status).toBe(503);
  expect(mocks.tx).toHaveBeenCalledWith("ROLLBACK");
 });
});

describe("media-only restore",()=>{
 const source={...DEFAULT_SITE_CONTENT,hero:{...DEFAULT_SITE_CONTENT.hero,heading:"Keep this custom copy"}};
 const item=source.templates.items[0]!;
 const change={section:"templates",id:item.id!,field:"img",before:item.img,after:"https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/verified.jpg"};
 const restore=(changes:unknown)=>new Request("https://example.test/api/site-content",{method:"POST",body:JSON.stringify({expectedRevision:"rev-1",mediaChanges:changes})});
 beforeEach(()=>{mocks.tx.mockImplementation(async(sql:string)=>sql.startsWith("SELECT id")?{rows:[{id:"rev-1",url:JSON.stringify(source)}]}:sql.startsWith("INSERT")?{rows:[{id:"rev-2"}]}:{rows:[]});});
 it("changes exact image only and appends one revision",async()=>{
  const result=await handleSiteContent(restore([change]));
  expect(result.status).toBe(200);
  const body=await result.json();
  expect(body.content.templates.items[0].img).toBe(change.after);
  expect(body.content.hero).toEqual(source.hero);
  expect(body.content.templates.items[0].name).toEqual(item.name);
  expect(mocks.tx.mock.calls.filter(([sql])=>sql.startsWith("INSERT"))).toHaveLength(1);
 });
 it("rejects stale before and non-media fields without a write",async()=>{
  expect((await handleSiteContent(restore([{...change,before:"stale"}]))).status).toBe(409);
  expect((await handleSiteContent(restore([{...change,field:"name",before:item.name}]))).status).toBe(409);
  expect(mocks.tx.mock.calls.some(([sql])=>sql.startsWith("INSERT"))).toBe(false);
 });
});

it("filters deleted references for visitors only without changing raw content",()=>{
 const url=DEFAULT_SITE_CONTENT.templates.items[0]!.img;
 const rendered=filterPublicSiteContent(DEFAULT_SITE_CONTENT,new Set([url]));
 expect(rendered.templates.items.some(x=>x.img===url)).toBe(false);
 expect(DEFAULT_SITE_CONTENT.templates.items[0]!.img).toEqual(url);
});
