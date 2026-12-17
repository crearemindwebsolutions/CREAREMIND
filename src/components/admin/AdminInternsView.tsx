import { isSundayHoliday, normalizeSundayAttendance } from "@/lib/intern-attendance";
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { FernlyRiseTitle } from "@/components/admin/corbel-theme";
import {
  Users,
  ListTodo,
  FolderKanban,
  Calendar,
  Megaphone,
  Clock,
  Sliders,
  Plus,
  Search,
  RefreshCw,
  CheckCircle2,
  Star,
  Trash2,
  ExternalLink,
  Copy,
  PauseCircle,
  PlayCircle,
  Edit3,
  X,
  BookOpen,
  Sparkles,
  AlertTriangle,
  MessageSquare,
  FileText,
  Filter,
  RotateCcw,
  Upload,
  Download,
  Image as ImageIcon,
  Loader2,
} from "lucide-react";
import { sanitizeExternalUrl } from "@/lib/url-safety";
import { getLocalIsoDate } from "@/lib/date-time";
import { toast } from "sonner";
import { saveUserToCloud, type ManagedUser } from "@/lib/admin-users";
import { isAdminEmail } from "@/lib/admin";
import { buildInternAccountsForUser, type InternAccountOption } from "@/lib/intern-data";
import { openOrDownloadResume, type InternshipApplication } from "@/lib/intern-applications";
import type { OfferLetterRecord } from "@/lib/offer-letters";
import { recordAdminLog } from "@/lib/admin-logs";
import { supabasePublic } from "@/lib/supabase-public";
import {
  extractTaskImagesFromZip,
  scanTaskImageBatch,
  type ScannedTaskImageResult,
} from "@/lib/task-image-scanner";
import {
  fetchInternWorkspaceSnapshot,
  saveCloudInternTask,
  saveCloudTaskImage,
  deleteCloudTaskImage,
  deleteCloudInternTask,
  saveCloudInternProject,
  deleteCloudInternProject,
  saveCloudScheduleItem,
  deleteCloudScheduleItem,
  saveCloudAnnouncement,
  deleteCloudAnnouncement,
  saveCloudAttendance,
  saveCloudResource,
  deleteCloudResource,
  saveCloudLeaveRequest,
  saveInternPanelConfig,
  sendTaskRejectionEmailToIntern,
  getTodayIstIsoDate,
  DEFAULT_INTERN_PANEL_CONFIG,
  type CloudInternTask,
  type CloudInternProject,
  type CloudScheduleItem,
  type CloudAnnouncementItem,
  type CloudAttendanceDay,
  type CloudResourceItem,
  type CloudInternLeaveRequest,
  type CloudInternActivity,
  type CloudInternProfile,
  type InternPanelConfig,
} from "@/lib/intern-cloud";

type SubTab =
  | "roster"
  | "tasks"
  | "projects"
  | "schedule"
  | "announcements"
  | "attendance"
  | "panel";

interface AdminInternsViewProps {
  usersList: ManagedUser[];
  applications?: InternshipApplication[];
  offerLetters?: OfferLetterRecord[];
  adminEmail: string;
  adminName?: string;
  onUpdateUser: (updated: ManagedUser) => void;
}

interface BulkTaskDraft {
  title: string;
  description: string;
  project?: string;
  priority?: "High" | "Medium" | "Low";
  dueDate?: string;
  deliverables?: string[];
}

function parseCsvRow(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseBulkTaskText(raw: string): BulkTaskDraft[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const parsed: BulkTaskDraft[] = [];
  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const delimiter = line.includes("\t")
      ? "\t"
      : line.includes("|")
        ? "|"
        : ",";
    const cols = parseCsvRow(line, delimiter);
    const col0 = (cols[0] || "").trim();
    const col1 = (cols[1] || "").trim();

    if (
      idx === 0 &&
      /^title$/i.test(col0) &&
      (!col1 || /^desc(ription)?$/i.test(col1))
    ) {
      continue;
    }

    if (!col0) continue;

    const rawPriority = (cols[3] || "").trim().toLowerCase();
    const priority: "High" | "Medium" | "Low" | undefined =
      rawPriority === "high"
        ? "High"
        : rawPriority === "low"
          ? "Low"
          : rawPriority === "medium"
            ? "Medium"
            : undefined;

    const deliverables = (cols[5] || "")
      .split(/;/)
      .map((s) => s.trim())
      .filter(Boolean);

    parsed.push({
      title: col0,
      description: col1,
      project: (cols[2] || "").trim() || undefined,
      priority,
      dueDate: (cols[4] || "").trim() || undefined,
      deliverables: deliverables.length > 0 ? deliverables : undefined,
    });
  }
  return parsed;
}

const PANEL_TAB_OPTIONS = [
  { id: "work", label: "My Work (Tasks)" },
  { id: "projects", label: "My Projects" },
  { id: "calendar", label: "Calendar" },
  { id: "attendance", label: "Attendance" },
];

