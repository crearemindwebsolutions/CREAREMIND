import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Plus,
  Radio,
  Receipt,
  Search,
  Users,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { subscribeLivePresence, type LivePresenceUser } from "@/lib/live-presence";
import type { ClientInquiry } from "@/lib/inquiries";
import type { AdminProject } from "@/lib/admin-projects";
import type { AdminInvoice } from "@/lib/admin-invoices";
import {
  FY_INOUT,
  FY_OUT,
  FY_P4,
  FernlyCard,
  FernlyCountUp,
  FernlyMagnetic,
  FernlyRiseTitle,
  fyCardV,
  fyFileV,
  fyRowV,
  useFernlyCountUp,
} from "@/components/admin/corbel-theme";

interface AdminAnalyticsViewProps {
  inquiries: ClientInquiry[];
  projects: AdminProject[];
  invoices: AdminInvoice[];
  onNavigateTab: (tabId: string) => void;
}

const PICO_CLASSES = ["fy-pico-api", "fy-pico-flow", "fy-pico-dash", "fy-pico-speed", "fy-pico-qa"] as const;
const AVATAR_TINTS = ["#dbeafe", "#e0e7ff", "#f1f5f9", "#e2e8f0", "#cbd5e1"];

function StatCard({
  title,
  value,
  prefix = "",
  suffix = "",
  note,
  trend,
  hero,
  area,
  onOpen,
}: {
  title: string;
  value: number;
  prefix?: string;
  suffix?: string;
  note: string;
  trend?: number;
  hero?: boolean;
  area: string;
  onOpen: () => void;
}) {
  return (
    <FernlyCard
      area={area}
      lift
      className={`flex min-h-[150px] flex-col xl:min-h-[164px] ${hero ? "fy-hero" : ""}`}
    >
      <div className="flex items-start justify-between gap-2.5">
        <h2 className="text-[14.5px] font-medium tracking-[-0.015em] sm:text-[16.5px]">{title}</h2>
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open ${title}`}
          className={`fy-focus grid h-[30px] w-[30px] flex-none place-items-center rounded-full transition-[transform,background-color,color] duration-300 [transition-timing-function:cubic-bezier(.22,1,.36,1)] hover:rotate-45 sm:h-[38px] sm:w-[38px] cursor-pointer ${
            hero
              ? "bg-[#f1f6ff] text-[var(--fy-950)] hover:bg-[var(--fy-400)]"
              : "shadow-[inset_0_0_0_1.5px_currentColor] hover:bg-foreground hover:text-card"
          }`}
        >
          <ArrowUpRight className="h-4 w-4 sm:h-5 sm:w-5" />
        </button>
      </div>
      <p className="mb-2 mt-auto pt-3 text-[34px] font-semibold leading-none tracking-[-0.04em] sm:text-[42px]">
        <FernlyCountUp value={value} prefix={prefix} suffix={suffix} />
      </p>
      <p
        className={`flex items-center gap-2 text-[11.5px] sm:text-[13px] ${
          hero ? "text-[#dbeafe]" : trend === undefined ? "text-[var(--fy-text)]" : "text-muted-foreground"
        }`}
      >
        {trend !== undefined ? (
          <span className="inline-flex items-center gap-px rounded-[5px] px-1 text-[10.5px] leading-4 shadow-[inset_0_0_0_1px_currentColor]">
            {trend}
            <ChevronUp className="h-2.5 w-2.5" strokeWidth={2.6} />
          </span>
        ) : null}
        {note}
      </p>
    </FernlyCard>
  );
}

function BarsCard({ inquiries, invoices }: { inquiries: ClientInquiry[]; invoices: AdminInvoice[] }) {
  const cardRef = useRef<HTMLElement | null>(null);
  const barRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const [sel, setSel] = useState(5);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);
  const id = useId();

  const bars = useMemo(() => {
    const monthNames = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
    const fullNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const now = new Date();
    const items = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const inqCount = inquiries.filter((inq) => {
        const dt = new Date(inq.timestamp || inq.createdAt);
        return dt.getFullYear() === y && dt.getMonth() === m;
      }).length;
      const revTotal = invoices
        .filter((inv) => {
          const dt = new Date(inv.issueDate || inv.createdAt);
          return dt.getFullYear() === y && dt.getMonth() === m;
        })
        .reduce((s, inv) => s + (inv.total || 0), 0);
      items.push({
        d: monthNames[m],
        full: fullNames[m],
        inquiries: inqCount,
        revenue: revTotal,
        raw: revTotal > 0 ? revTotal : inqCount * 20,
      });
    }
    const maxRaw = Math.max(1, ...items.map((x) => x.raw));
    return items.map((x, idx) => ({
      ...x,
      v: x.raw > 0 ? Math.max(32, Math.round((x.raw / maxRaw) * 96)) : 45,
      kind: (x.raw === 0 ? "plan" : idx === 6 ? "dark" : idx % 2 === 0 ? "light" : "mid") as
        | "plan"
        | "mid"
        | "light"
        | "dark",
    }));
  }, [inquiries, invoices]);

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
        y: br.top - cr.top - t.offsetHeight - 12,
      });
    };
    place();
    const c = cardRef.current;
    if (!c || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(place);
    ro.observe(c);
    return () => ro.disconnect();
  }, [sel, ready, bars]);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 600);
    return () => window.clearTimeout(t);
  }, []);

  const b = bars[sel] ?? bars[0];

  return (
    <motion.section
      ref={(el: HTMLElement | null) => {
        cardRef.current = el;
      }}
      variants={fyCardV}
      style={{ gridArea: "an" }}
      aria-labelledby={`${id}-h`}
      className="relative flex min-w-0 flex-col rounded-[20px] bg-card p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
    >
      <h2 id={`${id}-h`} className="text-[18px] font-medium tracking-[-0.02em]">
        Pipeline Analytics
      </h2>
      <ol className="mt-5 grid min-h-[170px] flex-1 grid-cols-7 gap-2 sm:gap-3 xl:min-h-[150px]">
        {bars.map((bar, i) => (
          <li key={`${bar.full}-${i}`} className="grid min-w-0 grid-rows-[1fr_auto] gap-2.5">
            <button
              ref={(el) => {
                barRefs.current[i] = el;
              }}
              type="button"
              aria-label={`${bar.full}, ${bar.inquiries} inquiries`}
              aria-pressed={sel === i}
              onPointerEnter={() => setSel(i)}
              onFocus={() => setSel(i)}
              onClick={() => setSel(i)}
              style={{ height: `${bar.v}%` }}
              className="fy-focus relative min-h-10 w-full self-end overflow-hidden rounded-full cursor-pointer [-webkit-tap-highlight-color:transparent]"
            >
              <motion.span
                initial={{ y: "101%" }}
                animate={{ y: "0%" }}
                transition={{ duration: 0.9, ease: FY_P4, delay: 0.3 + i * 0.06 }}
                className={`absolute inset-0 rounded-[inherit] transition-[filter] hover:brightness-110 ${
                  bar.kind === "plan"
                    ? "fy-hatch"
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
              className={`text-center text-sm ${
                sel === i ? "font-semibold text-foreground" : "text-[var(--fy-faint)]"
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
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ x: pos.x, y: pos.y, opacity: ready ? 1 : 0, scale: ready ? 1 : 0.8 }}
        transition={{
          x: { duration: 0.4, ease: FY_OUT },
          y: { duration: 0.4, ease: FY_OUT },
          opacity: { duration: 0.25 },
          scale: { type: "spring", bounce: 0, duration: 0.4 },
        }}
        className="fy-stem pointer-events-none absolute left-0 top-0 z-[2] whitespace-nowrap rounded-[7px] bg-card px-2 py-[3px] text-[11px] font-semibold shadow-[0_0_0_1px_var(--border),0_6px_16px_-8px_rgb(19_26_21/0.35)]"
      >
        {b.revenue > 0 ? `₹${b.revenue.toLocaleString("en-IN")}` : `${b.inquiries} leads`}
      </motion.div>
    </motion.section>
  );
}

function Gauge({
  completed,
  running,
  pending,
}: {
  completed: number;
  running: number;
  pending: number;
}) {
  const raw = useId();
  const pid = `fy-hatch-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const total = completed + running + pending;
  const share = (val: number) => (total ? (val / total) * 100 : val === pending ? 100 : 0);
  const pct = useFernlyCountUp(total ? Math.round((completed / total) * 100) : 0, {
    duration: 1.2,
    delay: 0.35,
  });
  let at = 0;
  const segs = (
    [
      { k: "ended", val: completed },
      { k: "running", val: running },
      { k: "pending", val: pending },
    ] as const
  ).map((item) => {
    const len = share(item.val);
    const s = { k: item.k, len, off: -at };
    at += len;
    return s;
  });
  const stroke = {
    ended: "var(--fy-700)",
    running: "var(--fy-strong)",
    pending: `url(#${pid})`,
  };
  const D = "M32 120a98 98 0 0 1 196 0";

  return (
    <div className="relative mx-auto mt-3 grid w-full max-w-[290px] flex-1 place-items-end">
      <svg viewBox="0 0 260 142" className="h-auto w-full overflow-visible" aria-hidden="true">
        <defs>
          <pattern id={pid} patternUnits="userSpaceOnUse" width="8" height="8">
            <rect width="8" height="8" style={{ fill: "var(--card)" }} />
            <path d="M-2 2l4-4M0 8l8-8M6 10l4-4" style={{ stroke: "var(--fy-hatch)", strokeWidth: 2 }} />
          </pattern>
        </defs>
        <path
          d={D}
          pathLength={100}
          fill="none"
          strokeWidth={44}
          strokeLinecap="round"
          style={{ stroke: "var(--muted)" }}
        />
        {[...segs].reverse().map((s, i) => (
          <motion.path
            key={s.k}
            d={D}
            pathLength={100}
            fill="none"
            strokeWidth={44}
            strokeLinecap="round"
            style={{ stroke: stroke[s.k] }}
            initial={{ strokeDasharray: "0 100", strokeDashoffset: 0, opacity: 0 }}
            animate={{
              strokeDasharray: `${s.len} 100`,
              strokeDashoffset: s.off,
              opacity: s.len < 0.5 ? 0 : 1,
            }}
            transition={{ duration: 1.2, ease: FY_INOUT, delay: 0.35 + (2 - i) * 0.08 }}
          />
        ))}
      </svg>
      <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
        <span className="text-[42px] font-semibold leading-none tracking-[-0.05em] xl:text-[46px]">
          {Math.round(pct)}%
        </span>
        <span className="mt-1 text-[13px] text-muted-foreground">Inquiries Engaged</span>
      </p>
    </div>
  );
}

export function AdminAnalyticsView({
  inquiries,
  projects,
  invoices,
  onNavigateTab,
}: AdminAnalyticsViewProps) {
  const totalInquiries = inquiries.length;
  const newInquiries = inquiries.filter((i) => i.status === "New").length;
  const engagedInquiries = totalInquiries - newInquiries;
  const activeProjects = projects.filter(
    (p) => p.stage !== "Completed" && p.stage !== "Maintenance"
  ).length;
  const completedProjects = projects.filter(
    (p) => p.stage === "Completed" || p.stage === "Maintenance"
  ).length;
  const totalInvoiced = invoices.reduce((acc, inv) => acc + (inv.total || 0), 0);
  const totalCollected = invoices.reduce((acc, inv) => acc + (inv.amountPaid || 0), 0);

  const [liveUsers, setLiveUsers] = useState<LivePresenceUser[]>([]);
  const [showLiveDetails, setShowLiveDetails] = useState(false);

  useEffect(() => {
    return subscribeLivePresence(setLiveUsers);
  }, []);

  const liveCounts = useMemo(() => {
    let interns = 0;
    let admins = 0;
    let customers = 0;
    let guests = 0;
    const byPath = new Map<string, number>();

    for (const u of liveUsers) {
      if (u.role === "Intern") interns++;
      else if (u.role === "Admin" || u.role === "Super Admin") admins++;
      else if (u.email) customers++;
      else guests++;

      const routeKey = u.path || "/";
      byPath.set(routeKey, (byPath.get(routeKey) || 0) + 1);
    }

    const topPages = Array.from(byPath.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return { interns, admins, customers, guests, topPages };
  }, [liveUsers]);

  return (
    <div className="lg:flex lg:min-h-full lg:flex-col">
      {/* Fernly ViewHead */}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 px-1 sm:mb-6 sm:px-0">
        <div>
          <FernlyRiseTitle text="Dashboard" id="fy-h-dashboard" />
          <motion.p variants={fyFileV} className="mt-1.5 text-muted-foreground">
            Real-time inquiries, project milestones, and billing in one calm place.
          </motion.p>
        </div>
        <motion.div
          variants={fyFileV}
          className="flex w-full flex-wrap gap-3 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none"
        >
          <FernlyMagnetic className="fy-primary" onClick={() => onNavigateTab("invoices")}>
            <Plus className="h-5 w-5" />
            New Invoice
          </FernlyMagnetic>
          <FernlyMagnetic className="fy-ghost" onClick={() => onNavigateTab("projects")}>
            <Plus className="h-4 w-4" />
            Projects
          </FernlyMagnetic>
        </motion.div>
      </div>

      {/* Live Users Now Strip (Supabase Realtime Presence - 0 DB egress) */}
      <motion.section
        variants={fyCardV}
        aria-label="Live users online right now"
        className="mb-4 rounded-[20px] border border-emerald-200/80 bg-white/95 p-4 shadow-[var(--fy-shadow)] sm:mb-5 sm:px-5 sm:py-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="relative flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <Radio className="h-5 w-5" />
              <span className="absolute -right-1 -top-1 flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-500" />
              </span>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                  Live Users Now
                </span>
                <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  REALTIME
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums sm:text-3xl">
                  {liveUsers.length}
                </span>
                <span className="text-xs text-muted-foreground">
                  {liveUsers.length === 1 ? "person" : "people"} currently active on the site
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200/80 px-3 py-1 text-xs font-medium text-blue-800">
              Interns: <b className="tabular-nums">{liveCounts.interns}</b>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 border border-purple-200/80 px-3 py-1 text-xs font-medium text-purple-800">
              Admins: <b className="tabular-nums">{liveCounts.admins}</b>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 border border-neutral-200 px-3 py-1 text-xs font-medium text-neutral-700">
              Users / Guests: <b className="tabular-nums">{liveCounts.customers + liveCounts.guests}</b>
            </span>
            <button
              type="button"
              onClick={() => setShowLiveDetails((v) => !v)}
              className="fy-chip fy-focus inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold cursor-pointer"
            >
              <Users className="h-3.5 w-3.5" />
              {showLiveDetails ? "Hide Details" : "View Active"}
              {showLiveDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        {liveCounts.topPages.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-neutral-100 pt-2.5">
            <span className="text-[11px] font-medium text-muted-foreground mr-1">Active pages:</span>
            {liveCounts.topPages.map(([routePath, count]) => (
              <span
                key={routePath}
                className="inline-flex items-center gap-1 rounded-md bg-neutral-100/90 px-2 py-0.5 text-[11px] font-mono text-neutral-700"
              >
                {routePath}
                <b className="text-emerald-700">({count})</b>
              </span>
            ))}
          </div>
        )}

        {showLiveDetails && (
          <div className="mt-3 max-h-56 overflow-y-auto rounded-xl border border-neutral-200/80 bg-neutral-50/70 p-2.5">
            {liveUsers.length === 0 ? (
              <p className="py-3 text-center text-xs text-muted-foreground">
                Connecting to live presence channel...
              </p>
            ) : (
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {liveUsers.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs border border-neutral-200/70"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {u.name || u.email || "Anonymous Visitor"}
                      </p>
                      <p className="truncate text-[11px] text-muted-foreground font-mono">
                        {u.email ? `${u.email} · ${u.path}` : u.path}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        u.role === "Intern"
                          ? "bg-blue-50 text-blue-700 border border-blue-200"
                          : u.role === "Admin" || u.role === "Super Admin"
                            ? "bg-purple-50 text-purple-700 border border-purple-200"
                            : "bg-neutral-100 text-neutral-700 border border-neutral-200"
                      }`}
                    >
                      {u.role}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </motion.section>

      {/* Fernly 12-column Bento Grid */}
      <div className="fy-grid">
        <StatCard
          area="s1"
          hero
          title="Total Inquiries"
          value={totalInquiries}
          trend={newInquiries}
          note={newInquiries > 0 ? `${newInquiries} awaiting reply` : "All caught up"}
          onOpen={() => onNavigateTab("inquiries")}
        />
        <StatCard
          area="s2"
          title="Active Projects"
          value={activeProjects}
          trend={completedProjects}
          note={`of ${projects.length} total`}
          onOpen={() => onNavigateTab("projects")}
        />
        <StatCard
          area="s3"
          title="Gross Invoiced"
          value={totalInvoiced}
          prefix="₹"
          note={`₹${totalCollected.toLocaleString("en-IN")} collected`}
          onOpen={() => onNavigateTab("invoices")}
        />
        <StatCard
          area="s4"
          title="Engaged Leads"
          value={engagedInquiries}
          note={
            totalInquiries > 0
              ? `${Math.round((engagedInquiries / totalInquiries) * 100)}% conversion rate`
              : "Awaiting incoming leads"
          }
          onOpen={() => onNavigateTab("seo")}
        />

        <BarsCard inquiries={inquiries} invoices={invoices} />

        {/* Reminders / Quick Dispatch */}
        <FernlyCard area="re" className="flex flex-col" label="Quick dispatch">
          <h2 className="text-[18px] font-medium tracking-[-0.02em]">Quick Dispatch</h2>
          <p className="mt-5 text-[20px] font-semibold leading-[1.2] tracking-[-0.025em] text-[var(--fy-text)]">
            Client Quotations &amp; SEO
          </p>
          <p className="mb-5 mt-2 text-[14px] text-muted-foreground">
            Send tax invoices, update milestone progress, or inspect Google SERP previews.
          </p>
          <button
            type="button"
            onClick={() => onNavigateTab("seo")}
            className="fy-focus fy-primary mt-auto inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-medium"
          >
            <Search className="h-4 w-4" />
            Open SEO Console
          </button>
        </FernlyCard>

        {/* Right Side Column: Projects + Live Swirl Card */}
        <div className="fy-side">
          <FernlyCard area="pr" className="fy-grow flex flex-col" label="Projects">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[18px] font-medium tracking-[-0.02em]">Projects</h2>
              <button
                type="button"
                onClick={() => onNavigateTab("projects")}
                className="fy-chip fy-focus inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium"
              >
                <Plus className="h-[15px] w-[15px]" />
                Manage
              </button>
            </div>
            <ul className="fy-scroll mt-4 grid max-h-[244px] gap-3.5 overflow-y-auto pr-1">
              {projects.length === 0 ? (
                <li className="text-[13.5px] text-[var(--fy-faint)] py-4">
                  No active projects yet. Create one in Projects &amp; Milestones.
                </li>
              ) : (
                projects.slice(0, 5).map((p, i) => (
                  <motion.li
                    key={p.id}
                    custom={i}
                    variants={fyRowV}
                    className="flex items-center gap-3.5"
                  >
                    <span aria-hidden="true" className={`fy-pico ${PICO_CLASSES[i % PICO_CLASSES.length]}`} />
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-medium leading-[1.3]">
                        {p.name}
                      </span>
                      <span className="block text-xs text-[var(--fy-faint)]">
                        Stage: {p.stage}
                      </span>
                    </span>
                  </motion.li>
                ))
              )}
            </ul>
          </FernlyCard>

          <motion.section
            variants={fyCardV}
            style={{ gridArea: "tr" }}
            aria-label="Billing summary"
            className="fy-swirl flex min-h-[200px] flex-col rounded-[20px] p-[18px] shadow-[var(--fy-shadow)] sm:p-5"
          >
            <h2 className="text-[18px] font-medium tracking-[-0.02em]">Billing &amp; Invoices</h2>
            <p className="mt-auto pt-3 text-center text-[34px] font-semibold tracking-[-0.03em] xl:text-[38px]">
              ₹{totalInvoiced.toLocaleString("en-IN")}
            </p>
            <p className="mt-1 text-center text-xs text-white/75">
              {invoices.length} issued · ₹{totalCollected.toLocaleString("en-IN")} collected
            </p>
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => onNavigateTab("invoices")}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-white/15 px-5 text-sm font-medium text-white hover:bg-white/25 transition-colors cursor-pointer"
              >
                <Receipt className="h-4 w-4" />
                Open Invoices
              </button>
            </div>
          </motion.section>
        </div>

        {/* Recent Inquiries (Fernly Team Collaboration card style) */}
        <FernlyCard area="tm" label="Recent Inquiries">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[18px] font-medium tracking-[-0.02em]">Recent Inquiries</h2>
            <button
              type="button"
              onClick={() => onNavigateTab("inquiries")}
              className="fy-chip fy-focus inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium"
            >
              View All
            </button>
          </div>
          <ul className="mt-4 grid gap-3">
            {inquiries.length === 0 ? (
              <li className="text-[13.5px] text-[var(--fy-faint)] py-4">
                No client inquiries submitted yet.
              </li>
            ) : (
              inquiries.slice(0, 4).map((inq, i) => {
                const initials = (inq.name || "C")
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((w) => w[0].toUpperCase())
                  .join("");
                const pillCls =
                  inq.status === "New"
                    ? "text-[var(--fy-rose)] bg-[var(--fy-rose-bg)]"
                    : inq.status === "In Progress" || inq.status === "Contacted"
                      ? "text-[var(--fy-amber)] bg-[var(--fy-amber-bg)]"
                      : "text-[var(--fy-text)] bg-[var(--fy-soft)]";
                return (
                  <motion.li
                    key={inq.id}
                    custom={i + 2}
                    variants={fyRowV}
                    className="flex items-center gap-3.5"
                  >
                    <span
                      aria-hidden="true"
                      className="grid h-[42px] w-[42px] flex-none place-items-center rounded-full text-xs font-semibold text-[#131a15]"
                      style={{ background: AVATAR_TINTS[i % AVATAR_TINTS.length] }}
                    >
                      {initials}
                    </span>
                    <span className="grid min-w-0 flex-1">
                      <span className="text-[15px] font-medium truncate">{inq.name}</span>
                      <span className="truncate text-[12.5px] text-[var(--fy-faint)]">
                        Requested <b className="font-semibold text-foreground">{inq.service || "General Inquiry"}</b>
                      </span>
                    </span>
                    <span
                      className={`flex-none rounded-md px-2 py-0.5 text-[11px] font-medium shadow-[inset_0_0_0_1px_currentColor] ${pillCls}`}
                    >
                      {inq.status}
                    </span>
                  </motion.li>
                );
              })
            )}
          </ul>
        </FernlyCard>

        {/* Project / Inquiry Progress Gauge */}
        <FernlyCard area="pg" className="flex flex-col" label="Inquiry progress">
          <h2 className="text-[18px] font-medium tracking-[-0.02em]">Pipeline Progress</h2>
          <Gauge completed={engagedInquiries} running={activeProjects} pending={newInquiries} />
          <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-[13px] text-muted-foreground">
            <li className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="h-4 w-4 rounded-full bg-[var(--fy-700)]" />
              Engaged
            </li>
            <li className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="h-4 w-4 rounded-full bg-[var(--fy-strong)]" />
              Active
            </li>
            <li className="inline-flex items-center gap-2">
              <span aria-hidden="true" className="fy-sw-hatch h-4 w-4 rounded-full" />
              New
            </li>
          </ul>
        </FernlyCard>
      </div>
    </div>
  );
}
