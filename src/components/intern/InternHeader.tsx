import React, { useState, useRef, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Menu, Bell, Search, ArrowLeftRight } from "lucide-react";
import type { InternAccountOption, InternProfile, AnnouncementItem } from "@/lib/intern-data";
import type { InternNavTab } from "./InternSidebar";
import { FY_E_OUT } from "./fernly-theme";

interface InternHeaderProps {
  currentTab: InternNavTab;
  onSelectTab: (tab: InternNavTab) => void;
  onOpenMobileSidebar: () => void;
  profile: InternProfile;
  announcements: AnnouncementItem[];
  onMarkAnnouncementRead: (id: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  activeAccount?: InternAccountOption | null;
  internAccountsCount?: number;
  onSwitchAccount?: () => void;
}

export function InternHeader({
  currentTab,
  onSelectTab,
  onOpenMobileSidebar,
  profile,
  announcements,
  onMarkAnnouncementRead,
  searchQuery,
  onSearchChange,
  activeAccount,
  internAccountsCount = 0,
  onSwitchAccount,
}: InternHeaderProps) {
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLButtonElement>(null);

  const unreadCount = announcements.filter((a) => a.unread).length;

  const initials =
    (profile.name || "Intern")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0].toUpperCase())
      .join("") || "IN";

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        notifRef.current &&
        !notifRef.current.contains(event.target as Node) &&
        bellRef.current &&
        !bellRef.current.contains(event.target as Node)
      ) {
        setIsNotificationsOpen(false);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape" && isNotificationsOpen) {
        setIsNotificationsOpen(false);
        bellRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [isNotificationsOpen]);

  const placeholder =
    currentTab === "work"
      ? "Search tasks"
      : currentTab === "calendar"
        ? "Search events"
        : currentTab === "projects"
          ? "Search projects"
          : "Search tasks, projects & updates";

  return (
    <motion.header
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: FY_E_OUT, delay: 0.05 }}
      className="relative z-30 flex items-center gap-2 rounded-[22px] bg-[var(--muted)] p-2.5 sm:gap-3 sm:rounded-[26px] sm:px-4 sm:py-3"
    >
      <button
        type="button"
        onClick={onOpenMobileSidebar}
        className="fy-focus grid h-11 w-11 flex-none place-items-center rounded-full bg-[var(--card)] text-[var(--foreground)] lg:hidden cursor-pointer"
        aria-label="Open sidebar"
      >
        <Menu className="h-5 w-5" />
      </button>

      <form
        role="search"
        className="relative min-w-0 flex-1 sm:max-w-[380px]"
        onSubmit={(e) => e.preventDefault()}
      >
        <label htmlFor="fy-intern-search" className="sr-only">
          Search projects, tasks and updates
        </label>
        <Search
          className="pointer-events-none absolute left-4 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[var(--foreground)]"
          aria-hidden="true"
        />
        <input
          id="fy-intern-search"
          type="search"
          autoComplete="off"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onSearchChange("");
          }}
          placeholder={placeholder}
          className="h-11 w-full rounded-full border-0 bg-[var(--card)] pl-11 pr-4 text-[14.5px] text-[var(--foreground)] outline-none placeholder:text-[var(--fy-faint)] focus-visible:shadow-[0_0_0_3px_var(--muted),0_0_0_5px_var(--fy-600)] sm:h-12 sm:pl-12 [&::-webkit-search-cancel-button]:hidden"
        />
      </form>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
        {activeAccount && onSwitchAccount && (
          <button
            type="button"
            onClick={onSwitchAccount}
            title="Switch Intern Account / Domain"
            className="fy-focus inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-[#1951fc]/40 hover:bg-[#1951fc]/5 cursor-pointer"
          >
            <span className="max-w-[100px] sm:max-w-[160px] truncate">{activeAccount.domain}</span>
            <span className="hidden md:inline text-[11px] font-mono text-[var(--muted-foreground)]">
              #{activeAccount.internId}
            </span>
            <ArrowLeftRight className="h-3.5 w-3.5 text-[#1951fc] shrink-0" />
          </button>
        )}
        <div className="sm:relative">
          <motion.button
            ref={bellRef}
            type="button"
            whileHover={{ y: -2 }}
            onClick={() => setIsNotificationsOpen((o) => !o)}
            aria-expanded={isNotificationsOpen}
            aria-label={
              unreadCount > 0
                ? `Notifications, ${unreadCount} unread`
                : "Notifications"
            }
            className="fy-focus relative grid h-11 w-11 place-items-center rounded-full bg-[var(--card)] text-[var(--foreground)] sm:h-12 sm:w-12 cursor-pointer"
          >
            <Bell className="h-5 w-5" strokeWidth={1.8} />
            <AnimatePresence>
              {unreadCount > 0 && (
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  aria-hidden="true"
                  className="absolute right-[11px] top-[10px] h-2 w-2 rounded-full bg-[var(--fy-rose)] shadow-[0_0_0_2px_var(--card)] sm:right-[13px] sm:top-3"
                />
              )}
            </AnimatePresence>
          </motion.button>

          <AnimatePresence>
            {isNotificationsOpen && (
              <motion.div
                ref={notifRef}
                role="dialog"
                aria-label="Notifications"
                initial={{ opacity: 0, scale: 0.92, y: -8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: 0.96,
                  y: -4,
                  transition: { duration: 0.15 },
                }}
                transition={{ type: "spring", bounce: 0, duration: 0.4 }}
                className="fixed inset-x-3 top-[76px] z-50 origin-top-right rounded-[20px] bg-[var(--card)] p-4 shadow-[var(--fy-pop)] sm:absolute sm:inset-x-auto sm:right-[-8px] sm:top-[calc(100%+12px)] sm:w-[360px]"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <p className="font-semibold text-[var(--foreground)]">
                    Announcements &amp; Updates
                  </p>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        announcements.forEach((a) => onMarkAnnouncementRead(a.id))
                      }
                      className="fy-focus rounded-md text-[13px] font-semibold text-[var(--fy-text)] hover:underline underline-offset-[3px] cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                {announcements.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--fy-faint)]">
                    No announcements yet.
                  </p>
                ) : (
                  <ul className="grid gap-1 max-h-72 overflow-y-auto fy-scroll">
                    {announcements.slice(0, 6).map((a, i) => (
                      <motion.li
                        key={a.id}
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{
                          delay: 0.03 + i * 0.03,
                          duration: 0.25,
                          ease: FY_E_OUT,
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onMarkAnnouncementRead(a.id);
                            onSelectTab("community");
                            setIsNotificationsOpen(false);
                          }}
                          className={`fy-focus flex w-full items-start gap-3 rounded-[14px] p-2.5 text-left text-[13px] leading-[1.4] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] cursor-pointer ${
                            a.unread ? "bg-[var(--fy-soft)]" : ""
                          }`}
                        >
                          <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[#cbe9fd] text-[11px] font-bold text-[#03195b]">
                            CM
                          </span>
                          <span className="min-w-0 flex-1">
                            <b className="block truncate font-semibold text-[var(--foreground)]">
                              {a.title}
                            </b>
                            <span className="line-clamp-2 text-xs">
                              {a.message}
                            </span>
                            <span className="mt-0.5 block text-[11px] text-[var(--fy-faint)]">
                              {a.date}
                            </span>
                          </span>
                        </button>
                      </motion.li>
                    ))}
                  </ul>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={() => onSelectTab("profile")}
          aria-label={`Account profile for ${profile.name}`}
          className="fy-focus hidden items-center gap-3 rounded-full py-0.5 pl-0.5 pr-1.5 text-left sm:flex cursor-pointer"
        >
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={profile.name}
              className="h-11 w-11 flex-none rounded-full object-cover border border-black/10"
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid h-11 w-11 flex-none place-items-center rounded-full bg-[#f4c9b4] text-[13px] font-semibold tracking-[0.02em] text-[#131a15]"
            >
              {initials}
            </span>
          )}
          <span className="hidden xl:grid">
            <span className="max-w-[170px] truncate text-[14.5px] font-medium leading-tight text-[var(--foreground)]">
              {profile.name}
            </span>
            <span className="max-w-[170px] truncate text-[12.5px] text-[var(--muted-foreground)]">
              {profile.email}
            </span>
          </span>
        </button>
      </div>
    </motion.header>
  );
}
