import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  type Variants,
} from "motion/react";

export const FY_E_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const FY_E_P4: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const FY_E_IN: [number, number, number, number] = [0.4, 0, 1, 1];
export const FY_E_INOUT: [number, number, number, number] = [0.65, 0, 0.35, 1];

export const fyViewV: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.08 } },
  exit: { opacity: 0, y: 12, transition: { duration: 0.2, ease: FY_E_IN } },
};

export const fyCardV: Variants = {
  hidden: { opacity: 0, y: 28, scale: 0.985 },
  show: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.65, ease: FY_E_OUT },
  },
};

export const fyFileV: Variants = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: FY_E_OUT } },
};

export const fyRowV: Variants = {
  hidden: { opacity: 0, x: 16 },
  show: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: { duration: 0.45, ease: FY_E_OUT, delay: 0.15 + i * 0.04 },
  }),
};

export const FERNLY_INTERN_STYLE = `
.fy-root{
  --fy-950:#03195b;--fy-800:#0b2cb1;
  --fy-700:#1951fc;--fy-600:#3781fc;
  --fy-400:#3781fc;--fy-100:#cbe9fd;
  --background:#eef2f9;--muted:#f5f8fd;--card:#fdfeff;--card-foreground:#0b1426;--foreground:#0b1426;
  --muted-foreground:#586680;--border:#dce4f2;--ring:var(--fy-600);
  --fy-faint:#64738f;--fy-hatch:#8a9bba;--fy-text:var(--fy-800);--fy-mark:var(--fy-700);--fy-strong:var(--fy-950);
  --fy-line:var(--fy-950);--fy-soft:#e4f2fe;--fy-mark-bg:#cbe9fd;
  --fy-amber:#b06d0a;--fy-amber-bg:#fdf3e2;--fy-rose:#c23b3b;--fy-rose-bg:#fdeceb;
  --fy-shadow:0 1px 2px rgb(3 25 91/.05),0 8px 24px -12px rgb(3 25 91/.12);
  --fy-pop:0 0 0 1px var(--border),0 24px 60px -20px rgb(3 25 91/.32);
  --fy-deep:#03195b;--fy-swirl:rgb(55 129 252/.24);
  font-family:"Plus Jakarta Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
  line-height:1.45;color:var(--foreground);background:var(--background);
  font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased;color-scheme:light;
}
.fy-root.fy-dark{
  --background:#070b17;--muted:#0d1428;--card:#131d38;--card-foreground:#e9f0fd;--foreground:#e9f0fd;
  --muted-foreground:#94a6c8;--border:#202e52;--fy-faint:#8598bc;--fy-hatch:#4c6191;
  --fy-text:#cbe9fd;--fy-mark:#3781fc;--fy-strong:#cbe9fd;
  --fy-line:rgb(55 129 252/.6);--fy-soft:rgb(25 81 252/.18);
  --fy-mark-bg:rgb(25 81 252/.38);
  --fy-amber:#f0b45a;--fy-amber-bg:rgb(240 180 90/.12);--fy-rose:#f39191;--fy-rose-bg:rgb(243 145 145/.12);
  --fy-shadow:0 1px 2px rgb(0 0 0/.3),0 14px 30px -16px rgb(0 0 0/.7);
  --fy-pop:0 0 0 1px var(--border),0 24px 60px -20px rgb(0 0 0/.8);color-scheme:dark;
}
.fy-focus:focus-visible{outline:none;box-shadow:0 0 0 3px var(--card),0 0 0 5px var(--fy-600)}
.fy-focus-in:focus-visible{outline:none;box-shadow:inset 0 0 0 2px var(--fy-600)}
.fy-scroll{scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--fy-hatch) 55%,transparent) transparent}
.fy-primary{color:#f4f9ff;background:linear-gradient(180deg,#1951fc,#0b2cb1)}
.fy-primary:hover{background:linear-gradient(180deg,#3781fc,#1951fc)}
.fy-ghost{color:var(--foreground);background:var(--card);box-shadow:inset 0 0 0 1.5px var(--fy-line)}
.fy-ghost:hover{background:var(--fy-soft)}
.fy-chip{box-shadow:inset 0 0 0 1.5px var(--fy-line)}.fy-chip:hover{background:var(--fy-soft)}
.fy-hero{color:#f4f9ff;background:linear-gradient(135deg,#1951fc 0%,#0b2cb1 52%,#03195b 100%);box-shadow:0 14px 30px -16px rgb(3 25 91/.65)}
.fy-hero::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(90% 80% at 100% 100%,rgb(203 233 253/.26),transparent 60%)}
.fy-swirl{position:relative;isolation:isolate;overflow:hidden;color:#eef6f1;background:var(--fy-deep)}
.fy-swirl::before{content:"";position:absolute;inset:-40%;z-index:-1;background:
  repeating-radial-gradient(circle at 78% 70%,transparent 0 14px,var(--fy-swirl) 15px 16px),
  radial-gradient(70% 60% at 85% 85%,var(--fy-700),transparent 70%),
  radial-gradient(60% 50% at 10% 0%,var(--fy-950),transparent 70%)}
.fy-hatch{background:repeating-linear-gradient(-45deg,var(--fy-hatch) 0 2.4px,transparent 2.4px 8px);box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--fy-hatch) 35%,transparent)}
.fy-sw-hatch{background:repeating-linear-gradient(-45deg,var(--fy-hatch) 0 2px,transparent 2px 5px);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--fy-hatch) 40%,transparent)}
.fy-stem::after{content:"";position:absolute;left:50%;top:100%;width:1px;height:10px;transform:translateX(-50%);background:var(--fy-hatch)}
.fy-intern-content{font-size:15px}
.fy-root .font-mono,.fy-intern-content .font-mono{font-family:"Plus Jakarta Sans",ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif!important;font-variant-numeric:tabular-nums!important}
.fy-intern-content > div{max-width:none!important;width:100%}
.fy-intern-content .bg-white{background-color:var(--card)!important}
.fy-intern-content .bg-neutral-50,.fy-intern-content .bg-neutral-50\/50,.fy-intern-content .bg-neutral-50\/60,.fy-intern-content .bg-neutral-50\/70,.fy-intern-content .bg-neutral-100{background-color:var(--muted)!important}
.fy-intern-content .bg-neutral-900,.fy-intern-content .bg-neutral-800{background:linear-gradient(180deg,#1951fc,#0b2cb1)!important;color:#f4f9ff!important;border-color:#0b2cb1!important}
.fy-intern-content .hover\:bg-neutral-800:hover,.fy-intern-content .hover\:bg-neutral-900:hover{background:linear-gradient(180deg,#3781fc,#1951fc)!important}
.fy-intern-content .border-neutral-200,.fy-intern-content .border-neutral-200\/80,.fy-intern-content .border-neutral-200\/90,.fy-intern-content .border-neutral-100{border-color:var(--border)!important}
.fy-intern-content .text-neutral-900,.fy-intern-content .text-neutral-800,.fy-intern-content .text-neutral-700{color:var(--foreground)!important}
.fy-intern-content .text-neutral-600,.fy-intern-content .text-neutral-500,.fy-intern-content .text-neutral-400{color:var(--muted-foreground)!important}
.fy-intern-content .rounded-2xl,.fy-intern-content .rounded-3xl{border-radius:20px!important;box-shadow:var(--fy-shadow)!important;border-color:transparent!important}
.fy-intern-content .rounded-xl{border-radius:14px!important}
.fy-intern-content button.bg-neutral-900{border-radius:9999px!important}
.fy-intern-content input:not([type="checkbox"]):not([type="radio"]),.fy-intern-content select,.fy-intern-content textarea{background-color:var(--muted)!important;border-color:var(--border)!important;color:var(--foreground)!important;border-radius:12px!important;font-size:14.5px!important}
.fy-intern-content input:focus,.fy-intern-content select:focus,.fy-intern-content textarea:focus{border-color:#3781fc!important;box-shadow:0 0 0 3px rgb(55 129 252/.18)!important;outline:none!important}
.fy-intern-content .bg-emerald-50,.fy-intern-content .bg-emerald-50\/50,.fy-intern-content .bg-emerald-100,.fy-intern-content .bg-blue-50,.fy-intern-content .bg-blue-100{background-color:var(--fy-soft)!important}
.fy-intern-content .text-emerald-700,.fy-intern-content .text-emerald-600,.fy-intern-content .text-emerald-800,.fy-intern-content .text-blue-700,.fy-intern-content .text-blue-600{color:var(--fy-800)!important}
.fy-intern-content .border-emerald-200,.fy-intern-content .border-blue-200{border-color:color-mix(in srgb,var(--fy-600) 35%,transparent)!important}
@media (prefers-reduced-motion:reduce){.fy-root *,.fy-root *::before,.fy-root *::after{transition-duration:.01ms!important;animation:none!important}}
`;

