import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { motion, useAnimate, useReducedMotion } from "motion/react";
import {
  LayoutDashboard,
  SquareCheckBig,
  CalendarDays,
  FolderKanban,
  Users,
  Clock,
  FileCheck2,
  Megaphone,
  Settings,
  LifeBuoy,
  UserRound,
  Flag,
  X,
} from "lucide-react";
import { computeProfileCompletion, type InternProfile } from "@/lib/intern-data";
import { fetchOfferLettersForIntern, getStoredOfferLetters } from "@/lib/offer-letters";
import { FY_E_INOUT, FY_E_OUT } from "./fernly-theme";

export type InternNavTab =
  | "home"
  | "community"
  | "feed"
  | "reels"
  | "work"
  | "calendar"
  | "planner"
  | "projects"
  | "team"
  | "attendance"
  | "rewards"
  | "leave"
  | "offer-letter"
  | "announcements"
  | "profile"
  | "help"
  | "settings";

interface InternSidebarProps {
  currentTab: InternNavTab;
  onSelectTab: (tab: InternNavTab) => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  profile: InternProfile;
  searchPageQuery: string;
  onSearchPageChange: (q: string) => void;
  disabledTabs?: string[];
  openTasksCount?: number;
  completionPct?: number;
  unreadAnnouncementsCount?: number;
}

