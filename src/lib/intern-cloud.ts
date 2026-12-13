import { ATTENDANCE_TRACKING_START_DATE, isSundayHoliday, normalizeSundayAttendance } from "./intern-attendance";
export { ATTENDANCE_TRACKING_START_DATE } from "./intern-attendance";
import { supabasePublic } from "@/lib/supabase-public";
import { addLocalDeletedId, getLocalDeletedIds } from "@/lib/deletion-sync";
import {
  INITIAL_RESOURCES,
  type InternTask,
  type InternProject,
  type ScheduleItem,
  type AnnouncementItem,
  type AttendanceDay,
  type ResourceItem,
} from "@/lib/intern-data";

export interface CloudInternTask extends InternTask {
  assignedTo: string; // intern email (lowercase)
  domain?: string; // internship domain for workspace isolation
  assignedBy?: string;
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface CloudInternProject extends InternProject {
  assignedEmails: string[]; // empty or ["ALL"] means all interns
  domain?: string;
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface CloudScheduleItem extends ScheduleItem {
  assignedTo: string; // "ALL" or specific intern email
  domain?: string;
  date?: string; // optional YYYY-MM-DD
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface CloudAnnouncementItem extends AnnouncementItem {
  updatedAt?: number;
  isDeleted?: boolean;
}

export const INTERN_ANNOUNCEMENTS_STORAGE_KEY = "creare_intern_announcements_global_v1";
export const INTERN_ANNOUNCEMENTS_EVENT = "creare:intern-announcements-updated";

export function getStoredGlobalAnnouncements(): CloudAnnouncementItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(INTERN_ANNOUNCEMENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CloudAnnouncementItem[];
    return Array.isArray(parsed) ? parsed.filter((a) => a && a.id && !a.isDeleted) : [];
  } catch {
    return [];
  }
}

function saveStoredGlobalAnnouncements(items: CloudAnnouncementItem[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(INTERN_ANNOUNCEMENTS_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(INTERN_ANNOUNCEMENTS_EVENT, { detail: items }));
  } catch {
    // Ignore quota errors
  }
}

export interface CloudAttendanceDay extends AttendanceDay {
  email: string; // intern email (lowercase)
  domain?: string;
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface CloudResourceItem extends ResourceItem {
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface CloudInternLeaveRequest {
  id: string;
  email: string;
  domain?: string;
  date: string;
  reason: string;
  status: "Pending" | "Approved" | "Rejected";
  reviewedBy?: string;
  createdAt: string;
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface CloudInternActivity {
  id: string;
  email: string;
  domain?: string;
  title: string;
  type: "task_completed" | "project_updated" | "feedback_received" | "system";
  timestamp: string;
  detail: string;
  updatedAt?: number;
  isDeleted?: boolean;
}

import type { InternProfile } from "./intern-data";

export interface CloudInternProfile extends Partial<Omit<InternProfile, "email">> {
  email: string;
  domain?: string;
  updatedAt?: number;
}

import { getLocalIsoDate } from "./date-time";

/** Returns YYYY-MM-DD strictly in IST (Asia/Kolkata, UTC+05:30) for all countries. */
export function getTodayIstIsoDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    const istMs = date.getTime() + 5.5 * 60 * 60 * 1000;
    return new Date(istMs).toISOString().slice(0, 10);
  }
}

/** @deprecated Use getTodayIstIsoDate for IST-aligned attendance & schedules. */
export function getTodayLocalIsoDate(): string {
  return getLocalIsoDate();
}

export interface InternPanelConfig {
  maintenanceMode: boolean;
  noticeBanner: string;
  suspendedEmails: string[];
  disabledTabs: string[];
  allowSelfCheckIn: boolean;
  allowTaskStatusChange: boolean;
  lockTaskSubmissions?: boolean;
  updatedAt: number;
}

export const DEFAULT_INTERN_PANEL_CONFIG: InternPanelConfig = {
  maintenanceMode: false,
  noticeBanner: "",
  suspendedEmails: [],
  disabledTabs: [],
  allowSelfCheckIn: true,
  allowTaskStatusChange: true,
  lockTaskSubmissions: true,
  updatedAt: 0,
};

export interface AnnouncementViewerInfo {
  email: string;
  name?: string;
  updatedAt?: number;
}

export interface CloudAnnouncementViewRecord {
  id: string;
  email: string;
  name?: string;
  viewedIds: string[];
  updatedAt: number;
}

export interface InternWorkspaceSnapshot {
  tasks: CloudInternTask[];
  projects: CloudInternProject[];
  schedule: CloudScheduleItem[];
  announcements: CloudAnnouncementItem[];
  announcementViews: Record<string, AnnouncementViewerInfo[]>;
  attendance: CloudAttendanceDay[];
  resources: CloudResourceItem[];
  leaveRequests: CloudInternLeaveRequest[];
  activities: CloudInternActivity[];
  profiles: Record<string, CloudInternProfile>;
  panelConfig: InternPanelConfig;
  fetchFailed?: boolean;
}

const INTERN_CORE_RESOURCE_TYPES = [
  "intern_task",
  "intern_project",
  "intern_schedule",
  "intern_announcement",
  "intern_announcement_view",
  "intern_attendance",
  "intern_resource",
  "intern_leave",
  "intern_profile",
  "intern_panel_config",
] as const;

const INTERN_RESOURCE_TYPES = [
  ...INTERN_CORE_RESOURCE_TYPES,
  "intern_activity",
] as const;

type InternResourceType = (typeof INTERN_RESOURCE_TYPES)[number];

async function upsertMediaRecord(
  resourceType: InternResourceType | "intern_task_image",
  publicId: string,
  originalFilename: string,
  payload: unknown
): Promise<boolean> {
  try {
    // Replace prior row for the same public_id so duplicate records don't bloat the media table
    try {
      const delQuery = supabasePublic.from("media").delete?.();
      if (delQuery?.eq) {
        await delQuery.eq("public_id", publicId);
      }
    } catch {
      // Ignore if delete is unavailable in a minimal test mock
    }
    const { error } = await supabasePublic.from("media").insert({
      public_id: publicId,
      resource_type: resourceType,
      url: JSON.stringify(payload),
      original_filename: originalFilename,
    });
    if (error) {
      console.warn(`Failed to save ${resourceType} (${publicId}):`, error.message);
      return false;
    }
    inFlightFullSnapshot = null;
    inFlightLiteSnapshot = null;
    cachedFullSnapshot = null;
    cachedLiteSnapshot = null;
    return true;
  } catch (err) {
    console.warn(`Exception saving ${resourceType}:`, err);
    return false;
  }
}

const SNAPSHOT_CACHE_TTL_MS = 120_000;
let inFlightFullSnapshot: Promise<InternWorkspaceSnapshot> | null = null;
let inFlightLiteSnapshot: Promise<InternWorkspaceSnapshot> | null = null;
let cachedFullSnapshot: { data: InternWorkspaceSnapshot; at: number } | null = null;
let cachedLiteSnapshot: { data: InternWorkspaceSnapshot; at: number } | null = null;

const DELETED_TASKS_KEY = "creare_deleted_intern_tasks";

function dedupeById<T extends { id: string; isDeleted?: boolean }>(
  rows: T[],
  extraDeletedIds?: Set<string>
): T[] {
  // Collect all tombstones first so a deleted record never loses to an older row with the same timestamp
  const deletedIds = new Set<string>(extraDeletedIds || []);
  for (const row of rows) {
    if (row?.id && row.isDeleted) {
      deletedIds.add(row.id);
    }
  }
  const seen = new Set<string>();
  const result: T[] = [];
  for (const row of rows) {
    if (!row || !row.id) continue;
    if (deletedIds.has(row.id)) continue;
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    result.push(row);
  }
  return result;
}

export interface SnapshotFetchOptions {
  force?: boolean;
  includeProfiles?: boolean;
  includeActivities?: boolean;
}

/**
 * Fetch the intern workspace cloud snapshot.
 * Ordered newest-first so latest updates/tombstones always win.
 */
export async function fetchInternWorkspaceSnapshot(
  forceOrOptions: boolean | SnapshotFetchOptions = false
): Promise<InternWorkspaceSnapshot> {
  const opts: SnapshotFetchOptions =
    typeof forceOrOptions === "boolean" ? { force: forceOrOptions } : forceOrOptions;
  const force = Boolean(opts.force);
  const includeProfiles = opts.includeProfiles !== false;
  const includeActivities = opts.includeActivities !== false;

  const isFull = includeProfiles && includeActivities;
  const isLite = !includeProfiles && !includeActivities;

  const isTestEnv = typeof import.meta !== "undefined" && (import.meta as any).env?.MODE === "test";
  if (!isTestEnv && !force) {
    if (isFull && cachedFullSnapshot && Date.now() - cachedFullSnapshot.at < SNAPSHOT_CACHE_TTL_MS) {
      return cachedFullSnapshot.data;
    }
    if (isLite && cachedLiteSnapshot && Date.now() - cachedLiteSnapshot.at < SNAPSHOT_CACHE_TTL_MS) {
      return cachedLiteSnapshot.data;
    }
  }
  if (!force) {
    if (isFull && inFlightFullSnapshot) return inFlightFullSnapshot;
    if (isLite && inFlightLiteSnapshot) return inFlightLiteSnapshot;
  }

  const run = (async (): Promise<InternWorkspaceSnapshot> => {
    const snapshot: InternWorkspaceSnapshot = {
      tasks: [],
      projects: [],
      schedule: [],
      announcements: [],
      announcementViews: {},
      attendance: [],
      resources: [...INITIAL_RESOURCES],
      leaveRequests: [],
      activities: [],
      profiles: {},
      panelConfig: { ...DEFAULT_INTERN_PANEL_CONFIG },
    };

    try {
      const coreTypes = includeProfiles
        ? [...INTERN_CORE_RESOURCE_TYPES]
        : INTERN_CORE_RESOURCE_TYPES.filter((t) => t !== "intern_profile");

      const { data: coreData, error } = await supabasePublic
        .from("media")
        .select("resource_type, url, created_at")
        .in("resource_type", coreTypes)
        .order("created_at", { ascending: false });

      if (error || !Array.isArray(coreData)) {
        snapshot.fetchFailed = true;
        if (isFull) {
          cachedFullSnapshot = { data: snapshot, at: Date.now() };
        } else if (isLite) {
          cachedLiteSnapshot = { data: snapshot, at: Date.now() };
        }
        return snapshot;
      }

      // Fetch only the 100 most recent activity rows separately (and skip entirely for
      // per-intern store loads) so 7,500+ historical activity logs don't bloat egress.
      let activityRows: typeof coreData = [];
      if (includeActivities) {
        try {
          const actQuery = supabasePublic
            .from("media")
            .select("resource_type, url, created_at")
            .eq("resource_type", "intern_activity")
            .order("created_at", { ascending: false });
          const actRes = typeof (actQuery as any).limit === "function"
            ? await (actQuery as any).limit(100)
            : await actQuery;
          if (!actRes?.error && Array.isArray(actRes?.data)) {
            activityRows = actRes.data;
          }
        } catch {
          // Ignore if minimal mock doesn't support separate activity query
        }
      }

      const data = [...coreData, ...activityRows];

    const rawTasks: CloudInternTask[] = [];
    const rawProjects: CloudInternProject[] = [];
    const rawSchedule: CloudScheduleItem[] = [];
    const rawAnnouncements: CloudAnnouncementItem[] = [];
    const rawAnnouncementViews: CloudAnnouncementViewRecord[] = [];
    const rawAttendance: (CloudAttendanceDay & { id: string })[] = [];
    const rawResources: CloudResourceItem[] = [];
    const rawLeaveRequests: CloudInternLeaveRequest[] = [];
    const rawActivities: CloudInternActivity[] = [];
    const profilesMap: Record<string, CloudInternProfile> = {};
    let foundConfig = false;
    let hasCloudResources = false;

    for (const row of data) {
      if (!row.url) continue;
      try {
        const parsed = JSON.parse(row.url);
        switch (row.resource_type) {
          case "intern_task":
            if (parsed?.id) rawTasks.push(parsed);
            break;
          case "intern_project":
            if (parsed?.id) rawProjects.push(parsed);
            break;
          case "intern_schedule":
            if (parsed?.id) rawSchedule.push(parsed);
            break;
          case "intern_announcement":
            if (parsed?.id) rawAnnouncements.push(parsed);
            break;
          case "intern_announcement_view":
            if (parsed?.email && Array.isArray(parsed.viewedIds)) {
              rawAnnouncementViews.push({
                ...parsed,
                id: String(parsed.email).trim().toLowerCase(),
                email: String(parsed.email).trim().toLowerCase(),
              });
            }
            break;
          case "intern_attendance":
            if (parsed?.email && parsed?.date) {
              const dom = String(parsed.domain || "").trim().toLowerCase();
              rawAttendance.push({
                ...parsed,
                id: `${parsed.email.toLowerCase()}__${dom}__${parsed.date}`,
              });
            }
            break;
          case "intern_resource":
            hasCloudResources = true;
            if (parsed?.id) rawResources.push(parsed);
            break;
          case "intern_leave":
            if (parsed?.id && parsed?.email) {
              rawLeaveRequests.push({
                ...parsed,
                email: String(parsed.email).trim().toLowerCase(),
              });
            }
            break;
          case "intern_activity":
            if (parsed?.id && parsed?.email) {
              rawActivities.push({
                ...parsed,
                email: String(parsed.email).trim().toLowerCase(),
              });
            }
            break;
          case "intern_profile":
            if (parsed?.email) {
              const em = String(parsed.email).trim().toLowerCase();
              const dom = String(parsed.domain || "").trim().toLowerCase();
              const profKey = dom ? `${em}__${dom}` : em;
              if (!profilesMap[profKey]) {
                profilesMap[profKey] = { ...parsed, email: em };
              }
            }
            break;
          case "intern_panel_config":
            if (!foundConfig && parsed) {
              foundConfig = true;
              snapshot.panelConfig = { ...DEFAULT_INTERN_PANEL_CONFIG, ...parsed };
            }
            break;
        }
      } catch {
        // Ignore malformed JSON rows
      }
    }

    const localDeletedTaskIds = new Set<string>(getLocalDeletedIds(DELETED_TASKS_KEY));
    snapshot.tasks = dedupeById(rawTasks, localDeletedTaskIds);
    snapshot.projects = dedupeById(rawProjects);
    snapshot.schedule = dedupeById(rawSchedule);
    const cloudAnnouncements = dedupeById(rawAnnouncements);
    if (cloudAnnouncements.length > 0 || rawAnnouncements.length > 0) {
      snapshot.announcements = cloudAnnouncements;
      saveStoredGlobalAnnouncements(cloudAnnouncements);
    } else {
      snapshot.announcements = getStoredGlobalAnnouncements();
    }
    const dedupedViews = dedupeById(rawAnnouncementViews);
    const viewsMap: Record<string, AnnouncementViewerInfo[]> = {};
    for (const v of dedupedViews) {
      for (const annId of v.viewedIds || []) {
        if (!viewsMap[annId]) viewsMap[annId] = [];
        viewsMap[annId].push({
          email: v.email,
          name: v.name,
          updatedAt: v.updatedAt,
        });
      }
    }
    snapshot.announcementViews = viewsMap;
    // Never allow a later 'absent' auto-record to overwrite a 'present' record for the same day
    const dedupedAttendanceMap = new Map<string, (CloudAttendanceDay & { id: string })>();
    for (const row of rawAttendance) {
      const existing = dedupedAttendanceMap.get(row.id);
      if (!existing) {
        dedupedAttendanceMap.set(row.id, row);
      } else if (existing.status !== "present" && row.status === "present") {
        dedupedAttendanceMap.set(row.id, row);
      }
    }
    snapshot.attendance = Array.from(dedupedAttendanceMap.values()).map(({ id: _id, ...rest }) => normalizeSundayAttendance(rest));
    snapshot.leaveRequests = dedupeById(rawLeaveRequests);
    snapshot.activities = dedupeById(rawActivities);
    snapshot.profiles = profilesMap;

    if (hasCloudResources) {
      // Merge cloud resources (including tombstones) with INITIAL_RESOURCES
      const seenRes = new Set<string>();
      const mergedRes: CloudResourceItem[] = [];
      for (const r of rawResources) {
        if (!r.id || seenRes.has(r.id)) continue;
        seenRes.add(r.id);
        if (!r.isDeleted) mergedRes.push(r);
      }
      for (const def of INITIAL_RESOURCES) {
        if (!seenRes.has(def.id)) {
          mergedRes.push(def);
        }
      }
      snapshot.resources = mergedRes;
    }

      if (isFull) {
        cachedFullSnapshot = { data: snapshot, at: Date.now() };
      } else if (isLite) {
        cachedLiteSnapshot = { data: snapshot, at: Date.now() };
      }
      return snapshot;
    } catch (err) {
      console.warn("Failed to fetch intern workspace snapshot:", err);
      if (isFull) {
        cachedFullSnapshot = { data: snapshot, at: Date.now() };
      } else if (isLite) {
        cachedLiteSnapshot = { data: snapshot, at: Date.now() };
      }
      return snapshot;
    } finally {
      if (isFull) inFlightFullSnapshot = null;
      if (isLite) inFlightLiteSnapshot = null;
    }
  })();

  if (isFull) inFlightFullSnapshot = run;
  if (isLite) inFlightLiteSnapshot = run;
  return run;
}

// --- Save / Delete Helpers ---

export async function saveCloudInternTask(task: CloudInternTask): Promise<boolean> {
  cachedFullSnapshot = null;
  cachedLiteSnapshot = null;
  inFlightFullSnapshot = null;
  inFlightLiteSnapshot = null;
  const clean: CloudInternTask = {
    ...task,
    assignedTo: task.assignedTo.trim().toLowerCase(),
    updatedAt: Date.now(),
  };
  return upsertMediaRecord("intern_task", `CREARE_INTERN_TASK_${clean.id}`, clean.assignedTo, clean);
}

export async function deleteCloudInternTask(taskId: string, assignedTo = ""): Promise<boolean> {
  addLocalDeletedId(DELETED_TASKS_KEY, taskId);
  cachedFullSnapshot = null;
  cachedLiteSnapshot = null;
  inFlightFullSnapshot = null;
  inFlightLiteSnapshot = null;
  return upsertMediaRecord("intern_task", `CREARE_INTERN_TASK_${taskId}`, `DELETED_${taskId}`, {
    id: taskId,
    assignedTo,
    isDeleted: true,
    updatedAt: Date.now(),
  });
}

export async function saveCloudInternProject(project: CloudInternProject): Promise<boolean> {
  const clean: CloudInternProject = {
    ...project,
    assignedEmails: (project.assignedEmails || []).map((e) => e.trim().toLowerCase()),
    updatedAt: Date.now(),
  };
  return upsertMediaRecord("intern_project", `CREARE_INTERN_PROJECT_${clean.id}`, clean.name, clean);
}

export async function deleteCloudInternProject(projectId: string): Promise<boolean> {
  return upsertMediaRecord("intern_project", `CREARE_INTERN_PROJECT_${projectId}`, `DELETED_${projectId}`, {
    id: projectId,
    isDeleted: true,
    updatedAt: Date.now(),
  });
}

export async function saveCloudScheduleItem(item: CloudScheduleItem): Promise<boolean> {
  const clean: CloudScheduleItem = {
    ...item,
    assignedTo: (item.assignedTo || "ALL").trim().toLowerCase() === "all" ? "ALL" : item.assignedTo.trim().toLowerCase(),
    updatedAt: Date.now(),
  };
  return upsertMediaRecord("intern_schedule", `CREARE_INTERN_SCHED_${clean.id}`, clean.assignedTo, clean);
}

export async function deleteCloudScheduleItem(itemId: string): Promise<boolean> {
  return upsertMediaRecord("intern_schedule", `CREARE_INTERN_SCHED_${itemId}`, `DELETED_${itemId}`, {
    id: itemId,
    isDeleted: true,
    updatedAt: Date.now(),
  });
}

export async function saveCloudAnnouncement(item: CloudAnnouncementItem): Promise<boolean> {
  const clean: CloudAnnouncementItem = {
    ...item,
    updatedAt: Date.now(),
  };
  const existing = getStoredGlobalAnnouncements().filter((a) => a.id !== clean.id);
  saveStoredGlobalAnnouncements([clean, ...existing]);
  return upsertMediaRecord("intern_announcement", `CREARE_INTERN_ANN_${clean.id}`, clean.title, clean);
}

export async function deleteCloudAnnouncement(itemId: string): Promise<boolean> {
  const existing = getStoredGlobalAnnouncements().filter((a) => a.id !== itemId);
  saveStoredGlobalAnnouncements(existing);
  return upsertMediaRecord("intern_announcement", `CREARE_INTERN_ANN_${itemId}`, `DELETED_${itemId}`, {
    id: itemId,
    isDeleted: true,
    updatedAt: Date.now(),
  });
}

export async function recordCloudAnnouncementViews(
  viewerEmail: string,
  viewerName: string | undefined,
  announcementIds: string[]
): Promise<boolean> {
  const cleanEmail = viewerEmail.trim().toLowerCase();
  if (!cleanEmail || announcementIds.length === 0) return false;

  const storageKey = `creare_ann_views_sent_${cleanEmail}`;
  let existingIds: string[] = [];
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) existingIds = parsed;
      }
    } catch {}
  }

  const existingSet = new Set(existingIds);
  const hasNew = announcementIds.some((id) => id && !existingSet.has(id));
  if (!hasNew) return false;

  const mergedIds = Array.from(new Set([...existingIds, ...announcementIds.filter(Boolean)]));
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(storageKey, JSON.stringify(mergedIds));
    } catch {}
  }

  const key = `CREARE_ANN_VIEW_${cleanEmail.replace(/[^a-z0-9]/g, "_")}`;
  const payload: CloudAnnouncementViewRecord = {
    id: cleanEmail,
    email: cleanEmail,
    name: viewerName,
    viewedIds: mergedIds,
    updatedAt: Date.now(),
  };
  return upsertMediaRecord("intern_announcement_view", key, cleanEmail, payload);
}

