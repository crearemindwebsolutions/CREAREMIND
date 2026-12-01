import { supabasePublic } from "@/lib/supabase-public";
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
  assignedBy?: string;
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface CloudInternProject extends InternProject {
  assignedEmails: string[]; // empty or ["ALL"] means all interns
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface CloudScheduleItem extends ScheduleItem {
  assignedTo: string; // "ALL" or specific intern email
  date?: string; // optional YYYY-MM-DD
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface CloudAnnouncementItem extends AnnouncementItem {
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface CloudAttendanceDay extends AttendanceDay {
  email: string; // intern email (lowercase)
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface CloudResourceItem extends ResourceItem {
  updatedAt?: number;
  isDeleted?: boolean;
}

export interface InternPanelConfig {
  maintenanceMode: boolean;
  noticeBanner: string;
  suspendedEmails: string[];
  disabledTabs: string[];
  allowSelfCheckIn: boolean;
  allowTaskStatusChange: boolean;
  updatedAt: number;
}

export const DEFAULT_INTERN_PANEL_CONFIG: InternPanelConfig = {
  maintenanceMode: false,
  noticeBanner: "",
  suspendedEmails: [],
  disabledTabs: [],
  allowSelfCheckIn: true,
  allowTaskStatusChange: true,
  updatedAt: 0,
};

export interface InternWorkspaceSnapshot {
  tasks: CloudInternTask[];
  projects: CloudInternProject[];
  schedule: CloudScheduleItem[];
  announcements: CloudAnnouncementItem[];
  attendance: CloudAttendanceDay[];
  resources: CloudResourceItem[];
  panelConfig: InternPanelConfig;
}

const INTERN_RESOURCE_TYPES = [
  "intern_task",
  "intern_project",
  "intern_schedule",
  "intern_announcement",
  "intern_attendance",
  "intern_resource",
  "intern_panel_config",
] as const;

type InternResourceType = (typeof INTERN_RESOURCE_TYPES)[number];

async function upsertMediaRecord(
  resourceType: InternResourceType,
  publicId: string,
  originalFilename: string,
  payload: unknown
): Promise<boolean> {
  try {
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
    return true;
  } catch (err) {
    console.warn(`Exception saving ${resourceType}:`, err);
    return false;
  }
}

function dedupeById<T extends { id: string; isDeleted?: boolean }>(rows: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const row of rows) {
    if (!row || !row.id) continue;
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    if (row.isDeleted) continue;
    result.push(row);
  }
  return result;
}

/**
 * Fetch the entire intern workspace cloud snapshot in a single query.
 * Ordered newest-first so latest updates/tombstones always win.
 */
export async function fetchInternWorkspaceSnapshot(): Promise<InternWorkspaceSnapshot> {
  const snapshot: InternWorkspaceSnapshot = {
    tasks: [],
    projects: [],
    schedule: [],
    announcements: [],
    attendance: [],
    resources: [...INITIAL_RESOURCES],
    panelConfig: { ...DEFAULT_INTERN_PANEL_CONFIG },
  };

  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("resource_type, url, created_at")
      .in("resource_type", [...INTERN_RESOURCE_TYPES])
      .order("created_at", { ascending: false });

    if (error || !Array.isArray(data)) {
      return snapshot;
    }

    const rawTasks: CloudInternTask[] = [];
    const rawProjects: CloudInternProject[] = [];
    const rawSchedule: CloudScheduleItem[] = [];
    const rawAnnouncements: CloudAnnouncementItem[] = [];
    const rawAttendance: (CloudAttendanceDay & { id: string })[] = [];
    const rawResources: CloudResourceItem[] = [];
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
          case "intern_attendance":
            if (parsed?.email && parsed?.date) {
              rawAttendance.push({
                ...parsed,
                id: `${parsed.email.toLowerCase()}__${parsed.date}`,
              });
            }
            break;
          case "intern_resource":
            hasCloudResources = true;
            if (parsed?.id) rawResources.push(parsed);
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

    snapshot.tasks = dedupeById(rawTasks);
    snapshot.projects = dedupeById(rawProjects);
    snapshot.schedule = dedupeById(rawSchedule);
    snapshot.announcements = dedupeById(rawAnnouncements);
    snapshot.attendance = dedupeById(rawAttendance).map(({ id: _id, ...rest }) => rest);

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

    return snapshot;
  } catch (err) {
    console.warn("Failed to fetch intern workspace snapshot:", err);
    return snapshot;
  }
}

// --- Save / Delete Helpers ---

export async function saveCloudInternTask(task: CloudInternTask): Promise<boolean> {
  const clean: CloudInternTask = {
    ...task,
    assignedTo: task.assignedTo.trim().toLowerCase(),
    updatedAt: Date.now(),
  };
  return upsertMediaRecord("intern_task", `CREARE_INTERN_TASK_${clean.id}`, clean.assignedTo, clean);
}

export async function deleteCloudInternTask(taskId: string, assignedTo = ""): Promise<boolean> {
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
  return upsertMediaRecord("intern_announcement", `CREARE_INTERN_ANN_${clean.id}`, clean.title, clean);
}

export async function deleteCloudAnnouncement(itemId: string): Promise<boolean> {
  return upsertMediaRecord("intern_announcement", `CREARE_INTERN_ANN_${itemId}`, `DELETED_${itemId}`, {
    id: itemId,
    isDeleted: true,
    updatedAt: Date.now(),
  });
}

export async function saveCloudAttendance(day: CloudAttendanceDay): Promise<boolean> {
  const cleanEmail = day.email.trim().toLowerCase();
  const key = `CREARE_INTERN_ATT_${cleanEmail.replace(/[^a-z0-9]/g, "_")}_${day.date}`;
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
