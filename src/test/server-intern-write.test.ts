import { describe, it, expect, vi } from "vitest";
import type { PoolClient } from "pg";
vi.mock("../lib/server-email", () => ({ verifySessionUser: vi.fn() }));
vi.mock("../lib/server-gcp-db", () => ({ getCloudSqlPool: vi.fn() }));
import { performInternWrite, projectWriteResponse } from "../lib/server-intern-write";
const now = new Date("2026-12-29T09:31:00.000Z");
const row = (type:string,email:string, data: Record<string,unknown>) => ({id:type+email,resource_type:type,public_id:type+email,original_filename:email,url:JSON.stringify(data)});
const a = "a@example.test", b = "b@example.test";
const grant = (email:string) => row("intern_offer_letter",email,{id:"offer"+email,candidateEmail:email,domain:"Web",status:"issued",acceptedByIntern:true,startDate:"2026-12-10",endDate:"2027-01-10"});
function database(seed = [grant(a),grant(b)]) {
  const data = [...seed];
  const query = vi.fn(async (sql:string,args:unknown[]=[]) => {
    if (sql.includes("pg_advisory_xact_lock")) return {rows:[]};
    if (sql.includes("resource_type='intern_announcement'")) return {rows:data.filter(r=>r.resource_type==="intern_announcement")};
    if (sql.includes("intern_panel_config")) return {rows:data.filter(r=>r.resource_type==="intern_panel_config")};
    if (sql.includes("length($2)+6")) return {rows:data.filter(r=>r.resource_type===args[0]&&(r.public_id===args[1]||r.public_id.startsWith(String(args[1])+"__DEL_")))};
    if (sql.includes("ANY(")) return {rows:data.filter(r=>(args[0] as string[]).includes(r.resource_type)&&(r.original_filename===args[1] || (args[2]===true && r.resource_type==="user_account" && (args[3] as string[]).includes(r.original_filename.toLowerCase()))))};
    if (sql.startsWith("SELECT id FROM")) return {rowCount:data.filter(r=>r.resource_type===args[0]&&r.public_id===args[1]).length};
    if (sql.startsWith("INSERT")) {data.push({id:String(data.length),resource_type:String(args[0]),public_id:String(args[1]),original_filename:String(args[2]),url:String(args[3])});return {rowCount:1};}
    if (sql.startsWith("UPDATE")) { const found=data.find(r=>r.id===args[1] && r.resource_type===args[2] && r.original_filename===args[3]); if(found)found.url=String(args[0]);return {rowCount:found?1:0};}
    throw Error("Unexpected statement "+sql);
  });
  return {db:{query} as unknown as PoolClient,data,query};
}
describe("ordinary intern writes",()=>{
  it("derives date/status and persists only own check-in; preserves first timestamp",async()=>{
    const {db,data}=database();
    const result=await performInternWrite(db,a,{action:"check-in",domain:"web"},now);
    expect(result).toMatchObject({date:"2026-12-29",email:a,status:"present",domain:"Web"});
    expect(await performInternWrite(db,a,{action:"check-in",domain:"web"},new Date(now.getTime()+10000))).toEqual(result);
    expect(data.filter(r=>r.resource_type==="intern_attendance")).toHaveLength(1);
    expect(data.some(r=>r.resource_type==="intern_attendance"&&r.original_filename===b)).toBe(false);
  });
  it("rejects cross-account, time travel and unapproved domains",async()=>{
    const {db}=database();
    await expect(performInternWrite(db,a,{action:"check-in",domain:"Web",email:b},now)).rejects.toThrow();
    await expect(performInternWrite(db,a,{action:"check-in",domain:"Web",date:"2026-12-11"},now)).rejects.toThrow();
    await expect(performInternWrite(db,a,{action:"check-in",domain:"AI"},now)).rejects.toThrow();
    await expect(performInternWrite(db,"c@example.test",{action:"check-in",domain:"Web"},now)).rejects.toThrow();
  });
  it("cannot forge role, domain, grade, avatar, or other account",async()=>{
    const {db,data}=database();
    await performInternWrite(db,b,{action:"profile",domain:"Web",patch:{bio:"Other"}} ,now);
    await performInternWrite(db,a,{action:"profile",domain:"Web",patch:{bio:"Hello",skills:["JS"]}},now);
    for (const patch of [{role:"Admin"},{status:"Completed"},{email:b},{domain:"AI"},{avatarUrl:"https://external.example/image"}]) {
      await expect(performInternWrite(db,a,{action:"profile",domain:"Web",patch},now)).rejects.toThrow();
    }
    expect(JSON.parse(data.find(r=>r.resource_type==="intern_profile"&&r.original_filename===b)!.url).bio).toBe("Other");
  });
  it("only creates a Pending leave request with server-owned identifier",async()=>{
    const {db}=database();
    const result=await performInternWrite(db,a,{action:"leave",domain:"web",date:"2026-12-30",reason:"Family event"},now);
    expect(result).toMatchObject({email:a,status:"Pending"});
    await expect(performInternWrite(db,a,{action:"leave",domain:"web",date:"2026-12-30",reason:"Again"},now)).rejects.toThrow();
    await expect(performInternWrite(db,a,{action:"leave",domain:"web",date:"2026-12-31",reason:"Family event",status:"Approved"},now)).rejects.toThrow();
  });
  it("link-only task submission cannot self-grade or submit other users' work",async()=>{
    const assigned=row("intern_task",a,{id:"T1",assignedTo:a,domain:"Web",status:"In Progress",resubmissionUnlocked:true,title:"Original"});
    const other=row("intern_task",b,{id:"T2",assignedTo:b,domain:"Web",status:"In Progress",resubmissionUnlocked:true});
    const {db,data}=database([grant(a),grant(b),assigned,other]);
    const input={action:"task-submit",domain:"Web",taskId:"T1",notes:"Worked",link:"https://repo.example.test/a",prototypeLink:"https://demo.example.test/a"};
    await expect(performInternWrite(db,a,{...input,taskId:"T2"},now)).rejects.toThrow();
    await expect(performInternWrite(db,a,{...input,status:"Completed"},now)).rejects.toThrow();
    expect(await performInternWrite(db,a,input,now)).toMatchObject({title:"Original",status:"Under Review",submission:{fileCount:0}});
    await expect(performInternWrite(db,a,input,now)).rejects.toThrow();
    expect(JSON.parse(data.find(r=>r.id===other.id)!.url).status).toBe("In Progress");
  });
  it("records only known announcements for the authenticated user",async()=>{
    const announcement=row("intern_announcement","admin@example.test",{id:"ann1"});
    const {db,data}=database([grant(a),grant(b),announcement]);
    await performInternWrite(db,a,{action:"announcement-view",domain:"Web",ids:["ann1","not-real"]},now);
    expect(JSON.parse(data.find(r=>r.resource_type==="intern_announcement_view")!.url)).toMatchObject({email:a,viewedIds:["ann1"]});
    await expect(performInternWrite(db,a,{action:"announcement-view",domain:"Web",ids:["ann1"],email:b},now)).rejects.toThrow();
  });
  it("denies latest purge marker even if an issued offer remains",async()=>{
    const marker=row("user_account","DELETED_"+a,{email:a,isDeleted:true,role:"Deleted"});
    const {db}=database([marker,grant(a),grant(b)]);
    await expect(performInternWrite(db,a,{action:"check-in",domain:"Web"},now)).rejects.toThrow();
    expect(await performInternWrite(db,b,{action:"check-in",domain:"Web"},now)).toMatchObject({email:b,status:"present"});
  });
  it("denies revoked or logically deleted offer despite approved application",async()=>{
    const approved=row("internship_application",a,{id:"APP-A",email:a,domain:"Web",status:"Approved as Intern"});
    const revoked=row("intern_offer_letter",a,{id:"offer"+a,candidateEmail:a,domain:"Web",status:"revoked"});
    let db=database([revoked,approved,grant(a)]).db;
    await expect(performInternWrite(db,a,{action:"profile",domain:"Web",patch:{bio:"Blocked"}},now)).rejects.toThrow();
    const tomb={...row("intern_offer_letter","DELETED_offerA",{id:"offer"+a,isDeleted:true}),public_id:grant(a).public_id+"__DEL_123"};
    db=database([tomb,approved,grant(a)]).db;
    await expect(performInternWrite(db,a,{action:"profile",domain:"Web",patch:{bio:"Blocked"}},now)).rejects.toThrow();
  });
  it("rejects start/end missing or invalid, and uses only newest issued offer",async()=>{
    const broken=row("intern_offer_letter",a,{id:"offer-new",candidateEmail:a,domain:"Web",status:"issued",startDate:"not-date"});
    const {db}=database([{...broken,public_id:"CREARE_OFFER_offer-new"},grant(a)]);
    await expect(performInternWrite(db,a,{action:"check-in",domain:"Web"},now)).rejects.toThrow();
    const sameAccount=row("intern_offer_letter",a,{id:"offer-new",candidateEmail:a,domain:"Web",status:"issued",startDate:"2026-12-30",endDate:"2027-01-10"});
    await expect(performInternWrite(database([{...sameAccount,public_id:"CREARE_OFFER_offer-new"},grant(a)]).db,a,{action:"check-in",domain:"Web"},now)).rejects.toThrow();
  });
  it("projects response fields to the scoped read allowlist",()=>{
    expect(projectWriteResponse("profile",{name:"A",email:a,role:"Admin",private:{credentials:"hidden"},skills:["JS"]})).toEqual({name:"A",email:a,skills:["JS"]});
    expect(projectWriteResponse("task-submit",{id:"T",assignedTo:a,status:"Under Review",secret:"hidden",attachments:[{name:"spec",size:"1",type:"pdf",internalNote:"hidden"}],submission:{link:"https://example.test",fileCount:0,operatorSession:"hidden"},feedback:{rating:5,secret:"hidden"}})).toEqual({id:"T",assignedTo:a,status:"Under Review",attachments:[{name:"spec",size:"1",type:"pdf"}],submission:{link:"https://example.test",fileCount:0},feedback:{rating:5}});
  });
  it("rejects deleted/reassigned task when stale own row remains",async()=>{
    const stale=row("intern_task",a,{id:"T1",assignedTo:a,domain:"Web",status:"In Progress",resubmissionUnlocked:true});
    const reassigned={...stale,id:"latest",original_filename:b,url:JSON.stringify({id:"T1",assignedTo:b,domain:"Web",status:"In Progress",resubmissionUnlocked:true})};
    const {db}=database([grant(a),grant(b),reassigned,stale]);
    await expect(performInternWrite(db,a,{action:"task-submit",domain:"Web",taskId:"T1",notes:"Worked",link:"https://repo.example.test/a",prototypeLink:"https://demo.example.test/a"},now)).rejects.toThrow();
  });
  it("rejects Sunday and existing admin leave",async()=>{
    const leave=row("intern_attendance",a,{email:a,domain:"Web",date:"2026-12-29",status:"leave"});
    const {db}=database([grant(a),leave]);
    await expect(performInternWrite(db,a,{action:"check-in",domain:"Web"},now)).rejects.toThrow();
    await expect(performInternWrite(db,a,{action:"check-in",domain:"Web"},new Date("2027-01-03T04:00:00Z"))).rejects.toThrow();
  });
});
