import { randomUUID } from "node:crypto";
import { getCloudSqlPool } from "./server-gcp-db";
import { verifySessionUser } from "./server-email";
import { isSundayHoliday, offerAttendanceDate } from "./intern-attendance";
import type { PoolClient } from "pg";

type RecordData = Record<string, unknown>;
type Row = { id: string; resource_type: string; public_id: string; original_filename: string; url: string };
const norm = (x: unknown) => typeof x === "string" ? x.trim().toLowerCase() : "";
const slug = (s: string) => s.replace(/[^a-z0-9]/g, "_");
const parse = (row: Row): RecordData | null => {
  try { const v = JSON.parse(row.url); return v && typeof v === "object" && !Array.isArray(v) ? v : null; } catch { return null; }
};
function err(message: string, status = 400): never { throw Object.assign(new Error(message), { status }); }
const obj = (x: unknown): x is RecordData => !!x && typeof x === "object" && !Array.isArray(x);
const exact = (o: RecordData, allowed: string[]) => {
  if (Object.keys(o).some(k => !allowed.includes(k))) err("Unexpected request field.");
};
const text = (v: unknown, max = 500) => {
  if (typeof v !== "string" || v.length > max) err("Invalid field.");
  return v.trim();
};
const safeLink = (v: unknown) => {
  const s = text(v, 2048);
  if (!s) return "";
  try { const u = new URL(s); if (!["http:", "https:"].includes(u.protocol) || u.username || u.password) err("Invalid link."); } catch { err("Invalid link."); }
  return s;
};
const validDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && offerAttendanceDate(s) === s;
const today = (d: Date) => new Date(d.getTime() + 19800000).toISOString().slice(0,10);
const profileText = new Set("name phone college department bio emergencyContact headline dateOfBirth gender languages emergencyContactName emergencyRelation city state country pincode address institutionName degree specialization academicYear graduationYear cgpa workModePreference availabilityHours deviceSpec internetStatus tshirtSize tools certifications featuredProjectTitle featuredProjectDesc".split(" ").filter(k => k !== "department"));
const profileLinks = new Set(["githubUrl", "linkedinUrl", "portfolioUrl", "featuredProjectUrl"]);
const applyProfile = (old: RecordData, draft: unknown) => {
  if (!obj(draft) || !Object.keys(draft).length) err("Invalid profile patch.");
  const next = { ...old };
  for (const [key, val] of Object.entries(draft)) {
    if (profileText.has(key)) next[key] = text(val, key === "bio" || key === "featuredProjectDesc" ? 4000 : 500);
    else if (profileLinks.has(key)) next[key] = safeLink(val);
    else if (key === "skills" && Array.isArray(val) && val.length <= 100) next[key] = val.map(x => text(x, 120));
    else err("This profile field cannot be edited here.");
  }
  return next;
};
const active = (r: Row, v: RecordData) => !v.isDeleted && !r.public_id.startsWith("DELETED_") && !r.public_id.startsWith("DELETED:") && !r.public_id.includes("__DEL_");
async function records(db: PoolClient, types: string[], email: string, includeAccountTombstones = false): Promise<Row[]> {
  return (await db.query<Row>(`SELECT id, resource_type, public_id, original_filename, url FROM public.media
    WHERE resource_type = ANY($1::text[]) AND (lower(original_filename) = $2
      OR ($3::boolean AND resource_type='user_account' AND lower(original_filename) = ANY($4::text[])))
    ORDER BY created_at DESC, id DESC FOR UPDATE`, [types,email,includeAccountTombstones,["deleted_"+email,"purged_"+email]])).rows;
}
async function latestLogicalRows(db: PoolClient, row: Row): Promise<Row[]> {
  // Admin deletion helpers insert __DEL_ tombstones under a different filename.
  // Never resolve an older own row if the logical key was deleted, reassigned or revoked.
  return (await db.query<Row>(`SELECT id, resource_type, public_id, original_filename, url FROM public.media
    WHERE resource_type=$1 AND (public_id=$2 OR left(public_id,length($2)+6)=$2||'__DEL_')
    ORDER BY created_at DESC,id DESC FOR UPDATE`,[row.resource_type,row.public_id])).rows;
}
const scalar = (v: unknown) => v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean";
const fields = (data: RecordData, keys: string[]) => Object.fromEntries(keys.filter(k => Object.prototype.hasOwnProperty.call(data,k) && (scalar(data[k]) || (Array.isArray(data[k]) && (data[k] as unknown[]).every(x=>typeof x==="string")))).map(k=>[k,data[k]]));
const list = (v: unknown, keys: string[]) => Array.isArray(v) ? v.filter(obj).map(x=>fields(x,keys)) : [];
const profileReadFields = ["id","email","domain","updatedAt","name","phone","avatarUrl","headline","dateOfBirth","gender","languages","bio","city","state","country","pincode","address","institutionName","college","degree","specialization","academicYear","graduationYear","cgpa","workModePreference","availabilityHours","deviceSpec","internetStatus","tshirtSize","resumeUrl","resumeFilename","githubUrl","linkedinUrl","portfolioUrl","tools","certifications","featuredProjectTitle","featuredProjectUrl","featuredProjectDesc","emergencyContact","emergencyContactName","emergencyRelation","skills"];
const taskReadFields = ["id","taskCode","taskImageId","taskImageName","taskImageUrl","title","project","assignedDate","dueDate","priority","status","description","deliverables","domain","updatedAt","resubmissionUnlocked","assignedBy","assignedTo"];
export function projectWriteResponse(action: unknown, result: RecordData) {
  if (action==="profile") return fields(result,profileReadFields);
  if (action==="task-submit") return {...fields(result,taskReadFields),attachments:list(result.attachments,["name","size","type"]),
    ...(obj(result.submission)?{submission:fields(result.submission,["notes","link","prototypeLink","submittedAt","fileCount"])}:{}),
    ...(obj(result.feedback)?{feedback:fields(result.feedback,["mentorName","rating","comment","date"])}:{})};
  if (action==="check-in") return fields(result,["email","domain","date","status","checkIn","checkOut","totalHours","updatedAt"]);
  if (action==="leave") return fields(result,["id","email","domain","date","reason","status","createdAt","updatedAt"]);
  return fields(result,["id","email","viewedIds","updatedAt"]);
}
async function replace(db: PoolClient, type: string, publicId: string, email: string, data: RecordData, prior?: Row) {
  // A conflicting legacy slug must never be overwritten by a different identity.
  if (prior) {
    const changed=await db.query("UPDATE public.media SET url = $1 WHERE id = $2 AND resource_type = $3 AND lower(original_filename) = $4", [JSON.stringify(data), prior.id, type, email]);
    if(changed.rowCount!==1) err("Record changed. Refresh and retry.",409);
  } else {
    const conflict = await db.query("SELECT id FROM public.media WHERE resource_type=$1 AND public_id=$2 FOR UPDATE", [type,publicId]);
    if (conflict.rowCount) err("Existing record needs administrator review.",409);
    await db.query("INSERT INTO public.media(resource_type,public_id,original_filename,url) VALUES ($1,$2,$3,$4)",[type,publicId,email,JSON.stringify(data)]);
  }
  return data;
}

