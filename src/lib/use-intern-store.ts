import { writeOwnInternRecord } from "./intern-write-client";
import { attendanceWithSundayHolidays, isSundayHoliday, sundayHolidayDates } from "./intern-attendance";
import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { toast } from "sonner";
import type { User } from "@supabase/supabase-js";
import type { ManagedUser } from "./admin-users";
import { supabasePublic } from "./supabase-public";
import { isAdminReadOnlyPreview } from "./admin-impersonation";
import { isAdminEmail } from "./admin";
import {
  InternAccountOption,
  InternProfile,
  InternTask,
  InternProject,
  ScheduleItem,
  AnnouncementItem,
  ActivityItem,
  AttendanceDay,
  ResourceItem,
  INITIAL_TASKS,
  INITIAL_PROJECTS,
  INITIAL_SCHEDULE,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_ACTIVITIES,
  INITIAL_ATTENDANCE,
  INITIAL_RESOURCES,
  createInitialProfile,
} from "./intern-data";
import {
  fetchInternWorkspaceSnapshot,
  getStoredGlobalAnnouncements,
  INTERN_ANNOUNCEMENTS_EVENT,
  INTERN_ANNOUNCEMENTS_STORAGE_KEY,
  saveCloudInternActivity,
  fetchCloudInternProfile,
  getMissedAttendanceDates,
  getTodayIstIsoDate,
  DEFAULT_INTERN_PANEL_CONFIG,
  type InternPanelConfig,
  type CloudInternLeaveRequest,
  type CloudInternTask,
} from "./intern-cloud";

const BACKGROUND_REFRESH_MS = 5 * 60 * 1000;
const BACKGROUND_RETRY_MS = 60 * 1000;

interface UseInternStoreOptions {
  user?: User | null;
  managedUser?: ManagedUser | null;
  activeAccount?: InternAccountOption | null;
}

