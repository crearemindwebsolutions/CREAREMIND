import { useEffect, useRef, type ReactNode } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type Variants,
} from "motion/react";

export const CORBEL_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const CORBEL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const FY_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const FY_P4: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const FY_IN: [number, number, number, number] = [0.4, 0, 1, 1];
export const FY_INOUT: [number, number, number, number] = [0.65, 0, 0.35, 1];

export const fyViewV: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.08 } },
  exit: { opacity: 0, y: 12, transition: { duration: 0.2, ease: FY_IN } },
};

export const fyCardV: Variants = {
  hidden: { opacity: 0, y: 28, scale: 0.985 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.72, ease: FY_OUT } },
};

export const fyFileV: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: FY_OUT } },
};

export const fyRowV: Variants = {
  hidden: { opacity: 0, x: 16 },
  show: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: { duration: 0.5, ease: FY_OUT, delay: 0.28 + i * 0.045 },
  }),
};

export function FernlyAdminStyles() {
  return (
    <style>{`
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');

.fy-root {
  --fy-a: #3781fc;
  --fy-950: #1d4ed8;
  --fy-800: #2563eb;
  --fy-700: #3781fc;
  --fy-600: #60a5fa;
  --fy-400: #93c5fd;
  --fy-100: #eff6ff;
  --background: #e9ebe9;
  --muted: #f5f6f5;
  --card: #fdfdfc;
  --card-foreground: #131a15;
  --foreground: #131a15;
  --muted-foreground: #646d67;
  --border: #e3e7e4;
  --ring: var(--fy-600);
  --fy-faint: #6c756f;
  --fy-hatch: #94a3b8;
  --fy-text: #1e293b;
  --fy-mark: #3781fc;
  --fy-strong: #0f172a;
  --fy-line: rgba(15, 23, 42, 0.16);
  --fy-soft: #f1f5f9;
  --fy-mark-bg: #dbeafe;
  --fy-amber: #b06d0a;
  --fy-amber-bg: #fdf3e2;
  --fy-rose: #c23b3b;
  --fy-rose-bg: #fdeceb;
  --fy-shadow: 0 1px 2px rgb(19 26 21 / .04), 0 8px 24px -12px rgb(19 26 21 / .10);
  --fy-pop: 0 0 0 1px var(--border), 0 24px 60px -20px rgb(19 26 21 / .35);
  --fy-deep: #111827;
  --fy-swirl: rgba(55, 129, 252, 0.14);
  font-family: "Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 15px;
  line-height: 1.45;
  color: var(--foreground);
  background: var(--background);
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased;
  color-scheme: light;
}

.fy-root.fy-dark {
  --background: #0a0c10;
  --muted: #11151d;
  --card: #171d28;
  --card-foreground: #eef2f8;
  --foreground: #eef2f8;
  --muted-foreground: #9ba6b8;
  --border: #242d3d;
  --fy-faint: #8d98ab;
  --fy-hatch: #5f6c82;
  --fy-text: var(--fy-400);
  --fy-mark: var(--fy-400);
  --fy-strong: color-mix(in oklab, var(--fy-400) 38%, #eef4ff);
  --fy-line: color-mix(in oklab, var(--fy-400) 60%, transparent);
  --fy-soft: color-mix(in oklab, var(--fy-a) 24%, #171d28);
  --fy-mark-bg: color-mix(in oklab, var(--fy-a) 45%, transparent);
  --fy-amber: #f0b45a;
  --fy-amber-bg: rgb(240 180 90 / .12);
  --fy-rose: #f39191;
  --fy-rose-bg: rgb(243 145 145 / .12);
  --fy-shadow: 0 1px 2px rgb(0 0 0 / .3), 0 14px 30px -16px rgb(0 0 0 / .7);
  --fy-pop: 0 0 0 1px var(--border), 0 24px 60px -20px rgb(0 0 0 / .8);
  color-scheme: dark;
}

.fy-root *,
.fy-root *::before,
.fy-root *::after {
  box-sizing: border-box;
  font-family: "Plus Jakarta Sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif !important;
}

.fy-focus:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--card), 0 0 0 5px var(--fy-600); }
.fy-focus-in:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--fy-600); }
.fy-scroll { scrollbar-width: thin; scrollbar-color: color-mix(in srgb, var(--fy-hatch) 55%, transparent) transparent; }
.fy-noscroll { scrollbar-width: none; }
.fy-noscroll::-webkit-scrollbar { display: none; }

.fy-primary { color: #f2f8ff; background: linear-gradient(180deg, var(--fy-700), var(--fy-950)); cursor: pointer; }
.fy-primary:hover { background: linear-gradient(180deg, var(--fy-600), var(--fy-800)); }
.fy-ghost { color: var(--foreground); background: var(--card); box-shadow: inset 0 0 0 1.5px var(--fy-line); cursor: pointer; }
.fy-ghost:hover { background: var(--fy-soft); }
.fy-chip { box-shadow: inset 0 0 0 1.5px var(--fy-line); cursor: pointer; }
.fy-chip:hover { background: var(--fy-soft); }

.fy-hero {
  color: #f1f6ff;
  background: linear-gradient(135deg, var(--fy-800) 0%, var(--fy-950) 100%);
  box-shadow: 0 14px 30px -16px color-mix(in srgb, var(--fy-950) 70%, transparent);
}
.fy-hero::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  background: radial-gradient(90% 80% at 100% 100%, color-mix(in srgb, var(--fy-400) 28%, transparent), transparent 60%);
}

.fy-swirl {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  color: #eef4ff;
  background: var(--fy-deep);
}
.fy-swirl::before {
  content: "";
  position: absolute;
  inset: -40%;
  z-index: -1;
  background:
    repeating-radial-gradient(circle at 78% 70%, transparent 0 14px, var(--fy-swirl) 15px 16px),
    radial-gradient(70% 60% at 85% 85%, var(--fy-700), transparent 70%),
    radial-gradient(60% 50% at 10% 0%, var(--fy-950), transparent 70%);
}

.fy-hatch {
  background: repeating-linear-gradient(-45deg, var(--fy-hatch) 0 2.4px, transparent 2.4px 8px);
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--fy-hatch) 35%, transparent);
}
.fy-sw-hatch {
  background: repeating-linear-gradient(-45deg, var(--fy-hatch) 0 2px, transparent 2px 5px);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--fy-hatch) 40%, transparent);
}
.fy-stem::after {
  content: "";
  position: absolute;
  left: 50%;
  top: 100%;
  width: 1px;
  height: 10px;
  transform: translateX(-50%);
  background: var(--fy-hatch);
}

.fy-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-template-areas: "s1 s2" "s3 s4" "an an" "re re" "pr pr" "tm tm" "pg pg" "tr tr";
}
.fy-side { display: contents; }
@media (min-width: 768px) {
  .fy-grid {
    gap: 16px;
    grid-template-areas: "s1 s2" "s3 s4" "an an" "re pr" "tm tm" "pg tr";
  }
}
@media (min-width: 1280px) {
  .fy-grid {
    grid-template-columns: repeat(12, minmax(0, 1fr));
    grid-template-areas:
      "s1 s1 s1 s2 s2 s2 s3 s3 s3 s4 s4 s4"
      "an an an an an an re re re sd sd sd"
      "tm tm tm tm tm pg pg pg pg sd sd sd";
  }
  .fy-side { display: flex; flex-direction: column; gap: 16px; grid-area: sd; min-width: 0; }
  .fy-side > .fy-grow { flex: 1; }
}

/* Harmonize ALL admin sub-view pages inside Fernly workspace */
@keyframes fySlideUp {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.fy-workspace-body > div > div > * {
  animation: fySlideUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.fy-workspace-body > div > div > *:nth-child(2) { animation-delay: 0.05s; }
.fy-workspace-body > div > div > *:nth-child(3) { animation-delay: 0.1s; }
.fy-workspace-body > div > div > *:nth-child(4) { animation-delay: 0.15s; }
.fy-workspace-body > div > div > *:nth-child(5) { animation-delay: 0.2s; }

/* Page headers -> Fernly ViewHead style */
.fy-workspace-body .border-b.pb-5 {
  border-bottom: none !important;
  padding-bottom: 4px !important;
}
.fy-workspace-body h1 {
  font-size: clamp(26px, 3vw, 36px) !important;
  font-weight: 600 !important;
  letter-spacing: -0.035em !important;
  line-height: 1.12 !important;
  color: var(--foreground) !important;
}
.fy-workspace-body h2 {
  font-weight: 600 !important;
  letter-spacing: -0.025em !important;
  color: var(--foreground) !important;
}

/* Cards & Panels -> Fernly rounded-[20px] white cards */
.fy-workspace-body .bg-white:not(#printable-invoice-sheet):not(#offer-letter-doc):not(#printable-invoice-sheet *):not(#offer-letter-doc *) {
  background-color: var(--card) !important;
  border-color: var(--border) !important;
  color: var(--foreground) !important;
}
.fy-workspace-body .rounded-2xl.border.bg-white,
.fy-workspace-body .rounded-xl.border.bg-white {
  border-radius: 20px !important;
  box-shadow: var(--fy-shadow) !important;
}

.fy-workspace-body .bg-neutral-50,
.fy-workspace-body .bg-slate-50,
.fy-workspace-body .bg-neutral-100,
.fy-workspace-body .bg-slate-100 {
  background-color: var(--muted) !important;
}
.fy-workspace-body .border-neutral-200,
.fy-workspace-body .border-neutral-100,
.fy-workspace-body .border-slate-200,
.fy-workspace-body .border-slate-100 {
  border-color: var(--border) !important;
}
.fy-workspace-body .text-neutral-900,
.fy-workspace-body .text-slate-900,
.fy-workspace-body .text-neutral-800,
.fy-workspace-body .text-slate-800 {
  color: var(--foreground) !important;
}
.fy-workspace-body .text-neutral-700,
.fy-workspace-body .text-slate-700,
.fy-workspace-body .text-neutral-600,
.fy-workspace-body .text-slate-600,
.fy-workspace-body .text-neutral-500,
.fy-workspace-body .text-slate-500,
.fy-workspace-body .text-neutral-400 {
  color: var(--muted-foreground) !important;
}

/* Primary CTA Buttons -> crisp dark pill (minimal blue reserved for hero/nav accents) */
.fy-workspace-body button.bg-neutral-900,
.fy-workspace-body button.bg-black,
.fy-workspace-body button.bg-slate-900,
.fy-workspace-body button.bg-emerald-600,
.fy-workspace-body button.bg-blue-600,
.fy-workspace-body a.bg-neutral-900,
.fy-workspace-body a.bg-emerald-600 {
  background: #131a15 !important;
  color: #fdfdfc !important;
  border: none !important;
  border-radius: 999px !important;
  box-shadow: 0 6px 16px -8px rgba(19, 26, 21, 0.35) !important;
  transition: transform 0.16s ease, opacity 0.2s ease !important;
}
.fy-workspace-body button.bg-neutral-900:hover,
.fy-workspace-body button.bg-black:hover,
.fy-workspace-body button.bg-slate-900:hover,
.fy-workspace-body button.bg-emerald-600:hover,
.fy-workspace-body button.bg-blue-600:hover {
  opacity: 0.9;
}

/* Secondary Outline Buttons -> Fernly ghost/chip pill */
.fy-workspace-body button.border.bg-white,
.fy-workspace-body a.border.bg-white {
  background: var(--card) !important;
  border: none !important;
  box-shadow: inset 0 0 0 1.5px var(--fy-line) !important;
  color: var(--foreground) !important;
  border-radius: 999px !important;
}
.fy-workspace-body button.border.bg-white:hover,
.fy-workspace-body a.border.bg-white:hover {
  background: var(--fy-soft) !important;
}

/* Unify badges to clean neutral pills */
.fy-workspace-body .bg-emerald-50,
.fy-workspace-body .bg-emerald-100,
.fy-workspace-body .bg-blue-50,
.fy-workspace-body .bg-blue-100,
.fy-workspace-body .bg-purple-50,
.fy-workspace-body .bg-violet-50,
.fy-workspace-body .bg-amber-50 {
  background-color: var(--muted) !important;
  border-color: var(--border) !important;
}
.fy-workspace-body .text-emerald-600,
.fy-workspace-body .text-emerald-700,
.fy-workspace-body .text-emerald-800,
.fy-workspace-body .text-purple-600,
.fy-workspace-body .text-purple-700,
.fy-workspace-body .text-purple-800,
.fy-workspace-body .text-amber-600,
.fy-workspace-body .text-amber-700,
.fy-workspace-body .text-blue-600,
.fy-workspace-body .text-blue-700,
.fy-workspace-body .text-blue-800 {
  color: var(--foreground) !important;
}
.fy-workspace-body .bg-emerald-500 {
  background-color: #3781fc !important;
}

/* Form Inputs, Selects & Textareas -> Fernly muted rounded-xl inputs */
.fy-workspace-body input:not([type="checkbox"]):not([type="radio"]):not([type="color"]),
.fy-workspace-body select,
.fy-workspace-body textarea {
  background-color: var(--muted) !important;
  border: 1.5px solid var(--border) !important;
  color: var(--foreground) !important;
  border-radius: 12px !important;
}
.fy-workspace-body input:focus,
.fy-workspace-body select:focus,
.fy-workspace-body textarea:focus {
  border-color: var(--fy-600) !important;
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--fy-600) 20%, transparent) !important;
  outline: none !important;
}

/* Tables -> clean Fernly rows */
.fy-workspace-body table thead tr {
  background-color: var(--muted) !important;
}
.fy-workspace-body table tbody tr:hover {
  background-color: var(--fy-soft) !important;
}
`}</style>
  );
}

