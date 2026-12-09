import React from "react";
import { RefreshCw, Mail, MessageCircle } from "lucide-react";
import { Logo } from "./Logo";

/**
 * Minimal light-theme Under Maintenance screen for all routes.
 * Intentionally avoids any mention of specific programs.
 */
export function SiteMaintenancePage() {
  return (
    <div
      className="min-h-screen w-full bg-[#FAF8F5] text-neutral-900 flex flex-col justify-between px-6 sm:px-10 py-8 sm:py-10"
      style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
    >
      {/* Minimal Top Bar */}
      <header className="mx-auto w-full max-w-3xl flex items-center justify-between">
        <Logo variant="black" />
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/80 bg-amber-50 px-3 py-1 text-[11px] font-semibold text-amber-800">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
          Maintenance
        </span>
      </header>

      {/* Clean Editorial Centerpiece */}
      <main className="mx-auto w-full max-w-3xl my-auto py-16 space-y-6">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-neutral-400">
          Scheduled Upgrade
        </p>

        <h1
          className="text-3xl sm:text-5xl font-medium tracking-tight text-neutral-900 leading-[1.12]"
          style={{ fontFamily: "'Fraunces', Georgia, serif" }}
        >
          We&apos;re currently under maintenance.
        </h1>

        <p className="text-sm sm:text-base text-neutral-600 leading-relaxed max-w-xl">
          Our systems are undergoing brief scheduled maintenance to improve speed and reliability. Everything will be back online shortly.
        </p>

        <div className="pt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Page
          </button>

          <a
            href="mailto:crearemindwebsolutions@gmail.com"
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
          >
            <Mail className="h-3.5 w-3.5 text-neutral-500" />
            Email Support
          </a>

          <a
            href="https://wa.me/916382068495"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs sm:text-sm font-medium text-neutral-700 hover:bg-neutral-50 transition-colors"
          >
            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
            WhatsApp
          </a>
        </div>
      </main>

      {/* Subtle Footer */}
      <footer className="mx-auto w-full max-w-3xl border-t border-neutral-200/80 pt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-400">
        <span>&copy; {new Date().getFullYear()} Creare Mind</span>
        <span>crearemindwebsolutions@gmail.com</span>
      </footer>
    </div>
  );
}
