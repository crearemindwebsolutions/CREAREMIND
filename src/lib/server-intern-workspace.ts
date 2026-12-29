import { getCloudSqlPool } from "./server-gcp-db";
import { verifySessionUser } from "./server-email";
import { isAdmin } from "./admin";

type Row = { resource_type: string; url: string; original_filename?: string };
type RecordData = Record<string, any>;
const normalize = (v: unknown) => typeof v === "string" ? v.trim().toLowerCase() : "";
const scalar = (v: unknown) => v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean";
const fields = (v: RecordData, names: string[]) => Object.fromEntries(
  names.filter(k => Object.prototype.hasOwnProperty.call(v, k))
    .filter(k => scalar(v[k]) || (Array.isArray(v[k]) && v[k].every((x: unknown) => typeof x === "string")))
    .map(k => [k, v[k]])
);
const list = (v: unknown, keys: string[]) => Array.isArray(v)
  ? v.filter(x => x && typeof x === "object" && !Array.isArray(x)).map(x => fields(x, keys)) : [];
const enrollmentTypes = ["user_account", "internship_application", "intern_offer_letter","internship_multi_domain_hold"];
const types = [
  ...enrollmentTypes,
  "intern_task", "intern_project", "intern_schedule", "intern_announcement",
  "intern_announcement_view", "intern_attendance", "intern_resource", "intern_leave",
  "intern_profile", "intern_panel_config",
];
const ownOnly = ["intern_attendance", "intern_leave", "intern_profile", "intern_announcement_view"];
const keyedTypes = ["user_account", "internship_application", "intern_offer_letter",
  "intern_task", "intern_project", "intern_schedule", "intern_announcement", "intern_resource", "intern_leave"];
const taskFields = ["id", "taskCode", "taskImageId", "taskImageName", "taskImageUrl", "title", "project",
  "assignedDate", "dueDate", "priority", "status", "description", "deliverables", "domain", "updatedAt", "resubmissionUnlocked"];
const profileFields = ["id", "email", "domain", "updatedAt", "name", "phone", "avatarUrl", "headline", "dateOfBirth",
  "gender", "languages", "bio", "city", "state", "country", "pincode", "address", "institutionName", "college",
  "degree", "specialization", "academicYear", "graduationYear", "cgpa", "workModePreference",
  "availabilityHours", "deviceSpec", "internetStatus", "tshirtSize", "resumeUrl", "resumeFilename",
  "githubUrl", "linkedinUrl", "portfolioUrl", "tools", "certifications", "featuredProjectTitle",
  "featuredProjectUrl", "featuredProjectDesc", "emergencyContact", "emergencyContactName", "emergencyRelation", "skills"];