export async function performInternWrite(db: PoolClient, email: string, body: RecordData, now = new Date()) {
  const domainIn = norm(body.domain);
  if (!domainIn || domainIn.length > 200) err("Choose an approved internship domain.");
  // Serialize all ordinary-intern writes for this email, plus colliding legacy slug keys.
  await db.query("SELECT pg_advisory_xact_lock(hashtext($1))", ["intern-write:" + slug(email)]);
  const authorization = await records(db, ["user_account","intern_offer_letter", "internship_application"], email,true);
  const account = authorization.find(r => r.resource_type==="user_account");
  if (account) {
    const v=parse(account);
    if (!v || !active(account,v) || v.isPurged || ["purged","deleted"].includes(norm(v.role)) ||
        /^(deleted_|purged_)/i.test(account.original_filename)) err("Account access is unavailable.",403);
  }
  // Rows already sorted newest-first. Prefer the newest offer for the selected domain.
  // A revoked/deleted/reassigned offer can never be bypassed through an older approved application.
  const candidates = authorization.filter(row => row.resource_type!=="user_account")
    .map(row=>({row,v:parse(row)})).filter((p):p is {row:Row;v:RecordData}=>!!p.v && norm(p.v.domain)===domainIn && !!norm(p.v.id));
  const offer = candidates.find(p=>p.row.resource_type==="intern_offer_letter" && norm(p.v.candidateEmail)===email);
  const application = candidates.find(p=>p.row.resource_type==="internship_application" && norm(p.v.email)===email);
  const selected = offer ?? application;
  if (!selected) err("No approved internship for this account.",403);
  const logical = await latestLogicalRows(db,selected.row);
  const current = logical[0], grant = current && parse(current);
  if (!current || !grant || logical.some(row=>!active(row,parse(row) ?? {})) ||
      norm(current.original_filename)!==email || norm(grant.domain)!==domainIn) err("Internship approval is unavailable.",403);
  const validOffer=current.resource_type==="intern_offer_letter" && norm(grant.candidateEmail)===email &&
    (norm(grant.status)==="issued" || (!grant.status && ["sent","pending activation"].includes(norm(grant.emailStatus))));
  const validApplication=current.resource_type==="internship_application" && norm(grant.email)===email && grant.status==="Approved as Intern";
  if (!(validOffer || validApplication) || typeof grant.domain !== "string") err("No approved internship for this account.",403);
  const domain = grant.domain;
  const configs = await db.query<Row>("SELECT id, resource_type, public_id, original_filename, url FROM public.media WHERE resource_type='intern_panel_config' AND public_id='CREARE_INTERN_PANEL_CONFIG' ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE");
  const config = configs.rows[0] ? parse(configs.rows[0]) : {};
  if (!config || config.maintenanceMode === true || (Array.isArray(config.suspendedEmails) && config.suspendedEmails.some(e => norm(e) === email))) err("Intern portal access is suspended.",403);
  const stamp = now.getTime();
  const date = today(now);
  const start = offerAttendanceDate(typeof grant.startDate === "string" ? grant.startDate : undefined);
  const end = offerAttendanceDate(typeof grant.endDate === "string" ? grant.endDate : undefined);
  const scoped = (rows: Row[]) => rows.map(row => ({row,v:parse(row)})).filter((p): p is {row:Row;v:RecordData} => !!p.v && norm(p.v.domain) === domainIn && norm(p.v.email) === email);
  switch (body.action) {
    case "check-in": {
      exact(body,["action","domain"]);
      if (config.allowSelfCheckIn === false || !start || !end || start > end || isSundayHoliday(date) || date < start || date > end) err("Self check-in unavailable on this date.",403);
      const rows = await records(db,["intern_attendance"],email);
      const sameDay = rows.map(row => ({row,v:parse(row)})).filter(p => p.v && norm(p.v.email)===email && p.v.date===date && active(p.row,p.v));
      const existing = sameDay.find(p => norm(p.v?.domain)===domainIn || !p.v?.domain);
      const present = sameDay.find(p => p.v?.status==="present" && (norm(p.v.domain)===domainIn || !p.v.domain));
      if (present?.v) return present.v; // retries preserve first server timestamp
      if (existing?.v && existing.v.status !== "absent") err("Attendance already recorded by Admin.",409);
      const checkIn = now.toLocaleTimeString("en-US",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hour12:true});
      return replace(db,"intern_attendance",`CREARE_INTERN_ATT_${slug(email)}__${slug(domainIn)}_${date}`,email,{email,domain,date,status:"present",checkIn,checkOut:"Single Check-In",totalHours:"Present",updatedAt:stamp},existing?.row);
    }
    case "profile": {
      exact(body,["action","domain","patch"]);
      const match = scoped(await records(db,["intern_profile"],email))[0];
      if (match && !active(match.row,match.v)) err("Profile unavailable.",409);
      const updated = {...applyProfile(match?.v ?? {},body.patch),email,domain,updatedAt:stamp};
      return replace(db,"intern_profile",`CREARE_INTERN_PROF_${slug(email)}__${slug(domainIn)}`,email,updated,match?.row);
    }
    case "leave": {
      exact(body,["action","domain","date","reason"]);
      const leaveDate = text(body.date,10), reason = text(body.reason,2000);
      if (!validDate(leaveDate) || !reason || !start || !end || start > end || leaveDate < date || leaveDate < start || leaveDate > end || isSundayHoliday(leaveDate)) err("Invalid leave date or reason.");
      const existing = scoped(await records(db,["intern_leave"],email)).find(p => active(p.row,p.v) && p.v.date === leaveDate && p.v.status !== "Rejected");
      if (existing) err("Leave request already exists.",409);
      const id = "LV-" + randomUUID();
      return replace(db,"intern_leave","CREARE_INTERN_LEAVE_"+id,email,{id,email,domain,date:leaveDate,reason,status:"Pending",createdAt:now.toLocaleDateString("en-GB",{timeZone:"Asia/Kolkata",day:"2-digit",month:"short",year:"numeric"}),updatedAt:stamp});
    }
    case "task-submit": {
      if (grant.acceptedByIntern !== true) err("Accept your issued offer before submitting.",403);
      exact(body,["action","domain","taskId","notes","link","prototypeLink"]);
      const taskId=text(body.taskId,200), notes=text(body.notes,4000), link=safeLink(body.link), prototypeLink=safeLink(body.prototypeLink);
      if (!taskId || !notes || !link || !prototypeLink) err("Repository, live preview and notes are required.");
      const rows=await records(db,["intern_task"],email);
      const found=rows.map(row=>({row,v:parse(row)})).find(p=>p.v?.id===taskId);
      if (!found?.v || !active(found.row,found.v) || norm(found.v.assignedTo)!==email || norm(found.v.domain)!==domainIn) err("Task is not assigned to this account.",403);
      const logical=await latestLogicalRows(db,found.row);
      const current = logical[0], task=current && parse(current);
      if (!current || !task || logical.some(row=>!active(row,parse(row)??{})) || norm(current.original_filename)!==email ||
          norm(task.assignedTo)!==email || norm(task.domain)!==domainIn || task.id!==taskId) err("Task assignment no longer available.",403);
      if (!["In Progress","Not Started"].includes(String(task.status)) || task.submission) err("Task cannot be submitted.",409);
      if ((config.lockTaskSubmissions ?? true) && !(task.status==="In Progress" && task.resubmissionUnlocked===true)) err("Task submissions are locked.",403);
      const updated={...task,status:"Under Review",resubmissionUnlocked:undefined,submission:{notes,link,prototypeLink,submittedAt:now.toLocaleString("en-GB",{timeZone:"Asia/Kolkata"}),fileCount:0},updatedAt:stamp};
      return replace(db,"intern_task",current.public_id,email,updated,current);
    }
    case "announcement-view": {
      exact(body,["action","domain","ids"]);
      if (!Array.isArray(body.ids) || body.ids.length>100) err("Invalid announcements.");
      const ids=body.ids.map(x=>text(x,200));
      const result=await db.query<Row>("SELECT id, resource_type, public_id, original_filename,url FROM public.media WHERE resource_type='intern_announcement' ORDER BY created_at DESC,id DESC");
      const latest=new Map<string,boolean>();
      for (const row of result.rows) {
        const v=parse(row); if (!v || typeof v.id!=="string" || latest.has(v.id)) continue;
        latest.set(v.id,active(row,v));
      }
      const valid=ids.filter(id=>latest.get(id)===true);
      const views=await records(db,["intern_announcement_view"],email);
      const match=views.map(row=>({row,v:parse(row)})).find(p=>norm(p.v?.email)===email);
      const prior = Array.isArray(match?.v?.viewedIds) ? (match!.v!.viewedIds as unknown[]).filter(x=>typeof x==="string") : [];
      const name=typeof grant.candidateName==="string" ? grant.candidateName : typeof grant.fullName==="string" ? grant.fullName : undefined;
      return replace(db,"intern_announcement_view","CREARE_ANN_VIEW_"+slug(email),email,{id:email,email,name,viewedIds:[...new Set([...prior,...valid])],updatedAt:stamp},match?.row);
    }
    default: err("Invalid action.");
  }
}
export async function handleInternWrite(request: Request, env?: unknown): Promise<Response> {
  const reply = (data: unknown,status=200) => Response.json(data,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
  if (request.method!=="POST") return reply({error:"Method not allowed"},405);
  const auth = await verifySessionUser(request,env);
  if ("status" in auth) return reply({error:auth.reason},auth.status);
  const email = norm(auth.user.email);
  if (!email || !auth.user.id || !auth.user.email_confirmed_at) return reply({error:"Verified account required"},403);
  let body: unknown;
  try { const raw=await request.text(); if (raw.length>32_000) return reply({error:"Payload too large"},413); body=JSON.parse(raw); } catch { return reply({error:"Invalid body"},400); }
  if (!obj(body)) return reply({error:"Invalid body"},400);
  const pool = getCloudSqlPool(env as Record<string,unknown>);
  if (!pool) return reply({error:"Intern service unavailable"},503);
  const db = await pool.connect().catch(()=>null);
  if (!db) return reply({error:"Intern service unavailable"},503);
  try {
    await db.query("BEGIN");
    const result = await performInternWrite(db,email,body);
    await db.query("COMMIT");
    return reply({data:projectWriteResponse(body.action,result)});
  } catch(e) {
    await db.query("ROLLBACK").catch(()=>{});
    const status = typeof (e as any)?.status==="number" ? (e as any).status : 503;
    return reply({error:status===503 ? "Could not save. Try again shortly." : (e as Error).message}, status);
  } finally { db.release(); }
}