export const CorbelThemeStyles = FernlyAdminStyles;

export function FernlyRiseTitle({ text, id }: { text: string; id?: string }) {
  const words = text.split(" ");
  let n = 0;
  return (
    <h1
      id={id}
      aria-label={text}
      className="text-[28px] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[34px] xl:text-[38px]"
    >
      {words.map((w, wi) => (
        <span key={wi}>
          {wi > 0 ? " " : null}
          <span aria-hidden="true" className="-mb-[0.08em] inline-block overflow-hidden pb-[0.08em] align-top">
            {[...w].map((c, ci) => {
              const i = n++;
              return (
                <motion.span
                  key={ci}
                  className="inline-block"
                  initial={{ y: "115%" }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 0.85, ease: FY_P4, delay: 0.05 + i * 0.024 }}
                >
                  {c}
                </motion.span>
              );
            })}
          </span>
        </span>
      ))}
    </h1>
  );
}

export function useFernlyCountUp(to: number, { duration = 1.4, delay = 0.4 }: { duration?: number; delay?: number } = {}) {
  const reduce = useReducedMotion();
  const [v, setV] = useStateSafe(reduce ? to : 0);
  const cur = useRef(reduce ? to : 0);
  const first = useRef(true);
  useEffect(() => {
    if (reduce) {
      cur.current = to;
      setV(to);
      return;
    }
    const c = animate(cur.current, to, {
      duration,
      delay: first.current ? delay : 0,
      ease: FY_OUT,
      onUpdate: (x) => {
        cur.current = x;
        setV(x);
      },
    });
    first.current = false;
    return () => c.stop();
  }, [to, reduce, duration, delay, setV]);
  return v;
}

