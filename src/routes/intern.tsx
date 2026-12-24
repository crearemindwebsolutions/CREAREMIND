import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, useMemo, type CSSProperties } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useSession } from "@/hooks/use-session";
import {
  isInternOrAdmin,
  fetchUsersFromCloud,
  getStoredUsers,
  getUserRoleAsync,
  type ManagedUser,
} from "@/lib/admin-users";
import { useInternStore } from "@/lib/use-intern-store";
import {
  buildInternAccountsForUser,
  type InternAccountOption,
  type InternTask,
  type InternProject,
} from "@/lib/intern-data";
import {
  fetchApplicationsForEmailFromCloud,
  getStoredApplications,
  type InternshipApplication,
} from "@/lib/intern-applications";
import {
  fetchOfferLettersForIntern,
  getStoredOfferLetters,
  type OfferLetterRecord,
} from "@/lib/offer-letters";
import { InternSidebar, type InternNavTab } from "@/components/intern/InternSidebar";
import { InternHeader } from "@/components/intern/InternHeader";
import { InternRewardsView } from "@/components/intern/InternRewardsView";
import { InternOverviewView } from "@/components/intern/InternOverviewView";
import { InternTasksView } from "@/components/intern/InternTasksView";
import { InternProjectsView } from "@/components/intern/InternProjectsView";
import { InternCalendarView } from "@/components/intern/InternCalendarView";
import { InternAttendanceView } from "@/components/intern/InternAttendanceView";
import { InternPerformanceView } from "@/components/intern/InternPerformanceView";
import { InternResourcesView } from "@/components/intern/InternResourcesView";
import { InternAnnouncementsView } from "@/components/intern/InternAnnouncementsView";
import { InternProfileView } from "@/components/intern/InternProfileView";
import { InternHelpView, InternSettingsView } from "@/components/intern/InternHelpView";
import { InternOfferLetterView } from "@/components/intern/InternOfferLetterView";
import { InternTeamView } from "@/components/intern/InternTeamView";
import { InternTaskDetailModal } from "@/components/intern/InternTaskDetailModal";
import { GlassIconReveal } from "@/components/ui/liquid-glass-logo-reveal";
import {
  ADMIN_WHATSAPP_DISPLAY,
  ADMIN_WHATSAPP_NUMBER,
  MULTI_DOMAIN_HOLD_EVENT,
  fetchMultiDomainHoldFromCloud,
  getStoredMultiDomainHold,
  hasMultipleAppliedDomains,
} from "@/lib/intern-domains";
import { isAdminEmail } from "@/lib/admin";
import { isAdminReadOnlyPreview } from "@/lib/admin-impersonation";
import { resolveSingleInternId } from "@/lib/user-id";
import { FERNLY_INTERN_STYLE, fyViewV } from "@/components/intern/fernly-theme";
import {
  ShieldCheck,
  Lock,
  AlertCircle,
  ArrowRight,
  UserX,
  Loader2,
  ArrowLeft,
  Briefcase,
  Award,
  Calendar,
  UserCheck,
  MessageCircle,
} from "lucide-react";