export function AdminInternsView({
  usersList,
  applications = [],
  offerLetters = [],
  adminEmail,
  adminName = "Gowthaman PR",
  onUpdateUser,
}: AdminInternsViewProps) {
  const interns = usersList.filter((u) => u.role === "Intern" && !isAdminEmail(u.email));

  const rosterProfiles = useMemo(() => {
    const profiles: Array<{
      key: string;
      emailLower: string;
      intern: ManagedUser;
      account: InternAccountOption;
      displayName: string;
    }> = [];
    for (const intern of interns) {
      const emailLower = intern.email.toLowerCase();
      const accounts = buildInternAccountsForUser({
        email: emailLower,
        managedUser: intern,
        applications,
        offerLetters,
      });
      for (const acc of accounts) {
        profiles.push({
          key: `${emailLower}::${acc.domain}`,
          emailLower,
          intern,
          account: acc,
          displayName: acc.candidateName || intern.name,
        });
      }
    }
    return profiles;
  }, [interns, applications, offerLetters]);

  const [subTab, setSubTab] = useState<SubTab>("tasks");
  const [loading, setLoading] = useState(true);
  const [snapshotStatus, setSnapshotStatus] = useState<"loading" | "ready" | "error">("loading");
  const [hasLoadedSnapshot, setHasLoadedSnapshot] = useState(false);
  const snapshotInFlight = useRef(false);
  const [tasks, setTasks] = useState<CloudInternTask[]>([]);
  const [projects, setProjects] = useState<CloudInternProject[]>([]);
  const [schedule, setSchedule] = useState<CloudScheduleItem[]>([]);
  const [announcements, setAnnouncements] = useState<CloudAnnouncementItem[]>([]);
  const [attendance, setAttendance] = useState<CloudAttendanceDay[]>([]);
  const [resources, setResources] = useState<CloudResourceItem[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<CloudInternLeaveRequest[]>([]);
  const [internActivities, setInternActivities] = useState<CloudInternActivity[]>([]);
  const [internProfiles, setInternProfiles] = useState<Record<string, CloudInternProfile>>({});
  const [panelConfig, setPanelConfig] = useState<InternPanelConfig>(DEFAULT_INTERN_PANEL_CONFIG);

  // Filters
  const [taskSearch, setTaskSearch] = useState("");
  const [taskInternFilter, setTaskInternFilter] = useState("ALL");
  const [taskStatusFilter, setTaskStatusFilter] = useState("ALL");
  const [taskDomainFilter, setTaskDomainFilter] = useState("ALL");
  const [taskPriorityFilter, setTaskPriorityFilter] = useState("ALL");
  const [taskSubmissionFilter, setTaskSubmissionFilter] = useState<
    "ALL" | "SUBMITTED" | "NOT_SUBMITTED" | "GRADED" | "UNGRADED"
  >("ALL");
  const [taskSortBy, setTaskSortBy] = useState<
    "newest" | "submitted_first" | "intern_az" | "intern_za" | "title_az" | "due_asc" | "priority_desc" | "status"
  >("newest");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [showBulkGradeModal, setShowBulkGradeModal] = useState(false);
  const [bulkGradeRating, setBulkGradeRating] = useState(5);
  const [bulkGradeComment, setBulkGradeComment] = useState("");
  const [bulkGradeStatus, setBulkGradeStatus] = useState<"Completed" | "Under Review" | "In Progress">("Completed");
  const [isBulkGrading, setIsBulkGrading] = useState(false);
  const [bulkGradeProgress, setBulkGradeProgress] = useState("");
  const [undoingTask, setUndoingTask] = useState<CloudInternTask | null>(null);
  const [undoRemarks, setUndoRemarks] = useState("");
  const [isUndoingSubmission, setIsUndoingSubmission] = useState(false);

  // Modals
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [reviewingTask, setReviewingTask] = useState<CloudInternTask | null>(null);
  const [editingIntern, setEditingIntern] = useState<ManagedUser | null>(null);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [showAnnouncementModal, setShowAnnouncementModal] = useState(false);
  const [showResourceModal, setShowResourceModal] = useState(false);
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);

  // Task Form State
  const [taskMode, setTaskMode] = useState<"single" | "bulk" | "image">("single");
  const [bulkTaskInput, setBulkTaskInput] = useState("");
  const [imageTasks, setImageTasks] = useState<ScannedTaskImageResult[]>([]);
  const [imageScanLoading, setImageScanLoading] = useState(false);
  const [imageScanProgress, setImageScanProgress] = useState({ done: 0, total: 0 });
  const [imageDistMode, setImageDistMode] = useState<"rotate" | "all">("rotate");
  const [isAssigningTasks, setIsAssigningTasks] = useState(false);
  const [isBulkDeletingTasks, setIsBulkDeletingTasks] = useState(false);
  const [assignProgressText, setAssignProgressText] = useState("");
  const [taskTargets, setTaskTargets] = useState<string[]>([]);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskProject, setTaskProject] = useState("Creare Mind");
  const [taskPriority, setTaskPriority] = useState<"High" | "Medium" | "Low">("Medium");
  const [taskDueDate, setTaskDueDate] = useState(() => {
    const d = new Date(Date.now() + 3 * 86400000);
    return d.toISOString().split("T")[0] || "";
  });
  const [taskDesc, setTaskDesc] = useState("");
  const [taskDeliverables, setTaskDeliverables] = useState("");

  // Assign Task Modal Intern Filters
  const [taskModalSearch, setTaskModalSearch] = useState("");
  const [taskModalDomainFilter, setTaskModalDomainFilter] = useState("ALL");
  const [taskModalStatusFilter, setTaskModalStatusFilter] = useState<"ALL" | "ACTIVE" | "SUSPENDED">("ALL");
  const [taskModalDomainTypeFilter, setTaskModalDomainTypeFilter] = useState<"ALL" | "SINGLE" | "MULTI">("ALL");
  const [taskModalTaskFilter, setTaskModalTaskFilter] = useState<
    "ALL" | "NO_TASKS" | "ACTIVE" | "PENDING_REVIEW" | "ALL_COMPLETED"
  >("ALL");
  const [taskModalAttendanceFilter, setTaskModalAttendanceFilter] = useState<"ALL" | "PRESENT" | "ABSENT">("ALL");
  const [taskModalProfileFilter, setTaskModalProfileFilter] = useState<"ALL" | "COMPLETE" | "INCOMPLETE">("ALL");
  const [taskModalSelectionFilter, setTaskModalSelectionFilter] = useState<"ALL" | "SELECTED" | "UNSELECTED">("ALL");

  // Review Form State
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");

  // Intern Profile Edit State
  const [internRoleTitle, setInternRoleTitle] = useState("");
  const [internCollege, setInternCollege] = useState("");
  const [internDept, setInternDept] = useState("");
  const [internMentor, setInternMentor] = useState("");
  const [internStart, setInternStart] = useState("");
  const [internEnd, setInternEnd] = useState("");

  // Project Form State
  const [projName, setProjName] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [projDeadline, setProjDeadline] = useState("");
  const [projStatus, setProjStatus] = useState<CloudInternProject["status"]>("In Progress");
  const [projProgress, setProjProgress] = useState(25);
  const [projTargets, setProjTargets] = useState<string[]>(["all"]);
  const [projRepoUrl, setProjRepoUrl] = useState("");
  const [projFigmaUrl, setProjFigmaUrl] = useState("");

  // Schedule Form State
  const [schedTitle, setSchedTitle] = useState("");
  const [schedType, setSchedType] = useState<CloudScheduleItem["type"]>("Meeting");
  const [schedDate, setSchedDate] = useState(() => getLocalIsoDate());
  const [schedTime, setSchedTime] = useState("10:30 AM");
  const [schedDuration, setSchedDuration] = useState("30 mins");
  const [schedLocation, setSchedLocation] = useState("Google Meet");
  const [schedTarget, setSchedTarget] = useState("ALL");

  // Announcement Form State
  const [annTitle, setAnnTitle] = useState("");
  const [annCategory, setAnnCategory] = useState<CloudAnnouncementItem["category"]>("Engineering");
  const [annPriority, setAnnPriority] = useState<"Normal" | "Urgent">("Normal");
  const [annContent, setAnnContent] = useState("");

  // Resource Form State
  const [resTitle, setResTitle] = useState("");
  const [resCat, setResCat] = useState<CloudResourceItem["category"]>("Engineering");
  const [resFormat, setResFormat] = useState<CloudResourceItem["format"]>("Doc");
  const [resUrl, setResUrl] = useState("");
  const [resDesc, setResDesc] = useState("");
  const [resSize, setResSize] = useState("Guide");

  // Attendance Override Form State
  const [attEmail, setAttEmail] = useState("");
  const [attDate, setAttDate] = useState(() => getTodayIstIsoDate());
  const [attStatus, setAttStatus] = useState<CloudAttendanceDay["status"]>("present");
  const [attCheckIn, setAttCheckIn] = useState("09:30 AM");
  const [attCheckOut, setAttCheckOut] = useState("06:00 PM");

  const loadSnapshot = useCallback(async (silent = false, force = false) => {
    if (snapshotInFlight.current) return;
    snapshotInFlight.current = true;
    if (!silent) setLoading(true);
    try {
      const snap = await fetchInternWorkspaceSnapshot({ force });
      if (snap.fetchFailed) {
        setSnapshotStatus("error");
        return;
      }
      setHasLoadedSnapshot(true);
      setSnapshotStatus("ready");
      setTasks(snap.tasks);
      setProjects(snap.projects);
      setSchedule(snap.schedule);
      setAnnouncements(snap.announcements);
      setAttendance(snap.attendance);
      setResources(snap.resources);
      setLeaveRequests(snap.leaveRequests);
      setInternActivities(snap.activities);
      setInternProfiles(snap.profiles);
      setPanelConfig(snap.panelConfig);
    } catch {
      setSnapshotStatus("error");
    } finally {
      snapshotInFlight.current = false;
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshot(false);
    let realtimeTimer: number | null = null;
    const channel = supabasePublic
      .channel("admin_intern_sync_channel")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "media" },
        (payload) => {
          const rec = payload.new as { resource_type?: string } | undefined;
          if (rec?.resource_type?.startsWith("intern_")) {
            if (realtimeTimer) window.clearTimeout(realtimeTimer);
            realtimeTimer = window.setTimeout(() => loadSnapshot(true), 1500);
          }
        }
      )
      .subscribe();

    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      loadSnapshot(true);
    }, 300000);
    return () => {
      if (realtimeTimer) window.clearTimeout(realtimeTimer);
      clearInterval(interval);
      supabasePublic.removeChannel(channel);
    };
  }, [loadSnapshot]);

  useEffect(() => {
    const anyModalOpen =
      showTaskModal ||
      Boolean(reviewingTask) ||
      Boolean(editingIntern) ||
      showProjectModal ||
      showScheduleModal ||
      showAnnouncementModal ||
      showResourceModal ||
      showAttendanceModal;
    if (anyModalOpen) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [
    showTaskModal,
    reviewingTask,
    editingIntern,
    showProjectModal,
    showScheduleModal,
    showAnnouncementModal,
    showResourceModal,
    showAttendanceModal,
  ]);

  const todayIso = getTodayIstIsoDate();
  const checkedInTodayCount = attendance.filter(
    (a) => a.date === todayIso && a.status === "present"
  ).length;
  const pendingReviewCount = tasks.filter((t) => t.status === "Under Review").length;
  const activeTaskCount = tasks.filter((t) => t.status !== "Completed").length;

  const getInternName = (email: string) => {
    if (email === "ALL" || email === "all") return "All Interns";
    const found = interns.find((i) => i.email.toLowerCase() === email.toLowerCase());
    return found?.name || email;
  };

  const openAssignTaskFor = (emails: string[]) => {
    setTaskTargets(emails);
    setTaskMode("single");
    setBulkTaskInput("");
    setImageTasks([]);
    setImageScanLoading(false);
    setImageScanProgress({ done: 0, total: 0 });
    setImageDistMode("rotate");
    setTaskTitle("");
    setTaskProject("Creare Mind");
    setTaskPriority("Medium");
    setTaskModalSearch("");
    setTaskModalDomainFilter("ALL");
    setTaskModalStatusFilter("ALL");
    setTaskModalDomainTypeFilter("ALL");
    setTaskModalTaskFilter("ALL");
    setTaskModalAttendanceFilter("ALL");
    setTaskModalProfileFilter("ALL");
    setTaskModalSelectionFilter("ALL");
    setTaskDesc("");
    setTaskDeliverables("");
    setShowTaskModal(true);
  };

  const parsedBulkTasks = useMemo(
    () => parseBulkTaskText(bulkTaskInput),
    [bulkTaskInput]
  );

  const handleBulkTaskFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setBulkTaskInput(text);
      const count = parseBulkTaskText(text).length;
      if (count > 0) {
        toast.success(`Loaded ${count} task(s) from ${file.name}`);
      } else {
        toast.error("No valid tasks found in the uploaded file.");
      }
    } catch {
      toast.error("Failed to read uploaded file.");
    } finally {
      e.target.value = "";
    }
  };

  const handleDownloadSampleBulkCsv = () => {
    const sample = [
      "title,description,project,priority,dueDate",
      '"Build Login UI","Create responsive sign-in screen with validation","Creare Mind","High","2026-12-18"',
      '"API Error Handling","Add retry and toast alerts for failed requests","Core Backend","Medium","2026-12-20"',
    ].join("\n");
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bulk-intern-tasks-sample.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleTaskImageFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setImageScanLoading(true);
    try {
      const incomingFiles = Array.from(fileList);
      const files: File[] = [];
      let zipCount = 0;

      for (const f of incomingFiles) {
        const lowerName = f.name.toLowerCase();
        if (lowerName.endsWith(".zip") || f.type.includes("zip")) {
          zipCount += 1;
          const extracted = await extractTaskImagesFromZip(f);
          files.push(...extracted);
        } else if (f.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp)$/i.test(lowerName)) {
          files.push(f);
        }
      }

      if (files.length === 0) {
        toast.error(
          zipCount > 0
            ? "No valid image files found inside the uploaded ZIP archive."
            : "Please select valid image files (PNG, JPG, WebP) or a .zip archive."
        );
        return;
      }

      setImageScanProgress({ done: 0, total: files.length });
      const scanned = await scanTaskImageBatch(files, imageTasks.length, (done, total) => {
        setImageScanProgress({ done, total });
      });
      setImageTasks((prev) => [...prev, ...scanned]);
      const detectedCount = scanned.filter((item) => Boolean(item.taskCode)).length;
      toast.success(
        `${zipCount > 0 ? `Extracted & scanned ` : `Scanned `}${scanned.length} image(s) — auto-detected ${detectedCount} Task ID(s).`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to extract or scan task images.");
    } finally {
      setImageScanLoading(false);
      e.target.value = "";
    }
  };

  const handleAssignTasks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAssigningTasks) return;

    const hasNonSelectionFilter =
      taskModalSearch.trim() !== "" ||
      taskModalDomainFilter !== "ALL" ||
      taskModalStatusFilter !== "ALL" ||
      taskModalDomainTypeFilter !== "ALL" ||
      taskModalTaskFilter !== "ALL" ||
      taskModalAttendanceFilter !== "ALL" ||
      taskModalProfileFilter !== "ALL";
    const filteredSet = new Set(filteredAssignProfiles.map((p) => p.key));
    const targets = hasNonSelectionFilter
      ? taskTargets.filter((k) => filteredSet.has(k))
      : taskTargets;
    if (targets.length === 0) {
      toast.error(
        hasNonSelectionFilter
          ? "No selected interns match the active filter. Click 'Select Filtered' or adjust your filter."
          : "Please select at least one intern (or appoint an intern first)."
      );
      return;
    }

    const deliverablesList = taskDeliverables
      .split(/\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    const assignedDate = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

    const acceptedEmailSet = new Set(
      [
        ...rosterProfiles.filter((p) => p.hasAcceptedOffer).map((p) => p.emailLower),
        ...offerLetters
          .filter((o) => !o.isDeleted && o.acceptedByIntern && o.candidateEmail)
          .map((o) => o.candidateEmail.trim().toLowerCase()),
      ]
    );
    const getDefaultTaskStatus = (email: string): CloudInternTask["status"] =>
      acceptedEmailSet.has(email.trim().toLowerCase()) ? "In Progress" : "Not Started";

    setIsAssigningTasks(true);
    setAssignProgressText("Preparing tasks...");

    try {
      if (taskMode === "bulk") {
        if (parsedBulkTasks.length === 0) {
          toast.error("Please upload a CSV/TXT file or paste at least one task title.");
          return;
        }

        const created: CloudInternTask[] = [];
        let seq = 0;
        for (const tpl of parsedBulkTasks) {
          for (const target of targets) {
            seq += 1;
            const [rawEmail, rawDomain] = target.includes("::")
              ? target.split("::")
              : [target, undefined];
            const id = `TSK-${Date.now().toString().slice(-5)}-${seq}-${Math.floor(10 + Math.random() * 90)}`;
            created.push({
              id,
              title: tpl.title,
              project: tpl.project || taskProject.trim() || "Creare Mind",
              assignedDate,
              dueDate: tpl.dueDate || taskDueDate || "This Week",
              priority: tpl.priority || taskPriority,
              status: getDefaultTaskStatus(rawEmail),
              description:
                tpl.description ||
                taskDesc.trim() ||
                "Complete the assigned deliverable and submit repository/preview link.",
              deliverables:
                tpl.deliverables && tpl.deliverables.length > 0
                  ? tpl.deliverables
                  : deliverablesList.length > 0
                    ? deliverablesList
                    : ["GitHub Repository Link", "Live Working Prototype Link", "Detailed Implementation Notes", "PowerPoint Presentation (PPT/PPTX/PDF)"],
              attachments: [],
              assignedTo: rawEmail.trim().toLowerCase(),
              domain: rawDomain?.trim() || undefined,
              assignedBy: adminEmail,
            });
          }
        }

        const SAVE_BATCH = 10;
        for (let i = 0; i < created.length; i += SAVE_BATCH) {
          setAssignProgressText(`Saving tasks (${Math.min(i + SAVE_BATCH, created.length)}/${created.length})...`);
          await Promise.all(created.slice(i, i + SAVE_BATCH).map((t) => saveCloudInternTask(t)));
        }
        setTasks((prev) => [...created, ...prev]);
        setShowTaskModal(false);
        recordAdminLog(
          adminEmail,
          "Bulk Assigned Intern Tasks",
          "Interns",
          `Assigned ${parsedBulkTasks.length} tasks (${created.length} total assignments) to ${targets.length} intern(s)`
        );
        toast.success(
          `Assigned ${parsedBulkTasks.length} tasks to ${targets.length} intern(s) (${created.length} total)!`
        );
        return;
      }

      if (taskMode === "image") {
        if (imageTasks.length === 0) {
          toast.error("Please upload at least one task image first.");
          return;
        }

        // Sort targets deterministically by Intern ID so rotation distribution is predictable
        const profileByKey = new Map(rosterProfiles.map((p) => [p.key, p]));
        const orderedTargets = [...targets].sort((a, b) => {
          const idA = profileByKey.get(a)?.account.internId || a;
          const idB = profileByKey.get(b)?.account.internId || b;
          return idA.localeCompare(idB);
        });

        // Only upload the images actually used by the selected distribution
        const usedImages =
          imageDistMode === "rotate"
            ? imageTasks.slice(0, Math.min(imageTasks.length, orderedTargets.length))
            : imageTasks;

        const imageUrlMap = new Map<string, string>();
        const UPLOAD_BATCH = 5;
        for (let i = 0; i < usedImages.length; i += UPLOAD_BATCH) {
          const chunk = usedImages.slice(i, i + UPLOAD_BATCH);
          setAssignProgressText(
            `Uploading images (${Math.min(i + chunk.length, usedImages.length)}/${usedImages.length})...`
          );
          const urls = await Promise.all(
            chunk.map((img) =>
              saveCloudTaskImage({
                imageId: img.imageId,
                fileName: img.fileName,
                dataUrl: img.dataUrl,
                taskCode: img.taskCode || undefined,
              })
            )
          );
          chunk.forEach((img, idx) => {
            if (urls[idx]) imageUrlMap.set(img.imageId, urls[idx]!);
          });
        }

        const created: CloudInternTask[] = [];
        let seq = 0;

        if (imageDistMode === "rotate") {
          orderedTargets.forEach((target, idx) => {
            const img = imageTasks[idx % imageTasks.length];
            seq += 1;
            const [rawEmail, rawDomain] = target.includes("::")
              ? target.split("::")
              : [target, undefined];
            const cleanCode = img.taskCode.trim().toUpperCase();
            const id = `TSK-${Date.now().toString().slice(-5)}-${seq}-${Math.floor(10 + Math.random() * 90)}`;
            created.push({
              id,
              taskCode: cleanCode || undefined,
              taskImageId: img.imageId,
              taskImageName: img.fileName,
              taskImageUrl: imageUrlMap.get(img.imageId),
              title: img.suggestedTitle.trim() || (cleanCode ? `Task ${cleanCode}` : "Assigned Task"),
              project: taskProject.trim() || "Creare Mind",
              assignedDate,
              dueDate: taskDueDate || "This Week",
              priority: taskPriority,
              status: getDefaultTaskStatus(rawEmail),
              description:
                taskDesc.trim() ||
                "Open or download the attached task image to view your complete task instructions and requirements.",
              deliverables:
                deliverablesList.length > 0
                  ? deliverablesList
                  : ["GitHub Repository Link", "Live Working Prototype Link", "Detailed Implementation Notes", "PowerPoint Presentation (PPT/PPTX/PDF)"],
              attachments: [{ name: img.fileName, size: "Task Image", type: "image" }],
              assignedTo: rawEmail.trim().toLowerCase(),
              domain: rawDomain?.trim() || undefined,
              assignedBy: adminEmail,
            });
          });
        } else {
          for (const img of imageTasks) {
            const cleanCode = img.taskCode.trim().toUpperCase();
            for (const target of orderedTargets) {
              seq += 1;
              const [rawEmail, rawDomain] = target.includes("::")
                ? target.split("::")
                : [target, undefined];
              const id = `TSK-${Date.now().toString().slice(-5)}-${seq}-${Math.floor(10 + Math.random() * 90)}`;
              created.push({
                id,
                taskCode: cleanCode || undefined,
                taskImageId: img.imageId,
                taskImageName: img.fileName,
                taskImageUrl: imageUrlMap.get(img.imageId),
                title: img.suggestedTitle.trim() || (cleanCode ? `Task ${cleanCode}` : "Assigned Task"),
                project: taskProject.trim() || "Creare Mind",
                assignedDate,
                dueDate: taskDueDate || "This Week",
                priority: taskPriority,
                status: getDefaultTaskStatus(rawEmail),
                description:
                  taskDesc.trim() ||
                  "Open or download the attached task image to view your complete task instructions and requirements.",
                deliverables:
                  deliverablesList.length > 0
                    ? deliverablesList
                    : ["GitHub Repository Link", "Live Working Prototype Link", "Detailed Implementation Notes", "PowerPoint Presentation (PPT/PPTX/PDF)"],
                attachments: [{ name: img.fileName, size: "Task Image", type: "image" }],
                assignedTo: rawEmail.trim().toLowerCase(),
                domain: rawDomain?.trim() || undefined,
                assignedBy: adminEmail,
              });
            }
          }
        }

        const SAVE_BATCH = 10;
        let savedOk = 0;
        for (let i = 0; i < created.length; i += SAVE_BATCH) {
          setAssignProgressText(
            `Assigning tasks (${Math.min(i + SAVE_BATCH, created.length)}/${created.length})...`
          );
          const batchRes = await Promise.all(
            created.slice(i, i + SAVE_BATCH).map((t) => saveCloudInternTask(t))
          );
          savedOk += batchRes.filter(Boolean).length;
        }
        setTasks((prev) => [...created, ...prev]);
        setShowTaskModal(false);
        recordAdminLog(
          adminEmail,
          "Bulk Assigned Image Tasks",
          "Interns",
          `Assigned ${usedImages.length} task image(s) (${created.length} total assignments) to ${orderedTargets.length} intern(s)`
        );
        if (savedOk < created.length) {
          toast.warning(
            `Assigned ${created.length} task(s), but ${created.length - savedOk} failed cloud sync.`
          );
        } else {
          toast.success(
            `Assigned ${created.length} image task(s) (1 per intern) to ${orderedTargets.length} intern(s)!`
          );
        }
        return;
      }

      if (!taskTitle.trim()) {
        toast.error("Task title is required.");
        return;
      }

      const created: CloudInternTask[] = [];
      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        setAssignProgressText(`Assigning (${i + 1}/${targets.length})...`);
        const [rawEmail, rawDomain] = target.includes("::") ? target.split("::") : [target, undefined];
        const id = `TSK-${Date.now().toString().slice(-5)}-${Math.floor(100 + Math.random() * 900)}`;
        const newTask: CloudInternTask = {
          id,
          title: taskTitle.trim(),
          project: taskProject.trim() || "Creare Mind",
          assignedDate,
          dueDate: taskDueDate || "This Week",
          priority: taskPriority,
          status: getDefaultTaskStatus(rawEmail),
          description: taskDesc.trim() || "Complete the assigned deliverable and submit repository/preview link.",
          deliverables: deliverablesList.length > 0 ? deliverablesList : ["GitHub Repository Link", "Live Working Prototype Link", "Detailed Implementation Notes", "PowerPoint Presentation (PPT/PPTX/PDF)"],
          attachments: [],
          assignedTo: rawEmail.trim().toLowerCase(),
          domain: rawDomain?.trim() || undefined,
          assignedBy: adminEmail,
        };
        created.push(newTask);
        await saveCloudInternTask(newTask);
      }

      setTasks((prev) => [...created, ...prev]);
      setShowTaskModal(false);
      recordAdminLog(
        adminEmail,
        "Assigned Intern Task",
        "Interns",
        `Assigned "${taskTitle.trim()}" to ${targets.length} intern(s)`
      );
      toast.success(`Assigned "${taskTitle.trim()}" to ${targets.length} intern(s)!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to assign tasks. Please try again.");
    } finally {
      setIsAssigningTasks(false);
      setAssignProgressText("");
    }
  };

  const handleReviewSubmit = async (newStatus: "Completed" | "In Progress") => {
    if (!reviewingTask) return;
    const updated: CloudInternTask = {
      ...reviewingTask,
      status: newStatus,
      feedback: {
        mentorName: adminName,
        rating: reviewRating,
        comment: reviewComment.trim() || (newStatus === "Completed" ? "Great work! Approved." : "Please address feedback and resubmit."),
        date: new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }),
      },
    };
    await saveCloudInternTask(updated);
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    setReviewingTask(null);
    setReviewComment("");
    recordAdminLog(adminEmail, "Reviewed Task", "Interns", `Marked ${updated.id} as ${newStatus} (${reviewRating}/5)`);
    toast.success(`Task marked as ${newStatus} with ${reviewRating}★ feedback!`);
  };

  const openUndoSubmissionModal = (task: CloudInternTask) => {
    setUndoingTask(task);
    setUndoRemarks(reviewingTask?.id === task.id ? reviewComment.trim() : "");
  };

  const handleConfirmUndoSubmission = async (sendRejection: boolean) => {
    if (!undoingTask || isUndoingSubmission) return;
    const remarksText = undoRemarks.trim();
    if (sendRejection && !remarksText) {
      toast.error("Please enter remarks explaining why the submission is rejected.");
      return;
    }

    setIsUndoingSubmission(true);
    try {
      const updated: CloudInternTask = {
        ...undoingTask,
        status: "In Progress",
        submission: undefined,
        feedback: undefined,
        resubmissionUnlocked: sendRejection ? undefined : true,
      };
      const ok = await saveCloudInternTask(updated);
      if (!ok) {
        toast.error("The portal could not save the reset. No email was sent.");
        return;
      }
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      if (reviewingTask?.id === updated.id) {
        setReviewingTask(null);
        setReviewComment("");
      }
      setUndoingTask(null);
      setUndoRemarks("");
      if (!sendRejection) {
        recordAdminLog(adminEmail, "Reopened Task Submission", "Interns",
          `Reset submission for ${updated.id} (${updated.assignedTo}) without email.`);
        toast.success(`Submission reopened for ${updated.id}. No email was sent.`);
        return;
      }
      recordAdminLog(
        adminEmail,
        "Undid Task Submission",
        "Interns",
        `Reset submission for ${updated.id} (${updated.assignedTo}) — Remarks: ${remarksText}`
      );
      const mailResult = await sendTaskRejectionEmailToIntern({
        internEmail: updated.assignedTo,
        internName: getInternName(updated.assignedTo),
        taskId: updated.id,
        taskCode: updated.taskCode,
        taskTitle: updated.title,
        reason: remarksText,
      }).catch(() => ({ sent: false, reason: "Email request failed" }));

      if (ok && mailResult.sent) {
        toast.success(
          `Submission undone for ${updated.id} & rejection email with remarks sent to ${updated.assignedTo}.`
        );
      } else if (ok) {
        toast.success(
          `Submission undone for ${updated.id}. (${mailResult.reason || "Email skipped"})`
        );
      } else {
        toast.warning(`Submission undone locally for ${updated.id} (cloud sync pending).`);
      }
    } finally {
      setIsUndoingSubmission(false);
    }
  };

  const handleBulkGradeSubmit = async () => {
    const selectedSet = new Set(selectedTaskIds);
    const targets = tasks.filter((t) => selectedSet.has(t.id));
    if (targets.length === 0 || isBulkGrading) return;

    setIsBulkGrading(true);
    const dateLabel = new Date().toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const commentText =
      bulkGradeComment.trim() ||
      (bulkGradeStatus === "Completed"
        ? "Great work! Approved."
        : "Please address feedback and resubmit.");

    try {
      const updatedMap = new Map<string, CloudInternTask>();
      const BATCH_SIZE = 15;
      let syncedCount = 0;

      for (let i = 0; i < targets.length; i += BATCH_SIZE) {
        const batch = targets.slice(i, i + BATCH_SIZE);
        setBulkGradeProgress(
          `Updating ${Math.min(i + batch.length, targets.length)}/${targets.length}...`
        );
        const results = await Promise.all(
          batch.map(async (task) => {
            const updated: CloudInternTask = {
              ...task,
              status: bulkGradeStatus,
              feedback: {
                mentorName: adminName,
                rating: bulkGradeRating,
                comment: commentText,
                date: dateLabel,
              },
            };
            const ok = await saveCloudInternTask(updated);
            return { updated, ok };
          })
        );
        for (const { updated, ok } of results) {
          updatedMap.set(updated.id, updated);
          if (ok) syncedCount++;
        }
      }

      setTasks((prev) => prev.map((t) => updatedMap.get(t.id) || t));
      setSelectedTaskIds([]);
      setShowBulkGradeModal(false);
      setBulkGradeComment("");
      recordAdminLog(
        adminEmail,
        "Bulk Graded Tasks",
        "Interns",
        `Marked ${targets.length} task(s) as ${bulkGradeStatus} (${bulkGradeRating}/5)`
      );
      if (syncedCount === targets.length) {
        toast.success(
          `Updated ${targets.length} task(s) to ${bulkGradeStatus} with ${bulkGradeRating}★ grade!`
        );
      } else {
        toast.warning(
          `Updated ${targets.length} task(s) locally (${syncedCount}/${targets.length} synced to cloud).`
        );
      }
    } finally {
      setIsBulkGrading(false);
      setBulkGradeProgress("");
    }
  };

  const handleDeleteTask = async (task: CloudInternTask) => {
    const remainingTasks = tasks.filter((t) => t.id !== task.id);
    setTasks(remainingTasks);
    const ok = await deleteCloudInternTask(task.id, task.assignedTo);
    if (
      task.taskImageId &&
      !remainingTasks.some((t) => !t.isDeleted && t.taskImageId === task.taskImageId)
    ) {
      void deleteCloudTaskImage(task.taskImageId);
    }
    if (ok) {
      toast.success(`Task ${task.id} removed`);
    } else {
      toast.warning(`Task ${task.id} removed locally (cloud sync pending)`);
    }
  };

  const handleBulkDeleteVisibleTasks = async () => {
    if (isBulkDeletingTasks || filteredTasks.length === 0) return;
    const toDelete = [...filteredTasks];
    if (
      typeof window !== "undefined" &&
      !window.confirm(`Delete all ${toDelete.length} visible task(s)? This cannot be undone.`)
    ) {
      return;
    }
    setIsBulkDeletingTasks(true);
    try {
      const deleteIds = new Set(toDelete.map((t) => t.id));
      const remainingTasks = tasks.filter((t) => !deleteIds.has(t.id));
      setTasks(remainingTasks);

      const BATCH = 15;
      for (let i = 0; i < toDelete.length; i += BATCH) {
        await Promise.all(
          toDelete.slice(i, i + BATCH).map((t) => deleteCloudInternTask(t.id, t.assignedTo))
        );
      }

      const candidateImageIds = Array.from(
        new Set(toDelete.map((t) => t.taskImageId).filter((id): id is string => Boolean(id)))
      );
      const orphanImageIds = candidateImageIds.filter(
        (imgId) => !remainingTasks.some((t) => !t.isDeleted && t.taskImageId === imgId)
      );
      for (let i = 0; i < orphanImageIds.length; i += BATCH) {
        await Promise.all(orphanImageIds.slice(i, i + BATCH).map((id) => deleteCloudTaskImage(id)));
      }

      recordAdminLog(
        adminEmail,
        "Bulk Deleted Intern Tasks",
        "Interns",
        `Deleted ${toDelete.length} visible intern task(s)`
      );
      toast.success(`Deleted ${toDelete.length} task(s)!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete tasks");
    } finally {
      setIsBulkDeletingTasks(false);
    }
  };

  const openEditIntern = (intern: ManagedUser) => {
    setEditingIntern(intern);
    setInternRoleTitle(intern.internDetails?.roleTitle || "Engineering Intern");
    setInternCollege(intern.internDetails?.college || "");
    setInternDept(intern.internDetails?.department || "Creare Mind Engineering");
    setInternMentor(intern.internDetails?.mentorName || adminName);
    setInternStart(intern.internDetails?.startDate || "");
    setInternEnd(intern.internDetails?.endDate || "");
  };

  const handleSaveInternProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingIntern) return;
    const updatedUser: ManagedUser = {
      ...editingIntern,
      internDetails: {
        roleTitle: internRoleTitle.trim() || "Engineering Intern",
        college: internCollege.trim() || "—",
        department: internDept.trim() || "Creare Mind Engineering",
        mentorName: internMentor.trim() || adminName,
        startDate: internStart.trim() || "—",
        endDate: internEnd.trim() || "—",
      },
    };
    await saveUserToCloud(updatedUser);
    onUpdateUser(updatedUser);
    setEditingIntern(null);
    recordAdminLog(adminEmail, "Updated Intern Profile", "Interns", `Updated profile details for ${updatedUser.email}`);
    toast.success(`Updated intern profile for ${updatedUser.name}`);
  };

  const handleToggleSuspendIntern = async (email: string) => {
    const clean = email.trim().toLowerCase();
    const isSuspended = panelConfig.suspendedEmails.includes(clean);
    const nextConfig: InternPanelConfig = {
      ...panelConfig,
      suspendedEmails: isSuspended
        ? panelConfig.suspendedEmails.filter((e) => e !== clean)
        : [...panelConfig.suspendedEmails, clean],
      updatedAt: Date.now(),
    };
    setPanelConfig(nextConfig);
    await saveInternPanelConfig(nextConfig);
    toast.success(isSuspended ? `Restored workspace access for ${clean}` : `Paused workspace access for ${clean}`);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    const id = `PRJ-${Date.now().toString().slice(-5)}`;
    const resourcesList: CloudInternProject["resources"] = [];
    if (projRepoUrl.trim()) resourcesList.push({ name: "GitHub Repository", url: projRepoUrl.trim(), type: "GitHub" });
    if (projFigmaUrl.trim()) resourcesList.push({ name: "Figma Design", url: projFigmaUrl.trim(), type: "Figma" });

    const newProj: CloudInternProject = {
      id,
      name: projName.trim(),
      description: projDesc.trim() || "Active engineering project.",
      mentor: adminName,
      progress: projProgress,
      deadline: projDeadline.trim() || "End of Sprint",
      status: projStatus,
      teamMembers: interns
        .filter((i) => projTargets.includes("all") || projTargets.includes(i.email.toLowerCase()))
        .map((i) => ({ name: i.name, role: i.internDetails?.roleTitle || "Intern" })),
      milestones: [
        { title: "Architecture & Setup", completed: true, dueDate: "Week 1" },
        { title: "Core Implementation", completed: projProgress >= 50, dueDate: "Week 2" },
        { title: "QA & Production Release", completed: projProgress >= 100, dueDate: projDeadline || "Final" },
      ],
      resources: resourcesList,
      assignedEmails: projTargets.length > 0 ? projTargets : ["all"],
    };

    await saveCloudInternProject(newProj);
    setProjects((prev) => [newProj, ...prev]);
    setShowProjectModal(false);
    setProjName("");
    setProjDesc("");
    toast.success(`Project "${newProj.name}" synced to Intern Workspace`);
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedTitle.trim()) return;
    const item: CloudScheduleItem = {
      id: `SCH-${Date.now().toString().slice(-5)}`,
      title: schedTitle.trim(),
      type: schedType,
      date: schedDate || getLocalIsoDate(),
      time: schedTime.trim() || "10:30 AM",
      duration: schedType === "Deadline" ? "Deadline" : schedDuration.trim() || "30 mins",
      location: schedType === "Deadline" ? "Intern Portal" : schedLocation.trim() || "Google Meet",
      mentor: adminName,
      assignedTo: schedTarget,
    };
    await saveCloudScheduleItem(item);
    setSchedule((prev) => [item, ...prev]);
    setShowScheduleModal(false);
    setSchedTitle("");
    toast.success("Schedule event pushed to Intern Calendar");
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annContent.trim()) return;
    const item: CloudAnnouncementItem = {
      id: `ANN-${Date.now().toString().slice(-5)}`,
      title: annTitle.trim(),
      category: annCategory,
      priority: annPriority,
      content: annContent.trim(),
      timestamp: new Date().toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }),
      author: adminName,
      authorRole: "Admin & Lead Mentor",
      unread: true,
    };
    await saveCloudAnnouncement(item);
    setAnnouncements((prev) => [item, ...prev]);
    setShowAnnouncementModal(false);
    setAnnTitle("");
    setAnnContent("");
    toast.success("Announcement broadcast to all Interns!");
  };

  const handleCreateResource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resTitle.trim()) return;
    const item: CloudResourceItem = {
      id: `RES-${Date.now().toString().slice(-5)}`,
      title: resTitle.trim(),
      category: resCat,
      format: resFormat,
      sizeOrDuration: resSize.trim() || "Guide",
      description: resDesc.trim() || "Reference material.",
      url: resUrl.trim() || "#",
    };
    await saveCloudResource(item);
    setResources((prev) => [item, ...prev]);
    setShowResourceModal(false);
    setResTitle("");
    setResUrl("");
    setResDesc("");
    toast.success("Resource added to Intern Library");
  };

  const handleSaveAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!attEmail) {
      toast.error("Select an intern");
      return;
    }
    const day = normalizeSundayAttendance<CloudAttendanceDay>({
      email: attEmail.toLowerCase(),
      date: attDate,
      status: attStatus,
      ...(attStatus === "present" && !isSundayHoliday(attDate) ? { checkIn: attCheckIn, checkOut: attCheckOut } : {}),
      totalHours: attStatus === "present" ? "Admin Logged" : attStatus.toUpperCase(),
    });
    if (!(await saveCloudAttendance(day))) {
      toast.error("Could not save attendance.");
      return;
    }
    setAttendance((prev) => [day, ...prev.filter((a) => !(a.email === day.email && a.date === day.date))]);
    setShowAttendanceModal(false);
    toast.success(`Attendance updated for ${getInternName(attEmail)}`);
  };

  const handleSavePanelConfig = async (next: InternPanelConfig) => {
    setPanelConfig(next);
    await saveInternPanelConfig(next);
    toast.success("Intern Workspace panel configuration saved!");
  };

  const taskDomainOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of tasks) {
      if (t.domain?.trim()) set.add(t.domain.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const priorityRank: Record<string, number> = { High: 3, Medium: 2, Low: 1 };
    const statusRank: Record<string, number> = {
      "Under Review": 4,
      "In Progress": 3,
      "Not Started": 2,
      Completed: 1,
    };
    const q = taskSearch.trim().toLowerCase();

    const list = tasks.filter((t) => {
      if (taskInternFilter !== "ALL" && t.assignedTo.toLowerCase() !== taskInternFilter) return false;
      if (taskStatusFilter !== "ALL" && t.status !== taskStatusFilter) return false;
      if (taskDomainFilter !== "ALL" && (t.domain || "").trim() !== taskDomainFilter) return false;
      if (taskPriorityFilter !== "ALL" && t.priority !== taskPriorityFilter) return false;
      if (taskSubmissionFilter === "SUBMITTED" && !t.submission) return false;
      if (taskSubmissionFilter === "NOT_SUBMITTED" && Boolean(t.submission)) return false;
      if (taskSubmissionFilter === "GRADED" && !t.feedback) return false;
      if (taskSubmissionFilter === "UNGRADED" && Boolean(t.feedback)) return false;
      if (q) {
        const internName = getInternName(t.assignedTo).toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.project.toLowerCase().includes(q) ||
          t.assignedTo.toLowerCase().includes(q) ||
          internName.includes(q) ||
          (t.taskCode || "").toLowerCase().includes(q) ||
          (t.domain || "").toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...list].sort((a, b) => {
      switch (taskSortBy) {
        case "submitted_first": {
          const sa = a.submission ? 1 : 0;
          const sb = b.submission ? 1 : 0;
          if (sb !== sa) return sb - sa;
          return (b.updatedAt || 0) - (a.updatedAt || 0);
        }
        case "intern_az":
          return getInternName(a.assignedTo).localeCompare(getInternName(b.assignedTo));
        case "intern_za":
          return getInternName(b.assignedTo).localeCompare(getInternName(a.assignedTo));
        case "title_az":
          return a.title.localeCompare(b.title);
        case "due_asc":
          return (a.dueDate || "").localeCompare(b.dueDate || "");
        case "priority_desc":
          return (priorityRank[b.priority] || 0) - (priorityRank[a.priority] || 0);
        case "status":
          return (statusRank[b.status] || 0) - (statusRank[a.status] || 0);
        case "newest":
        default:
          return (b.updatedAt || 0) - (a.updatedAt || 0);
      }
    });
  }, [
    tasks,
    taskInternFilter,
    taskStatusFilter,
    taskDomainFilter,
    taskPriorityFilter,
    taskSubmissionFilter,
    taskSearch,
    taskSortBy,
    interns,
  ]);

  const domainCountByEmail = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of rosterProfiles) {
      counts.set(p.emailLower, (counts.get(p.emailLower) || 0) + 1);
    }
    return counts;
  }, [rosterProfiles]);

  const assignModalDomainOptions = useMemo(() => {
    return Array.from(new Set(rosterProfiles.map((p) => p.account.domain).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b)
    );
  }, [rosterProfiles]);

  const hasActiveAssignModalFilters =
    taskModalSearch.trim() !== "" ||
    taskModalDomainFilter !== "ALL" ||
    taskModalStatusFilter !== "ALL" ||
    taskModalDomainTypeFilter !== "ALL" ||
    taskModalTaskFilter !== "ALL" ||
    taskModalAttendanceFilter !== "ALL" ||
    taskModalProfileFilter !== "ALL" ||
    taskModalSelectionFilter !== "ALL";

  const resetAssignModalFilters = () => {
    setTaskModalSearch("");
    setTaskModalDomainFilter("ALL");
    setTaskModalStatusFilter("ALL");
    setTaskModalDomainTypeFilter("ALL");
    setTaskModalTaskFilter("ALL");
    setTaskModalAttendanceFilter("ALL");
    setTaskModalProfileFilter("ALL");
    setTaskModalSelectionFilter("ALL");
  };

  const filteredAssignProfiles = useMemo(() => {
    const q = taskModalSearch.trim().toLowerCase();
    return rosterProfiles.filter((p) => {
      const domLower = p.account.domain.trim().toLowerCase();
      const prof = internProfiles[p.emailLower];

      if (q) {
        const hay = [
          p.displayName,
          p.emailLower,
          p.account.domain,
          p.account.internId,
          p.intern.internDetails?.college || "",
          prof?.college || "",
          Array.isArray(prof?.skills) ? prof.skills.join(" ") : "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (taskModalDomainFilter !== "ALL" && p.account.domain !== taskModalDomainFilter) {
        return false;
      }

      const isSuspended = panelConfig.suspendedEmails.includes(p.emailLower);
      if (taskModalStatusFilter === "ACTIVE" && isSuspended) return false;
      if (taskModalStatusFilter === "SUSPENDED" && !isSuspended) return false;

      const domCount = domainCountByEmail.get(p.emailLower) || 1;
      if (taskModalDomainTypeFilter === "SINGLE" && domCount > 1) return false;
      if (taskModalDomainTypeFilter === "MULTI" && domCount < 2) return false;

      if (taskModalTaskFilter !== "ALL") {
        const pTasks = tasks.filter(
          (t) =>
            t.assignedTo === p.emailLower &&
            (!t.domain || t.domain.trim().toLowerCase() === domLower)
        );
        if (taskModalTaskFilter === "NO_TASKS" && pTasks.length > 0) return false;
        if (
          taskModalTaskFilter === "ACTIVE" &&
          !pTasks.some((t) => t.status !== "Completed")
        ) {
          return false;
        }
        if (
          taskModalTaskFilter === "PENDING_REVIEW" &&
          !pTasks.some((t) => t.status === "Under Review")
        ) {
          return false;
        }
        if (
          taskModalTaskFilter === "ALL_COMPLETED" &&
          (pTasks.length === 0 || pTasks.some((t) => t.status !== "Completed"))
        ) {
          return false;
        }
      }

      if (taskModalAttendanceFilter !== "ALL") {
        const todayAtt = attendance.find(
          (a) => a.email === p.emailLower && a.date === todayIso
        );
        const isPresent = todayAtt?.status === "present";
        if (taskModalAttendanceFilter === "PRESENT" && !isPresent) return false;
        if (taskModalAttendanceFilter === "ABSENT" && isPresent) return false;
      }

      if (taskModalProfileFilter !== "ALL") {
        const hasDp = Boolean(prof?.avatarDataUrl);
        const hasBioOrSkills = Boolean(prof?.bio?.trim() || (prof?.skills && prof.skills.length > 0));
        const isComplete = hasDp && hasBioOrSkills;
        if (taskModalProfileFilter === "COMPLETE" && !isComplete) return false;
        if (taskModalProfileFilter === "INCOMPLETE" && isComplete) return false;
      }

      const isSelected = taskTargets.includes(p.key);
      if (taskModalSelectionFilter === "SELECTED" && !isSelected) return false;
      if (taskModalSelectionFilter === "UNSELECTED" && isSelected) return false;

      return true;
    });
  }, [
    rosterProfiles,
    internProfiles,
    taskModalSearch,
    taskModalDomainFilter,
    taskModalStatusFilter,
    taskModalDomainTypeFilter,
    taskModalTaskFilter,
    taskModalAttendanceFilter,
    taskModalProfileFilter,
    taskModalSelectionFilter,
    panelConfig.suspendedEmails,
    domainCountByEmail,
    tasks,
    attendance,
    todayIso,
    taskTargets,
  ]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-700 mb-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            INTERN OPERATIONS &amp; TASK ENGINE
          </div>
          <div className="mt-1">
            <FernlyRiseTitle text="Interns, Tasks & Workspace Control" />
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            Assign tasks, review deliverables, manage projects, schedules, attendance, and control the live /intern portal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadSnapshot(false, true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={() => openAssignTaskFor(rosterProfiles.map((p) => p.key))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Assign Task
          </button>
        </div>
      </div>

      {snapshotStatus === "error" && (
        <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {hasLoadedSnapshot
            ? "Couldn’t refresh the workspace. Showing the last loaded data. Use Sync to retry."
            : "Couldn’t load the workspace. Use Sync to retry."}
        </p>
      )}

      {/* KPI Strip */}
      {/* Dynamic KPI Summary Boxes per Active Section */}
      {(() => {
        const todayIst = getTodayIstIsoDate();
        const kpis: Array<{
          label: string;
          value: string | number;
          tone?: "neutral" | "amber" | "emerald";
        }> =
          subTab === "tasks"
            ? [
                { label: "Total Tasks", value: tasks.length, tone: "neutral" },
                {
                  label: "In Progress",
                  value: tasks.filter((t) => t.status === "In Progress").length,
                  tone: "neutral",
                },
                {
                  label: "Under Review",
                  value: tasks.filter((t) => t.status === "Under Review").length,
                  tone: "amber",
                },
                {
                  label: "Completed",
                  value: tasks.filter((t) => t.status === "Completed").length,
                  tone: "emerald",
                },
              ]
            : subTab === "roster"
            ? [
                { label: "Appointed Interns", value: rosterProfiles.length, tone: "neutral" },
                {
                  label: "Offer Accepted",
                  value: rosterProfiles.filter((p) => p.hasAcceptedOffer).length,
                  tone: "neutral",
                },
                {
                  label: "Suspended",
                  value: rosterProfiles.filter((p) =>
                    panelConfig.suspendedEmails.includes(p.emailLower)
                  ).length,
                  tone: "amber",
                },
                { label: "Checked-In Today", value: checkedInTodayCount, tone: "emerald" },
              ]
            : subTab === "projects"
            ? [
                { label: "Total Projects", value: projects.length, tone: "neutral" },
                {
                  label: "Active Projects",
                  value: projects.filter(
                    (p) => p.status === "Active" || p.status === "In Progress"
                  ).length,
                  tone: "neutral",
                },
                {
                  label: "Pending / Other",
                  value: projects.filter(
                    (p) =>
                      p.status !== "Completed" &&
                      p.status !== "Active" &&
                      p.status !== "In Progress"
                  ).length,
                  tone: "amber",
                },
                {
                  label: "Completed",
                  value: projects.filter((p) => p.status === "Completed").length,
                  tone: "emerald",
                },
              ]
            : subTab === "schedule"
            ? [
                { label: "Total Events", value: schedule.length, tone: "neutral" },
                {
                  label: "Meetings & Reviews",
                  value: schedule.filter((s) => s.type !== "Deadline").length,
                  tone: "neutral",
                },
                {
                  label: "Deadlines",
                  value: schedule.filter((s) => s.type === "Deadline").length,
                  tone: "amber",
                },
                {
                  label: "Today (IST)",
                  value: schedule.filter((s) => s.date === todayIst).length,
                  tone: "emerald",
                },
              ]
            : subTab === "announcements"
            ? [
                { label: "Announcements", value: announcements.length, tone: "neutral" },
                {
                  label: "Normal Priority",
                  value: announcements.filter((a) => a.priority !== "Urgent").length,
                  tone: "neutral",
                },
                {
                  label: "Urgent Alerts",
                  value: announcements.filter((a) => a.priority === "Urgent").length,
                  tone: "amber",
                },
                {
                  label: "Unread",
                  value: announcements.filter((a) => a.unread).length,
                  tone: "emerald",
                },
              ]
            : subTab === "attendance"
            ? [
                { label: "Total Logs", value: attendance.length, tone: "neutral" },
                { label: "Present Logs", value: attendance.filter((a) => a.status === "present").length, tone: "neutral" },
                {
                  label: "Absent Logs",
                  value: attendance.filter((a) => a.status === "absent").length,
                  tone: "amber",
                },
                { label: "Checked-In Today", value: checkedInTodayCount, tone: "emerald" },
              ]
            : [
                { label: "Resources", value: resources.length, tone: "neutral" },
                {
                  label: "Self Check-In",
                  value: panelConfig.allowSelfCheckIn ? "Enabled" : "Disabled",
                  tone: "neutral",
                },
                {
                  label: "Task Submissions",
                  value: (panelConfig.lockTaskSubmissions ?? true) ? "Locked" : "Unlocked",
                  tone: "amber",
                },
                {
                  label: "Suspended Interns",
                  value: panelConfig.suspendedEmails.length,
                  tone: "emerald",
                },
              ];

        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {kpis.map((kpi) => {
              const cardCls =
                kpi.tone === "amber"
                  ? "border-amber-200/80 bg-amber-50/40"
                  : kpi.tone === "emerald"
                  ? "border-emerald-200/80 bg-emerald-50/40"
                  : "border-neutral-200/80 bg-white";
              const labelCls =
                kpi.tone === "amber"
                  ? "text-amber-700"
                  : kpi.tone === "emerald"
                  ? "text-emerald-700"
                  : "text-neutral-400";
              const valCls =
                kpi.tone === "amber"
                  ? "text-amber-700"
                  : kpi.tone === "emerald"
                  ? "text-emerald-700"
                  : "text-neutral-900";
              return (
                <div key={kpi.label} className={`rounded-xl border p-4 ${cardCls}`}>
                  <p className={`text-[11px] font-mono uppercase tracking-wider ${labelCls}`}>
                    {kpi.label}
                  </p>
                  <p className={`text-2xl font-bold mt-1 ${valCls}`}>{hasLoadedSnapshot || subTab !== "tasks" ? kpi.value : "—"}</p>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-neutral-200 pb-3">
        {[
          { id: "tasks" as const, label: "Tasks & Reviews", icon: ListTodo, count: tasks.length },
          { id: "roster" as const, label: "Intern Roster", icon: Users, count: rosterProfiles.length },
          { id: "projects" as const, label: "Projects", icon: FolderKanban, count: projects.length },
          { id: "schedule" as const, label: "Schedule", icon: Calendar, count: schedule.length },
          { id: "announcements" as const, label: "Announcements", icon: Megaphone, count: announcements.length },
          { id: "attendance" as const, label: "Attendance", icon: Clock, count: attendance.length },
          { id: "panel" as const, label: "Resources & Panel", icon: Sliders },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                active
                  ? "bg-neutral-900 text-white shadow-xs"
                  : "bg-white border border-neutral-200 text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
              {typeof t.count === "number" && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
                    active ? "bg-white/20 text-white" : "bg-neutral-100 text-neutral-600"
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* SUBTAB 1: TASKS & REVIEWS */}
      {subTab === "tasks" && (
        <div className="space-y-4">
          {/* Search, Filters & Sorting */}
          <div className="space-y-2.5 rounded-xl border border-neutral-200 bg-neutral-50/70 p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
                <input
                  type="text"
                  value={taskSearch}
                  onChange={(e) => setTaskSearch(e.target.value)}
                  placeholder="Search by title, task code, intern name, email, or domain..."
                  className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8.5 pr-3 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
                />
              </div>

              <select
                aria-label="Filter by Domain"
                value={taskDomainFilter}
                onChange={(e) => setTaskDomainFilter(e.target.value)}
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-700"
              >
                <option value="ALL">Domain: All</option>
                {taskDomainOptions.map((dom) => (
                  <option key={dom} value={dom}>
                    {dom}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by Status"
                value={taskStatusFilter}
                onChange={(e) => setTaskStatusFilter(e.target.value)}
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-700"
              >
                <option value="ALL">Status: All</option>
                <option value="Not Started">Not Started</option>
                <option value="In Progress">In Progress</option>
                <option value="Under Review">Under Review</option>
                <option value="Completed">Completed</option>
              </select>

              <select
                aria-label="Filter by Priority"
                value={taskPriorityFilter}
                onChange={(e) => setTaskPriorityFilter(e.target.value)}
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-700"
              >
                <option value="ALL">Priority: All</option>
                <option value="High">High Priority</option>
                <option value="Medium">Medium Priority</option>
                <option value="Low">Low Priority</option>
              </select>

              <select
                aria-label="Filter by Submission"
                value={taskSubmissionFilter}
                onChange={(e) =>
                  setTaskSubmissionFilter(
                    e.target.value as "ALL" | "SUBMITTED" | "NOT_SUBMITTED" | "GRADED" | "UNGRADED"
                  )
                }
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-700"
              >
                <option value="ALL">Submission: All</option>
                <option value="SUBMITTED">Submitted Only</option>
                <option value="NOT_SUBMITTED">Not Submitted</option>
                <option value="GRADED">Graded Only</option>
                <option value="UNGRADED">Ungraded Only</option>
              </select>

              <select
                aria-label="Filter by Intern"
                value={taskInternFilter}
                onChange={(e) => setTaskInternFilter(e.target.value)}
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs text-neutral-700 max-w-[180px]"
              >
                <option value="ALL">Intern: All</option>
                {interns.map((i) => (
                  <option key={i.email} value={i.email.toLowerCase()}>
                    {i.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort Tasks"
                value={taskSortBy}
                onChange={(e) => setTaskSortBy(e.target.value as typeof taskSortBy)}
                className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs font-medium text-neutral-800"
              >
                <option value="newest">Sort: Latest Updated</option>
                <option value="submitted_first">Sort: Submitted First</option>
                <option value="intern_az">Sort: Intern Name (A–Z)</option>
                <option value="intern_za">Sort: Intern Name (Z–A)</option>
                <option value="title_az">Sort: Task Title (A–Z)</option>
                <option value="due_asc">Sort: Due Date (Earliest)</option>
                <option value="priority_desc">Sort: Priority (High → Low)</option>
                <option value="status">Sort: Status</option>
              </select>

              {(taskSearch ||
                taskDomainFilter !== "ALL" ||
                taskStatusFilter !== "ALL" ||
                taskPriorityFilter !== "ALL" ||
                taskSubmissionFilter !== "ALL" ||
                taskInternFilter !== "ALL" ||
                taskSortBy !== "newest") && (
                <button
                  type="button"
                  onClick={() => {
                    setTaskSearch("");
                    setTaskDomainFilter("ALL");
                    setTaskStatusFilter("ALL");
                    setTaskPriorityFilter("ALL");
                    setTaskSubmissionFilter("ALL");
                    setTaskInternFilter("ALL");
                    setTaskSortBy("newest");
                  }}
                  className="rounded-lg border border-neutral-200 bg-white px-2.5 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            {/* Bulk Selection & Actions Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200/80 pt-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-neutral-700">
                  {hasLoadedSnapshot ? `Showing ${filteredTasks.length} of ${tasks.length}` : "Task count unavailable"}
                </span>
                {selectedTaskIds.length > 0 && (
                  <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                    {selectedTaskIds.length} selected
                  </span>
                )}
                {filteredTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const visibleIds = filteredTasks.map((t) => t.id);
                      setSelectedTaskIds((prev) =>
                        Array.from(new Set([...prev, ...visibleIds]))
                      );
                    }}
                    className="rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-800 hover:bg-neutral-100 cursor-pointer"
                  >
                    Select Filtered ({filteredTasks.length})
                  </button>
                )}
                {selectedTaskIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedTaskIds([])}
                    className="rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                  >
                    Clear Selection
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedTaskIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBulkGradeRating(5);
                      setBulkGradeStatus("Completed");
                      setBulkGradeComment("");
                      setShowBulkGradeModal(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 shadow-xs cursor-pointer"
                  >
                    <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                    Bulk Grade &amp; Complete ({selectedTaskIds.length})
                  </button>
                )}
                {filteredTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={handleBulkDeleteVisibleTasks}
                    disabled={isBulkDeletingTasks}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                  >
                    {isBulkDeletingTasks ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    {isBulkDeletingTasks
                      ? "Deleting..."
                      : `Delete Visible (${filteredTasks.length})`}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Task List */}
          {!hasLoadedSnapshot ? (
            <p role="status" className="py-8 text-center text-sm text-neutral-500">
              {loading ? "Loading tasks…" : "Task data wasn’t loaded."}
            </p>
          ) : filteredTasks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center">
              <ListTodo className="h-8 w-8 text-neutral-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-neutral-800">No intern tasks found</p>
              <p className="text-xs text-neutral-500 mt-1">
                Click "Assign Task" or pick a template above to assign work to your interns.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredTasks.map((task) => {
                const isSelected = selectedTaskIds.includes(task.id);
                return (
                <div
                  key={task.id}
                  className={`rounded-xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                    isSelected
                      ? "border-emerald-500 bg-emerald-50/70"
                      : task.status === "Completed"
                      ? "border-emerald-300 bg-emerald-50/45"
                      : "border-neutral-200 bg-white hover:border-neutral-300"
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <input
                      type="checkbox"
                      aria-label={`Select task ${task.title}`}
                      checked={isSelected}
                      onChange={(e) => {
                        setSelectedTaskIds((prev) =>
                          e.target.checked
                            ? Array.from(new Set([...prev, task.id]))
                            : prev.filter((id) => id !== task.id)
                        );
                      }}
                      className="mt-1 h-4 w-4 rounded border-neutral-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                    />
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-semibold text-neutral-400">{task.id}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          task.priority === "High"
                            ? "bg-red-50 text-red-700 border border-red-200"
                            : task.priority === "Medium"
                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                            : "bg-neutral-100 text-neutral-600"
                        }`}
                      >
                        {task.priority}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          task.status === "Completed"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : task.status === "Under Review"
                            ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                            : task.status === "In Progress"
                            ? "bg-sky-50 text-sky-700 border border-sky-200"
                            : "bg-neutral-100 text-neutral-600"
                        } whitespace-nowrap shrink-0`}
                      >
                        {task.status}
                      </span>
                      <span className="text-[11px] font-medium text-neutral-500">
                        → {getInternName(task.assignedTo)}
                      </span>
                      {task.taskCode && (
                        <span className="rounded-md bg-neutral-900 px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                          {task.taskCode}
                        </span>
                      )}
                      {(task.taskImageId || task.taskImageUrl) && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-violet-50 border border-violet-200 px-2 py-0.5 text-[10px] font-semibold text-violet-700">
                          <ImageIcon className="h-2.5 w-2.5" />
                          Image
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-semibold text-neutral-900 truncate">{task.title}</h4>
                    <p className="text-xs text-neutral-500 line-clamp-1">
                      {task.project} · Due: {task.dueDate}
                    </p>
                    {task.submission && (
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg bg-indigo-50/70 border border-indigo-200/80 px-2.5 py-1 text-[11px] text-indigo-800">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        {task.submission.notes && (
                          <span className="truncate max-w-xs">{task.submission.notes}</span>
                        )}
                        {task.submission.link && (
                          <a
                            href={sanitizeExternalUrl(task.submission.link) || task.submission.link}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 font-semibold underline"
                          >
                            GitHub <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                        {task.submission.prototypeLink && (
                          <a
                            href={sanitizeExternalUrl(task.submission.prototypeLink) || task.submission.prototypeLink}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-0.5 font-semibold text-emerald-700 underline"
                          >
                            Prototype <ExternalLink className="h-2.5 w-2.5" />
                          </a>
                        )}
                        {task.submission.files?.map((f, idx) => (
                          <a
                            key={idx}
                            href={sanitizeExternalUrl(f.url) || f.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            download={f.name}
                            className="inline-flex items-center gap-1 rounded bg-white border border-indigo-200 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-900 hover:bg-indigo-100"
                          >
                            <FileText className="h-2.5 w-2.5" />
                            <span>{f.name}</span>
                            <span className="uppercase font-mono text-[9px] text-indigo-600">
                              ({f.type})
                            </span>
                            <Download className="h-2.5 w-2.5" />
                          </a>
                        ))}
                      </div>
                    )}
                    {task.feedback && (
                      <p className="text-[11px] text-emerald-700 font-medium">
                        ★ {task.feedback.rating}/5 — "{task.feedback.comment}"
                      </p>
                    )}
                  </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {task.submission && (
                      <button
                        type="button"
                        onClick={() => openUndoSubmissionModal(task)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
                        title="Undo intern submission and reset task to In Progress"
                      >
                        Undo
                      </button>
                    )}
                    {task.status === "Completed" ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-100 px-2.5 py-1.5 text-xs font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                        Approved
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewingTask(task);
                          setReviewRating(task.feedback?.rating || 5);
                          setReviewComment(task.feedback?.comment || "");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50 cursor-pointer"
                      >
                        <Star className="h-3.5 w-3.5 text-amber-500" />
                        Review / Grade
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteTask(task)}
                      className="inline-flex items-center justify-center rounded-lg border border-neutral-200 p-1.5 text-neutral-400 hover:border-red-200 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      title="Delete task"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: INTERN ROSTER */}
      {subTab === "roster" && (
        <div className="space-y-4">
          {rosterProfiles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center">
              <Users className="h-8 w-8 text-neutral-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-neutral-800">No Appointed Interns Yet</p>
              <p className="text-xs text-neutral-500 mt-1">
                Approve an internship application or click "+ Appoint Intern" in User Management to add them here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rosterProfiles.map(({ key, emailLower, intern, account, displayName }) => {
                const domLower = account.domain.trim().toLowerCase();
                const isSuspended = panelConfig.suspendedEmails.includes(emailLower);
                const internTasks = tasks.filter(
                  (t) =>
                    t.assignedTo === emailLower &&
                    (!t.domain || t.domain.trim().toLowerCase() === domLower)
                );
                const completedCount = internTasks.filter((t) => t.status === "Completed").length;
                const todayAtt = attendance.find(
                  (a) =>
                    a.email === emailLower &&
                    (!a.domain || a.domain.trim().toLowerCase() === domLower) &&
                    a.date === todayIso
                );
                const cloudProf = internProfiles[`${emailLower}__${domLower}`] || internProfiles[emailLower];
                const matchedApp = applications.find(
                  (a) => (a.email || "").trim().toLowerCase() === emailLower && a.resumeUrl
                );
                const internResumeUrl = cloudProf?.resumeUrl || matchedApp?.resumeUrl;
                const internResumeName =
                  cloudProf?.resumeFilename || matchedApp?.resumeFilename || `${displayName}-Resume.pdf`;
                const internActCount = internActivities.filter(
                  (a) =>
                    a.email === emailLower &&
                    (!a.domain || a.domain.trim().toLowerCase() === domLower)
                ).length;

                return (
                  <div
                    key={key}
                    className={`rounded-xl border bg-white p-4 space-y-3 ${
                      isSuspended ? "border-amber-300 bg-amber-50/20" : "border-neutral-200"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="text-sm font-bold text-neutral-900">{displayName}</h4>
                          <span className="font-mono text-[10px] rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-600">
                            #{account.internId}
                          </span>
                          <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                            {account.domain}
                          </span>
                          {isSuspended && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Paused
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-500">
                          {intern.email}
                          {(cloudProf?.phone || intern.phone) && (cloudProf?.phone || intern.phone) !== "—"
                            ? ` · ${cloudProf?.phone || intern.phone}`
                            : ""}
                        </p>
                        <p className="text-[11px] text-neutral-600 mt-1">
                          {account.roleTitle}
                          {account.offerId ? ` · Offer: ${account.offerId}` : ""}
                        </p>
                        {(cloudProf?.githubUrl || cloudProf?.linkedinUrl || cloudProf?.portfolioUrl || internResumeUrl || internActCount > 0) && (
                          <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[10.5px]">
                            {sanitizeExternalUrl(cloudProf?.githubUrl) && (
                              <a href={sanitizeExternalUrl(cloudProf?.githubUrl)} target="_blank" rel="noopener noreferrer" className="text-neutral-700 underline hover:text-neutral-900">
                                GitHub
                              </a>
                            )}
                            {sanitizeExternalUrl(cloudProf?.linkedinUrl) && (
                              <a href={sanitizeExternalUrl(cloudProf?.linkedinUrl)} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline hover:text-blue-900">
                                LinkedIn
                              </a>
                            )}
                            {sanitizeExternalUrl(cloudProf?.portfolioUrl) && (
                              <a href={sanitizeExternalUrl(cloudProf?.portfolioUrl)} target="_blank" rel="noopener noreferrer" className="text-emerald-700 underline hover:text-emerald-900">
                                Portfolio
                              </a>
                            )}
                            {internResumeUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  openOrDownloadResume(internResumeUrl, internResumeName).catch((err) => {
                                    toast.error(err instanceof Error ? err.message : "Could not open intern resume.");
                                  });
                                }}
                                className="inline-flex items-center gap-1 rounded bg-neutral-100 hover:bg-neutral-200 px-1.5 py-0.5 text-[10.5px] font-semibold text-neutral-800 cursor-pointer"
                              >
                                <FileText className="h-3 w-3" />
                                Resume
                              </button>
                            )}
                            {internActCount > 0 && (
                              <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-600 font-mono">
                                {internActCount} activity log(s)
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          todayAtt?.status === "present"
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-neutral-100 text-neutral-500"
                        }`}
                      >
                        {todayAtt?.status === "present" ? `In: ${todayAtt.checkIn}` : "Not Checked In"}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-lg bg-neutral-50 p-2.5 text-center border border-neutral-100">
                      <div>
                        <p className="text-[10px] text-neutral-400 uppercase">Tasks</p>
                        <p className="text-xs font-bold text-neutral-900">{internTasks.length}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-neutral-400 uppercase">Done</p>
                        <p className="text-xs font-bold text-emerald-700">{completedCount}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-neutral-400 uppercase">Mentor</p>
                        <p className="text-xs font-semibold text-neutral-800 truncate">
                          {intern.internDetails?.mentorName || adminName}
                        </p>
                      </div>
                    </div>

                    {/* Assigned Task IDs summary */}
                    <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-neutral-100 bg-neutral-50/70 px-2.5 py-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                        Assigned Task ID:
                      </span>
                      {(() => {
                        const codes = Array.from(
                          new Set(
                            internTasks
                              .map((t) => (t.taskCode || t.id || "").trim())
                              .filter(Boolean)
                          )
                        );
                        if (codes.length === 0) {
                          return (
                            <span className="text-[11px] text-neutral-400 italic">
                              Not Assigned
                            </span>
                          );
                        }
                        return codes.map((code) => (
                          <span
                            key={code}
                            className="rounded bg-neutral-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white"
                          >
                            {code}
                          </span>
                        ));
                      })()}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openAssignTaskFor([key])}
                        className="inline-flex items-center gap-1 rounded-lg bg-neutral-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-neutral-800 cursor-pointer"
                      >
                        <Plus className="h-3 w-3" />
                        Assign Task
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditIntern(intern)}
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit Details
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleSuspendIntern(emailLower)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer ${
                          isSuspended
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                        }`}
                      >
                        {isSuspended ? <PlayCircle className="h-3 w-3" /> : <PauseCircle className="h-3 w-3" />}
                        {isSuspended ? "Restore" : "Pause Access"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(
                            `https://crearemind.in/auth?redirect=/intern`
                          );
                          toast.success("Copied Intern Workspace login link!");
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                      >
                        <Copy className="h-3 w-3" />
                        Link
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: PROJECTS */}
      {subTab === "projects" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowProjectModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              New Intern Project
            </button>
          </div>
          {projects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-xs text-neutral-500">
              No projects assigned to interns yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {projects.map((p) => (
                <div key={p.id} className="rounded-xl border border-neutral-200 bg-white p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[10px] text-neutral-400">{p.id}</span>
                      <h4 className="text-sm font-bold text-neutral-900">{p.name}</h4>
                      <p className="text-xs text-neutral-500 mt-0.5">{p.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteCloudInternProject(p.id);
                        setProjects((prev) => prev.filter((x) => x.id !== p.id));
                        toast.success("Project removed");
                      }}
                      className="text-neutral-400 hover:text-red-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-medium">
                      <span className="text-neutral-600">{p.status} · Due {p.deadline}</span>
                      <span className="text-neutral-900">{p.progress}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                      <div className="h-full bg-neutral-900 rounded-full" style={{ width: `${p.progress}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 4: SCHEDULE */}
      {subTab === "schedule" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowScheduleModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Calendar Event
            </button>
          </div>
          {schedule.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-xs text-neutral-500">
              No scheduled meetings or reviews yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {schedule.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-neutral-200 bg-white p-3.5 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                        {s.type}
                      </span>
                      <span className="text-xs font-bold text-neutral-900">{s.title}</span>
                    </div>
                    <p className="text-[11px] text-neutral-500 mt-1">
                      {s.time} ({s.duration}) · {s.location} · For: {getInternName(s.assignedTo)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCloudScheduleItem(s.id);
                      setSchedule((prev) => prev.filter((x) => x.id !== s.id));
                      toast.success("Schedule item deleted");
                    }}
                    className="text-neutral-400 hover:text-red-600 p-1.5 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 5: ANNOUNCEMENTS */}
      {subTab === "announcements" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAnnouncementModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              <Megaphone className="h-3.5 w-3.5" />
              Post Announcement
            </button>
          </div>
          {announcements.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-xs text-neutral-500">
              No announcements posted to Intern Workspace.
            </div>
          ) : (
            <div className="space-y-2.5">
              {announcements.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-neutral-200 bg-white p-4 flex items-start justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-neutral-100 px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                        {a.category}
                      </span>
                      {a.priority === "Urgent" && (
                        <span className="rounded bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-semibold text-red-700">
                          Urgent
                        </span>
                      )}
                      <span className="text-[11px] text-neutral-400">{a.timestamp}</span>
                    </div>
                    <h4 className="text-sm font-bold text-neutral-900">{a.title}</h4>
                    <p className="text-xs text-neutral-600">{a.content}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCloudAnnouncement(a.id);
                      setAnnouncements((prev) => prev.filter((x) => x.id !== a.id));
                      toast.success("Announcement removed");
                    }}
                    className="text-neutral-400 hover:text-red-600 p-1.5 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 6: ATTENDANCE */}
      {subTab === "attendance" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setAttEmail(interns[0]?.email || "");
                setShowAttendanceModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Log / Override Attendance
            </button>
          </div>
          {attendance.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-300 bg-white p-10 text-center text-xs text-neutral-500">
              No attendance logs recorded yet. Logs appear automatically when interns check in.
            </div>
          ) : (
            <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-[10px] font-mono uppercase text-neutral-500">
                  <tr>
                    <th className="px-4 py-2.5">Intern</th>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Check In</th>
                    <th className="px-4 py-2.5">Check Out</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {attendance.map((row) => (
                    <tr key={`${row.email}_${row.date}`}>
                      <td className="px-4 py-2.5 font-medium text-neutral-900">
                        {getInternName(row.email)}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-neutral-600">{row.date}</td>
                      <td className="px-4 py-2.5">
                        <span className="rounded-full bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[10px] font-semibold uppercase">
                          {row.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-neutral-600">{row.checkIn || "—"}</td>
                      <td className="px-4 py-2.5 text-neutral-600">{row.checkOut || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Leave / Permission Requests from Interns */}
          {leaveRequests.length > 0 && (
            <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
              <div className="border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 flex items-center justify-between">
                <span className="text-xs font-bold text-neutral-900">
                  Intern Leave &amp; OD Requests ({leaveRequests.filter((l) => l.status === "Pending").length} pending)
                </span>
              </div>
              <div className="divide-y divide-neutral-100">
                {leaveRequests.map((req) => (
                  <div key={req.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-neutral-900">
                        {getInternName(req.email)} <span className="font-mono text-[10px] text-neutral-400">({req.date})</span>
                      </p>
                      <p className="text-neutral-500 mt-0.5">{req.reason}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                          req.status === "Approved"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : req.status === "Rejected"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : "bg-amber-50 text-amber-700 border-amber-200"
                        }`}
                      >
                        {req.status}
                      </span>
                      {req.status === "Pending" && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              const updated: CloudInternLeaveRequest = {
                                ...req,
                                status: "Approved",
                                reviewedBy: adminEmail,
                              };
                              setLeaveRequests((prev) => prev.map((x) => (x.id === req.id ? updated : x)));
                              await saveCloudLeaveRequest(updated);
                              toast.success(`Approved leave for ${getInternName(req.email)}`);
                            }}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const updated: CloudInternLeaveRequest = {
                                ...req,
                                status: "Rejected",
                                reviewedBy: adminEmail,
                              };
                              setLeaveRequests((prev) => prev.map((x) => (x.id === req.id ? updated : x)));
                              await saveCloudLeaveRequest(updated);
                              toast.info(`Rejected leave for ${getInternName(req.email)}`);
                            }}
                            className="rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-2.5 py-1 text-[11px] font-semibold text-red-700 cursor-pointer"
                          >
                            Reject
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Intern Activity Feed */}
          {internActivities.length > 0 && (
            <div className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
              <div className="border-b border-neutral-200 bg-neutral-50 px-4 py-2.5">
                <span className="text-xs font-bold text-neutral-900">
                  Live Intern Activity Stream ({internActivities.length})
                </span>
              </div>
              <div className="divide-y divide-neutral-100 max-h-64 overflow-y-auto">
                {internActivities.slice(0, 15).map((act) => (
                  <div key={act.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-neutral-900 truncate">
                        {getInternName(act.email)} — {act.title}
                      </p>
                      <p className="text-[11px] text-neutral-500 truncate">{act.detail}</p>
                    </div>
                    <span className="text-[10px] font-mono text-neutral-400 shrink-0">{act.timestamp}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 7: RESOURCES & PANEL SETTINGS */}
      {subTab === "panel" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Panel Controls */}
          <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
              <Sliders className="h-4 w-4" />
              /intern Workspace Controls
            </h3>

            <label className="flex items-center justify-between rounded-lg border border-neutral-200 p-3 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-neutral-900">Maintenance Mode</p>
                <p className="text-[11px] text-neutral-500">Temporarily lock /intern for all interns</p>
              </div>
              <input
                type="checkbox"
                checked={panelConfig.maintenanceMode}
                onChange={(e) =>
                  handleSavePanelConfig({ ...panelConfig, maintenanceMode: e.target.checked })
                }
                className="h-4 w-4 accent-neutral-900"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-neutral-200 p-3 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-neutral-900">Lock Task Submissions</p>
                <p className="text-[11px] text-neutral-500">Lock the deliverable submission section across all intern dashboards</p>
              </div>
              <input
                type="checkbox"
                checked={panelConfig.lockTaskSubmissions ?? true}
                onChange={(e) =>
                  handleSavePanelConfig({ ...panelConfig, lockTaskSubmissions: e.target.checked })
                }
                className="h-4 w-4 accent-neutral-900"
              />
            </label>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-700">Global Notice Banner</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={panelConfig.noticeBanner}
                  onChange={(e) => setPanelConfig({ ...panelConfig, noticeBanner: e.target.value })}
                  placeholder="Optional top banner shown to all interns..."
                  className="flex-1 rounded-lg border border-neutral-200 px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleSavePanelConfig(panelConfig)}
                  className="rounded-lg bg-neutral-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-neutral-700">Visible Sidebar Modules</p>
              <div className="grid grid-cols-2 gap-2">
                {PANEL_TAB_OPTIONS.map((opt) => {
                  const enabled = !panelConfig.disabledTabs.includes(opt.id);
                  return (
                    <label
                      key={opt.id}
                      className="flex items-center gap-2 rounded-lg border border-neutral-200 px-2.5 py-2 text-xs cursor-pointer hover:bg-neutral-50"
                    >
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => {
                          const nextDisabled = enabled
                            ? [...panelConfig.disabledTabs, opt.id]
                            : panelConfig.disabledTabs.filter((x) => x !== opt.id);
                          handleSavePanelConfig({ ...panelConfig, disabledTabs: nextDisabled });
                        }}
                        className="h-3.5 w-3.5 accent-neutral-900"
                      />
                      <span>{opt.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Resources Manager */}
          <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                <BookOpen className="h-4 w-4" />
                Intern Learning Resources ({resources.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowResourceModal(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-neutral-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-neutral-800 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Add Resource
              </button>
            </div>
            <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
              {resources.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 p-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-neutral-900 truncate">{r.title}</p>
                    <p className="text-[10px] text-neutral-500">
                      {r.category} · {r.format} · {r.sizeOrDuration}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCloudResource(r.id);
                      setResources((prev) => prev.filter((x) => x.id !== r.id));
                      toast.success("Resource removed");
                    }}
                    className="text-neutral-400 hover:text-red-600 p-1 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ASSIGN TASK */}
      {showTaskModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overscroll-contain">
          <form
            onSubmit={handleAssignTasks}
            className="w-full max-w-4xl rounded-2xl bg-white border border-neutral-200 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 shrink-0">
              <div>
                <h3 className="text-base font-bold text-neutral-900">Assign Task to Intern(s)</h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Filter interns by domain, status, task load, attendance, or profile completion, then select recipients.
                </p>
              </div>
              <button type="button" onClick={() => setShowTaskModal(false)} className="text-neutral-400 hover:text-neutral-700 cursor-pointer p-1">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-5 space-y-5">
              <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Filter className="h-3.5 w-3.5 text-neutral-500" />
                    <label className="text-xs font-bold text-neutral-800">
                      {(() => {
                        const filteredSelectedCount = filteredAssignProfiles.filter((p) =>
                          taskTargets.includes(p.key)
                        ).length;
                        const isFiltered =
                          taskModalSearch.trim() !== "" ||
                          taskModalDomainFilter !== "ALL" ||
                          taskModalStatusFilter !== "ALL" ||
                          taskModalDomainTypeFilter !== "ALL" ||
                          taskModalTaskFilter !== "ALL" ||
                          taskModalAttendanceFilter !== "ALL" ||
                          taskModalProfileFilter !== "ALL";
                        return `Target Interns (${
                          isFiltered
                            ? `${filteredSelectedCount} filtered selected`
                            : `${taskTargets.length} selected`
                        } · ${filteredAssignProfiles.length} of ${rosterProfiles.length} shown)`;
                      })()}
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {hasActiveAssignModalFilters && (
                      <button
                        type="button"
                        onClick={resetAssignModalFilters}
                        className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-600 hover:bg-neutral-100 cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Reset Filters
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const filteredKeys = filteredAssignProfiles.map((p) => p.key);
                        setTaskTargets(filteredKeys);
                      }}
                      disabled={filteredAssignProfiles.length === 0}
                      className="rounded-lg bg-neutral-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-neutral-800 disabled:opacity-40 cursor-pointer"
                    >
                      Select Filtered ({filteredAssignProfiles.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const filteredSet = new Set(filteredAssignProfiles.map((p) => p.key));
                        setTaskTargets((prev) => prev.filter((k) => !filteredSet.has(k)));
                      }}
                      disabled={filteredAssignProfiles.length === 0}
                      className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                    >
                      Deselect Filtered
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaskTargets(rosterProfiles.map((p) => p.key))}
                      className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setTaskTargets([])}
                      className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                    >
                      Clear All
                    </button>
                  </div>
                </div>

                {/* All Filter Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  <div className="relative sm:col-span-2 lg:col-span-2">
                    <Search className="h-3.5 w-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={taskModalSearch}
                      onChange={(e) => setTaskModalSearch(e.target.value)}
                      placeholder="Search name, email, domain, Intern ID, college, skills..."
                      className="w-full rounded-lg border border-neutral-200 bg-white pl-8 pr-3 py-1.5 text-xs text-neutral-800 placeholder:text-neutral-400"
                    />
                  </div>

                  <select
                    value={taskModalDomainFilter}
                    onChange={(e) => setTaskModalDomainFilter(e.target.value)}
                    aria-label="Filter by Domain"
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-700"
                  >
                    <option value="ALL">All Domains ({assignModalDomainOptions.length})</option>
                    {assignModalDomainOptions.map((dom) => (
                      <option key={dom} value={dom}>
                        {dom}
                      </option>
                    ))}
                  </select>

                  <select
                    value={taskModalStatusFilter}
                    onChange={(e) => setTaskModalStatusFilter(e.target.value as any)}
                    aria-label="Filter by Account Status"
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-700"
                  >
                    <option value="ALL">All Account Status</option>
                    <option value="ACTIVE">Active Accounts</option>
                    <option value="SUSPENDED">On Hold / Suspended</option>
                  </select>

                  <select
                    value={taskModalDomainTypeFilter}
                    onChange={(e) => setTaskModalDomainTypeFilter(e.target.value as any)}
                    aria-label="Filter by Domain Count"
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-700"
                  >
                    <option value="ALL">Single &amp; Multi-Domain</option>
                    <option value="SINGLE">Single-Domain Only</option>
                    <option value="MULTI">Multi-Domain (2+)</option>
                  </select>

                  <select
                    value={taskModalTaskFilter}
                    onChange={(e) => setTaskModalTaskFilter(e.target.value as any)}
                    aria-label="Filter by Task Load"
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-700"
                  >
                    <option value="ALL">All Task Loads</option>
                    <option value="NO_TASKS">No Tasks Assigned</option>
                    <option value="ACTIVE">Has Active Tasks</option>
                    <option value="PENDING_REVIEW">Has Pending Review</option>
                    <option value="ALL_COMPLETED">All Tasks Completed</option>
                  </select>

                  <select
                    value={taskModalAttendanceFilter}
                    onChange={(e) => setTaskModalAttendanceFilter(e.target.value as any)}
                    aria-label="Filter by Attendance Today"
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-700"
                  >
                    <option value="ALL">All Attendance (Today)</option>
                    <option value="PRESENT">Checked In Today</option>
                    <option value="ABSENT">Not Checked In Today</option>
                  </select>

                  <select
                    value={taskModalProfileFilter}
                    onChange={(e) => setTaskModalProfileFilter(e.target.value as any)}
                    aria-label="Filter by Profile Completion"
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-700"
                  >
                    <option value="ALL">All Profile Status</option>
                    <option value="COMPLETE">Profile Complete (DP + Info)</option>
                    <option value="INCOMPLETE">Incomplete Profile</option>
                  </select>

                  <select
                    value={taskModalSelectionFilter}
                    onChange={(e) => setTaskModalSelectionFilter(e.target.value as any)}
                    aria-label="Filter by Selection"
                    className="rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs text-neutral-700 sm:col-span-2 lg:col-span-4"
                  >
                    <option value="ALL">Show Selected &amp; Unselected</option>
                    <option value="SELECTED">Selected Only ({taskTargets.length})</option>
                    <option value="UNSELECTED">Unselected Only</option>
                  </select>
                </div>

                {interns.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    No interns appointed yet. Appoint an intern in User Management first.
                  </p>
                ) : filteredAssignProfiles.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-neutral-300 bg-white p-4 text-center text-xs text-neutral-500">
                    No interns match the current filters.{" "}
                    <button
                      type="button"
                      onClick={resetAssignModalFilters}
                      className="font-semibold text-neutral-900 underline cursor-pointer"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-52 overflow-y-auto overscroll-contain pr-1 pt-1">
                    {filteredAssignProfiles.map((p) => {
                      const selected = taskTargets.includes(p.key);
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() =>
                            setTaskTargets((prev) =>
                              selected ? prev.filter((x) => x !== p.key) : [...prev, p.key]
                            )
                          }
                          className={`rounded-lg px-2.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                            selected
                              ? "bg-neutral-900 text-white border-neutral-900"
                              : "bg-white text-neutral-700 border-neutral-200 hover:border-neutral-400"
                          }`}
                        >
                          {p.displayName} ({p.account.domain})
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Single vs Bulk vs Image Bulk Upload Mode */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="inline-flex flex-wrap rounded-xl border border-neutral-200 bg-neutral-100 p-1 gap-0.5">
                  <button
                    type="button"
                    onClick={() => setTaskMode("single")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      taskMode === "single"
                        ? "bg-white text-neutral-900 shadow-xs"
                        : "text-neutral-600 hover:text-neutral-900"
                    }`}
                  >
                    Single Task
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskMode("bulk")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      taskMode === "bulk"
                        ? "bg-white text-neutral-900 shadow-xs"
                        : "text-neutral-600 hover:text-neutral-900"
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Bulk CSV / Text
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaskMode("image")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                      taskMode === "image"
                        ? "bg-white text-neutral-900 shadow-xs"
                        : "text-neutral-600 hover:text-neutral-900"
                    }`}
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Image Bulk Upload (Auto-Scan ID)
                  </button>
                </div>
                {taskMode === "bulk" && (
                  <button
                    type="button"
                    onClick={handleDownloadSampleBulkCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Sample CSV
                  </button>
                )}
              </div>

              {taskMode === "single" ? (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-700">Task Title *</label>
                  <input
                    required
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="e.g., Build Client Analytics Chart"
                    className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                  />
                </div>
              ) : taskMode === "image" ? (
                <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-neutral-800">
                        Bulk Upload Task Images (Auto-Scans Task ID)
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        Select multiple task images or a <strong>.zip</strong> archive containing all task images (e.g. GAI-001, UX-002, WEB-003). Task IDs are scanned automatically from filename or image text and can be edited below.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-neutral-800 cursor-pointer">
                      {imageScanLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      {imageScanLoading
                        ? `Scanning ${imageScanProgress.done}/${imageScanProgress.total}...`
                        : "Select Images or ZIP"}
                      <input
                        type="file"
                        accept="image/*,.zip,application/zip,application/x-zip-compressed"
                        multiple
                        disabled={imageScanLoading}
                        onChange={handleTaskImageFilesSelected}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {/* Distribution Mode */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2">
                    <span className="text-[11px] font-semibold text-neutral-700">
                      Assignment Distribution:
                    </span>
                    <div className="inline-flex rounded-lg border border-neutral-200 bg-neutral-100 p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setImageDistMode("rotate")}
                        className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                          imageDistMode === "rotate"
                            ? "bg-white text-neutral-900 shadow-xs"
                            : "text-neutral-600"
                        }`}
                      >
                        1-per-Intern (Rotate by Intern ID)
                      </button>
                      <button
                        type="button"
                        onClick={() => setImageDistMode("all")}
                        className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                          imageDistMode === "all"
                            ? "bg-white text-neutral-900 shadow-xs"
                            : "text-neutral-600"
                        }`}
                      >
                        All Images to Every Selected Intern
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-neutral-700">
                      Uploaded Images: {imageTasks.length} · Auto-detected Task IDs:{" "}
                      {imageTasks.filter((t) => Boolean(t.taskCode.trim())).length}
                    </span>
                    {imageTasks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setImageTasks([])}
                        className="text-neutral-500 hover:text-neutral-800 underline cursor-pointer"
                      >
                        Clear all images
                      </button>
                    )}
                  </div>

                  {imageTasks.length > 0 && (
                    <div className="max-h-56 overflow-y-auto rounded-lg border border-neutral-200 bg-white divide-y divide-neutral-100">
                      {imageTasks.map((img, idx) => (
                        <div key={img.imageId} className="flex items-center gap-3 p-2.5">
                          <img
                            src={img.dataUrl}
                            alt={img.fileName}
                            loading="lazy"
                            decoding="async"
                            className="h-12 w-16 rounded border border-neutral-200 object-cover shrink-0 bg-neutral-50"
                          />
                          <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <div className="flex items-center justify-between gap-1 mb-0.5">
                                <label className="text-[10px] font-semibold uppercase text-neutral-500">
                                  Task ID
                                </label>
                                <span className="text-[9px] font-mono uppercase rounded bg-neutral-100 px-1 text-neutral-500">
                                  {img.scanSource}
                                </span>
                              </div>
                              <input
                                type="text"
                                value={img.taskCode}
                                onChange={(e) => {
                                  const val = e.target.value.toUpperCase();
                                  setImageTasks((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, taskCode: val } : item
                                    )
                                  );
                                }}
                                placeholder="e.g., GAI-001"
                                className="w-full rounded border border-neutral-200 px-2 py-1 text-xs font-mono font-semibold text-neutral-900"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold uppercase text-neutral-500 mb-0.5">
                                Task Title
                              </label>
                              <input
                                type="text"
                                value={img.suggestedTitle}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setImageTasks((prev) =>
                                    prev.map((item, i) =>
                                      i === idx ? { ...item, suggestedTitle: val } : item
                                    )
                                  );
                                }}
                                placeholder="Task title..."
                                className="w-full rounded border border-neutral-200 px-2 py-1 text-xs text-neutral-900"
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setImageTasks((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                            title="Remove image"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-neutral-800">
                        Upload CSV/TXT or Paste Bulk Tasks
                      </p>
                      <p className="text-[11px] text-neutral-500">
                        Format per line: <code>Title, Description</code> or <code>Title | Description</code> (optional extra columns: <code>Project, Priority, DueDate</code>).
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-neutral-800 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      Upload CSV / TXT
                      <input
                        type="file"
                        accept=".csv,.tsv,.txt"
                        onChange={handleBulkTaskFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <textarea
                    rows={5}
                    value={bulkTaskInput}
                    onChange={(e) => setBulkTaskInput(e.target.value)}
                    placeholder={'Build Landing Hero | Design responsive hero with CTA and dark mode\nSetup Auth Flow, Configure Supabase login and protected routes'}
                    className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-mono text-neutral-800"
                  />

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-neutral-700">
                      Parsed Preview: {parsedBulkTasks.length} task(s)
                    </span>
                    {bulkTaskInput && (
                      <button
                        type="button"
                        onClick={() => setBulkTaskInput("")}
                        className="text-neutral-500 hover:text-neutral-800 underline cursor-pointer"
                      >
                        Clear bulk list
                      </button>
                    )}
                  </div>

                  {parsedBulkTasks.length > 0 && (
                    <div className="max-h-36 overflow-y-auto rounded-lg border border-neutral-200 bg-white divide-y divide-neutral-100">
                      {parsedBulkTasks.map((t, idx) => (
                        <div key={idx} className="px-3 py-2 text-xs">
                          <p className="font-semibold text-neutral-900">
                            {idx + 1}. {t.title}
                          </p>
                          <p className="text-[11px] text-neutral-500 line-clamp-2 mt-0.5">
                            {t.description || "(Uses shared Description & Instructions below)"}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-700">Project</label>
                  <input
                    value={taskProject}
                    onChange={(e) => setTaskProject(e.target.value)}
                    className="w-full rounded-lg border border-neutral-200 px-2.5 py-2 text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-700">Priority</label>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as any)}
                    className="w-full rounded-lg border border-neutral-200 px-2.5 py-2 text-xs"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-neutral-700">Due Date</label>
                  <input
                    type="date"
                    value={taskDueDate}
                    onChange={(e) => setTaskDueDate(e.target.value)}
                    className="w-full rounded-lg border border-neutral-200 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-neutral-700">Description &amp; Instructions</label>
                <textarea
                  rows={3}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  placeholder="Detailed scope, acceptance criteria, or API notes..."
                  className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-neutral-700">Deliverables (one per line)</label>
                <textarea
                  rows={3}
                  value={taskDeliverables}
                  onChange={(e) => setTaskDeliverables(e.target.value)}
                  placeholder="GitHub Repository Link&#10;Live Working Prototype Link&#10;PowerPoint Presentation (PPT/PPTX)"
                  className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 px-6 py-4 border-t border-neutral-100 bg-neutral-50/50 shrink-0">
              <button
                type="button"
                disabled={isAssigningTasks}
                onClick={() => setShowTaskModal(false)}
                className="rounded-lg border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-600 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isAssigningTasks || imageScanLoading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 disabled:opacity-60 cursor-pointer"
              >
                {isAssigningTasks && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {isAssigningTasks ? assignProgressText || "Assigning..." : "Assign Task"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: BULK GRADE & COMPLETE */}
      {showBulkGradeModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-neutral-900">
                  Bulk Grade &amp; Mark Status
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  Applying to <strong>{selectedTaskIds.length}</strong> selected intern task(s)
                </p>
              </div>
              <button
                type="button"
                onClick={() => !isBulkGrading && setShowBulkGradeModal(false)}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-neutral-700">Set Status</label>
              <select
                value={bulkGradeStatus}
                onChange={(e) =>
                  setBulkGradeStatus(e.target.value as "Completed" | "Under Review" | "In Progress")
                }
                className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-900"
              >
                <option value="Completed">Completed (Recommended)</option>
                <option value="Under Review">Under Review</option>
                <option value="In Progress">In Progress</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-neutral-700">Rating (1–5 Stars)</label>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setBulkGradeRating(n)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold border cursor-pointer ${
                      bulkGradeRating >= n
                        ? "bg-amber-50 border-amber-300 text-amber-700"
                        : "bg-white border-neutral-200 text-neutral-400"
                    }`}
                  >
                    {n}★
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-neutral-700">
                Mentor Feedback (applied to all selected)
              </label>
              <textarea
                rows={3}
                value={bulkGradeComment}
                onChange={(e) => setBulkGradeComment(e.target.value)}
                placeholder="Great work! Approved."
                className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isBulkGrading}
                onClick={() => setShowBulkGradeModal(false)}
                className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBulkGrading || selectedTaskIds.length === 0}
                onClick={handleBulkGradeSubmit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {isBulkGrading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {isBulkGrading
                  ? bulkGradeProgress || "Updating..."
                  : `Apply to ${selectedTaskIds.length} Intern(s)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: REVIEW & GRADE TASK */}
      {reviewingTask && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white border border-neutral-200 shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-neutral-100 shrink-0">
              <div>
                <h3 className="text-base font-bold text-neutral-900">Review &amp; Mentor Feedback</h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {reviewingTask.title} &bull; {getInternName(reviewingTask.assignedTo)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewingTask(null)}
                className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 cursor-pointer"
                aria-label="Close review modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-6 py-4 space-y-4">
            <div className="rounded-lg bg-neutral-50 border border-neutral-200 p-4 space-y-2 text-xs">
              <p className="font-bold text-neutral-900 text-sm">{reviewingTask.title}</p>
              <p className="text-neutral-500">Intern: {getInternName(reviewingTask.assignedTo)}</p>
              {reviewingTask.submission ? (
                <div className="pt-2 border-t border-neutral-200 mt-2 space-y-2.5">
                  {reviewingTask.submission.notes && (
                    <div>
                      <p className="font-semibold text-indigo-700 mb-1">Submission Notes:</p>
                      <div className="rounded-md bg-white border border-neutral-200 p-3 text-neutral-700 whitespace-pre-line break-words max-h-60 overflow-y-auto leading-relaxed">
                        {reviewingTask.submission.notes}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-3">
                  {reviewingTask.submission.link && (
                    <a
                      href={sanitizeExternalUrl(reviewingTask.submission.link) || reviewingTask.submission.link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-indigo-600 underline font-medium"
                    >
                      GitHub Repository Link <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {reviewingTask.submission.prototypeLink && (
                    <a
                      href={sanitizeExternalUrl(reviewingTask.submission.prototypeLink) || reviewingTask.submission.prototypeLink}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-700 underline font-medium"
                    >
                      Live Working Prototype Link <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  </div>
                  {reviewingTask.submission.files && reviewingTask.submission.files.length > 0 && (
                    <div className="space-y-1">
                      <p className="font-semibold text-indigo-700">
                        Submitted PPT / PPTX / PDF Files:
                      </p>
                      <div className="space-y-1.5">
                        {reviewingTask.submission.files.map((f, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                              <span className="font-semibold text-neutral-900 truncate">
                                {f.name}
                              </span>
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-indigo-700">
                                {f.type}
                              </span>
                              <span className="font-mono text-[10px] text-neutral-400">
                                {f.size}
                              </span>
                            </div>
                            <a
                              href={sanitizeExternalUrl(f.url) || f.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              download={f.name}
                              className="inline-flex items-center gap-1 rounded-md bg-neutral-900 px-2.5 py-1 text-[10.5px] font-semibold text-white hover:bg-neutral-800 shrink-0"
                            >
                              <Download className="h-3 w-3" />
                              Open / Download
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-neutral-400 italic pt-1">No deliverable submitted by intern yet.</p>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-neutral-700">Rating (1–5 Stars)</label>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setReviewRating(n)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold border cursor-pointer ${
                      reviewRating >= n
                        ? "bg-amber-50 border-amber-300 text-amber-700"
                        : "bg-white border-neutral-200 text-neutral-400"
                    }`}
                  >
                    {n}★
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-neutral-700">Mentor Feedback</label>
              <textarea
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Write constructive feedback for the intern..."
                className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
              />
            </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 px-6 py-4 border-t border-neutral-100 bg-neutral-50/50 shrink-0">
              {reviewingTask.submission ? (
                <button
                  type="button"
                  onClick={() => openUndoSubmissionModal(reviewingTask)}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                >
                  Undo Submission
                </button>
              ) : (
                <span />
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => handleReviewSubmit("In Progress")}
                  className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  Request Changes
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewSubmit("Completed")}
                  className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Approve &amp; Complete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: UNDO SUBMISSION & REMARKS */}
      {undoingTask && (
        <div className="fixed inset-0 z-50 bg-neutral-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-neutral-900">
                  Undo Submission &amp; Reject
                </h3>
                <p className="text-xs text-neutral-500 mt-0.5">
                  {undoingTask.title} &bull; {getInternName(undoingTask.assignedTo)}
                </p>
                <p className="text-xs text-neutral-500">{undoingTask.id} &bull; {undoingTask.assignedTo}</p>
              </div>
              <button
                type="button"
                disabled={isUndoingSubmission}
                onClick={() => setUndoingTask(null)}
                className="rounded-lg p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-neutral-800">
                Remarks (sent to {undoingTask.assignedTo}) <span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "Live prototype link not working",
                  "GitHub repository link is inaccessible or incomplete",
                  "Presentation (PPT/PPTX/PDF) needs more detail",
                  "Incomplete deliverables — please fix and resubmit",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setUndoRemarks(preset)}
                    className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-[10.5px] font-medium text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={undoRemarks}
                onChange={(e) => setUndoRemarks(e.target.value)}
                placeholder="Enter rejection remarks for the intern email..."
                className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
              />
            </div>

            <p className="text-xs text-neutral-600">
              Both options clear this task’s current submission and grade and return it to In Progress.
              Choose Reopen (No Email) when the intern requested a resubmission.
            </p>
            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isUndoingSubmission}
                onClick={() => setUndoingTask(null)}
                className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isUndoingSubmission}
                onClick={() => void handleConfirmUndoSubmission(false)}
                className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
              >
                Reopen (No Email)
              </button>
              <button
                type="button"
                disabled={isUndoingSubmission || !undoRemarks.trim()}
                onClick={() => void handleConfirmUndoSubmission(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {isUndoingSubmission && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {isUndoingSubmission ? "Saving..." : "Confirm Undo & Send Email"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: EDIT INTERN PROFILE */}
      {editingIntern && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <form
            onSubmit={handleSaveInternProfile}
            className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">Edit Intern Details ({editingIntern.name})</h3>
              <button type="button" onClick={() => setEditingIntern(null)} className="text-neutral-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              value={internRoleTitle}
              onChange={(e) => setInternRoleTitle(e.target.value)}
              placeholder="Role Title (e.g. Frontend Intern)"
              className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
            />
            <input
              value={internDept}
              onChange={(e) => setInternDept(e.target.value)}
              placeholder="Department"
              className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
            />
            <input
              value={internCollege}
              onChange={(e) => setInternCollege(e.target.value)}
              placeholder="College / University"
              className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
            />
            <input
              value={internMentor}
              onChange={(e) => setInternMentor(e.target.value)}
              placeholder="Assigned Mentor"
              className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={internStart}
                onChange={(e) => setInternStart(e.target.value)}
                placeholder="Start Date (e.g. 01 Dec 2026)"
                className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
              />
              <input
                value={internEnd}
                onChange={(e) => setInternEnd(e.target.value)}
                placeholder="End Date (e.g. 01 Mar 2027)"
                className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingIntern(null)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white cursor-pointer">
                Save Details
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: NEW PROJECT */}
      {showProjectModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <form
            onSubmit={handleCreateProject}
            className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">Create Intern Project</h3>
              <button type="button" onClick={() => setShowProjectModal(false)} className="text-neutral-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input required value={projName} onChange={(e) => setProjName(e.target.value)} placeholder="Project Name" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <textarea rows={2} value={projDesc} onChange={(e) => setProjDesc(e.target.value)} placeholder="Project description..." className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input value={projDeadline} onChange={(e) => setProjDeadline(e.target.value)} placeholder="Deadline (e.g. 20 Dec)" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
              <input type="number" min={0} max={100} value={projProgress} onChange={(e) => setProjProgress(Number(e.target.value))} placeholder="Progress %" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            </div>
            <select value={projStatus} onChange={(e) => setProjStatus(e.target.value as any)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs">
              <option value="In Progress">In Progress</option>
              <option value="Testing">Testing</option>
              <option value="Review">Review</option>
              <option value="Completed">Completed</option>
            </select>
            <input value={projRepoUrl} onChange={(e) => setProjRepoUrl(e.target.value)} placeholder="GitHub Repo URL (optional)" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <input value={projFigmaUrl} onChange={(e) => setProjFigmaUrl(e.target.value)} placeholder="Figma URL (optional)" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowProjectModal(false)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs">Cancel</button>
              <button type="submit" className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white cursor-pointer">Create Project</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: NEW SCHEDULE */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <form onSubmit={handleCreateSchedule} className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">Add Intern Schedule Event</h3>
              <button type="button" onClick={() => setShowScheduleModal(false)} className="text-neutral-400"><X className="h-4 w-4" /></button>
            </div>
            <input required value={schedTitle} onChange={(e) => setSchedTitle(e.target.value)} placeholder="Event Title (e.g. Daily Standup)" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <select value={schedType} onChange={(e) => setSchedType(e.target.value as any)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs">
                <option value="Meeting">Meeting</option>
                <option value="Review">Review</option>
                <option value="Deadline">Deadline</option>
                <option value="Discussion">Discussion</option>
              </select>
              <select value={schedTarget} onChange={(e) => setSchedTarget(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs">
                <option value="ALL">Intern: All</option>
                {interns.map((i) => <option key={i.email} value={i.email.toLowerCase()}>{i.name}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="date"
                required
                aria-label="Event Date"
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs"
              />
              <input value={schedTime} onChange={(e) => setSchedTime(e.target.value)} placeholder="Time (10:30 AM)" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
              <input value={schedDuration} onChange={(e) => setSchedDuration(e.target.value)} placeholder="Duration (30 mins)" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            </div>
            <input value={schedLocation} onChange={(e) => setSchedLocation(e.target.value)} placeholder="Location / Meet Link" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowScheduleModal(false)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs">Cancel</button>
              <button type="submit" className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white cursor-pointer">Push to Calendar</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: NEW ANNOUNCEMENT */}
      {showAnnouncementModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <form onSubmit={handleCreateAnnouncement} className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">Broadcast Announcement</h3>
              <button type="button" onClick={() => setShowAnnouncementModal(false)} className="text-neutral-400"><X className="h-4 w-4" /></button>
            </div>
            <input required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Announcement Title" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <select value={annCategory} onChange={(e) => setAnnCategory(e.target.value as any)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs">
                <option value="Engineering">Engineering</option>
                <option value="Company">Company</option>
                <option value="Mentor">Mentor</option>
                <option value="Event">Event</option>
              </select>
              <select value={annPriority} onChange={(e) => setAnnPriority(e.target.value as any)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs">
                <option value="Normal">Normal</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
            <textarea required rows={3} value={annContent} onChange={(e) => setAnnContent(e.target.value)} placeholder="Announcement message..." className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAnnouncementModal(false)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs">Cancel</button>
              <button type="submit" className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white cursor-pointer">Broadcast</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: NEW RESOURCE */}
      {showResourceModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <form onSubmit={handleCreateResource} className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">Add Learning Resource</h3>
              <button type="button" onClick={() => setShowResourceModal(false)} className="text-neutral-400"><X className="h-4 w-4" /></button>
            </div>
            <input required value={resTitle} onChange={(e) => setResTitle(e.target.value)} placeholder="Resource Title" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <select value={resCat} onChange={(e) => setResCat(e.target.value as any)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs">
                <option value="Engineering">Engineering</option>
                <option value="Guidelines">Guidelines</option>
                <option value="Design">Design</option>
                <option value="Videos">Videos</option>
              </select>
              <select value={resFormat} onChange={(e) => setResFormat(e.target.value as any)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs">
                <option value="Doc">Doc</option>
                <option value="PDF">PDF</option>
                <option value="Figma">Figma</option>
                <option value="Video">Video</option>
                <option value="Repo">Repo</option>
              </select>
            </div>
            <input value={resUrl} onChange={(e) => setResUrl(e.target.value)} placeholder="URL (Google Drive, Figma, GitHub...)" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <input value={resSize} onChange={(e) => setResSize(e.target.value)} placeholder="Duration / Size (e.g. 15 min / PDF)" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <textarea rows={2} value={resDesc} onChange={(e) => setResDesc(e.target.value)} placeholder="Short description..." className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowResourceModal(false)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs">Cancel</button>
              <button type="submit" className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white cursor-pointer">Add Resource</button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: LOG ATTENDANCE */}
      {showAttendanceModal && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <form onSubmit={handleSaveAttendance} className="w-full max-w-sm rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">Log Intern Attendance</h3>
              <button type="button" onClick={() => setShowAttendanceModal(false)} className="text-neutral-400"><X className="h-4 w-4" /></button>
            </div>
            <select required value={attEmail} onChange={(e) => setAttEmail(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs">
              <option value="">Select Intern...</option>
              {interns.map((i) => <option key={i.email} value={i.email.toLowerCase()}>{i.name}</option>)}
            </select>
            <input type="date" required value={attDate} onChange={(e) => setAttDate(e.target.value)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
            <select disabled={isSundayHoliday(attDate)} value={isSundayHoliday(attDate) ? "holiday" : attStatus} onChange={(e) => setAttStatus(e.target.value as any)} className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs">
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="leave">Leave</option>
              <option value="holiday">Holiday</option>
            </select>
            {attStatus === "present" && !isSundayHoliday(attDate) && (
              <div className="grid grid-cols-2 gap-2">
                <input value={attCheckIn} onChange={(e) => setAttCheckIn(e.target.value)} placeholder="Check In" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
                <input value={attCheckOut} onChange={(e) => setAttCheckOut(e.target.value)} placeholder="Check Out" className="w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAttendanceModal(false)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs">Cancel</button>
              <button type="submit" className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white cursor-pointer">Save Attendance</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