/**
 * Returns YYYY-MM-DD dates from tracking start (default 2026-12-10) up to yesterday (< todayIso)
 * where no attendance record exists yet.
 */
export function getMissedAttendanceDates(
  existingDates: Set<string>,
  todayIso: string,
  internStartIso?: string
): string[] {
  const effectiveStart =
    internStartIso && /^\d{4}-\d{2}-\d{2}$/.test(internStartIso) && internStartIso > ATTENDANCE_TRACKING_START_DATE
      ? internStartIso
      : ATTENDANCE_TRACKING_START_DATE;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(todayIso) || effectiveStart >= todayIso) {
    return [];
  }

  const missed: string[] = [];
  const cursor = new Date(effectiveStart + "T00:00:00.000Z");
  if (Number.isNaN(cursor.getTime())) return missed;

  for (let i = 0; i < 365; i++) {
    const iso = cursor.toISOString().slice(0, 10);
    if (iso >= todayIso) break;
    if (!isSundayHoliday(iso) && !existingDates.has(iso)) {
      missed.push(iso);
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return missed;
}

export async function saveCloudAttendance(day: CloudAttendanceDay): Promise<boolean> {
  day = normalizeSundayAttendance(day);
  const cleanEmail = day.email.trim().toLowerCase();
  const cleanDomain = (day.domain || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "_");
  const key = cleanDomain
    ? `CREARE_INTERN_ATT_${cleanEmail.replace(/[^a-z0-9]/g, "_")}__${cleanDomain}_${day.date}`
    : `CREARE_INTERN_ATT_${cleanEmail.replace(/[^a-z0-9]/g, "_")}_${day.date}`;

  // Never allow an 'absent' write to overwrite an existing 'present' record for the same (email, date)
  if (day.status === "absent") {
    try {
      const existingQuery = supabasePublic
        .from("media")
        .select?.("url")
        .eq?.("resource_type", "intern_attendance")
        .eq?.("original_filename", cleanEmail);
      if (existingQuery) {
        const { data: existingRows } = await existingQuery;
        if (Array.isArray(existingRows)) {
          const alreadyPresent = existingRows.some((r: { url?: string }) => {
            if (!r?.url) return false;
            try {
              const p = JSON.parse(r.url) as CloudAttendanceDay;
              return p?.date === day.date && p?.status === "present";
            } catch {
              return false;
            }
          });
          if (alreadyPresent) return true;
        }
      }
    } catch {
      // Proceed if minimal mock doesn't support select
    }
  }

  return upsertMediaRecord("intern_attendance", key, cleanEmail, {
    ...day,
    email: cleanEmail,
    updatedAt: Date.now(),
  });
}

export async function saveCloudResource(res: CloudResourceItem): Promise<boolean> {
  return upsertMediaRecord("intern_resource", `CREARE_INTERN_RES_${res.id}`, res.title, {
    ...res,
    updatedAt: Date.now(),
  });
}

export async function deleteCloudResource(resId: string): Promise<boolean> {
  return upsertMediaRecord("intern_resource", `CREARE_INTERN_RES_${resId}`, `DELETED_${resId}`, {
    id: resId,
    isDeleted: true,
    updatedAt: Date.now(),
  });
}

export async function saveInternPanelConfig(config: InternPanelConfig): Promise<boolean> {
  return upsertMediaRecord("intern_panel_config", "CREARE_INTERN_PANEL_CONFIG", "intern_panel_config", {
    ...config,
    updatedAt: Date.now(),
  });
}

export async function saveCloudLeaveRequest(req: CloudInternLeaveRequest): Promise<boolean> {
  const cleanEmail = req.email.trim().toLowerCase();
  return upsertMediaRecord("intern_leave", `CREARE_INTERN_LEAVE_${req.id}`, cleanEmail, {
    ...req,
    email: cleanEmail,
    updatedAt: Date.now(),
  });
}

export async function saveCloudInternActivity(act: CloudInternActivity): Promise<boolean> {
  const cleanEmail = act.email.trim().toLowerCase();
  return upsertMediaRecord("intern_activity", `CREARE_INTERN_ACT_${act.id}`, cleanEmail, {
    ...act,
    email: cleanEmail,
    updatedAt: Date.now(),
  });
}

export async function saveCloudInternProfile(profile: CloudInternProfile): Promise<boolean> {
  const cleanEmail = profile.email.trim().toLowerCase();
  const cleanDomain = (profile.domain || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "_");
  const publicId = cleanDomain
    ? `CREARE_INTERN_PROF_${cleanEmail.replace(/[^a-z0-9]/g, "_")}__${cleanDomain}`
    : `CREARE_INTERN_PROF_${cleanEmail.replace(/[^a-z0-9]/g, "_")}`;
  return upsertMediaRecord("intern_profile", publicId, cleanEmail, {
    ...profile,
    email: cleanEmail,
    updatedAt: Date.now(),
  });
}

export async function fetchCloudInternProfile(
  email: string,
  domain?: string
): Promise<CloudInternProfile | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return null;
  const cleanDomain = (domain || "").trim().toLowerCase();
  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url, created_at")
      .eq("resource_type", "intern_profile")
      .eq("original_filename", cleanEmail)
      .order("created_at", { ascending: false })
      .limit(20);
    if (error || !Array.isArray(data)) return null;
    let fallbackMatch: CloudInternProfile | null = null;
    for (const row of data) {
      try {
        const parsed = JSON.parse(row.url) as CloudInternProfile;
        if (!parsed?.email) continue;
        const rowDomain = String(parsed.domain || "").trim().toLowerCase();
        if (cleanDomain && rowDomain === cleanDomain) {
          return { ...parsed, email: cleanEmail };
        }
        if (!fallbackMatch && (!cleanDomain || !rowDomain)) {
          fallbackMatch = { ...parsed, email: cleanEmail };
        }
      } catch {
        // Ignore malformed JSON row
      }
    }
    return fallbackMatch;
  } catch {
    return null;
  }
}

