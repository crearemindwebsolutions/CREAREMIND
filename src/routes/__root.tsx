import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useNavigate,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { Header } from "../components/site/Header";
import { Footer } from "../components/site/Footer";
import { SmoothScroll } from "../components/site/SmoothScroll";
import { CurrencyProvider } from "../hooks/use-currency";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "../components/ui/sonner";
import { SitePreloader } from "../components/site/SitePreloader";
import { RootPendingSkeleton } from "../components/ui/SiteSkeletons";
import { SCHEMA_ORGANIZATION, SITE_URL, DEFAULT_OG_IMAGE } from "../lib/seo";
import { useSession } from "../hooks/use-session";
import { getStoredUsers, getUserRoleAsync, syncSessionUserToCloud } from "../lib/admin-users";
import { trackLivePresence } from "../lib/live-presence";
import { stopAdminPreviewUser } from "../lib/admin-impersonation";
import { Eye, X } from "lucide-react";

function GlobalUserSessionSync() {
  const { realUser } = useSession({ ignorePreview: true });
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    if (realUser?.email) {
      syncSessionUserToCloud(realUser).catch(() => {});
    }
  }, [realUser]);

  useEffect(() => {
    const email = realUser?.email || null;
    const cleanEmail = email?.trim().toLowerCase() || "";
    const cachedRole = cleanEmail
      ? getStoredUsers().find((u) => u.email.toLowerCase() === cleanEmail)?.role || "User"
      : "Guest";

    trackLivePresence({
      path: pathname || "/",
      email,
      name: realUser?.name || null,
      role: cachedRole,
    });

    if (cleanEmail) {
      let cancelled = false;
      getUserRoleAsync(cleanEmail)
        .then((resolvedRole) => {
          if (!cancelled && resolvedRole !== cachedRole) {
            trackLivePresence({
              path: pathname || "/",
              email,
              name: realUser?.name || null,
              role: resolvedRole,
            });
          }
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }
  }, [pathname, realUser?.email, realUser?.name]);

  return null;
}

function AdminReadOnlyPreviewBanner() {
  const { isAdminPreview, previewTarget } = useSession();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  if (!isAdminPreview || !previewTarget || isAdminRoute) return null;

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[200] flex items-center gap-3 rounded-full border border-blue-200 bg-white/95 backdrop-blur-md px-4 py-2 shadow-xl text-xs text-neutral-800 max-w-[95vw]">
      <span className="inline-flex items-center gap-1.5 font-semibold text-blue-700 shrink-0">
        <Eye className="h-3.5 w-3.5" />
        Read-Only Preview
      </span>
      <span className="truncate text-neutral-600">
        {previewTarget.targetName} ({previewTarget.targetEmail})
      </span>
      <div className="flex items-center gap-1.5 shrink-0">
        <Link
          to="/profile"
          className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-[11px] font-medium text-neutral-700 hover:bg-neutral-100"
        >
          Profile
        </Link>
        {previewTarget.targetRole === "Intern" && (
          <Link
            to="/intern"
            className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
          >
            Intern
          </Link>
        )}
        <button
          type="button"
          onClick={() => {
            stopAdminPreviewUser();
            navigate({ to: "/admin" });
          }}
          className="inline-flex items-center gap-1 rounded-full bg-neutral-900 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-neutral-800 cursor-pointer"
        >
          <X className="h-3 w-3" />
          Exit
        </button>
      </div>
    </div>
  );
}

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorStack = error instanceof Error ? error.stack : undefined;

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-8">
      <div className="max-w-2xl w-full text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>

        {import.meta.env.DEV && errorMessage && (
          <div className="mt-4 p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-left overflow-auto max-h-60 text-xs font-mono text-red-600 dark:text-red-400">
            <p className="font-bold">{errorMessage}</p>
            {errorStack && <pre className="mt-2 text-[10px] text-muted-foreground whitespace-pre-wrap">{errorStack}</pre>}
          </div>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Creare Mind — Software Development & Digital Agency | crearemind.in" },
      {
        name: "description",
        content:
          "Creare Mind (crearemind.in) builds custom websites, mobile apps, shop billing POS systems, video editing & social media management for ambitious businesses.",
      },
      {
        name: "keywords",
        content:
          "Creare Mind, crearemind, crearemind.in, Creare Mind Technologies, software company India, custom software development, mobile apps iOS Android, shop billing POS software, retail billing machine, video editing reels, social media management",
      },
      { name: "author", content: "Creare Mind" },
      { name: "robots", content: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" },
      { property: "og:site_name", content: "Creare Mind" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: SITE_URL },
      { property: "og:image", content: DEFAULT_OG_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:image", content: DEFAULT_OG_IMAGE },
      { name: "twitter:site", content: "@crearemind" },
      { name: "theme-color", content: "#07080a" },
    ],
    links: [
      { rel: "canonical", href: SITE_URL },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Syne:wght@600;700&family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&family=Lora:wght@400;500;600&family=Cormorant+Garamond:wght@400;500;600&family=EB+Garamond:wght@400;500;600&family=Fraunces:opsz,wght@9..144,400;9..144,500&family=Inter+Tight:wght@400;500;600;700;900&display=swap",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.png", type: "image/png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  pendingComponent: RootPendingSkeleton,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark" style={{ backgroundColor: "#07080a" }}>
      <head>
        <HeadContent />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(SCHEMA_ORGANIZATION),
          }}
        />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              @media screen {
                html, body {
                  background-color: #07080a !important;
                  color: #ffffff;
                  margin: 0;
                  padding: 0;
                }
              }
              @media print {
                html, body {
                  background: #ffffff !important;
                  background-color: #ffffff !important;
                  color: #111111 !important;
                  margin: 0 !important;
                  padding: 0 !important;
                }
              }
            `,
          }}
        />
      </head>
      <body style={{ backgroundColor: "#07080a" }}>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <CurrencyProvider>
        <RootThemedShell />
      </CurrencyProvider>
    </QueryClientProvider>
  );
}

function RootThemedShell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isRouting = useRouterState({ select: (s) => s.isLoading || s.status === "pending" });
  const isHome = pathname === "/";
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isInternRoute = pathname === "/intern" || pathname.startsWith("/intern/");
  const isStandaloneApp = isAdminRoute || isInternRoute;

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (isStandaloneApp) return;

    document.documentElement.classList.add("dark");
    document.documentElement.style.setProperty("background-color", "#07080a", "important");
    document.body.style.setProperty("background-color", "#07080a", "important");
    document.body.style.setProperty("color", "#ffffff", "important");
  }, [isStandaloneApp]);

  return (
    <>
      <GlobalUserSessionSync />
      {isRouting && !isStandaloneApp && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[10000] h-[2.5px] bg-gradient-to-r from-sky-400 via-white to-sky-400 animate-pulse"
        />
      )}
      {!isStandaloneApp && <SitePreloader />}
      {/* Smooth scroll and site header are disabled on admin and intern portals */}
      {!isStandaloneApp && <SmoothScroll />}
      {!isStandaloneApp && <Header />}
      <Outlet />
      {isHome && <Footer />}
      <Toaster position="top-center" richColors closeButton />
      <AdminReadOnlyPreviewBanner />
    </>
  );
}
