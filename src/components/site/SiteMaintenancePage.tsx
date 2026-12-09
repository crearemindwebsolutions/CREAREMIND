import React from "react";
import { Wrench, RefreshCw, Mail, MessageCircle } from "lucide-react";

/**
 * Global site-wide Under Maintenance screen.
 * Intentionally avoids any mention of specific programs (e.g. internships).
 */
export function SiteMaintenancePage() {
  return (
    <div className="min-h-screen w-full bg-[#07080a] text-white flex items-center justify-center px-5 py-12 relative overflow-hidden">
      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 70% 50% at 50% 0%, rgba(56, 189, 248, 0.12), rgba(25, 81, 252, 0.08) 45%, transparent 75%)",
        }}
      />

      <div className="relative z-10 w-full max-w-lg rounded-3xl border border-white/10 bg-[#0d1017]/90 backdrop-blur-xl p-8 sm:p-10 text-center shadow-[0_24px_80px_rgba(0,0,0,0.65)] space-y-6">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-sky-400/25 bg-sky-500/10 text-sky-400">
          <Wrench className="h-6 w-6" />
        </div>

        <div className="space-y-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-400/25 bg-amber-400/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
            Scheduled Maintenance
          </span>

          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Site Under Maintenance
          </h1>

          <p className="text-sm text-neutral-300 leading-relaxed">
            Creare Mind is currently undergoing scheduled system maintenance and infrastructure upgrades to improve performance and reliability. We&apos;ll be back online shortly.
          </p>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 space-y-2.5 text-xs text-neutral-300">
          <p className="font-semibold text-white/90">Need urgent assistance?</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href="mailto:crearemindwebsolutions@gmail.com"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 px-3 py-1.5 text-xs font-medium text-neutral-200 transition-colors"
            >
              <Mail className="h-3.5 w-3.5 text-sky-400" />
              crearemindwebsolutions@gmail.com
            </a>
            <a
              href="https://wa.me/916382068495"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/20 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-300 transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp Support
            </a>
          </div>
        </div>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-neutral-950 hover:bg-neutral-200 transition-colors cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Check Again
        </button>

        <p className="text-[11px] text-neutral-500">
          &copy; {new Date().getFullYear()} Creare Mind. All rights reserved.
        </p>
      </div>
    </div>
  );
}