export interface CloudTaskImage {
  imageId: string;
  fileName: string;
  dataUrl: string;
  taskCode?: string;
  updatedAt?: number;
}

const TASK_IMAGES_BUCKET = "intern-task-images";
const taskImageMemoryCache = new Map<string, CloudTaskImage>();
const TASK_IMAGE_LS_PREFIX = "creare_task_img_v1_";

function dataUrlToBlob(dataUrl: string): { blob: Blob; contentType: string; ext: string } {
  const [header, base64] = dataUrl.split(",");
  const mimeMatch = header?.match(/data:([^;]+);base64/i);
  const contentType = mimeMatch?.[1] || "image/webp";
  const ext = contentType.includes("png")
    ? "png"
    : contentType.includes("jpeg") || contentType.includes("jpg")
      ? "jpg"
      : "webp";
  const binary = atob(base64 || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: contentType }), contentType, ext };
}

export async function saveCloudTaskImage(image: CloudTaskImage): Promise<string | null> {
  const cleanId = image.imageId.trim();
  if (!cleanId || !image.dataUrl) return null;

  try {
    const { blob, contentType, ext } = dataUrlToBlob(image.dataUrl);
    const safeId = cleanId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const storagePath = `tasks/${safeId}.${ext}`;
    const { error } = await supabasePublic.storage
      .from(TASK_IMAGES_BUCKET)
      .upload(storagePath, blob, {
        upsert: true,
        contentType,
        cacheControl: "31536000",
      });

    if (!error) {
      const { data } = supabasePublic.storage
        .from(TASK_IMAGES_BUCKET)
        .getPublicUrl(storagePath);
      if (data?.publicUrl) {
        return data.publicUrl;
      }
    } else {
      console.warn("Storage upload failed, falling back to media table:", error.message);
    }
  } catch (err) {
    console.warn("Storage upload error, falling back to media table:", err);
  }

  // Fallback to media table if Storage is unavailable
  const payload: CloudTaskImage = {
    imageId: cleanId,
    fileName: image.fileName || `${cleanId}.webp`,
    dataUrl: image.dataUrl,
    taskCode: image.taskCode,
    updatedAt: Date.now(),
  };
  taskImageMemoryCache.set(cleanId, payload);
  await upsertMediaRecord(
    "intern_task_image",
    `CREARE_TASK_IMG_${cleanId}`,
    payload.fileName,
    payload
  );
  return null;
}

