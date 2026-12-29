import { describe, expect, it, vi } from "vitest";
vi.mock("../lib/server-gcp-db", () => ({ getCloudSqlPool: vi.fn() }));
vi.mock("../lib/server-email", () => ({ verifySessionUser: vi.fn() }));
import { scopeWorkspaceRows, handleInternWorkspace, handleInternEnrollment } from "../lib/server-intern-workspace";
import { verifySessionUser } from "../lib/server-email";
import { getCloudSqlPool } from "../lib/server-gcp-db";
const A="a@example.test", B="b@example.test";
const row=(resource_type:string, value:unknown)=>({resource_type,url:JSON.stringify(value)});
const rows=[
  row("user_account",{id:"a",email:A,role:"Intern"}),
  row("user_account",{id:"b",email:B,role:"Intern"}),
  row("internship_application",{id:"approved-a",email:A,status:"Approved as Intern"}),
  row("intern_offer_letter",{id:"issued-b",candidateEmail:B,status:"issued"}),
  row("intern_task",{id:"a-task",assignedTo:A,submission:{notes:"A private"}}),
  row("intern_task",{id:"b-task",assignedTo:B,submission:{notes:"B private"}}),
  row("intern_task",{id:"global",assignedTo:"all",submission:{notes:"must not escape"},feedback:{comment:"must not escape"}}),
  row("intern_task",{id:"reassigned",assignedTo:B}),
  row("intern_task",{id:"reassigned",assignedTo:A}),
  row("intern_task",{id:"deleted",isDeleted:true}),
  row("intern_task",{id:"deleted",assignedTo:A}),
  row("intern_project",{id:"project",assignedEmails:[A,B],name:"Shared",teamMembers:[{name:"Member",role:"Dev",phone:"hidden-phone"}]}),
  row("intern_project",{id:"global-project",assignedEmails:["all"],name:"Global",teamMembers:[{name:"foreign roster",role:"Dev"}],resources:[{name:"foreign resource",url:"legacy-private-reference"}]}),
  row("intern_attendance",{email:A,date:"2026-01-01",status:"present"}),
  row("intern_attendance",{email:B,date:"2026-01-01",status:"absent"}),
  row("intern_profile",{email:A,name:"A"}),
  row("intern_profile",{email:B,name:"B private"}),
  row("intern_announcement_view",{email:B,viewedIds:["ann"]}),
  row("intern_announcement",{id:"ann",title:"Global",content:{forged:B}}),
  row("intern_panel_config",{suspendedEmails:[A,B],noticeBanner:"Global notice"}),
  row("intern_resource",{id:"deleted-resource",isDeleted:true}),
  row("intern_resource",{id:"deleted-resource",title:"obsolete"}),
];
describe("authenticated intern workspace scope",()=>{
  it("isolates records for two accounts, strips foreign assignments and ignores stale roster/task state",()=>{
    const a=scopeWorkspaceRows(rows,A)!;
    const b=scopeWorkspaceRows(rows,B)!;
    expect(JSON.stringify(a)).not.toContain(B);
    expect(JSON.stringify(b)).not.toContain(A);
    expect(JSON.stringify(a)).not.toContain("B private");
    expect(JSON.stringify(b)).not.toContain("A private");
    expect(JSON.stringify(a)).not.toContain("must not escape");
    expect(JSON.stringify(a)).not.toContain("hidden-phone");
    expect(JSON.stringify(a)).not.toContain("foreign roster");
    expect(JSON.stringify(a)).not.toContain("legacy-private-reference");
    expect(JSON.stringify(a)).not.toContain("reassigned");
    expect(JSON.stringify(a)).not.toContain("obsolete");
    expect(a.find(x=>JSON.parse(x.url).id==="ann")).toBeTruthy();
    expect(scopeWorkspaceRows(rows,"outside@example.test")).toBeNull();
    expect(scopeWorkspaceRows([row("user_account",{id:"forged",email:"outside@example.test",role:"Intern"}),...rows],"outside@example.test")).toBeNull();
    expect(scopeWorkspaceRows([row("internship_application",{id:"approved-a",email:A,status:"Rejected"}),...rows],A)).toBeNull();
    expect(scopeWorkspaceRows([row("user_account",{id:"new-a",email:A,role:"Purged",isPurged:true}), ...rows],A)).toBeNull();
  });
  it("does not trust a forged query identity and returns private no-store",async()=>{
    vi.mocked(verifySessionUser).mockResolvedValue({user:{id:"a",email:A,email_confirmed_at:"2026-01-01T00:00:00Z"}} as any);
    const query=vi.fn().mockResolvedValue({rows});
    vi.mocked(getCloudSqlPool).mockReturnValue({query} as any);
    const res=await handleInternWorkspace(new Request("https://example.test/api/intern-workspace?email="+B));
    expect(query).toHaveBeenCalledWith(expect.stringContaining("POSITION($3 IN LOWER"),[
      expect.arrayContaining(["intern_task","intern_offer_letter","intern_project"]),
      ["intern_attendance","intern_profile","intern_announcement_view"],
      A
    ]);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await res.text()).not.toContain(B);
  });
  it("bootstrap returns only the verified caller's own records and denies stale/forged role",async()=>{
    const offerRows=[
      ...rows,
      row("intern_offer_letter",{id:"my-offer",candidateEmail:A,status:"issued",candidateName:"A",acceptedByIntern:true,adminNotes:"not public"}),
      row("intern_offer_letter",{id:"other-offer",candidateEmail:B,status:"issued",internId:"shared-id",candidatePhone:"hidden phone"}),
      row("intern_offer_letter",{id:"revoked",candidateEmail:A,status:"revoked"}),
      row("intern_offer_letter",{id:"revoked",candidateEmail:A,status:"issued"}),
      row("internship_multi_domain_hold",{isHeld:true}),
    ];
    vi.mocked(verifySessionUser).mockResolvedValue({user:{id:"a",email:A,email_confirmed_at:"2026-01-01T00:00:00Z"}} as any);
    vi.mocked(getCloudSqlPool).mockReturnValue({query:vi.fn().mockResolvedValue({rows:offerRows})} as any);
    const res=await handleInternEnrollment(new Request("https://example.test/api/intern-enrollment?email="+B));
    expect(res.status).toBe(200);
    const value=await res.json();
    expect(value.role).toBe("Intern");
    expect(value.offerLetters).toMatchObject([{id:"my-offer",acceptedByIntern:true}]);
    expect(value.multiDomainHold).toBe(true);
    expect(JSON.stringify(value)).not.toContain(B);
    expect(JSON.stringify(value)).not.toContain("hidden phone");
    expect(JSON.stringify(value)).not.toContain("not public");
    expect(JSON.stringify(value)).not.toContain("revoked");
    vi.mocked(verifySessionUser).mockResolvedValue({user:{id:"fake",email:"outsider@example.test",email_confirmed_at:"2026-01-01T00:00:00Z",user_metadata:{role:"Admin"}}} as any);
    expect((await (await handleInternEnrollment(new Request("https://example.test/api/intern-enrollment"))).json()).role).toBe("Customer");
  });
  it("rejects unauthenticated requests and non-GET methods",async()=>{
    vi.mocked(verifySessionUser).mockResolvedValue({status:401,reason:"invalid"} as any);
    expect((await handleInternWorkspace(new Request("https://example.test/api/intern-workspace"))).status).toBe(401);
    expect((await handleInternWorkspace(new Request("https://example.test/api/intern-workspace",{method:"POST",body:'{"email":"'+B+'"}'}))).status).toBe(405);
  });
});