function resolveCurrentRows(rows: readonly Row[]) {
  const parsed = rows.flatMap(row => {
    if (!types.includes(row.resource_type)) return [];
    try {
      const data = JSON.parse(row.url);
      if (!data || typeof data !== "object" || Array.isArray(data)) return [];
      return [{ type: row.resource_type, data: data as RecordData, filename: row.original_filename }];
    } catch { return []; }
  });
  const removed = new Set(parsed.filter(x => x.data.isDeleted && x.data.id)
    .map(x => x.type + ":" + x.data.id));
  const seen = new Set<string>();
  const current = parsed.filter(({type, data}) => {
    if (!keyedTypes.includes(type)) return !data.isDeleted;
    if (typeof data.id !== "string" || !data.id) return false;
    const key = type + ":" + data.id;
    if (removed.has(key) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return { parsed,current };
}

/** Valid enrollment is a current approved application or a current issued offer, never a client-authored role. */
function resolveEnrollment(rows: readonly Row[],callerEmail:string) {
  const email = normalize(callerEmail);
  if (!email) return null;
  const { parsed,current } = resolveCurrentRows(rows);
  const account = parsed.find(x => x.type === "user_account" &&
    (normalize(x.data.email) === email || normalize(x.filename?.replace(/^(DELETED_|PURGED_)/, "")) === email));
  if (account && (account.data.isPurged || account.data.isDeleted || ["Purged","Deleted"].includes(account.data.role)
    || /^(DELETED_|PURGED_)/.test(account.filename || ""))) return null;
  const eligible = current.some(({type,data}) =>
    (type === "internship_application" && normalize(data.email) === email && data.status === "Approved as Intern") ||
    (type === "intern_offer_letter" && normalize(data.candidateEmail) === email &&
      (data.status === "issued" || (!data.status && ["Sent", "Pending Activation"].includes(data.emailStatus)))));
  if (!eligible) return null;

  const applications = current.filter(({type,data})=>type==="internship_application" && normalize(data.email)===email)
    .map(({data})=>({...fields(data,["id","fullName","collegeName","domain","status","timestamp","createdAt"]),email}));
  const offerLetters = current.filter(({type,data})=>type==="intern_offer_letter" && normalize(data.candidateEmail)===email &&
      (data.status==="issued" || (!data.status && ["Sent","Pending Activation"].includes(data.emailStatus))))
    .map(({data})=>({...fields(data,["id","internId","candidateName","candidatePhone","collegeName","domain","roleTitle","duration","startDate","endDate","stipend","workMode","mentorName","issuedDate","sentFrom","applicationId","emailStatus","version","parentOfferId","customNote","acceptedByIntern","acceptedAt","timestamp"]),
      candidateEmail:email,status:"issued"}));
  const multiDomainHold = parsed.find(x=>x.type==="internship_multi_domain_hold")?.data.isHeld === true;
  return { applications, offerLetters, multiDomainHold };
}
export function scopeWorkspaceRows(rows: readonly Row[], callerEmail: string): Row[] | null {
  const email = normalize(callerEmail);
  if (!resolveEnrollment(rows,email)) return null;
  const {parsed,current}=resolveCurrentRows(rows);
  const result: Row[] = [];
  const emit = (type: string, data: RecordData) => result.push({resource_type: type, url: JSON.stringify(data)});
  // Preserve resource deletion markers without leaking removed content.
  for (const {type,data} of parsed) {
    if (type === "intern_resource" && data.isDeleted && typeof data.id === "string")
      emit(type,{id:data.id,isDeleted:true});
  }
  let configSeen = false;
  for (const {type,data} of current) {
    if (ownOnly.includes(type) && normalize(data.email) !== email) continue;
    switch (type) {
      case "intern_task": {
        const assignee = normalize(data.assignedTo);
        if (assignee !== email && assignee !== "all") break;
        const task = { ...fields(data, taskFields), assignedTo: assignee,
          attachments: list(data.attachments, ["name","size","type"]) };
        // Broadcast templates never reveal somebody's submission or mentor feedback.
        if (assignee === email) {
          if (data.submission && typeof data.submission === "object") Object.assign(task, {
            submission: { ...fields(data.submission, ["notes","link","prototypeLink","submittedAt","fileCount"]),
              ...(Array.isArray(data.submission.files) ? {files: list(data.submission.files, ["name","size","type","url"])} : {}) }
          });
          if (data.feedback && typeof data.feedback === "object") Object.assign(task, {feedback: fields(data.feedback, ["mentorName","rating","comment","date"])});
          Object.assign(task, fields(data, ["assignedBy"]));
        }
        emit(type, task);
        break;
      }
      case "intern_project": {
        if (data.assignedEmails != null && !Array.isArray(data.assignedEmails)) break;
        const assigned = Array.isArray(data.assignedEmails) ? data.assignedEmails.map(normalize) : [];
        const global = !assigned.length || assigned.includes("all");
        if (!global && !assigned.includes(email)) break;
        emit(type, {...fields(data, ["id","name","description","mentor","progress","deadline","status","domain","updatedAt"]),
          assignedEmails: global ? ["all"] : [email],
          teamMembers: assigned.includes(email) ? list(data.teamMembers, ["name","role"]) : [],
          milestones: list(data.milestones, ["title","completed","dueDate"]),
          resources: assigned.includes(email) ? list(data.resources, ["name","url","type"]) : []});
        break;
      }
      case "intern_schedule": {
        const assignee = normalize(data.assignedTo);
        if (assignee === email || assignee === "all") emit(type,{...fields(data, ["id","title","type","date","time","duration","location","mentor","completed","domain","updatedAt"]),assignedTo:assignee});
        break;
      }
      case "intern_announcement": emit(type,fields(data, ["id","title","category","content","timestamp","author","authorRole","unread","priority","updatedAt"])); break;
      case "intern_announcement_view": emit(type,{...fields(data, ["id","viewedIds","updatedAt"]),email}); break;
      case "intern_attendance": emit(type,{...fields(data, ["domain","date","status","checkIn","checkOut","totalHours","updatedAt"]),email}); break;
      case "intern_resource": emit(type,fields(data, ["id","title","category","format","sizeOrDuration","description","url","updatedAt"])); break;
      case "intern_leave": emit(type,{...fields(data, ["id","domain","date","reason","status","reviewedBy","createdAt","updatedAt"]),email}); break;
      case "intern_profile": emit(type,{...fields(data,profileFields),email}); break;
      case "intern_panel_config":
        if (!configSeen) {
          configSeen = true;
          emit(type,{...fields(data, ["maintenanceMode","noticeBanner","disabledTabs","allowSelfCheckIn","allowTaskStatusChange","lockTaskSubmissions","updatedAt"]),
            suspendedEmails: Array.isArray(data.suspendedEmails) && data.suspendedEmails.some((v:unknown)=>normalize(v)===email) ? [email] : []});
        }
        break;
      // Enrollment proofs are evaluated server-side only, never returned.
    }
  }
  return result;
}

export async function handleInternWorkspace(request: Request, env?: unknown): Promise<Response> {
  const reply = (body: unknown, status=200) => Response.json(body,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
  if (request.method !== "GET") return reply({},405);
  try {
    const auth = await verifySessionUser(request,env);
    if ("status" in auth) return reply({},auth.status);
    const email = normalize(auth.user.email);
    if (!email || !auth.user.id || !auth.user.email_confirmed_at) return reply({},401);
    const pool = getCloudSqlPool(env as Record<string,unknown>|undefined);
    if (!pool) return reply({},503);
    // Filter only types whose ownership is independently checked on every row.
    // Keep all versions of keyed records so that reassigned tasks, revoked offers,
    // and deletion markers cannot be hidden by the database-side prefilter.
    // Legacy filenames are not authoritative; match both text payload and filename.
    // The exact email check in scopeWorkspaceRows remains mandatory.
    const result = await pool.query<Row>(
      "SELECT resource_type, url, original_filename FROM public.media WHERE resource_type = ANY($1::text[]) " +
      "AND (resource_type <> ALL($2::text[]) OR POSITION($3 IN LOWER(COALESCE(url, ''))) > 0 " +
      "OR POSITION($3 IN LOWER(COALESCE(original_filename, ''))) > 0) ORDER BY created_at DESC, id DESC",
      [types, /["\\]/.test(email) ? [] : ["intern_attendance", "intern_profile", "intern_announcement_view"], email]
    );
    const rows = scopeWorkspaceRows(result.rows,email);
    return rows ? reply({rows}) : reply({code:"WORKSPACE_ENROLLMENT_REQUIRED"},403);
  } catch {
    // No SQL text, personal data, credentials, or exception message in logs or responses.
    console.warn("[intern-workspace] workspace unavailable");
    return reply({code:"WORKSPACE_UNAVAILABLE"},503);
  }
}


/** Own enrollment bootstrap. Admin actors receive only their trusted role, not directory records. */
export async function handleInternEnrollment(request: Request, env?: unknown): Promise<Response> {
  const reply = (body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
  if (request.method !== "GET") return reply({},405);
  try {
    const auth=await verifySessionUser(request,env);
    if ("status" in auth) return reply({},auth.status);
    const email=normalize(auth.user.email);
    if (!email || !auth.user.id || !auth.user.email_confirmed_at) return reply({},401);
    if (isAdmin(auth.user)) return reply({role:"Super Admin",applications:[],offerLetters:[],multiDomainHold:false});
    const pool=getCloudSqlPool(env as Record<string,unknown>|undefined);
    if (!pool) return reply({},503);
    const result=await pool.query<Row>(
      "SELECT resource_type, url, original_filename FROM public.media WHERE resource_type = ANY($1::text[]) ORDER BY created_at DESC,id DESC",
      [enrollmentTypes]
    );
    const enrollment=resolveEnrollment(result.rows,email);
    return enrollment ? reply({role:"Intern",...enrollment}) : reply({role:"Customer",applications:[],offerLetters:[],multiDomainHold:false});
  } catch { return reply({},503); }
}