export const Route = createFileRoute("/intern")({
  head: () => ({
    meta: [
      { title: "Intern Workspace — Creare Mind" },
      {
        name: "description",
        content:
          "Official engineering, design, and software development intern workspace for Creare Mind.",
      },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: InternWorkspaceGate,
});

function InternWorkspaceGate() {
  const { user, ready } = useSession();
  const [cachedUsers, setCachedUsers] = useState<ManagedUser[]>(() => getStoredUsers());
  const [isVerifying, setIsVerifying] = useState(true);
  const [cloudRole, setCloudRole] = useState<string | null>(null);

  // Authoritatively sync cloud directory and check user role directly from Supabase
  useEffect(() => {
    const syncCached = () => setCachedUsers(getStoredUsers());
    window.addEventListener("creare_users_updated", syncCached);
    return () => window.removeEventListener("creare_users_updated", syncCached);
  }, []);

  useEffect(() => {
    if (!user?.email) {
      if (ready) setIsVerifying(false);
      return;
    }

    // If user is already confirmed locally (Super Admin or cached Intern/Admin),
    // render immediately and verify cloud role in the background.
    const quickCheck = isInternOrAdmin(user, cachedUsers);
    if (quickCheck.allowed) {
      setIsVerifying(false);
    }

    let isMounted = true;
    const verifyTimer = window.setTimeout(() => {
      if (isMounted) setIsVerifying(false);
    }, 12000);

    getUserRoleAsync(user.email)
      .then((role) => {
        if (isMounted) {
          window.clearTimeout(verifyTimer);
          setCloudRole(role);
          setIsVerifying(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          window.clearTimeout(verifyTimer);
          setIsVerifying(false);
        }
      });

    return () => {
      isMounted = false;
      window.clearTimeout(verifyTimer);
    };
  }, [user?.email, ready]);

  // Visible loading state while auth session or cloud role resolves (never a blank screen)
  if (!ready || isVerifying) {
    return (
      <div className="flex min-h-screen w-full items-center justify-center bg-[#eef2f9] px-4">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-neutral-200/80 bg-white px-7 py-6 shadow-xs text-center">
          <div className="h-7 w-7 animate-spin rounded-full border-2 border-neutral-200 border-t-[#1951fc]" />
          <p className="text-xs font-semibold text-neutral-700">
            Loading Intern Workspace...
          </p>
        </div>
      </div>
    );
  }

  // 1. Not Authenticated: Show friendly authentication required card
  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F7F4] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-neutral-200/80 bg-white p-7 sm:p-8 shadow-xs text-center space-y-6">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-neutral-100 text-neutral-900 ring-1 ring-neutral-200">
            <ShieldCheck className="h-7 w-7 text-neutral-800" />
          </div>

          <div className="space-y-2">
            <h1 className="font-['Plus_Jakarta_Sans',sans-serif] text-xl font-bold tracking-tight text-neutral-900">
              Intern Authentication Required
            </h1>
            <p className="text-xs sm:text-sm text-neutral-500 leading-relaxed">
              The Creare Mind Intern Workspace is restricted to authorized interns and personnel.
              Please sign in with your credentials to proceed.
            </p>
          </div>

          <div className="pt-2 space-y-3">
            <Link
              to="/auth"
              search={{ redirect: "/intern" }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 py-3 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <span>Sign In to Intern Workspace</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              to="/"
              className="inline-block text-xs font-semibold text-neutral-500 hover:text-neutral-900 transition-colors"
            >
              Return to Website
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 2. Authenticated: Check role permission
  const authResult = isInternOrAdmin(user, cachedUsers);
  const isAllowed =
    authResult.allowed ||
    cloudRole === "Intern" ||
    cloudRole === "Admin" ||
    cloudRole === "Super Admin";

  // If user is not appointed as an Intern or Admin: Show access restricted screen
  if (!isAllowed) {
    const userRole = cloudRole || authResult.role || "Customer / Client";

    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F7F4] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-neutral-200/80 bg-white p-7 sm:p-8 shadow-xs text-center space-y-6">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
            <Lock className="h-7 w-7 text-amber-600" />
          </div>

          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200">
              <AlertCircle className="h-3 w-3 text-amber-600" />
              <span>Intern Appointment Required</span>
            </div>

            <h1 className="font-['Plus_Jakarta_Sans',sans-serif] text-xl font-bold tracking-tight text-neutral-900">
              Workspace Access Restricted
            </h1>
            <p className="text-xs sm:text-sm text-neutral-500 leading-relaxed">
              You are signed in as <strong className="text-neutral-800 font-medium">{user.email}</strong> with role <span className="font-semibold text-neutral-700">[{userRole}]</span>.
            </p>
          </div>

          <div className="rounded-xl border border-neutral-100 bg-neutral-50 p-4 text-left text-xs text-neutral-600 space-y-1.5 leading-relaxed">
            <p className="font-semibold text-neutral-800">How to get access:</p>
            <p>
              1. Your account must be appointed as an <strong>Intern</strong> by an administrator in the Creare Mind Admin Panel.
            </p>
            <p>
              2. If you are an accepted intern, please inform your engineering mentor to update your role in <strong>User Management</strong>.
            </p>
          </div>

          <div className="pt-2 space-y-3">
            <Link
              to="/auth"
              search={{ redirect: "/intern" }}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-900 px-4 py-3 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-neutral-800 transition-colors cursor-pointer"
            >
              <span>Sign In with Different Account</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              to="/"
              className="inline-block text-xs font-semibold text-neutral-500 hover:text-neutral-900 transition-colors"
            >
              Return to Website
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const effectiveManagedUser: ManagedUser =
    authResult.managedUser ||
    cachedUsers.find((u) => u.email.toLowerCase() === user.email?.toLowerCase()) || {
      id: user.id ? user.id.slice(0, 8) : "10000001",
      name:
        (user.user_metadata?.full_name as string) ||
        (user.user_metadata?.name as string) ||
        user.email?.split("@")[0] ||
        "Intern",
      email: user.email?.toLowerCase() || "",
      phone: "—",
      provider: (user.app_metadata?.provider === "google" ? "Google OAuth" : "Email / Password") as ManagedUser["provider"],
      role: (cloudRole as ManagedUser["role"]) || "Intern",
      joinedDate: "Recently",
    };

  // 3. Authorized Intern or Admin: Render full Intern Workspace
  return (
    <InternWorkspacePage
      user={user}
      managedUser={effectiveManagedUser}
    />
  );
}

interface InternWorkspacePageProps {
  user: any;
  managedUser: ManagedUser | null;
}

export function InternWorkspacePage({ user, managedUser }: InternWorkspacePageProps) {
  const emailLower = (user?.email || managedUser?.email || "").trim().toLowerCase();
  const isAdminTestMode =
    (managedUser?.role === "Super Admin" ||
      managedUser?.role === "Admin" ||
      isAdminEmail(emailLower)) &&
    !isAdminReadOnlyPreview();

  const [applications, setApplications] = useState<InternshipApplication[]>(() =>
    isAdminTestMode ? [] : getStoredApplications()
  );
  const [offerLetters, setOfferLetters] = useState<OfferLetterRecord[]>(() =>
    isAdminTestMode ? [] : getStoredOfferLetters()
  );
  const [offersLoaded, setOffersLoaded] = useState<boolean>(isAdminTestMode);
  const [dismissedOfferPopup, setDismissedOfferPopup] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<InternAccountOption | null>(null);
  const [multiDomainHold, setMultiDomainHold] = useState<boolean>(() =>
    getStoredMultiDomainHold()
  );

  useEffect(() => {
    if (isAdminTestMode) {
      setMultiDomainHold(false);
      return;
    }
    let active = true;
    const syncHold = () => {
      fetchMultiDomainHoldFromCloud()
        .then((held) => {
          if (active) setMultiDomainHold(held);
        })
        .catch(() => {});
    };
    const onHoldEvent = (e: Event) => {
      if (e instanceof CustomEvent && typeof e.detail === "boolean") {
        setMultiDomainHold(e.detail);
      } else {
        setMultiDomainHold(getStoredMultiDomainHold());
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.includes("multi_domain_hold")) {
        setMultiDomainHold(getStoredMultiDomainHold());
      }
    };
    syncHold();
    window.addEventListener("focus", syncHold);
    window.addEventListener("storage", onStorage);
    window.addEventListener(MULTI_DOMAIN_HOLD_EVENT, onHoldEvent);
    return () => {
      active = false;
      window.removeEventListener("focus", syncHold);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(MULTI_DOMAIN_HOLD_EVENT, onHoldEvent);
    };
  }, [isAdminTestMode]);

  useEffect(() => {
    if (isAdminTestMode) {
      setApplications([]);
      setOfferLetters([]);
      setOffersLoaded(true);
      return;
    }
    const email = (user?.email || managedUser?.email || "").trim().toLowerCase();
    if (!email) return;
    let active = true;
    Promise.all([
      fetchApplicationsForEmailFromCloud(email),
      fetchOfferLettersForIntern(email, managedUser?.id),
    ])
      .then(([apps, offers]) => {
        if (!active) return;
        setApplications(apps);
        setOfferLetters(offers);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setOffersLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [user?.email, managedUser?.email, managedUser?.id, isAdminTestMode]);

  const internAccounts = useMemo(() => {
    if (isAdminTestMode) {
      return [
        {
          accountId: "admin-test-0data",
          internId: resolveSingleInternId(emailLower, managedUser?.id),
          domain: "Test Workspace",
          roleTitle: "Super Admin Test Mode",
          department: "0-Data Sandbox",
          mentorName: "—",
          statusLabel: "0-Data Test Mode",
        } satisfies InternAccountOption,
      ];
    }
    return buildInternAccountsForUser({
      email: user?.email || managedUser?.email,
      managedUser,
      applications,
      offerLetters,
    });
  }, [isAdminTestMode, emailLower, user?.email, managedUser, applications, offerLetters]);

  const effectiveAccount = selectedAccount || (isAdminTestMode ? internAccounts[0] : null);
  // Warm the chosen workspace during the intro when there is only one approved
  // option, without bypassing the existing account picker or preloading every domain.
  const accountToLoad = effectiveAccount ?? (offersLoaded && internAccounts.length === 1 ? internAccounts[0] : null);
  const store = useInternStore({ user, managedUser, activeAccount: accountToLoad });
  const workspaceReady = store.workspaceLoadStatus === "ready";
  const [currentTab, setCurrentTab] = useState<InternNavTab>("home");
  const [isOpenMobile, setIsOpenMobile] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchPageQuery, setSearchPageQuery] = useState("");
  const [selectedTaskModal, setSelectedTaskModal] = useState<InternTask | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [introTimeElapsed, setIntroTimeElapsed] = useState(false);
  const [introFinished, setIntroFinished] = useState(false);
  const introReady =
    offersLoaded && (!accountToLoad || store.workspaceLoadStatus !== "loading");
  const showIntro = !introFinished && !(introTimeElapsed && introReady);

  useEffect(() => {
    const t = window.setTimeout(() => setIntroTimeElapsed(true), 3000);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!showIntro) setIntroFinished(true);
  }, [showIntro]);

  const hasAcceptedOffer = useMemo(() => {
    if (isAdminTestMode) return true;
    const activeOfferId = (effectiveAccount?.offerId || "").trim();
    const activeDomain = (effectiveAccount?.domain || store.profile.domain || "").trim().toLowerCase();
    return offerLetters.some((o) => {
      if (!o || o.isDeleted || o.status === "revoked" || !o.acceptedByIntern) {
        return false;
      }
      if (activeOfferId && o.id === activeOfferId) return true;
      if (activeDomain && (o.domain || "").trim().toLowerCase() === activeDomain) {
        return true;
      }
      return !activeOfferId && !activeDomain;
    });
  }, [isAdminTestMode, offerLetters, effectiveAccount, store.profile.domain]);

  const visibleTasks = hasAcceptedOffer ? store.tasks : [];
  const previousDomainCompletions = hasAcceptedOffer ? store.previousDomainCompletions : [];
  const selectedHistoricalTask = selectedTaskModal
    ? previousDomainCompletions.find((task) => task.id === selectedTaskModal.id)
    : undefined;
  const visibleTaskModal = selectedHistoricalTask ||
    (selectedTaskModal && visibleTasks.some((task) => task.id === selectedTaskModal.id) ? selectedTaskModal : null);

  const showOfferUnlockPopup =
    !isAdminTestMode &&
    !showIntro &&
    workspaceReady &&
    Boolean(effectiveAccount) &&
    offersLoaded &&
    !hasAcceptedOffer &&
    !dismissedOfferPopup &&
    currentTab !== "profile" &&
    currentTab !== "offer-letter";

  const openTasksCount = visibleTasks.filter((t) => t.status !== "Completed").length;
  const completionPct = visibleTasks.length
    ? Math.round(
        (visibleTasks.filter((t) => t.status === "Completed").length /
          visibleTasks.length) *
          100
      )
    : 0;

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.remove("dark");
    const bg = theme === "dark" ? "#070b17" : "#eef2f9";
    const fg = theme === "dark" ? "#e9f0fd" : "#0b1426";
    document.documentElement.style.setProperty("background-color", bg, "important");
    document.body.style.setProperty("background-color", bg, "important");
    document.body.style.setProperty("color", fg, "important");
    return () => {
      document.documentElement.classList.add("dark");
      document.documentElement.style.setProperty("background-color", "#07080a", "important");
      document.body.style.setProperty("background-color", "#07080a", "important");
      document.body.style.setProperty("color", "#ffffff", "important");
    };
  }, [theme]);

  // If search query is typed, switch to work if on home
  useEffect(() => {
    if (searchQuery.trim() && currentTab === "home") {
      setCurrentTab("work");
    }
  }, [searchQuery, currentTab]);

  const isAdminUser = managedUser?.role === "Super Admin" || managedUser?.role === "Admin";
  const isSuspended =
    !isAdminUser &&
    Boolean(
      user?.email &&
        store.panelConfig.suspendedEmails.some(
          (e) => e.trim().toLowerCase() === user.email!.trim().toLowerCase()
        )
    );
  const isMaintenanceBlocked = !isAdminUser && store.panelConfig.maintenanceMode;
  const isMultiDomainHeld =
    !isAdminUser &&
    !isAdminTestMode &&
    multiDomainHold &&
    hasMultipleAppliedDomains(emailLower, applications, offerLetters);

  if (isMultiDomainHeld) {
    const waText = encodeURIComponent(
      `Hello Creare Mind Admin, my Intern Dashboard (${emailLower}) is currently on hold due to multiple domain applications. Please help me verify and restore access.`
    );
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F7F4] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-7 text-center shadow-sm space-y-5">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-rose-50 text-rose-600 border border-rose-200">
            <Lock className="h-6 w-6" />
          </div>
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-700">
              Account On Hold
            </span>
            <h1 className="text-lg font-bold text-neutral-900">
              Intern Dashboard On Hold
            </h1>
            <p className="text-xs text-neutral-600 leading-relaxed">
              Your account (<strong className="text-neutral-900">{emailLower}</strong>) applied for multiple internship domains or roles. Your Intern Dashboard is currently on hold and cannot be accessed until verified by Admin.
            </p>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
              Please Contact Admin on WhatsApp
            </p>
            <p className="text-base font-bold font-mono text-emerald-950">
              {ADMIN_WHATSAPP_DISPLAY}
            </p>
            <a
              href={`https://wa.me/91${ADMIN_WHATSAPP_NUMBER}?text=${waText}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
            >
              <MessageCircle className="h-4 w-4" />
              Contact Admin on WhatsApp ({ADMIN_WHATSAPP_NUMBER})
            </a>
          </div>

          <Link
            to="/profile"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Profile
          </Link>
        </div>
      </div>
    );
  }

  if (isSuspended || isMaintenanceBlocked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F7F4] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-7 text-center shadow-xs space-y-5">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200">
            <Lock className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-neutral-900">
              {isSuspended ? "Workspace Access Paused" : "Intern Workspace Maintenance"}
            </h1>
            <p className="text-xs text-neutral-500 leading-relaxed">
              {isSuspended
                ? "Your intern workspace access has been temporarily paused by an administrator. Please contact your mentor for assistance."
                : store.panelConfig.noticeBanner || "The Intern Workspace is currently undergoing scheduled maintenance. Please check back shortly."}
            </p>
          </div>
          <Link
            to="/profile"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-neutral-900 px-4 py-2 text-xs font-medium text-white hover:bg-neutral-800 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Profile
          </Link>
        </div>
      </div>
    );
  }

  if (!showIntro && !effectiveAccount) {
    return (
      <MotionConfig reducedMotion="user">
        <div
          className={`fy-root ${theme === "dark" ? "fy-dark" : ""} min-h-screen w-full bg-[#eef2f9] px-4 py-10 sm:py-16 flex items-center justify-center`}
          style={{ "--fy-a": "#1951fc" } as CSSProperties}
        >
          <style>{FERNLY_INTERN_STYLE}</style>
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: "easeOut" }}
            className="w-full max-w-3xl space-y-6"
          >
            <div className="text-center space-y-2">
              <div className="flex justify-center pb-1">
                <span
                  role="img"
                  aria-label="Creare Mind"
                  className="inline-block h-14 w-24 sm:h-16 sm:w-28"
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
              </div>
              <h1 className="font-['Plus_Jakarta_Sans',sans-serif] text-2xl sm:text-3xl font-bold tracking-tight text-neutral-900">
                Choose Your Intern Account
              </h1>
              <p className="text-xs sm:text-sm text-neutral-600 max-w-lg mx-auto">
                Select an approved internship domain below to open its workspace. You can switch between your approved domains anytime.
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-4">
              {internAccounts.map((acc) => (
                <button
                  key={acc.accountId}
                  type="button"
                  onClick={() => {
                    setSelectedAccount(acc);
                    setCurrentTab("home");
                  }}
                  className="group w-full sm:w-[calc(50%-0.5rem)] max-w-md text-left rounded-[22px] border border-neutral-200/90 bg-white p-5 sm:p-6 shadow-xs transition-all hover:border-[#1951fc] hover:shadow-md active:scale-[0.99] cursor-pointer flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-end gap-2">
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        {acc.statusLabel}
                      </span>
                    </div>

                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-neutral-900 group-hover:text-[#1951fc] transition-colors">
                        {acc.roleTitle}
                      </h2>
                      {acc.candidateName && (
                        <p className="text-xs text-neutral-500 mt-0.5">
                          {acc.candidateName}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#f7f8fc] border border-neutral-100 p-3 text-[11px]">
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
                          Intern ID
                        </span>
                        <span className="font-mono font-bold text-neutral-900">
                          #{acc.internId}
                        </span>
                      </div>
                      {acc.offerId ? (
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
                            Offer ID
                          </span>
                          <span className="font-mono font-semibold text-neutral-800">
                            {acc.offerId}
                          </span>
                        </div>
                      ) : acc.applicationId ? (
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
                            App ID
                          </span>
                          <span className="font-mono font-semibold text-neutral-800">
                            {acc.applicationId}
                          </span>
                        </div>
                      ) : (
                        <div>
                          <span className="block text-[10px] uppercase tracking-wider text-neutral-400 font-semibold">
                            Mentor
                          </span>
                          <span className="font-semibold text-neutral-800 truncate block">
                            {acc.mentorName || "Gowthaman PR"}
                          </span>
                        </div>
                      )}
                    </div>

                    {acc.startDate && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-neutral-500">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-neutral-400" />
                          {acc.startDate}
                          {acc.endDate ? ` – ${acc.endDate}` : ""}
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        </div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div
        className={`fy-root ${theme === "dark" ? "fy-dark" : ""} w-full`}
        style={{ "--fy-a": "#1951fc" } as CSSProperties}
      >
        <style>{FERNLY_INTERN_STYLE}</style>
        <AnimatePresence>
          {showIntro && (
            <motion.div
              key="intern-glass-intro"
              initial={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: "easeOut" }}
              className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#eef2f9]"
            >
              <GlassIconReveal
                logo="/logo-hd.jpg"
                label="Creare Mind"
                look="light"
                background="#eef2f9"
                logoColor="#1951fc"
                originalColors={false}
                loop={false}
                speed={1.3}
                tileSize={260}
                logoScale={0.62}
                finalScale={0.82}
                className="h-full w-full"
              />
              {introTimeElapsed && (
                <p role="status" className="absolute bottom-10 flex items-center gap-2 text-sm text-slate-600">
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  Loading your workspace…
                </p>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        {!showIntro && effectiveAccount && !workspaceReady && (
          <div className="grid min-h-[100dvh] place-items-center bg-[var(--background)] px-4">
            {store.workspaceLoadStatus === "error" && !store.isCloudSyncing ? (
              <div className="space-y-3 text-center">
                <p role="alert" className="text-sm font-semibold">Couldn’t load your workspace.</p>
                <button
                  type="button"
                  onClick={() => void store.refreshFromCloud(true)}
                  className="rounded-lg bg-[#1951fc] px-4 py-2 text-sm font-semibold text-white"
                >
                  Try again
                </button>
                {!isAdminTestMode && (
                  <button type="button" onClick={() => setSelectedAccount(null)} className="block mx-auto text-sm underline">
                    Back to accounts
                  </button>
                )}
              </div>
            ) : (
              <p role="status" className="flex items-center gap-2 text-sm text-[var(--muted-foreground)]">
                <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                Loading your workspace…
              </p>
            )}
          </div>
        )}
        {effectiveAccount && workspaceReady && <div
          inert={showIntro}
          key={effectiveAccount.accountId}
          className="flex min-h-[100dvh] w-full gap-3 p-2 sm:p-3 lg:h-[100dvh] lg:min-h-0 lg:overflow-hidden"
        >
          {/* 1. Persistent Fernly Left Sidebar */}
          <InternSidebar
            currentTab={currentTab}
            onSelectTab={(tab) => {
              setCurrentTab(tab);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            isOpenMobile={isOpenMobile}
            onCloseMobile={() => setIsOpenMobile(false)}
            profile={store.profile}
            searchPageQuery={searchPageQuery}
            onSearchPageChange={setSearchPageQuery}
            disabledTabs={store.panelConfig.disabledTabs}
            openTasksCount={openTasksCount}
            completionPct={completionPct}
            unreadAnnouncementsCount={store.announcements.filter((a) => a.unread).length}
          />

          {/* 2. Main Content Wrapper */}
          <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:gap-[14px] lg:min-h-0">
            {/* Fernly Floating Top Header Bar */}
            <InternHeader
              currentTab={currentTab}
              onSelectTab={(tab) => {
                setCurrentTab(tab);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenMobileSidebar={() => setIsOpenMobile(true)}
              profile={store.profile}
              announcements={store.announcements}
              onMarkAnnouncementRead={store.markAnnouncementRead}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              activeAccount={effectiveAccount}
              internAccountsCount={internAccounts.length}
              onSwitchAccount={() => { setSelectedTaskModal(null); setSelectedAccount(null); }}
            />

            {store.panelConfig.noticeBanner && (
              <div className="rounded-2xl bg-[var(--fy-amber-bg)] border border-[var(--fy-amber)]/30 px-4 py-2 text-xs font-medium text-[var(--fy-amber)] text-center">
                {store.panelConfig.noticeBanner}
              </div>
            )}

            {/* Fernly Scrollable Main Container */}
            <main className="fy-scroll min-w-0 flex-1 rounded-[22px] bg-[var(--muted)] px-3 pb-8 pt-5 sm:rounded-[26px] sm:px-5 lg:min-h-0 lg:overflow-y-auto lg:pb-6">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentTab}
                  variants={fyViewV}
                  initial="hidden"
                  animate="show"
                  exit="exit"
                  className="w-full fy-intern-content"
                >
          {currentTab === "home" && (
            <InternOverviewView
              profile={store.profile}
              tasks={visibleTasks}
              projects={store.projects}
              schedule={store.schedule}
              attendance={store.attendance}
              activities={store.activities}
              onSelectTab={(tab) => {
                setCurrentTab(tab);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenTaskModal={(task) => setSelectedTaskModal(task)}
              onOpenProjectModal={() => {
                setCurrentTab("projects");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          )}

          {currentTab === "work" && (
            <InternTasksView
              tasks={visibleTasks}
              onUpdateStatus={store.updateTaskStatus}
              onSubmitWork={store.submitTaskWork}
              onOpenTaskModal={(task) => setSelectedTaskModal(task)}
              offerPendingLock={!hasAcceptedOffer}
              onGoToOfferLetter={() => {
                setCurrentTab("offer-letter");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          )}

          {(currentTab === "home" || currentTab === "work") && previousDomainCompletions.length > 0 && (
            <section aria-label="Previous domain completions" className="mt-5 space-y-3 rounded-xl border border-neutral-200/80 bg-white p-4 shadow-xs">
              <div>
                <h2 className="text-sm font-bold text-neutral-900">Previous domain completions</h2>
                <p className="mt-1 text-xs text-neutral-500">
                  Your original submissions and grades are preserved here. They don’t count toward your current domain’s progress.
                </p>
              </div>
              <ul className="divide-y divide-neutral-100">
                {previousDomainCompletions.map((task) => (
                  <li key={task.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedTaskModal(task)}
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-2 py-3 text-left hover:bg-neutral-50"
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-neutral-900">{task.title}</span>
                        <span className="block text-xs text-neutral-500">
                          {task.domain}{task.taskCode ? ` · ${task.taskCode}` : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-xs font-semibold text-emerald-700">
                        Completed{typeof task.feedback?.rating === "number" ? ` · ${task.feedback.rating}/5` : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {currentTab === "projects" && (
            <InternProjectsView
              projects={store.projects}
              accountEmail={user?.email}
              readOnlyPreview={isAdminReadOnlyPreview()}
              showTeamProjects={!isAdminTestMode}
              onGoToTeam={() => {
                setCurrentTab("team");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
            />
          )}

          {(currentTab === "calendar" || currentTab === "planner") && (
            <InternCalendarView schedule={store.schedule} tasks={visibleTasks} />
          )}

          {(currentTab === "attendance" || currentTab === "leave") && (
            <InternAttendanceView
              attendance={store.attendance}
              isCheckedIn={store.isCheckedIn}
              checkInTime={store.checkInTime}
              checkOutTime={store.checkOutTime}
              onToggleCheckIn={store.toggleCheckIn}
              allowSelfCheckIn={store.panelConfig.allowSelfCheckIn}
              leaveRequests={store.leaveRequests}
              onSubmitLeaveRequest={store.submitLeaveRequest}
            />
          )}

          {currentTab === "rewards" && (
            <InternRewardsView email={store.profile.email || user?.email || ""} />
          )}

          {(currentTab === "announcements" || currentTab === "community" || currentTab === "feed" || currentTab === "reels") && (
            <InternAnnouncementsView
              announcements={store.announcements}
              onMarkRead={store.markAnnouncementRead}
              viewerEmail={store.profile.email}
              viewerName={store.profile.name}
              skipViewTracking={Boolean(user?.email && isAdminEmail(user.email))}
            />
          )}

          {currentTab === "performance" && (
            <InternPerformanceView
              profile={store.profile}
              tasks={visibleTasks}
              attendance={store.attendance}
            />
          )}

          {currentTab === "resources" && (
            <InternResourcesView resources={store.resources} />
          )}

          {currentTab === "offer-letter" && (
            <InternOfferLetterView
              profile={store.profile}
              preferredOfferId={effectiveAccount?.offerId}
              onOfferAccepted={(updated) => {
                setOfferLetters((prev) => [
                  updated,
                  ...prev.filter((o) => o.id !== updated.id),
                ]);
              }}
            />
          )}
          {currentTab === "team" && <InternTeamView profile={store.profile} accountEmail={user?.email} readOnlyPreview={isAdminReadOnlyPreview()} />}

          {currentTab === "profile" && (
            <InternProfileView
              profile={store.profile}
              onUpdateProfile={store.updateProfile}
              onOfferAccepted={(updated) => {
                setOfferLetters((prev) => [
                  updated,
                  ...prev.filter((o) => o.id !== updated.id),
                ]);
              }}
            />
          )}

          {currentTab === "help" && <InternHelpView profile={store.profile} />}

          {currentTab === "settings" && (
            <InternSettingsView profile={store.profile} />
          )}
                </motion.div>
              </AnimatePresence>
            </main>
          </div>
        </div>}

        {/* Offer Acceptance & Profile Completion Reminder Popup */}
        {showOfferUnlockPopup && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/50 backdrop-blur-xs p-4">
            <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-2xl space-y-4">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  Tasks Are Assigned
                </span>
                <h3 className="text-base sm:text-lg font-bold text-neutral-900">
                  Complete Profile &amp; Accept Offer Letter
                </h3>
                <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                  Your internship tasks are assigned, but your profile strength is still incomplete or your Offer Letter has not been accepted yet. Complete your profile and accept your Offer Letter to view your assigned tasks.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setDismissedOfferPopup(true)}
                  className="rounded-lg border border-neutral-200 bg-white px-4 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  Ignore
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDismissedOfferPopup(true);
                    setCurrentTab("profile");
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 cursor-pointer"
                >
                  Open Profile
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Task Details & Work Submission Modal */}
        {!showIntro && workspaceReady && visibleTaskModal && (
          <InternTaskDetailModal
            key={visibleTaskModal.id}
            task={visibleTaskModal}
            submissionLocked={!!selectedHistoricalTask || (store.panelConfig.lockTaskSubmissions ?? true)}
            onClose={() => setSelectedTaskModal(null)}
            onUpdateStatus={(id, status) => {
              if (selectedHistoricalTask) return;
              store.updateTaskStatus(id, status);
              setSelectedTaskModal((prev) =>
                prev ? { ...prev, status } : null
              );
            }}
            onSubmitWork={(id, data) => {
              if (selectedHistoricalTask) return;
              store.submitTaskWork(id, data);
              setSelectedTaskModal((prev) =>
                prev
                  ? {
                      ...prev,
                      status: "Under Review",
                      submission: {
                        notes: data.notes,
                        link: data.link,
                        submittedAt: "Just now",
                        fileCount: data.fileCount || 1,
                      },
                    }
                  : null
              );
            }}
          />
        )}
      </div>
    </MotionConfig>
  );
}