export function InternSidebar({
  currentTab,
  onSelectTab,
  isOpenMobile,
  onCloseMobile,
  profile,
  searchPageQuery,
  onSearchPageChange: _onSearchPageChange,
  disabledTabs = [],
  openTasksCount = 0,
  completionPct = 0,
  unreadAnnouncementsCount = 0,
}: InternSidebarProps) {
  const reduce = useReducedMotion();
  const [railScope, runRail] = useAnimate<HTMLSpanElement>();
  const btnRefs = useRef<Partial<Record<InternNavTab, HTMLButtonElement | null>>>({});
  const lastY = useRef<number | null>(null);

  const { completionPct: profileStrengthPct, hasAvatar } = computeProfileCompletion(profile);
  const [hasAcceptedOffer, setHasAcceptedOffer] = useState<boolean>(() => {
    const emailLower = (profile?.email || "").trim().toLowerCase();
    return getStoredOfferLetters().some(
      (o) =>
        !o.isDeleted &&
        o.status !== "revoked" &&
        Boolean(o.acceptedByIntern) &&
        (!emailLower || (o.candidateEmail || "").trim().toLowerCase() === emailLower)
    );
  });

  useEffect(() => {
    let active = true;
    const syncOfferAcceptance = () => {
      if (!profile?.email) return;
      fetchOfferLettersForIntern(profile.email, profile.id)
        .then((list) => {
          if (!active) return;
          setHasAcceptedOffer(list.some((o) => Boolean(o.acceptedByIntern)));
        })
        .catch(() => {});
    };
    syncOfferAcceptance();
    window.addEventListener("creare:offer-status-changed", syncOfferAcceptance);
    return () => {
      active = false;
      window.removeEventListener("creare:offer-status-changed", syncOfferAcceptance);
    };
  }, [profile?.email, profile?.id]);

  const highlightProfileAction = !(
    profileStrengthPct === 100 &&
    hasAvatar &&
    hasAcceptedOffer
  );

  const disabledSet = new Set(disabledTabs);
  const q = searchPageQuery.trim().toLowerCase();
  const matchesFilter = (id: string, label: string) =>
    !disabledSet.has(id) && (!q || label.toLowerCase().includes(q));

  const menuItems = [
    { id: "home" as const, label: "Dashboard", icon: LayoutDashboard },
    { id: "work" as const, label: "My Work", icon: SquareCheckBig },
    { id: "calendar" as const, label: "Calendar", icon: CalendarDays },
    { id: "projects" as const, label: "Projects", icon: FolderKanban },
    { id: "team" as const, label: "My Team", icon: Users },
    { id: "attendance" as const, label: "Attendance", icon: Clock },
    { id: "offer-letter" as const, label: "Offer Letter", icon: FileCheck2 },
    { id: "announcements" as const, label: "Announcements", icon: Megaphone },
  ].filter((item) => matchesFilter(item.id, item.label));

  const generalItems = [
    { id: "profile" as const, label: "Profile", icon: UserRound },
    { id: "settings" as const, label: "Settings", icon: Settings },
    { id: "help" as const, label: "Help", icon: LifeBuoy },
  ].filter((item) => matchesFilter(item.id, item.label));

  const groups = [
    { id: "menu", label: "Menu", items: menuItems },
    { id: "general", label: "General", items: generalItems },
  ].filter((g) => g.items.length > 0);

  useLayoutEffect(() => {
    const el = btnRefs.current[currentTab];
    const rail = railScope.current;
    if (!el || !rail) return;
    const y = el.offsetTop + (el.offsetHeight - 36) / 2;
    if (lastY.current === null || reduce) {
      runRail(rail, { y, opacity: 1 }, { duration: 0 });
      if (lastY.current === null && !reduce) {
        runRail(rail, { scaleY: [0, 1] }, { duration: 0.55, delay: 0.25, ease: FY_E_OUT });
      }
    } else {
      runRail(rail, { y }, { duration: 0.45, ease: FY_E_INOUT });
    }
    lastY.current = y;
  }, [currentTab, reduce, runRail, railScope]);

  const navContent = (isMobileDrawer: boolean) => (
    <>
      <div className="flex items-center justify-between gap-3 px-[24px]">
        <Link
          to="/"
          className="flex items-center gap-3 min-w-0 transition-opacity hover:opacity-85"
          onClick={onCloseMobile}
        >
          <span
            role="img"
            aria-label="Creare Mind"
            className="inline-block h-7 w-11 flex-none"
            style={{
              backgroundColor: "#1951fc",
              WebkitMaskImage: "url('/logo-black.png')",
              maskImage: "url('/logo-black.png')",
              WebkitMaskSize: "contain",
              maskSize: "contain",
              WebkitMaskRepeat: "no-repeat",
              maskRepeat: "no-repeat",
              WebkitMaskPosition: "center",
              maskPosition: "center",
            }}
          />
          <div className="min-w-0">
            <span className="block truncate text-[19px] font-semibold tracking-[-0.03em] text-[var(--foreground)]">
              Creare Mind
            </span>
            <span className="block truncate text-[11px] font-medium text-[var(--fy-faint)]">
              Intern Workspace
            </span>
          </div>
        </Link>

        {isMobileDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="fy-focus grid h-9 w-9 place-items-center rounded-full text-[var(--muted-foreground)] hover:bg-[var(--card)] lg:hidden cursor-pointer"
            aria-label="Close menu"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        )}
      </div>

      <div className="relative mt-5 flex-1">
        {!isMobileDrawer && (
          <span
            ref={railScope}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 z-[1] h-9 w-[5px] origin-center rounded-r-md bg-[var(--fy-700)] opacity-0"
          />
        )}
        {groups.map((g, gi) => (
          <nav
            key={g.id}
            aria-label={g.label}
            className={gi ? "mt-5" : ""}
          >
            <p className="px-7 pb-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fy-faint)]">
              {g.label}
            </p>
            <ul>
              {g.items.map((n) => {
                const on = n.id === currentTab;
                const Icon = n.icon;
                const showProfileYellowBorder = n.id === "profile" && highlightProfileAction;
                return (
                  <li key={n.id}>
                    <button
                      ref={
                        !isMobileDrawer
                          ? (el) => {
                              btnRefs.current[n.id] = el;
                            }
                          : undefined
                      }
                      type="button"
                      aria-current={on ? "page" : undefined}
                      onClick={() => {
                        onSelectTab(n.id);
                        onCloseMobile();
                      }}
                      className={`fy-focus-in relative flex items-center gap-3.5 text-left text-[15px] transition-colors duration-200 cursor-pointer ${
                        showProfileYellowBorder
                          ? "mx-3 w-[calc(100%-1.5rem)] rounded-xl border-2 border-amber-400 bg-amber-50/70 px-4 py-1.5"
                          : "w-full px-7 py-2"
                      } ${
                        on
                          ? "font-semibold text-[var(--foreground)]"
                          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      <Icon
                        className={`h-[20px] w-[20px] flex-none transition-colors ${
                          on ? "text-[var(--fy-mark)]" : ""
                        }`}
                        strokeWidth={1.75}
                      />
                      <span className="truncate">{n.label}</span>
                      {showProfileYellowBorder && (
                        <span className="ml-auto rounded-md bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold font-mono text-amber-900">
                          {profileStrengthPct}%
                        </span>
                      )}
                      {n.id === "work" && openTasksCount > 0 && (
                        <motion.span
                          key={openTasksCount}
                          initial={{ scale: 0.7 }}
                          animate={{ scale: 1 }}
                          transition={{ type: "spring", bounce: 0, duration: 0.4 }}
                          className="ml-auto rounded-md bg-[var(--fy-950)] px-[7px] py-0.5 text-[10.5px] font-semibold text-[#f0f7f2]"
                        >
                          {openTasksCount}
                        </motion.span>
                      )}
                      {n.id === "announcements" && unreadAnnouncementsCount > 0 && (
                        <motion.span
                          key={unreadAnnouncementsCount}
                          initial={{ scale: 0.7 }}
                          animate={{ scale: 1 }}
                          transition={{ type: "spring", bounce: 0, duration: 0.4 }}
                          className="ml-auto rounded-md bg-[#1951fc] px-[7px] py-0.5 text-[10.5px] font-semibold text-white"
                        >
                          {unreadAnnouncementsCount}
                        </motion.span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        ))}
      </div>

      {/* Fernly Swirl Sprint Progress Card */}
      <div className="fy-swirl mx-[16px] mt-4 shrink-0 rounded-[20px] px-4 pb-4 pt-[16px]">
        <span className="grid h-[26px] w-[26px] place-items-center rounded-full bg-[#eef6f1] text-[#071a10]">
          <Flag className="h-[14px] w-[14px]" strokeWidth={2} />
        </span>
        <p className="mt-3 text-[17px] font-medium leading-[1.2] tracking-[-0.02em]">
          Internship Sprint
        </p>
        <p className="mt-1.5 text-xs text-[#cbe9fd]">
          {openTasksCount} open {openTasksCount === 1 ? "task" : "tasks"} · {completionPct}% shipped
        </p>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[rgb(238_246_241/0.18)]">
          <motion.div
            className="h-full origin-left rounded-full bg-[#eef6f1]"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: Math.max(0.04, completionPct / 100) }}
            transition={{ duration: 0.9, ease: FY_E_OUT, delay: 0.35 }}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            onSelectTab("work");
            onCloseMobile();
          }}
          className="mt-4 block w-full rounded-full bg-[var(--fy-800)] p-2.5 text-center text-[13px] font-semibold text-inherit transition-colors hover:bg-[var(--fy-700)] focus-visible:outline-none focus-visible:shadow-[0_0_0_2px_#eef6f1] cursor-pointer"
        >
          Open board
        </button>
      </div>
    </>
  );

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-[rgb(13_24_17/0.4)] backdrop-blur-[2px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Mobile Drawer */}
      <aside
        aria-label="Mobile navigation"
        className={`fy-scroll fixed top-2.5 bottom-2.5 left-2.5 z-50 flex w-[256px] flex-col overflow-y-auto overscroll-contain rounded-[26px] bg-[var(--muted)] pb-[18px] pt-[20px] shadow-[var(--fy-pop)] transition-transform duration-200 ease-out lg:hidden ${
          isOpenMobile ? "translate-x-0" : "-translate-x-[120%]"
        }`}
      >
        {navContent(true)}
      </aside>

      {/* Desktop Fernly Sidebar */}
      <motion.aside
        aria-label="Primary"
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, ease: FY_E_OUT }}
        className="fy-scroll hidden h-full w-[232px] flex-none flex-col overflow-y-auto overscroll-contain rounded-[26px] bg-[var(--muted)] pb-[18px] pt-[22px] lg:flex xl:w-[252px]"
      >
        {navContent(false)}
      </motion.aside>
    </>
  );
}