export function useInternStore(options?: UseInternStoreOptions) {
  const user = options?.user ?? null;
  const managedUser = options?.managedUser ?? null;
  const activeAccount = options?.activeAccount ?? null;
  const signedInEmail = (user?.email || "").trim().toLowerCase();
  const currentEmail = signedInEmail || (managedUser?.email || "").trim().toLowerCase();
  const isAdminTestMode =
    (managedUser?.role === "Super Admin" ||
      managedUser?.role === "Admin" ||
      isAdminEmail(currentEmail)) &&
    !isAdminReadOnlyPreview();
  const activeDomainLabel = activeAccount?.domain?.trim() || undefined;
  const activeDomain = (activeDomainLabel || "").toLowerCase();

  // Legacy underscore-sanitized keys collide for distinct addresses/domains.
  // Isolate caches by an encoded account tuple; do not migrate ambiguous old data.
  const storagePrefix = currentEmail
    ? "creare_intern_scoped_v2_" + encodeURIComponent(JSON.stringify([user?.id || "", currentEmail, activeDomain])) + "_"
    : "creare_intern_default_v2_";

  function getFromStorage<T>(key: string, fallback: T): T {
    if (typeof window === "undefined") return fallback;
    try {
      const raw = localStorage.getItem(storagePrefix + key);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.warn(`Error reading ${key} from storage:`, e);
    }
    return fallback;
  }

  function saveToStorage<T>(key: string, value: T): void {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(storagePrefix + key, JSON.stringify(value));
    } catch (e) {
      console.warn(`Error saving ${key} to storage:`, e);
    }
  }

  const mergedInternDetails = activeAccount
    ? {
        ...managedUser?.internDetails,
        roleTitle: activeAccount.roleTitle,
        department: activeAccount.domain,
        college: activeAccount.college || managedUser?.internDetails?.college,
        mentorName: activeAccount.mentorName || managedUser?.internDetails?.mentorName,
        startDate: activeAccount.startDate || managedUser?.internDetails?.startDate,
        endDate: activeAccount.endDate || managedUser?.internDetails?.endDate,
      }
    : managedUser?.internDetails;

  const initialProfile = createInitialProfile(
    user?.email || managedUser?.email,
    activeAccount?.candidateName || managedUser?.name || (user?.user_metadata?.full_name as string),
    activeAccount?.internId || managedUser?.id,
    mergedInternDetails,
    managedUser?.phone,
    managedUser?.company
  );

  const [profile, setProfileState] = useState<InternProfile>(() =>
    getFromStorage("profile", initialProfile)
  );

  // Update profile when user/managedUser/activeAccount props change (keep admin-assigned internDetails fresh)
  useEffect(() => {
    if (user?.email || managedUser?.email) {
      const updated = createInitialProfile(
        user?.email || managedUser?.email,
        activeAccount?.candidateName || managedUser?.name || (user?.user_metadata?.full_name as string),
        activeAccount?.internId || managedUser?.id,
        mergedInternDetails,
        managedUser?.phone,
        managedUser?.company
      );
      setProfileState((prev) => {
        const merged = {
          ...prev,
          ...updated,
          name: prev.name || updated.name,
          phone: prev.phone && prev.phone !== "—" ? prev.phone : updated.phone,
          college: prev.college && prev.college !== "—" ? prev.college : updated.college,
          bio: prev.bio || updated.bio,
          githubUrl: prev.githubUrl || updated.githubUrl,
          linkedinUrl: prev.linkedinUrl || updated.linkedinUrl,
          portfolioUrl: prev.portfolioUrl || updated.portfolioUrl,
          skills: prev.skills?.length ? prev.skills : updated.skills,
          email: updated.email,
          id: updated.id,
          department: updated.department,
          role: updated.role,
        };
        saveToStorage("profile", merged);
        return merged;
      });
    }
  }, [
    user?.email,
    managedUser?.id,
    managedUser?.role,
    managedUser?.internDetails,
    managedUser?.name,
    managedUser?.phone,
    activeAccount?.accountId,
    activeAccount?.domain,
    activeAccount?.internId,
    activeAccount?.roleTitle,
  ]);

  const [tasks, setTasksState] = useState<InternTask[]>(() =>
    getFromStorage("tasks", INITIAL_TASKS)
  );

  const [projects, setProjectsState] = useState<InternProject[]>(() =>
    getFromStorage("projects", INITIAL_PROJECTS)
  );

  const [schedule, setScheduleState] = useState<ScheduleItem[]>(() =>
    getFromStorage("schedule", INITIAL_SCHEDULE)
  );

  const [announcements, setAnnouncementsState] = useState<AnnouncementItem[]>(() => {
    const localStored = getFromStorage<AnnouncementItem[]>("announcements", INITIAL_ANNOUNCEMENTS);
    const globalStored = getStoredGlobalAnnouncements();
    if (globalStored.length === 0) return localStored;
    const readSet = new Set(localStored.filter((a) => !a.unread).map((a) => a.id));
    return globalStored.map((a) => ({ ...a, unread: readSet.has(a.id) ? false : a.unread }));
  });

  const [activities, setActivitiesState] = useState<ActivityItem[]>(() =>
    getFromStorage("activities", INITIAL_ACTIVITIES)
  );

  const [attendance, setAttendanceState] = useState<AttendanceDay[]>(() =>
    getFromStorage("attendance", INITIAL_ATTENDANCE)
  );

  const [resources, setResourcesState] = useState<ResourceItem[]>(() =>
    getFromStorage("resources", INITIAL_RESOURCES)
  );

  const [panelConfig, setPanelConfig] = useState<InternPanelConfig>(() =>
    getFromStorage("panel_config", DEFAULT_INTERN_PANEL_CONFIG)
  );

  const [leaveRequests, setLeaveRequests] = useState<CloudInternLeaveRequest[]>(() =>
    getFromStorage("leave_requests", [])
  );

  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const workspaceScope = useMemo(
    () => ({ currentEmail, signedInEmail, activeDomain, accountId: activeAccount?.accountId, isAdminTestMode }),
    [currentEmail, signedInEmail, activeDomain, activeAccount?.accountId, isAdminTestMode],
  );
  const activeScopeRef = useRef<typeof workspaceScope | null>(null);
  // Read-only history never enters the mutable active task collection or local storage.
  const [taskHistory, setTaskHistory] = useState<{
    scope: typeof workspaceScope;
    tasks: CloudInternTask[];
  } | null>(null);
  const [initialLoad, setInitialLoad] = useState<{
    scope: typeof workspaceScope;
    status: "ready" | "error";
  } | null>(null);
  const workspaceLoadStatus = initialLoad?.scope === workspaceScope ? initialLoad.status : "loading";

  // Reload workspace-scoped local storage whenever the user switches intern domain/account
  useEffect(() => {
    setProfileState(getFromStorage("profile", initialProfile));
    if (isAdminTestMode) {
      setTasksState([]);
      setProjectsState([]);
      setScheduleState([]);
      const globalStored = getStoredGlobalAnnouncements();
      const localStored = getFromStorage<AnnouncementItem[]>("announcements", INITIAL_ANNOUNCEMENTS);
      const readSet = new Set(localStored.filter((a) => !a.unread).map((a) => a.id));
      setAnnouncementsState(
        globalStored.map((a) => ({ ...a, unread: readSet.has(a.id) ? false : a.unread }))
      );
      setActivitiesState([]);
      setAttendanceState([]);
      setResourcesState(INITIAL_RESOURCES);
      setLeaveRequests([]);
      setIsCheckedIn(false);
      setCheckInTime("");
      setCheckOutTime("");
      return;
    }
    setTasksState(getFromStorage("tasks", INITIAL_TASKS));
    setProjectsState(getFromStorage("projects", INITIAL_PROJECTS));
    setScheduleState(getFromStorage("schedule", INITIAL_SCHEDULE));
    const localStored = getFromStorage<AnnouncementItem[]>("announcements", INITIAL_ANNOUNCEMENTS);
    const globalStored = getStoredGlobalAnnouncements();
    if (globalStored.length > 0) {
      const readSet = new Set(localStored.filter((a) => !a.unread).map((a) => a.id));
      setAnnouncementsState(globalStored.map((a) => ({ ...a, unread: readSet.has(a.id) ? false : a.unread })));
    } else {
      setAnnouncementsState(localStored);
    }
    setActivitiesState(getFromStorage("activities", INITIAL_ACTIVITIES));
    setAttendanceState(getFromStorage("attendance", INITIAL_ATTENDANCE));
    setResourcesState(getFromStorage("resources", INITIAL_RESOURCES));
    setLeaveRequests(getFromStorage("leave_requests", []));
    setIsCheckedIn(getFromStorage("isCheckedIn", false));
    setCheckInTime(getFromStorage("checkInTime", ""));
    setCheckOutTime(getFromStorage("checkOutTime", ""));
  }, [storagePrefix]);

  // Sync all intern workspace data from Supabase cloud
  const lastLocalWriteAtRef = useRef<number>(0);
  const refreshAttemptRef = useRef<{
    scope: typeof workspaceScope;
    at: number;
    state: "pending" | "ready" | "error";
  } | null>(null);

  const refreshFromCloud = useCallback(async (force = false) => {
    if (!currentEmail || activeScopeRef.current !== workspaceScope) return;
    const attempt = { scope: workspaceScope, at: Date.now(), state: "pending" as "pending" | "ready" | "error" };
    refreshAttemptRef.current = attempt;
    setIsCloudSyncing(true);
    const finishLoad = (status: "ready" | "error") => {
      attempt.state = status;
      setInitialLoad((prev) =>
        prev?.scope === workspaceScope && prev.status === "ready" && status === "error"
          ? prev
          : { scope: workspaceScope, status },
      );
    };
    try {
      const adminWorkspace = isAdminTestMode || isAdminReadOnlyPreview();
      const [snap, directCloudProf] = await Promise.all([
        fetchInternWorkspaceSnapshot(adminWorkspace
          ? { includeProfiles: false, includeActivities: false, force }
          : { includeProfiles: true, includeActivities: false, force, ownWorkspaceEmail: currentEmail }),
        adminWorkspace ? fetchCloudInternProfile(currentEmail, activeDomainLabel).catch(() => null) : Promise.resolve(null),
      ]);
      if (activeScopeRef.current !== workspaceScope) return;
      if (snap.fetchFailed) {
        finishLoad("error");
        return;
      }
      setResourcesState(snap.resources);
      saveToStorage("resources", snap.resources);
      setPanelConfig(snap.panelConfig);
      saveToStorage("panel_config", snap.panelConfig);

      // Cloud profile overrides: strictly isolated per (email, domain) — synced for ALL accounts including Admin Test Mode
      const profKey = activeDomain ? `${currentEmail}__${activeDomain}` : currentEmail;
      const cloudProf =
        directCloudProf ||
        snap.profiles[profKey] ||
        snap.profiles[currentEmail];
      if (cloudProf && Date.now() - lastLocalWriteAtRef.current > 4000) {
        setProfileState((prev) => {
          const pick = <T extends string | undefined>(cloudVal: T, prevVal: T): T =>
            (typeof cloudVal === "string" && cloudVal.trim() ? cloudVal : prevVal) as T;
          const merged: InternProfile = {
            ...prev,
            ...cloudProf,
            name: pick(cloudProf.name, prev.name),
            phone: pick(cloudProf.phone, prev.phone),
            avatarUrl: pick(cloudProf.avatarUrl, prev.avatarUrl),
            headline: pick(cloudProf.headline, prev.headline),
            dateOfBirth: pick(cloudProf.dateOfBirth, prev.dateOfBirth),
            gender: pick(cloudProf.gender, prev.gender),
            languages: pick(cloudProf.languages, prev.languages),
            bio: pick(cloudProf.bio, prev.bio),
            city: pick(cloudProf.city, prev.city),
            state: pick(cloudProf.state, prev.state),
            country: pick(cloudProf.country, prev.country),
            pincode: pick(cloudProf.pincode, prev.pincode),
            address: pick(cloudProf.address, prev.address),
            institutionName: pick(cloudProf.institutionName, prev.institutionName),
            college: pick(cloudProf.college, prev.college),
            degree: pick(cloudProf.degree, prev.degree),
            specialization: pick(cloudProf.specialization, prev.specialization),
            academicYear: pick(cloudProf.academicYear, prev.academicYear),
            graduationYear: pick(cloudProf.graduationYear, prev.graduationYear),
            cgpa: pick(cloudProf.cgpa, prev.cgpa),
            workModePreference: pick(cloudProf.workModePreference, prev.workModePreference),
            availabilityHours: pick(cloudProf.availabilityHours, prev.availabilityHours),
            deviceSpec: pick(cloudProf.deviceSpec, prev.deviceSpec),
            internetStatus: pick(cloudProf.internetStatus, prev.internetStatus),
            tshirtSize: pick(cloudProf.tshirtSize, prev.tshirtSize),
            resumeUrl: pick(cloudProf.resumeUrl, prev.resumeUrl),
            resumeFilename: pick(cloudProf.resumeFilename, prev.resumeFilename),
            githubUrl: pick(cloudProf.githubUrl, prev.githubUrl),
            linkedinUrl: pick(cloudProf.linkedinUrl, prev.linkedinUrl),
            portfolioUrl: pick(cloudProf.portfolioUrl, prev.portfolioUrl),
            tools: pick(cloudProf.tools, prev.tools),
            certifications: pick(cloudProf.certifications, prev.certifications),
            featuredProjectTitle: pick(cloudProf.featuredProjectTitle, prev.featuredProjectTitle),
            featuredProjectUrl: pick(cloudProf.featuredProjectUrl, prev.featuredProjectUrl),
            featuredProjectDesc: pick(cloudProf.featuredProjectDesc, prev.featuredProjectDesc),
            emergencyContact: pick(cloudProf.emergencyContact, prev.emergencyContact),
            skills: cloudProf.skills?.length ? cloudProf.skills : prev.skills,
            email: prev.email || cloudProf.email,
            id: prev.id,
          };
          saveToStorage("profile", merged);
          return merged;
        });
      }

      // Super Admins / Admins open a clean 0-data test workspace instead of real intern data
      // (Global announcements still show so admins can verify broadcasts in Test Workspace)
      if (isAdminTestMode) {
        setTasksState([]);
        setProjectsState([]);
        setScheduleState([]);
        setAnnouncementsState((prev) => {
          const readSet = new Set(prev.filter((a) => !a.unread).map((a) => a.id));
          const merged = snap.announcements.map((a) => ({
            ...a,
            unread: readSet.has(a.id) ? false : a.unread,
          }));
          saveToStorage("announcements", merged);
          return merged;
        });
        const testAttendance = snap.attendance
          .filter(
            (a) =>
              a.email === currentEmail &&
              (!activeDomain || (a.domain || "").trim().toLowerCase() === activeDomain)
          )
          .sort((a, b) => b.date.localeCompare(a.date));
        setAttendanceState(testAttendance);
        saveToStorage("attendance", testAttendance);
        setLeaveRequests([]);
        setActivitiesState([]);
        finishLoad("ready");
        return;
      }

      const matchesDomain = (itemDomain?: string) => {
        const d = (itemDomain || "").trim().toLowerCase();
        if (!activeDomain) return true;
        return d === activeDomain;
      };

      // Current work stays domain-scoped. Only completed work assigned directly
      // to this signed-in intern can appear in prior-domain history.
      const myTasks: CloudInternTask[] = [];
      const previousDomainCompletions: CloudInternTask[] = [];
      for (const task of snap.tasks) {
        if (task.isDeleted) continue;
        const assignee = (task.assignedTo || "").trim().toLowerCase();
        if (!task.domain?.trim() || matchesDomain(task.domain)) {
          if (assignee === currentEmail || assignee === "all") myTasks.push(task);
        } else if (
          signedInEmail === currentEmail &&
          assignee === currentEmail &&
          task.status === "Completed"
        ) {
          previousDomainCompletions.push(task);
        }
      }
      setTasksState(myTasks);
      saveToStorage("tasks", myTasks);
      setTaskHistory({ scope: workspaceScope, tasks: previousDomainCompletions });

      // Projects: isolated per domain (or global "all" projects without a specific domain)
      const myProjects = snap.projects.filter((p) => {
        const isGlobal = !p.assignedEmails?.length || p.assignedEmails.includes("all");
        const domainOk = p.domain ? matchesDomain(p.domain) : isGlobal || !activeDomain;
        if (!domainOk) return false;
        return isGlobal || p.assignedEmails.includes(currentEmail);
      });
      setProjectsState(myProjects);
      saveToStorage("projects", myProjects);

      // Schedule: isolated per domain (or global "ALL" schedule without a specific domain)
      const mySchedule = snap.schedule.filter((s) => {
        const isGlobal = s.assignedTo === "ALL" || s.assignedTo === "all";
        const domainOk = s.domain ? matchesDomain(s.domain) : isGlobal || !activeDomain;
        if (!domainOk) return false;
        return isGlobal || s.assignedTo === currentEmail;
      });
      setScheduleState(mySchedule);
      saveToStorage("schedule", mySchedule);

      // Announcements: preserve local read state
      setAnnouncementsState((prev) => {
        const readSet = new Set(prev.filter((a) => !a.unread).map((a) => a.id));
        const merged = snap.announcements.map((a) => ({
          ...a,
          unread: readSet.has(a.id) ? false : a.unread,
        }));
        saveToStorage("announcements", merged);
        return merged;
      });

      // Attendance: isolated per (email, domain) while allowing legacy records without domain;
      // deduplicate by date (always preferring 'present' over 'absent') and never overwrite a present day
      const localStoredAtt = getFromStorage<AttendanceDay[]>("attendance", []);


      const attByDate = new Map<string, (typeof snap.attendance)[number]>();
      for (const a of snap.attendance) {
        if ((a.email || "").trim().toLowerCase() !== currentEmail) continue;
        if (a.domain && !matchesDomain(a.domain)) continue;
        const existing = attByDate.get(a.date);
        if (!existing || (existing.status !== "present" && a.status === "present")) {
          attByDate.set(a.date, a);
        }
      }
      const baseAttendance = Array.from(attByDate.values()).sort((a, b) =>
        b.date.localeCompare(a.date)
      );

      const todayStr = getTodayIstIsoDate();
      const recordedDates = new Set(baseAttendance.map((a) => a.date));
      const anyPresentDates = new Set(
        [
          ...snap.attendance
            .filter((a) => (a.email || "").trim().toLowerCase() === currentEmail && a.status === "present")
            .map((a) => a.date),
          ...localStoredAtt
            .filter((a) => a.status === "present")
            .map((a) => a.date),
        ]
      );
      // Compute virtual missed-day absent rows for UI display only (never auto-write 'absent' from intern client)
      const missedDates = activeAccount
        ? getMissedAttendanceDates(recordedDates, todayStr).filter((d) => !anyPresentDates.has(d))
        : [];
      const absentRows: AttendanceDay[] = missedDates.map((d) => ({
        date: d,
        status: "absent",
        checkIn: "—",
        checkOut: "Missed",
        totalHours: "Absent",
      }));

      // Preserve any locally recorded present check-ins if cloud snapshot doesn't have them yet
      const mergedList = [...baseAttendance, ...absentRows];
      for (const localRow of localStoredAtt) {
        if (localRow.status === "present" && !recordedDates.has(localRow.date)) {
          mergedList.push(localRow);
        }
      }

      const myAttendance = mergedList.sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      setAttendanceState(myAttendance);
      saveToStorage("attendance", myAttendance);

      const todayPresent = myAttendance.find(
        (a) => a.date === todayStr && a.status === "present"
      );
      if (todayPresent) {
        setIsCheckedIn(true);
        setCheckInTime(todayPresent.checkIn || "");
        saveToStorage("isCheckedIn", true);
        saveToStorage("checkInTime", todayPresent.checkIn || "");
      } else {
        setIsCheckedIn(false);
        setCheckInTime("");
        saveToStorage("isCheckedIn", false);
        saveToStorage("checkInTime", "");
      }


      // Leave requests: strictly isolated per (email, domain)
      const myLeaves = snap.leaveRequests.filter(
        (l) => l.email === currentEmail && matchesDomain(l.domain)
      );
      setLeaveRequests(myLeaves);
      saveToStorage("leave_requests", myLeaves);

      // Cloud activities: strictly isolated per (email, domain)
      const myActs = snap.activities.filter(
        (a) => a.email === currentEmail && matchesDomain(a.domain)
      );
      setActivitiesState(myActs);
      saveToStorage("activities", myActs);
      finishLoad("ready");
    } catch (err) {
      if (activeScopeRef.current === workspaceScope) {
        console.warn("Failed to refresh intern workspace from cloud:", err);
        finishLoad("error");
      }
    } finally {
      if (activeScopeRef.current === workspaceScope) setIsCloudSyncing(false);
    }
  }, [workspaceScope]);

  useEffect(() => {
    if (!currentEmail) return;
    activeScopeRef.current = workspaceScope;
    refreshFromCloud();

    // Real-time WebSocket subscription filtered per-intern & announcements only (prevents N*M broadcast egress)
    let realtimeTimer: number | null = null;
    const handleRealtimeEvent = (payload: { new?: unknown }) => {
      const rec = payload.new as { resource_type?: string; original_filename?: string } | undefined;
      if (!rec?.resource_type?.startsWith("intern_")) return;
      if (rec.resource_type === "intern_activity") return;
      const fn = (rec.original_filename || "").trim().toLowerCase();
      const isGlobalType =
        rec.resource_type === "intern_announcement" ||
        rec.resource_type === "intern_resource" ||
        rec.resource_type === "intern_panel_config";
      const isForMe =
        isGlobalType ||
        fn === currentEmail ||
        fn === "all" ||
        fn === "global";
      if (!isForMe) return;
      // Ignore self-echoes right after this tab writes to Supabase to avoid re-downloading the full snapshot
      if (!isGlobalType && fn === currentEmail && Date.now() - lastLocalWriteAtRef.current < 6000) {
        return;
      }
      if (realtimeTimer) window.clearTimeout(realtimeTimer);
      realtimeTimer = window.setTimeout(() => refreshFromCloud(), 4000);
    };

    const safeKey = currentEmail.replace(/[^a-z0-9]/g, "_");
    const channel = supabasePublic
      .channel(`intern_workspace_sync_${safeKey}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "media",
          filter: `original_filename=eq.${currentEmail}`,
        },
        handleRealtimeEvent
      )
      .subscribe();

    const announcementsChannel = supabasePublic
      .channel(`intern_announcements_sync_${safeKey}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "media",
          filter: "resource_type=eq.intern_announcement",
        },
        handleRealtimeEvent
      )
      .subscribe();

    const onLocalAnnUpdate = () => {
      const globalList = getStoredGlobalAnnouncements();
      setAnnouncementsState((prev) => {
        const readSet = new Set(prev.filter((a) => !a.unread).map((a) => a.id));
        const merged = globalList.map((a) => ({
          ...a,
          unread: readSet.has(a.id) ? false : a.unread,
        }));
        saveToStorage("announcements", merged);
        return merged;
      });
    };
    const onStorageUpdate = (e: StorageEvent) => {
      if (e.key === INTERN_ANNOUNCEMENTS_STORAGE_KEY) {
        onLocalAnnUpdate();
      }
    };
    window.addEventListener(INTERN_ANNOUNCEMENTS_EVENT, onLocalAnnUpdate);
    window.addEventListener("storage", onStorageUpdate);

    // Share one freshness check across activity, tab return and the fallback poll.
    // A click/scroll just after any sync must not start another full workspace read.
    let lastInteractionAt = Date.now();
    const refreshIfStale = () => {
      if (document.visibilityState === "hidden") return;
      const latest = refreshAttemptRef.current;
      if (latest?.scope === workspaceScope) {
        if (latest.state === "pending") return;
        const maxAge = latest.state === "error" ? BACKGROUND_RETRY_MS : BACKGROUND_REFRESH_MS;
        if (Date.now() - latest.at < maxAge) return;
      }
      void refreshFromCloud(true);
    };
    const markActive = () => {
      lastInteractionAt = Date.now();
      refreshIfStale();
    };
    const onVisibilityReturn = () => {
      if (document.visibilityState === "visible") markActive();
    };
    const activityEvents = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    for (const evt of activityEvents) {
      window.addEventListener(evt, markActive, { passive: true });
    }
    document.addEventListener("visibilitychange", onVisibilityReturn);

    // This timer only checks freshness; it does not fetch on every tick.
    const interval = setInterval(() => {
      if (Date.now() - lastInteractionAt > BACKGROUND_REFRESH_MS) return;
      refreshIfStale();
    }, BACKGROUND_RETRY_MS);
    return () => {
      activeScopeRef.current = null;
      if (realtimeTimer) window.clearTimeout(realtimeTimer);
      window.removeEventListener(INTERN_ANNOUNCEMENTS_EVENT, onLocalAnnUpdate);
      window.removeEventListener("storage", onStorageUpdate);
      for (const evt of activityEvents) window.removeEventListener(evt, markActive);
      document.removeEventListener("visibilitychange", onVisibilityReturn);
      clearInterval(interval);
      supabasePublic.removeChannel(channel);
      supabasePublic.removeChannel(announcementsChannel);
    };
  }, [currentEmail, refreshFromCloud, workspaceScope]);

  // Derive check-in state from today's attendance record (consistent IST date)
  const todayIso = getTodayIstIsoDate();
  const effectiveAttendance = useMemo(
    () => attendanceWithSundayHolidays(attendance, activeAccount ? sundayHolidayDates(todayIso, activeAccount.startDate, activeAccount.endDate) : []),
    [attendance, todayIso, activeAccount?.accountId, activeAccount?.startDate, activeAccount?.endDate]
  );
  const todayRecord = effectiveAttendance.find((a) => a.date === todayIso && a.status === "present");

  const [isCheckedIn, setIsCheckedIn] = useState<boolean>(() => {
    return Boolean(todayRecord?.checkIn);
  });

  const [checkInTime, setCheckInTime] = useState<string>(() => {
    return todayRecord?.checkIn || "";
  });

  const [checkOutTime, setCheckOutTime] = useState<string>(() => {
    return "";
  });

  // Sync derived check-in state whenever cloud attendance updates
  useEffect(() => {
    if (todayRecord?.checkIn) {
      setIsCheckedIn(true);
      setCheckInTime(todayRecord.checkIn);
      setCheckOutTime("");
      saveToStorage("isCheckedIn", true);
      saveToStorage("checkInTime", todayRecord.checkIn);
      saveToStorage("checkOutTime", "");
    } else {
      setIsCheckedIn(false);
      setCheckInTime("");
      setCheckOutTime("");
      saveToStorage("isCheckedIn", false);
      saveToStorage("checkInTime", "");
      saveToStorage("checkOutTime", "");
    }
  }, [todayRecord?.date, todayRecord?.checkIn]);

  const addActivity = (act: ActivityItem) => {
    lastLocalWriteAtRef.current = Date.now();
    setActivitiesState((prev) => {
      const next = [act, ...prev.slice(0, 19)];
      saveToStorage("activities", next);
      return next;
    });
    if (currentEmail) {
      saveCloudInternActivity({ ...act, email: currentEmail, domain: activeDomainLabel }).catch(() => {});
    }
  };

  const updateProfile = async (updated: Partial<InternProfile>) => {
    if (isAdminReadOnlyPreview()) {
      toast.info("Read-only preview mode: changes cannot be saved.");
      return false;
    }
    try {
      const saved = await writeOwnInternRecord<Partial<InternProfile>>({ action: "profile", domain: activeDomainLabel, patch: updated }, currentEmail);
      lastLocalWriteAtRef.current = Date.now();
      setProfileState((prev) => {
        const next = { ...prev, ...saved };
        saveToStorage("profile", next);
        return next;
      });
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Profile was not saved.");
      return false;
    }
  };

  const updateTaskStatus = (taskId: string, newStatus: InternTask["status"]) => {
    if (isAdminReadOnlyPreview()) {
      toast.info("Read-only preview mode: changes cannot be saved.");
      return;
    }
    toast.info("Task status is managed by Admin.");
    return;
  };

  const submitTaskWork = async (
    taskId: string,
    submissionData: { notes: string; link: string; prototypeLink?: string; fileCount?: number; files?: Array<{ name: string; url: string; size: string; type: "ppt" | "pptx" | "pdf" }> }
  ): Promise<boolean> => {
    if (isAdminReadOnlyPreview() || submissionData.files?.length) {
      toast.error("This submission cannot be saved.");
      return false;
    }
    try {
      const updatedTask = await writeOwnInternRecord<InternTask>({ action: "task-submit", domain: activeDomainLabel, taskId, notes: submissionData.notes, link: submissionData.link, prototypeLink: submissionData.prototypeLink || "" }, currentEmail);
      lastLocalWriteAtRef.current = Date.now();
      setTasksState((prev) => {
        const next = prev.map(t => t.id === taskId ? updatedTask : t);
        saveToStorage("tasks", next);
        return next;
      });
      return true;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Submission was not saved.");
      return false;
    }
  };

  const recordAnnouncementViews = async (ids: string[]) => {
    if (isAdminReadOnlyPreview() || !ids.length) return;
    try { await writeOwnInternRecord({ action: "announcement-view", domain: activeDomainLabel, ids }, currentEmail); }
    catch { /* retry when the announcement list is re-opened */ }
  };

  const markAnnouncementRead = (id: string) => {
    setAnnouncementsState((prev) => {
      const next = prev.map((a) => (a.id === id ? { ...a, unread: false } : a));
      saveToStorage("announcements", next);
      return next;
    });
  };

  const toggleCheckIn = async () => {
    if (isAdminReadOnlyPreview()) {
      toast.info("Read-only preview mode: changes cannot be saved.");
      return;
    }
    try {
      const updatedRow = await writeOwnInternRecord<AttendanceDay>({ action: "check-in", domain: activeDomainLabel }, currentEmail);
      lastLocalWriteAtRef.current = Date.now();
      const nowStr = updatedRow.checkIn || "";
      setIsCheckedIn(true);
      setCheckInTime(nowStr);
      setCheckOutTime("");
      saveToStorage("isCheckedIn", true);
      saveToStorage("checkInTime", nowStr);
      saveToStorage("checkOutTime", "");
      setAttendanceState((prev) => {
        const next = [updatedRow, ...prev.filter(row => row.date !== updatedRow.date)];
        saveToStorage("attendance", next);
        return next;
      });
      toast.success(`Attendance marked Present at ${nowStr}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Attendance was not saved.");
    }
  };

  const submitLeaveRequest = async (input: { date: string; reason: string }) => {
    if (isAdminReadOnlyPreview()) {
      toast.info("Read-only preview mode: changes cannot be saved.");
      return;
    }
    try {
      const req = await writeOwnInternRecord<CloudInternLeaveRequest>({ action: "leave", domain: activeDomainLabel, date: input.date, reason: input.reason }, currentEmail);
      lastLocalWriteAtRef.current = Date.now();
      setLeaveRequests((prev) => {
        const next = [req, ...prev.filter(row => row.id !== req.id)];
        saveToStorage("leave_requests", next);
        return next;
      });
      toast.success("Leave / Permission request sent to Admin!");
      return req;
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Leave request was not saved.");
    }
  };

  return {
    profile,
    updateProfile,
    tasks,
    previousDomainCompletions: taskHistory?.scope === workspaceScope ? taskHistory.tasks : [],
    updateTaskStatus,
    submitTaskWork,
    projects,
    schedule,
    announcements,
    markAnnouncementRead,
    recordAnnouncementViews,
    activities,
    attendance: effectiveAttendance,
    leaveRequests,
    submitLeaveRequest,
    resources,
    panelConfig,
    workspaceLoadStatus,
    isCloudSyncing,
    refreshFromCloud,
    isCheckedIn,
    checkInTime,
    checkOutTime,
    toggleCheckIn,
  };
}
