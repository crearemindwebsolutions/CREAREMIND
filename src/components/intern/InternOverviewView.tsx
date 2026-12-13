import React, { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListTodo,
  Plus,
} from "lucide-react";
import type {
  InternProfile,
  InternTask,
  InternProject,
  ScheduleItem,
  AttendanceDay,
  ActivityItem,
} from "@/lib/intern-data";
import type { InternNavTab } from "./InternSidebar";
import {
  FY_E_INOUT,
  FY_E_OUT,
  FY_E_P4,
  FernlyCountUp,
  FernlyMagnetic,
  FernlyRiseTitle,
  fyCardV,
  fyFileV,
  fyRowV,
  useFernlyCountUp,
} from "./fernly-theme";
import { InternMascotBot } from "./InternMascotBot";

function LiveIstClockPill() {
  const formatIst = () => {
    const now = new Date();
    const datePart = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
    }).format(now);
    const timePart = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    }).format(now);
    return `${datePart} · ${timePart} IST`;
  };

  const [istText, setIstText] = useState<string>(formatIst);

  useEffect(() => {
    const tick = () => setIstText(formatIst());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div
      className="inline-flex items-center justify-center gap-2 rounded-full border border-neutral-200 bg-white px-4 py-2 text-xs font-semibold text-neutral-800 shadow-2xs"
      title="Official Workspace Time (India Standard Time, UTC+05:30)"
    >
      <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
      <Clock className="h-3.5 w-3.5 text-neutral-500 shrink-0" />
      <span className="font-mono tabular-nums whitespace-nowrap">{istText}</span>
    </div>
  );
}

interface InternOverviewViewProps {
  profile: InternProfile;
  tasks: InternTask[];
  projects: InternProject[];
  schedule: ScheduleItem[];
  attendance?: AttendanceDay[];
  activities?: ActivityItem[];
  onSelectTab: (tab: InternNavTab) => void;
  onOpenTaskModal: (task: InternTask) => void;
  onOpenProjectModal: () => void;
}

const DAY_LABELS = [
  { d: "S", full: "Sunday" },
  { d: "M", full: "Monday" },
  { d: "T", full: "Tuesday" },
  { d: "W", full: "Wednesday" },
  { d: "T", full: "Thursday" },
  { d: "F", full: "Friday" },
  { d: "S", full: "Saturday" },
];

function getWeekDayBars(
  attendance: AttendanceDay[],
  tasks: InternTask[],
  activities: ActivityItem[],
  completionRate: number
) {
  const now = new Date();
  const todayIdx = now.getDay(); // 0 (Sun) .. 6 (Sat)
  const sunday = new Date(now);
  sunday.setHours(12, 0, 0, 0);
  sunday.setDate(now.getDate() - todayIdx);

  const attByDate = new Map(attendance.map((a) => [a.date, a]));
  const activeTasksCount = tasks.filter(
    (t) => t.status === "In Progress" || t.status === "Under Review" || t.status === "Completed"
  ).length;

  return DAY_LABELS.map((meta, idx) => {
    const d = new Date(sunday);
    d.setDate(sunday.getDate() + idx);
    const isoDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;

    const isFuture = idx > todayIdx;
    const isToday = idx === todayIdx;
    const att = attByDate.get(isoDate);

    let score = 0;
    if (!isFuture) {
      if (att?.status === "present") {
        score = att.checkOut ? 100 : 60;
      }
      if (isToday && tasks.length > 0 && completionRate > 0) {
        score = att?.status === "present"
          ? Math.min(100, Math.round(score * 0.7 + completionRate * 0.3))
          : completionRate;
      }
    }

    const kind: "empty" | "plan" | "mid" | "light" | "dark" = isFuture
      ? "plan"
      : score === 0
        ? "empty"
        : isToday
          ? "dark"
          : score >= 60
            ? "mid"
            : "light";

    return {
      ...meta,
      v: score,
      visualHeight: score === 0 ? 12 : Math.max(22, score),
      kind,
      isToday,
    };
  });
}

