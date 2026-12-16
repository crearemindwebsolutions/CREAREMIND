import { attendanceWithSundayHolidays, isSundayHoliday, offerAttendanceDate, sundayHolidayDates } from "./intern-attendance";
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
  saveCloudInternTask,
  saveCloudAttendance,
  saveCloudLeaveRequest,
  saveCloudInternActivity,
  saveCloudInternProfile,
  fetchCloudInternProfile,
  getMissedAttendanceDates,
  getTodayIstIsoDate,
  DEFAULT_INTERN_PANEL_CONFIG,
  type InternPanelConfig,
  type CloudInternLeaveRequest,
} from "./intern-cloud";

interface UseInternStoreOptions {
  user?: User | null;
  managedUser?: ManagedUser | null;
  activeAccount?: InternAccountOption | null;
}

export function useInternStore(options?: UseInternStoreOptions) {
  const user = options?.user ?? null;
  const managedUser = options?.managedUser ?? null;
  const activeAccount = options?.activeAccount ?? null;
  const currentEmail = (user?.email || managedUser?.email || "").trim().toLowerCase();
  const isAdminTestMode =
    (managedUser?.role === "Super Admin" ||
      managedUser?.role === "Admin" ||
      isAdminEmail(currentEmail)) &&
    !isAdminReadOnlyPreview();
  const activeDomainLabel = activeAccount?.domain?.trim() || undefined;
  const activeDomain = (activeDomainLabel || "").toLowerCase();

  const domainSlug = activeAccount?.domain
    ? `_${activeAccount.domain.trim().toLowerCase().replace(/[^a-z0-9]/g, "_")}`
    : "";

  const storagePrefix = currentEmail
    ? `creare_intern_${currentEmail.replace(/[^a-z0-9]/g, "_")}${domainSlug}_`
    : "creare_intern_default_";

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
    INITIAL_ATTENDANCE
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
    () => ({ currentEmail, activeDomain, accountId: activeAccount?.accountId, isAdminTestMode }),
    [currentEmail, activeDomain, activeAccount?.accountId, isAdminTestMode],
  );
  const activeScopeRef = useRef<typeof workspaceScope | null>(null);
  const pendingCheckIn = useRef<{ scope: typeof workspaceScope } | null>(null);
  const [savingCheckIn, setSavingCheckIn] = useState<{ scope: typeof workspaceScope } | null>(null);
  const [checkInError, setCheckInError] = useState<{ scope: typeof workspaceScope; date: string } | null>(null);
  // Protect a confirmed write from an older snapshot already in flight.
  const justSavedAttendance = useRef<{ scope: typeof workspaceScope; rows: Map<string, AttendanceDay> } | null>(null);
  const [cloudPresentDates, setCloudPresentDates] = useState<{ scope: typeof workspaceScope; dates: string[] } | null>(null);
  const [todayIso, setTodayIso] = useState(getTodayIstIsoDate);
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
    setAttendanceState(INITIAL_ATTENDANCE);
    setResourcesState(getFromStorage("resources", INITIAL_RESOURCES));
    setLeaveRequests(getFromStorage("leave_requests", []));
  }, [storagePrefix]);

  // Sync all intern workspace data from Supabase cloud
  const lastLocalWriteAtRef = useRef<number>(0);

  const refreshFromCloud = useCallback(async (force = false) => {
    if (!currentEmail || activeScopeRef.current !== workspaceScope) return;
    setIsCloudSyncing(true);
    const finishLoad = (status: "ready" | "error") => {
      setInitialLoad((prev) =>
        prev?.scope === workspaceScope && prev.status === "ready" && status === "error"
          ? prev
          : { scope: workspaceScope, status },
      );
    };
    try {
      const [snap, directCloudProf] = await Promise.all([
        fetchInternWorkspaceSnapshot({ includeProfiles: false, includeActivities: false, force }),
        fetchCloudInternProfile(currentEmail, activeDomainLabel).catch(() => null),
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

      // Tasks: isolated per domain (or global/domainless tasks assigned directly to this intern)
      const myTasks = snap.tasks.filter((t) => {
        const assignedEmail = (t.assignedTo || "").trim().toLowerCase();
        const domainOk = !t.domain || matchesDomain(t.domain);
        if (!domainOk) return false;
        return assignedEmail === currentEmail || assignedEmail === "all";
      });
      setTasksState(myTasks);
      saveToStorage("tasks", myTasks);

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

      // Read attendance from the cloud; old browser-only successes may never have saved.
      const attByDate = new Map<string, AttendanceDay>();
      const presentDates = new Set<string>();
      for (const a of snap.attendance) {
        if ((a.email || "").trim().toLowerCase() !== currentEmail) continue;
        if (a.status === "present") presentDates.add(a.date);
        if (a.domain && !matchesDomain(a.domain)) continue;
        const existing = attByDate.get(a.date);
        if (!existing || (existing.status !== "present" && a.status === "present")) {
          attByDate.set(a.date, a);
        }
      }
      if (justSavedAttendance.current?.scope === workspaceScope) {
        for (const row of justSavedAttendance.current.rows.values()) {
          if (attByDate.get(row.date)?.status !== "present") attByDate.set(row.date, row);
        }
      }
      setAttendanceState([...attByDate.values()]);
      setCloudPresentDates({ scope: workspaceScope, dates: [...presentDates] });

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

    // Track last user interaction so idle tabs don't burn DB egress,
    // and trigger a fresh catch-up sync when returning to the tab.
    let lastInteractionAt = Date.now();
    let lastSyncAt = Date.now();
    const markActive = () => {
      const now = Date.now();
      const shouldSync = now - lastSyncAt > 120 * 1000;
      lastInteractionAt = now;
      if (shouldSync && (typeof document === "undefined" || document.visibilityState !== "hidden")) {
        lastSyncAt = now;
        refreshFromCloud(true);
      }
    };
    const onVisibilityReturn = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        markActive();
      }
    };
    if (typeof window !== "undefined") {
      for (const evt of ["pointerdown", "keydown", "scroll", "touchstart"] as const) {
        window.addEventListener(evt, markActive, { passive: true });
      }
      if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", onVisibilityReturn);
      }
    }

    // Light 5-minute fallback poll while tab is visible AND user was active recently
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (Date.now() - lastInteractionAt > 5 * 60 * 1000) return;
      lastSyncAt = Date.now();
      refreshFromCloud(true);
    }, 300000);
    return () => {
      activeScopeRef.current = null;
      if (realtimeTimer) window.clearTimeout(realtimeTimer);
      window.removeEventListener(INTERN_ANNOUNCEMENTS_EVENT, onLocalAnnUpdate);
      window.removeEventListener("storage", onStorageUpdate);
      if (typeof window !== "undefined") {
        for (const evt of ["pointerdown", "keydown", "scroll", "touchstart"] as const) {
          window.removeEventListener(evt, markActive);
        }
        if (typeof document !== "undefined") {
          document.removeEventListener("visibilitychange", onVisibilityReturn);
        }
      }
      clearInterval(interval);
      supabasePublic.removeChannel(channel);
      supabasePublic.removeChannel(announcementsChannel);
    };
  }, [currentEmail, refreshFromCloud, workspaceScope]);

  useEffect(() => {
    let timer: number;
    const updateDay = () => {
      window.clearTimeout(timer);
      const now = new Date();
      const date = getTodayIstIsoDate(now);
      setTodayIso(date);
      const midnight = new Date(`${date}T00:00:00+05:30`).getTime() + 86_400_000;
      timer = window.setTimeout(updateDay, Math.max(1, midnight - now.getTime()));
    };
    updateDay();
    document.addEventListener("visibilitychange", updateDay);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", updateDay);
    };
  }, []);

  const effectiveAttendance = useMemo(() => {
    const holidays = activeAccount ? sundayHolidayDates(todayIso, activeAccount.startDate, activeAccount.endDate) : [];
    const accountedDates = new Set([
      ...attendance.map((row) => row.date),
      ...(cloudPresentDates?.scope === workspaceScope ? cloudPresentDates.dates : []),
    ]);
    const internshipEnd = offerAttendanceDate(activeAccount?.endDate);
    const missed = activeAccount && workspaceLoadStatus === "ready" && !isAdminTestMode
      ? getMissedAttendanceDates(accountedDates, todayIso, offerAttendanceDate(activeAccount.startDate))
          .filter((date) => !internshipEnd || date <= internshipEnd)
      : [];
    return attendanceWithSundayHolidays([
      ...attendance,
      ...missed.map((date): AttendanceDay => ({
        date, status: "absent", checkIn: "—", checkOut: "Missed", totalHours: "Absent",
      })),
    ], holidays);
  }, [attendance, todayIso, activeAccount, workspaceLoadStatus, isAdminTestMode, cloudPresentDates, workspaceScope]);
  const todayRecord = effectiveAttendance.find((row) => row.date === todayIso && row.status === "present");
  const isCheckedIn = Boolean(todayRecord);
  const checkInTime = todayRecord?.checkIn || "";
  const checkOutTime = "";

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

  const updateProfile = (updated: Partial<InternProfile>) => {
    if (isAdminReadOnlyPreview()) {
      toast.info("Read-only preview mode: changes cannot be saved.");
      return;
    }
    lastLocalWriteAtRef.current = Date.now();
    setProfileState((prev) => {
      const next = { ...prev, ...updated };
      saveToStorage("profile", next);
      if (currentEmail) {
        saveCloudInternProfile({
          ...next,
          email: currentEmail,
          domain: activeDomainLabel,
        }).then((ok) => {
          if (!ok) toast.error("Profile saved locally, but cloud sync failed.");
        });
      }
      return next;
    });
    addActivity({
      id: "ACT-" + Date.now(),
      title: "Updated Intern Profile",
      type: "system",
      timestamp: "Just now",
      detail: "Profile bio, portfolio links, or skills updated.",
    });
  };

  const updateTaskStatus = (taskId: string, newStatus: InternTask["status"]) => {
    if (isAdminReadOnlyPreview()) {
      toast.info("Read-only preview mode: changes cannot be saved.");
      return;
    }
    toast.info("Task status is managed by Admin.");
    return;
  };

  const submitTaskWork = (
    taskId: string,
    submissionData: {
      notes: string;
      link: string;
      prototypeLink?: string;
      fileCount?: number;
      files?: Array<{ name: string; url: string; size: string; type: "ppt" | "pptx" | "pdf" }>;
    }
  ) => {
    if (isAdminReadOnlyPreview()) {
      toast.info("Read-only preview mode: changes cannot be saved.");
      return;
    }
    setTasksState((prev) => {
      const next = prev.map((t) => {
        if (t.id === taskId) {
          const updatedTask: InternTask = {
            ...t,
            status: "Under Review" as const,
            resubmissionUnlocked: undefined,
            submission: {
              notes: submissionData.notes,
              link: submissionData.link,
              prototypeLink: submissionData.prototypeLink?.trim() || undefined,
              submittedAt: new Date().toLocaleString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              }),
              fileCount: submissionData.files?.length || submissionData.fileCount || 1,
              files: submissionData.files,
            },
          };
          saveCloudInternTask({
            ...updatedTask,
            assignedTo: (updatedTask as any).assignedTo || currentEmail,
            domain: (updatedTask as any).domain || activeDomainLabel,
          }).then((ok) => {
            if (!ok) toast.error("Submission saved locally, but cloud sync failed.");
          });
          return updatedTask;
        }
        return t;
      });
      saveToStorage("tasks", next);
      return next;
    });

    addActivity({
      id: "ACT-" + Date.now(),
      title: `Deliverable Submitted for Review`,
      type: "task_completed",
      timestamp: "Just now",
      detail: `Task ${taskId} submitted with repository & live preview links.`,
    });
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
    if (!panelConfig.allowSelfCheckIn) {
      toast.error("Self check-in is currently disabled by the administrator.");
      return;
    }
    if (!currentEmail || workspaceLoadStatus !== "ready" || activeScopeRef.current !== workspaceScope) {
      toast.error("Attendance isn't ready yet. Reload and try again.");
      return;
    }
    if (pendingCheckIn.current?.scope === workspaceScope) return;

    // Use the same instant for both values even when a save crosses midnight IST.
    const pressedAt = new Date();
    const currentToday = getTodayIstIsoDate(pressedAt);
    if (isSundayHoliday(currentToday)) {
      toast.info("Sunday is a holiday. No check-in is required.");
      return;
    }
    if (attendance.some((row) => row.date === currentToday && row.status === "present")) {
      toast.info("You have already checked in for today.");
      return;
    }
    const nowStr = pressedAt.toLocaleTimeString("en-US", {
      timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true,
    });
    const row: AttendanceDay = {
      date: currentToday, status: "present", checkIn: nowStr,
      checkOut: "Single Check-In", totalHours: "Present",
    };
    const attempt = { scope: workspaceScope };
    pendingCheckIn.current = attempt;
    setSavingCheckIn(attempt);
    setCheckInError(null);
    try {
      const saved = await saveCloudAttendance({ ...row, email: currentEmail, domain: activeDomainLabel });
      if (activeScopeRef.current !== workspaceScope) return;
      if (!saved) throw new Error("Attendance not saved");
      if (justSavedAttendance.current?.scope !== workspaceScope) {
        justSavedAttendance.current = { scope: workspaceScope, rows: new Map() };
      }
      justSavedAttendance.current.rows.set(row.date, row);
      setAttendanceState((prev) => [...prev.filter((item) => item.date !== currentToday), row]);
      toast.success(`Attendance marked Present for ${currentToday} at ${nowStr}`);
      addActivity({
        id: "ACT-" + pressedAt.getTime(),
        title: "Marked Daily Attendance",
        type: "project_updated",
        timestamp: "Just now",
        detail: `Attendance marked: Present at ${nowStr}.`,
      });
    } catch {
      if (activeScopeRef.current === workspaceScope) {
        setCheckInError({ scope: workspaceScope, date: currentToday });
        toast.error("Check-in couldn't be saved. Please try again.");
      }
    } finally {
      if (pendingCheckIn.current === attempt) {
        pendingCheckIn.current = null;
        setSavingCheckIn(null);
      }
    }
  };

  const submitLeaveRequest = async (input: { date: string; reason: string }) => {
    if (isAdminReadOnlyPreview()) {
      toast.info("Read-only preview mode: changes cannot be saved.");
      return;
    }
    const req: CloudInternLeaveRequest = {
      id: `LV-${Date.now().toString().slice(-6)}`,
      email: currentEmail,
      domain: activeDomainLabel,
      date: input.date,
      reason: input.reason.trim(),
      status: "Pending",
      createdAt: new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    };
    setLeaveRequests((prev) => {
      const next = [req, ...prev];
      saveToStorage("leave_requests", next);
      return next;
    });
    const ok = await saveCloudLeaveRequest(req);
    if (!ok) {
      toast.error("Leave request saved locally, but cloud sync failed.");
    } else {
      toast.success("Leave / Permission request sent to Admin!");
    }
    addActivity({
      id: "ACT-" + Date.now(),
      title: `Leave Requested (${req.date})`,
      type: "system",
      timestamp: "Just now",
      detail: req.reason,
    });
    return req;
  };

  return {
    profile,
    updateProfile,
    tasks,
    updateTaskStatus,
    submitTaskWork,
    projects,
    schedule,
    announcements,
    markAnnouncementRead,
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
    isSavingCheckIn: savingCheckIn?.scope === workspaceScope,
    checkInErrorDate: checkInError?.scope === workspaceScope ? checkInError.date : undefined,
  };
}