export async function deleteCloudTaskImage(imageId: string): Promise<void> {
  const cleanId = (imageId || "").trim();
  if (!cleanId) return;
  taskImageMemoryCache.delete(cleanId);
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(`${TASK_IMAGE_LS_PREFIX}${cleanId}`);
    }
  } catch {
    // Ignore storage errors
  }
  const safeId = cleanId.replace(/[^a-zA-Z0-9_-]/g, "_");
  try {
    await supabasePublic.storage
      .from(TASK_IMAGES_BUCKET)
      .remove([`tasks/${safeId}.webp`, `tasks/${safeId}.jpg`, `tasks/${safeId}.png`]);
  } catch {
    // Ignore if already removed or mock doesn't support remove
  }
}

export async function fetchCloudTaskImage(imageId: string): Promise<CloudTaskImage | null> {
  const cleanId = imageId.trim();
  if (!cleanId) return null;
  const cached = taskImageMemoryCache.get(cleanId);
  if (cached) return cached;
  try {
    if (typeof window !== "undefined") {
      const raw = window.localStorage.getItem(`${TASK_IMAGE_LS_PREFIX}${cleanId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CloudTaskImage;
        if (parsed?.dataUrl) {
          taskImageMemoryCache.set(cleanId, parsed);
          return parsed;
        }
      }
    }
  } catch {
    // Ignore invalid cache
  }
  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url")
      .eq("resource_type", "intern_task_image")
      .eq("public_id", `CREARE_TASK_IMG_${cleanId}`)
      .limit(1);
    if (error || !Array.isArray(data) || !data[0]?.url) return null;
    const parsed = JSON.parse(data[0].url) as CloudTaskImage;
    if (!parsed?.dataUrl) return null;
    taskImageMemoryCache.set(cleanId, parsed);
    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(`${TASK_IMAGE_LS_PREFIX}${cleanId}`, JSON.stringify(parsed));
      }
    } catch {
      // Ignore quota
    }
    return parsed;
  } catch {
    return null;
  }
}

const INTERN_SUBMISSIONS_BUCKET = "intern-submissions";
const MAX_SUBMISSION_FILE_BYTES = 4 * 1024 * 1024; // 4 MB max (safely under Vercel 4.5 MB serverless limit)

export interface UploadedSubmissionFile {
  name: string;
  url: string;
  size: string;
  type: "ppt" | "pptx" | "pdf";
}

async function optimizeSubmissionFileForStorage(
  file: File,
  kind: "ppt" | "pptx" | "pdf"
): Promise<Blob> {
  // Skip slow client-side re-zipping for files already <= 3.5 MB (or non-pptx) so uploads stay instant;
  // only re-compress larger .pptx files (> 3.5 MB) at level 6 to try fitting under the 4 MB limit.
  if (kind !== "pptx" || file.size <= 3.5 * 1024 * 1024) return file;
  try {
    const jszipMod: any = await import("jszip");
    const JSZipCtor = jszipMod?.default || jszipMod;
    const rawBuffer =
      typeof file.arrayBuffer === "function"
        ? await file.arrayBuffer()
        : await new Promise<ArrayBuffer>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as ArrayBuffer);
            reader.onerror = () => reject(reader.error);
            reader.readAsArrayBuffer(file);
          });
    const zip = await JSZipCtor.loadAsync(rawBuffer);
    const compressedBytes = await zip.generateAsync({
      type: "uint8array",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    });
    if (compressedBytes.byteLength > 0 && compressedBytes.byteLength < file.size) {
      return new Blob([compressedBytes as unknown as BlobPart], {
        type:
          file.type ||
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      });
    }
  } catch {
    // Fallback to original file if client-side recompression fails
  }
  return file;
}

export async function uploadSubmissionDocumentToStorage(
  file: File,
  taskId: string
): Promise<UploadedSubmissionFile> {
  const lower = file.name.toLowerCase();
  const isPdf = lower.endsWith(".pdf") || file.type === "application/pdf";
  const isPptx =
    lower.endsWith(".pptx") ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  const isPpt =
    !isPptx &&
    (lower.endsWith(".ppt") || file.type === "application/vnd.ms-powerpoint");

  if (!isPdf && !isPptx && !isPpt) {
    throw new Error(`"${file.name}" is not supported. Upload .PPT, .PPTX, or .PDF files only.`);
  }

  const fileKind: "ppt" | "pptx" | "pdf" = isPdf ? "pdf" : isPptx ? "pptx" : "ppt";
  const optimizedBlob = await optimizeSubmissionFileForStorage(file, fileKind);

  if (optimizedBlob.size > MAX_SUBMISSION_FILE_BYTES) {
    const mb = (optimizedBlob.size / (1024 * 1024)).toFixed(1);
    throw new Error(
      `"${file.name}" is ${mb} MB. Maximum allowed size is 4 MB (please compress slides or export as PDF).`
    );
  }

  const safeTask = (taskId || "TASK").replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const storagePath = `submissions/${safeTask}/${Date.now().toString(36)}_${safeName}`;
  const contentType = isPdf
    ? "application/pdf"
    : isPptx
      ? "application/vnd.openxmlformats-officedocument.presentationml.presentation"
      : "application/vnd.ms-powerpoint";

  const { error } = await supabasePublic.storage
    .from(INTERN_SUBMISSIONS_BUCKET)
    .upload(storagePath, optimizedBlob, {
      upsert: true,
      contentType,
      cacheControl: "31536000",
    });

  if (error) {
    throw new Error(error.message || "Failed to upload file to cloud storage.");
  }

  const { data } = supabasePublic.storage
    .from(INTERN_SUBMISSIONS_BUCKET)
    .getPublicUrl(storagePath);

  if (!data?.publicUrl) {
    throw new Error("Could not generate file download URL.");
  }

  const sizeLabel =
    optimizedBlob.size >= 1024 * 1024
      ? `${(optimizedBlob.size / (1024 * 1024)).toFixed(2)} MB`
      : `${Math.max(1, Math.round(optimizedBlob.size / 1024))} KB`;

  return {
    name: file.name,
    url: data.publicUrl,
    size: sizeLabel,
    type: fileKind,
  };
}

export async function sendTaskRejectionEmailToIntern(params: {
  internEmail: string;
  internName?: string;
  taskId: string;
  taskCode?: string;
  taskTitle: string;
  reason?: string;
}): Promise<{ sent: boolean; reason?: string }> {
  let accessToken = "";
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data } = await supabase.auth.getSession();
    accessToken = data.session?.access_token || "";
    if (!accessToken) {
      const { data: refreshed } = await supabase.auth.refreshSession();
      accessToken = refreshed.session?.access_token || "";
    }
  } catch {
    // Unauthenticated fallback will be rejected by server endpoint
  }

  try {
    const res = await fetch("/api/send-task-rejection", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(params),
    });
    const json = (await res.json().catch(() => null)) as { sent?: unknown; reason?: string } | null;
    if (res.ok && json?.sent === true) {
      return { sent: true };
    }
    return {
      sent: false,
      reason:
        typeof json?.reason === "string" && json.reason
          ? json.reason
          : "Email delivery could not be completed",
    };
  } catch (err) {
    return {
      sent: false,
      reason: err instanceof Error ? err.message : "Network error sending rejection email",
    };
  }
}