export function FernlyRiseTitle({ text, id }: { text: string; id?: string }) {
  const words = text.split(" ");
  let n = 0;
  return (
    <h1
      id={id}
      aria-label={text}
      className="text-[28px] font-semibold leading-[1.1] tracking-[-0.035em] text-[var(--foreground)] sm:text-[34px]"
    >
      {words.map((w, wi) => (
        <span key={wi}>
          {wi > 0 ? " " : null}
          <span
            aria-hidden="true"
            className="-mb-[0.08em] inline-block overflow-hidden pb-[0.08em] align-top"
          >
            {[...w].map((c, ci) => {
              const i = n++;
              return (
                <motion.span
                  key={ci}
                  className="inline-block"
                  initial={{ y: "115%" }}
                  animate={{ y: "0%" }}
                  transition={{
                    duration: 0.75,
                    ease: FY_E_P4,
                    delay: 0.04 + i * 0.02,
                  }}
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
      className={`fy-focus inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 text-[14px] font-medium transition-[background-color,box-shadow,color] duration-200 cursor-pointer ${className}`}
    >
      {children}
    </motion.button>
  );
}

export function useFernlyCountUp(
  to: number,
  { duration = 1.2, delay = 0.25 }: { duration?: number; delay?: number } = {}
) {
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce ? to : 0);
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
      ease: FY_E_OUT,
      onUpdate: (x) => {
        cur.current = x;
        setV(x);
      },
    });
    first.current = false;
    return () => c.stop();
  }, [to, reduce, duration, delay]);
  return v;
}

export function FernlyCountUp({
  value,
  suffix = "",
}: {
  value: number;
  suffix?: string;
}) {
  const v = useFernlyCountUp(value);
  return (
    <>
      {Math.round(v)}
      {suffix}
    </>
  );
}