function FernlyStatCard({
  title,
  value,
  note,
  hero,
  onOpen,
  mobileSlot,
}: {
  title: string;
  value: number;
  note: string;
  hero?: boolean;
  onOpen: () => void;
  mobileSlot?: React.ReactNode;
}) {
  return (
    <motion.article
      variants={fyCardV}
      whileHover={{ y: -4, transition: { duration: 0.4, ease: FY_E_OUT } }}
      className={`relative flex min-h-[146px] flex-col rounded-[20px] p-[18px] shadow-[var(--fy-shadow)] sm:p-5 ${
        hero ? "fy-hero" : "bg-[var(--card)] text-[var(--card-foreground)]"
      }`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <h2 className="text-[14.5px] font-medium tracking-[-0.015em] sm:text-[16px]">
          {title}
        </h2>
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open ${title}`}
          className={`fy-focus grid h-[32px] w-[32px] flex-none place-items-center rounded-full transition-[transform,background-color,color] duration-300 hover:rotate-45 sm:h-[36px] sm:w-[36px] cursor-pointer ${
            hero
              ? "bg-[#f1f8f3] text-[var(--fy-950)] hover:bg-[var(--fy-400)]"
              : "shadow-[inset_0_0_0_1.5px_currentColor] hover:bg-[var(--foreground)] hover:text-[var(--card)]"
          }`}
        >
          <ArrowUpRight className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
        </button>
      </div>
      <div className="mt-auto flex items-end justify-between gap-2 pt-3">
        <div>
          <p className="mb-2 text-[38px] font-semibold leading-none tracking-[-0.04em] sm:text-[46px]">
            <FernlyCountUp value={value} />
          </p>
          <p
            className={`text-[12px] sm:text-[13px] ${
              hero ? "text-[#cbe9fd]" : "text-[var(--muted-foreground)]"
            }`}
          >
            {note}
          </p>
        </div>
        {mobileSlot && <div className="xl:hidden flex-none -mr-1 -mb-1">{mobileSlot}</div>}
      </div>
    </motion.article>
  );
}

function WeeklyBarsCard({
  completionRate,
  attendance,
  tasks,
  activities,
}: {
  completionRate: number;
  attendance: AttendanceDay[];
  tasks: InternTask[];
  activities: ActivityItem[];
}) {
  const cardRef = useRef<HTMLElement | null>(null);
  const barRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const bars = getWeekDayBars(attendance, tasks, activities, completionRate);
  const todayIdx = new Date().getDay();
  const [sel, setSel] = useState(todayIdx);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const id = useId();

  useLayoutEffect(() => {
    const place = () => {
      const c = cardRef.current;
      const b = barRefs.current[sel];
      const t = tipRef.current;
      if (!c || !b || !t) return;
      const cr = c.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      setPos({
        x: br.left + br.width / 2 - cr.left - t.offsetWidth / 2,
        y: br.top - cr.top - t.offsetHeight - 10,
      });
    };
    place();
    const c = cardRef.current;
    if (!c || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(place);
    ro.observe(c);
    return () => ro.disconnect();
  }, [sel, completionRate, attendance.length, tasks.length, activities.length]);

  const b = bars[sel] ?? bars[0];
  return (
    <motion.section
      ref={(el: HTMLElement | null) => {
        cardRef.current = el;
      }}
      variants={fyCardV}
      aria-labelledby={`${id}-h`}
      className="relative flex min-w-0 flex-col rounded-[20px] bg-[var(--card)] p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id={`${id}-h`}
          className="text-[18px] font-medium tracking-[-0.02em] text-[var(--foreground)]"
        >
          Weekly Activity
        </h2>
        <span className="rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--fy-text)]">
          {completionRate}% done
        </span>
      </div>
      <ol className="mt-5 grid min-h-[165px] flex-1 grid-cols-7 gap-2 sm:gap-3">
        {bars.map((bar, i) => (
          <li key={bar.full} className="grid min-w-0 grid-rows-[1fr_auto] gap-2.5">
            <button
              ref={(el) => {
                barRefs.current[i] = el;
              }}
              type="button"
              aria-label={`${bar.full}, ${bar.v}%`}
              aria-pressed={sel === i}
              onPointerEnter={() => setSel(i)}
              onFocus={() => setSel(i)}
              onClick={() => setSel(i)}
              style={{ height: `${bar.visualHeight}%` }}
              className={`fy-focus relative w-full self-end overflow-hidden rounded-full cursor-pointer ${
                bar.kind === "empty" ? "min-h-3" : "min-h-8"
              }`}
            >
              <motion.span
                initial={{ y: "101%" }}
                animate={{ y: "0%" }}
                transition={{
                  duration: 0.9,
                  ease: FY_E_P4,
                  delay: 0.25 + i * 0.06,
                }}
                className={`absolute inset-0 rounded-[inherit] transition-[filter] hover:brightness-110 ${
                  bar.kind === "plan"
                    ? "fy-hatch"
                    : bar.kind === "empty"
                      ? "bg-neutral-200/80 dark:bg-neutral-800"
                      : bar.kind === "mid"
                        ? "bg-[var(--fy-700)]"
                        : bar.kind === "light"
                          ? "bg-[var(--fy-400)]"
                          : "bg-[var(--fy-strong)]"
                }`}
              />
            </button>
            <span
              aria-hidden="true"
              className={`text-center text-xs sm:text-sm ${
                sel === i
                  ? "font-semibold text-[var(--foreground)]"
                  : "text-[var(--fy-faint)]"
              }`}
            >
              {bar.d}
            </span>
          </li>
        ))}
      </ol>
      <motion.div
        ref={tipRef}
        aria-hidden="true"
        animate={{ x: pos.x, y: pos.y }}
        transition={{ duration: 0.35, ease: FY_E_OUT }}
        className="fy-stem pointer-events-none absolute left-0 top-0 z-[2] whitespace-nowrap rounded-[7px] bg-[var(--card)] px-2 py-[3px] text-[11px] font-semibold text-[var(--foreground)] shadow-[0_0_0_1px_var(--border),0_6px_16px_-8px_rgb(19_26_21/0.35)]"
      >
        {b.kind === "plan" ? "Planned " : b.isToday ? "Today " : ""}
        {b.v}%
      </motion.div>
    </motion.section>
  );
}

function TaskProgressGauge({
  completed,
  inProgress,
  pending,
}: {
  completed: number;
  inProgress: number;
  pending: number;
}) {
  const raw = useId();
  const pid = `fy-intern-hatch-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const total = completed + inProgress + pending || 1;
  const pct = useFernlyCountUp(Math.round((completed / total) * 100), {
    duration: 1.1,
    delay: 0.3,
  });

  const share = (n: number) => (n / total) * 100;
  let at = 0;
  const segs = (
    [
      { k: "ended", len: share(completed), color: "var(--fy-700)" },
      { k: "running", len: share(inProgress), color: "var(--fy-strong)" },
      { k: "pending", len: share(pending), color: `url(#${pid})` },
    ] as const
  ).map((s) => {
    const res = { ...s, off: -at };
    at += s.len;
    return res;
  });

  const D = "M32 120a98 98 0 0 1 196 0";

  return (
    <motion.section
      variants={fyCardV}
      className="flex flex-col rounded-[20px] bg-[var(--card)] p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
    >
      <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[var(--foreground)]">
        Task Progress
      </h2>
      <div className="relative mx-auto mt-3 grid w-full max-w-[270px] flex-1 place-items-end">
        <svg
          viewBox="0 0 260 142"
          className="h-auto w-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <pattern id={pid} patternUnits="userSpaceOnUse" width="8" height="8">
              <rect width="8" height="8" style={{ fill: "var(--card)" }} />
              <path
                d="M-2 2l4-4M0 8l8-8M6 10l4-4"
                style={{ stroke: "var(--fy-hatch)", strokeWidth: 2 }}
              />
            </pattern>
          </defs>
          <path
            d={D}
            pathLength={100}
            fill="none"
            strokeWidth={42}
            strokeLinecap="round"
            style={{ stroke: "var(--muted)" }}
          />
          {[...segs].reverse().map((s, i) => (
            <motion.path
              key={s.k}
              d={D}
              pathLength={100}
              fill="none"
              strokeWidth={42}
              strokeLinecap="round"
              style={{ stroke: s.color }}
              initial={{ strokeDasharray: "0 100", strokeDashoffset: 0, opacity: 0 }}
              animate={{
                strokeDasharray: `${s.len} 100`,
                strokeDashoffset: s.off,
                opacity: s.len < 0.5 ? 0 : 1,
              }}
              transition={{
                duration: 1.1,
                ease: FY_E_INOUT,
                delay: 0.3 + (2 - i) * 0.08,
              }}
            />
          ))}
        </svg>
        <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
          <span className="text-[40px] font-semibold leading-none tracking-[-0.05em] text-[var(--foreground)]">
            {Math.round(pct)}%
          </span>
          <span className="mt-1 text-[12.5px] text-[var(--muted-foreground)]">
            Tasks Completed
          </span>
        </p>
      </div>
      <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[12.5px] text-[var(--muted-foreground)]">
        <li className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded-full bg-[var(--fy-700)]" />
          Completed ({completed})
        </li>
        <li className="inline-flex items-center gap-2">
          <span className="h-3.5 w-3.5 rounded-full bg-[var(--fy-strong)]" />
          In Progress ({inProgress})
        </li>
        <li className="inline-flex items-center gap-2">
          <span className="fy-sw-hatch h-3.5 w-3.5 rounded-full" />
          Pending ({pending})
        </li>
      </ul>
    </motion.section>
  );
}

export function InternOverviewView({
  profile,
  tasks,
  projects,
  schedule,
  attendance = [],
  activities = [],
  onSelectTab,
  onOpenTaskModal,
  onOpenProjectModal,
}: InternOverviewViewProps) {
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = profile.name ? profile.name.split(" ")[0] : "Intern";

  const priorityTasks = tasks.filter((task) => {
    const status: string = task.status;
    return status === "Not Started" || status === "In Progress" || status === "To Do";
  });
  const hasReviewPending = tasks.some((task) => task.status === "Under Review");
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "Completed").length;
  const inProgressTasks = tasks.filter(
    (t) => t.status === "In Progress" || t.status === "Under Review"
  ).length;
  const pendingTasks = tasks.filter(
    (t) => t.status === "Not Started" || (t.status as string) === "To Do"
  ).length;
  const completionRate = totalTasks
    ? Math.round((completedTasks / totalTasks) * 100)
    : 0;

  return (
    <div className="space-y-5">
      {/* Fernly Header + Magnetic CTAs */}
      <div className="mb-2 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex w-full items-center justify-between gap-3 sm:w-auto">
          <div>
            <FernlyRiseTitle text={`${greeting}, ${firstName}`} />
            <motion.p
              variants={fyFileV}
              className="mt-1.5 text-sm text-[var(--muted-foreground)]"
            >
              {profile.role || "Intern Engineer"} · Everything you’re shipping in one calm workspace.
            </motion.p>
          </div>
          <div className="xl:hidden flex-none">
            <InternMascotBot compact />
          </div>
        </div>
        <motion.div
          variants={fyFileV}
          className="flex w-full flex-wrap items-center gap-3 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none"
        >
          <LiveIstClockPill />
          <FernlyMagnetic
            className="fy-primary"
            onClick={() => onSelectTab("work")}
          >
            <ListTodo className="h-4.5 w-4.5" />
            My Work
          </FernlyMagnetic>
          <FernlyMagnetic
            className="fy-ghost"
            onClick={() => onSelectTab("attendance")}
          >
            <Clock className="h-4.5 w-4.5" />
            Attendance
          </FernlyMagnetic>
        </motion.div>
      </div>

      {/* 4 Fernly Stat Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <FernlyStatCard
          hero
          title="Total Tasks"
          value={totalTasks}
          note={`${projects.length} active projects`}
          onOpen={() => onSelectTab("work")}
        />
        <FernlyStatCard
          title="Completed"
          value={completedTasks}
          note="Verified deliverables"
          onOpen={() => onSelectTab("work")}
        />
        <FernlyStatCard
          title="In Progress"
          value={inProgressTasks}
          note="Active & under review"
          onOpen={() => onSelectTab("work")}
        />
        <FernlyStatCard
          title="Pending"
          value={pendingTasks}
          note="Queued to start"
          onOpen={() => onSelectTab("work")}
        />
      </div>

      {/* Main Bento Grid: Weekly Activity + Upcoming Schedule + Projects */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5 flex flex-col">
          <WeeklyBarsCard
            completionRate={completionRate}
            attendance={attendance}
            tasks={tasks}
            activities={activities}
          />
        </div>

        {/* Upcoming Tasks & Schedule */}
        <motion.section
          variants={fyCardV}
          className="lg:col-span-4 flex flex-col rounded-[20px] bg-[var(--card)] p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[var(--foreground)]">
              Priority Tasks
            </h2>
            <button
              type="button"
              onClick={() => onSelectTab("work")}
              className="fy-chip fy-focus inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-medium text-[var(--foreground)] cursor-pointer"
            >
              View all
            </button>
          </div>
          <ul className="mt-4 grid gap-2.5 flex-1">
            {priorityTasks.slice(0, 4).map((t, i) => (
              <motion.li key={t.id} custom={i} variants={fyRowV}>
                <button
                  type="button"
                  onClick={() => onOpenTaskModal(t)}
                  className="fy-focus flex w-full items-center gap-3 rounded-xl bg-[var(--muted)] p-3 text-left transition-colors hover:bg-[var(--fy-soft)] cursor-pointer"
                >
                  <CheckCircle2 className="h-4.5 w-4.5 flex-none text-[var(--fy-faint)]" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[var(--foreground)]">
                      {t.title}
                    </span>
                    <span className="block text-xs text-[var(--muted-foreground)]">
                      {t.status} · Due {t.dueDate || "TBD"}
                    </span>
                  </span>
                </button>
              </motion.li>
            ))}
            {priorityTasks.length === 0 && (
              <li className="py-8 xl:py-3 text-center">
                <div className="hidden xl:block">
                  <InternMascotBot />
                </div>
                <p className="mt-1 text-xs text-[var(--fy-faint)]">
                  {tasks.length === 0 ? "No tasks assigned yet." : "All caught up"}
                </p>
                {hasReviewPending && (
                  <p className="mt-1 text-xs text-[var(--muted-foreground)]">Submitted tasks are waiting for mentor review.</p>
                )}
              </li>
            )}
          </ul>
        </motion.section>

        {/* Projects & Swirl Quick Card */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          <motion.section
            variants={fyCardV}
            className="flex-1 rounded-[20px] bg-[var(--card)] p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[var(--foreground)]">
                Projects
              </h2>
              <button
                type="button"
                onClick={onOpenProjectModal}
                className="fy-chip fy-focus inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-medium text-[var(--foreground)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                View
              </button>
            </div>
            <ul className="mt-4 grid gap-3">
              {projects.slice(0, 4).map((p, i) => (
                <motion.li
                  key={p.id}
                  custom={i}
                  variants={fyRowV}
                  className="flex items-center gap-3"
                >
                  <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-[var(--fy-soft)] text-[var(--fy-text)]">
                    <FolderKanban className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-[var(--foreground)]">
                      {p.name}
                    </span>
                    <span className="block text-xs text-[var(--fy-faint)]">
                      {p.status} · {p.progress}%
                    </span>
                  </span>
                </motion.li>
              ))}
              {projects.length === 0 && (
                <li className="text-xs text-[var(--fy-faint)]">
                  No projects assigned yet.
                </li>
              )}
            </ul>
          </motion.section>

          <motion.section
            variants={fyCardV}
            className="fy-swirl rounded-[20px] p-5 shadow-[var(--fy-shadow)]"
          >
            <div className="flex items-center gap-2 text-xs uppercase tracking-[0.08em] text-[#cbe9fd]">
              <Calendar className="h-3.5 w-3.5" />
              <span>Upcoming Session</span>
            </div>
            <p className="mt-2.5 text-base font-semibold leading-snug">
              {schedule[0]?.title || "Check Calendar for Upcoming Sessions"}
            </p>
            <p className="mt-1 text-xs text-[#cbe9fd]">
              {schedule[0]
                ? `${schedule[0].date} · ${schedule[0].time}`
                : "Stay synced with project milestones"}
            </p>
            <button
              type="button"
              onClick={() => onSelectTab("calendar")}
              className="mt-4 inline-flex w-full items-center justify-center rounded-full bg-[#f1f8f3] px-4 py-2 text-xs font-semibold text-[var(--fy-950)] hover:bg-[var(--fy-400)] transition-colors cursor-pointer"
            >
              Open Calendar
            </button>
          </motion.section>
        </div>
      </div>

      {/* Bottom Row: Task Progress Gauge */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <TaskProgressGauge
            completed={completedTasks}
            inProgress={inProgressTasks}
            pending={pendingTasks}
          />
        </div>
        <motion.section
          variants={fyCardV}
          className="lg:col-span-7 flex flex-col justify-between rounded-[20px] bg-[var(--card)] p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-medium tracking-[-0.02em] text-[var(--foreground)]">
              Quick Actions
            </h2>
          </div>
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onSelectTab("work")}
              className="fy-focus rounded-2xl bg-[var(--muted)] p-4 text-left hover:bg-[var(--fy-soft)] transition-colors cursor-pointer"
            >
              <p className="text-sm font-semibold text-[var(--foreground)]">
                Submit Deliverable
              </p>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                Upload GitHub &amp; live demo links
              </p>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("attendance")}
              className="fy-focus rounded-2xl bg-[var(--muted)] p-4 text-left hover:bg-[var(--fy-soft)] transition-colors cursor-pointer"
            >
              <p className="text-sm font-semibold text-[var(--foreground)]">
                Check In / Leave
              </p>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                Log daily attendance or request OD
              </p>
            </button>
            <button
              type="button"
              onClick={() => onSelectTab("offer-letter")}
              className="fy-focus rounded-2xl bg-[var(--muted)] p-4 text-left hover:bg-[var(--fy-soft)] transition-colors cursor-pointer"
            >
              <p className="text-sm font-semibold text-[var(--foreground)]">
                Offer Letter
              </p>
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                View &amp; download official credentials
              </p>
            </button>
          </div>
        </motion.section>
      </div>
    </div>
  );
}