import { useState } from "react";
function useStateSafe(init: number) {
  return useState(init);
}

export function FernlyCountUp({ value, prefix = "", suffix = "" }: { value: number; prefix?: string; suffix?: string }) {
  const v = useFernlyCountUp(value);
  return (
    <>
      {prefix}
      {Math.round(v).toLocaleString("en-IN")}
      {suffix}
    </>
  );
}

export function FernlyMagnetic({
  children,
  className = "",
  onClick,
  label,
}: {
  children: ReactNode;
  className?: string;
  onClick: () => void;
  label?: string;
}) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const x = useSpring(mx, { stiffness: 260, damping: 26, mass: 0.6 });
  const y = useSpring(my, { stiffness: 260, damping: 26, mass: 0.6 });
  return (
    <motion.button
      type="button"
      aria-label={label}
      onClick={onClick}
      style={{ x, y }}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left - r.width / 2) * 0.25);
        my.set((e.clientY - r.top - r.height / 2) * 0.3);
      }}
      onPointerLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      className={`fy-focus inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[14.5px] font-medium transition-[background-color,box-shadow,color] duration-200 ${className}`}
    >
      {children}
    </motion.button>
  );
}

export function FernlyCard({
  children,
  className = "",
  area,
  label,
  lift,
}: {
  children: ReactNode;
  className?: string;
  area?: string;
  label?: string;
  lift?: boolean;
}) {
  return (
    <motion.section
      variants={fyCardV}
      aria-label={label}
      whileHover={lift ? { y: -4, transition: { duration: 0.45, ease: FY_OUT } } : undefined}
      style={area ? { gridArea: area } : undefined}
      className={`relative min-w-0 rounded-[20px] bg-card p-[18px] shadow-[var(--fy-shadow)] sm:p-5 ${className}`}
    >
      {children}
    </motion.section>
  );
}
