/**
 * Project Deck. Designed & built by Aakash Mehra.
 *
 * A scroll-dealt deck of websites. Each card is a whole site, its live front page edge to edge. As
 * you scroll, the next card rises from below leaning toward you in 3D and out of focus, and flattens and
 * sharpens as it lands in the middle of the window; the cards beneath lean back a touch, sink back
 * and dim. The bottom-right corner of each card is cut away to hold the visit button: the project's
 * name and address.
 *
 * Scroll-linked, spring-smoothed transforms (one smoothed value drives every card), and a still,
 * sharp, straight deck under prefers-reduced-motion. Pass your projects in `projects`.
 */
"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MotionConfig, motion, useReducedMotion, useScroll, useSpring, useTransform, type MotionValue } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type Project = {
  name: string;
  /** One sentence for screen readers: what the site is. */
  summary: string;
  url: string;
  /** Short address shown on the button when the real one is long (a preview URL). */
  display?: string;
  /** A screenshot of the site, ideally 16:9. */
  image: string;
  /** The arrow's colour, from the site's own brand. */
  accent: string;
};

/** Eight sample projects with high-resolution screenshots so the deck works with no props. */
export const DEFAULT_PROJECTS: Project[] = [
  { name: "Creare Studio", summary: "Custom web platforms, mobile apps, and digital product engineering.", url: "https://crearemind.in", image: "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1600&q=80", accent: "#1F57C3" },
  { name: "Troose Tours", summary: "A goose walks a 3D globe from Delhi to Tokyo as you scroll, for an India to Japan tour company.", url: "https://troosetours.com", image: "https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1600&q=80", accent: "#0E1343" },
  { name: "Taj", summary: "Menus and bookings for three Indian restaurants in Nikko, Kawaguchiko and Okinawa.", url: "https://tajdining.jp", image: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1600&q=80", accent: "#7A1C1C" },
  { name: "Urban Tadka", summary: "Direct ordering, loyalty points and coupons for an Indian restaurant near Tama Plaza.", url: "https://urbantadka.jp", image: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1600&q=80", accent: "#1D6B45" },
  { name: "PosFlex Billing", summary: "High-speed retail POS counter software with GST invoicing and inventory sync.", url: "https://posflexgrowth.com", image: "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1600&q=80", accent: "#2563EB" },
  { name: "Atelier Savile", summary: "Bespoke menswear e-commerce storefront with custom tailoring appointments.", url: "https://ateliersavile.com", image: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1600&q=80", accent: "#1C1917" },
  { name: "Aura Botanicals", summary: "Direct-to-consumer skincare storefront and mobile shopping experience.", url: "https://aurabotanicals.in", image: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1600&q=80", accent: "#9D174D" },
  { name: "Kinetix SaaS", summary: "Real-time cloud analytics dashboard and automated workflow platform.", url: "https://kinetixcloud.io", image: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=1600&q=80", accent: "#0F766E" },
];

const host = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export type ProjectDeckProps = {
  projects?: Project[];
  /** The page ground; the cut-out corner that holds the visit button is filled with it. */
  ground?: string;
  className?: string;
  children?: ReactNode;
};

export function ProjectDeck({ projects = DEFAULT_PROJECTS, ground = "#E7E8EA", className, children }: ProjectDeckProps) {
  const deck = useRef(null as HTMLElement | null);
  const reduce = useReducedMotion() ?? false;
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 767px), (pointer: coarse)").matches
      : false
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px), (pointer: coarse)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const count = projects.length;
  const { scrollYProgress } = useScroll({ target: deck, offset: ["start start", "end end"] });
  // On desktop, use gentle spring smoothing; on mobile/touch, track native scroll 1:1 for zero lag.
  const springProgress = useSpring(scrollYProgress, { stiffness: 180, damping: 32, mass: 0.6 });
  const progress = isMobile ? scrollYProgress : springProgress;

  return (
    <MotionConfig reducedMotion="user">
      {/* ~1.8 screens of scroll per card on desktop, 1.2 screens on mobile */}
      <section
        ref={deck}
        className={cn("relative w-full touch-pan-y", className)}
        style={{ height: `${Math.max(1, count) * (isMobile ? 120 : 180)}svh` }}
        aria-label="Projects"
      >
        <div className="sticky top-0 grid h-[100svh] place-items-center overflow-hidden px-2.5 pt-20 pb-4 [perspective:1800px] sm:px-10 sm:pt-24 sm:pb-6 lg:px-14 lg:pt-28">
          {projects.map((p, i) => (
            <Card key={p.url} p={p} i={i} count={count} progress={progress} still={reduce} isMobile={isMobile} ground={ground} />
          ))}
        </div>
      </section>
      {children}
    </MotionConfig>
  );
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const ENTER = 0.72; // share of each card's screen spent arriving; the rest it rests in place

/** How far card `j` has arrived (0 below the window, 1 landed) at deck progress `v`. */
function arrived(j: number, v: number, count: number) {
  if (j <= 0) return 1;
  const span = Math.max(1, count - 1);
  return easeOut(clamp01((v * span - (j - 1)) / ENTER));
}

function Card({ p, i, count, progress, still, isMobile, ground }: {
  p: Project; i: number; count: number; progress: MotionValue<number>; still: boolean; isMobile: boolean; ground: string;
}) {
  // cards now lying on top of this one, counted smoothly
  const above = (v: number) => {
    let n = 0;
    for (let j = i + 1; j < count; j++) n += arrived(j, v, count);
    return Math.min(3, n);
  };
  const y = useTransform(progress, (v) => `${(1 - arrived(i, v, count)) * 108 - above(v) * 2.5}svh`); // covered cards lift subtly without reaching the header
  const rotateX = useTransform(progress, (v) => (isMobile ? 0 : -(1 - arrived(i, v, count)) * 30 + above(v) * 4));
  const scale = useTransform(progress, (v) => 0.9 + 0.1 * arrived(i, v, count) - above(v) * 0.05);
  const filter = useTransform(progress, (v) =>
    isMobile ? "none" : `blur(${((1 - arrived(i, v, count)) ** 2 * 12 + above(v) * 1.1).toFixed(2)}px)`
  );
  const dim = useTransform(progress, (v) => above(v) * 0.15);
  // reduced motion: no travel, each card simply appears in place when its turn comes
  const stillY = useTransform(progress, (v) => (arrived(i, v, count) >= 0.5 ? "0svh" : "110svh"));

  return (
    <motion.article
      aria-label={`${p.name}: ${p.summary}`}
      className="col-start-1 row-start-1 w-[min(100%,calc(66svh*16/9),1280px)] origin-[50%_25%] transform-gpu [backface-visibility:hidden] will-change-transform max-sm:w-full"
      style={{
        zIndex: i + 1,
        ...(still ? { y: stillY, filter: "none" } : isMobile ? { y, scale, filter: "none" } : { y, rotateX, scale, filter }),
      }}
    >
      <div className="relative overflow-hidden rounded-[20px] sm:rounded-[24px] shadow-xl sm:shadow-[0_50px_90px_-35px_rgba(10,12,20,0.5)]" style={{ background: ground }}>
        {/* the whole site, edge to edge */}
        <img
          src={p.image}
          alt={`The ${host(p.url)} homepage`}
          loading={i < 2 ? "eager" : "lazy"}
          decoding="async"
          className="block aspect-[4/5] min-h-[56svh] max-h-[68svh] w-full object-cover object-center sm:aspect-[16/9] sm:min-h-0 sm:max-h-none"
        />
        <Visit p={p} ground={ground} />
        <motion.div aria-hidden className="pointer-events-none absolute inset-0 bg-[#0A0C14]" style={{ opacity: still ? 0 : dim }} />
      </div>
    </motion.article>
  );
}

/** The visit button, set into a corner cut out of the card. */
function Visit({ p, ground }: { p: Project; ground: string }) {
  const R = 18;
  const corner = (
    <svg aria-hidden width={R} height={R} viewBox={`0 0 ${R} ${R}`} className="block">
      <path d={`M${R} 0 V${R} H0 A${R} ${R} 0 0 0 ${R} 0 Z`} fill={ground} />
    </svg>
  );
  return (
    <div className="absolute right-0 bottom-0 z-10">
      <div className="absolute right-0 bottom-full">{corner}</div>
      <div className="absolute right-full bottom-0">{corner}</div>
      <a
        href={p.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Visit ${p.name} at ${host(p.url)} (opens in a new tab)`}
        className="group flex items-center gap-3 rounded-tl-[16px] sm:rounded-tl-[20px] py-2.5 pr-1.5 pl-4 text-[#111318] outline-none sm:gap-5 sm:py-4 sm:pl-7"
        style={{ background: ground }}
      >
        <span className="flex flex-col leading-tight">
          <span className="text-[14px] font-semibold tracking-[-0.015em] sm:text-[19px]">{p.name}</span>
          <span className="text-[12px] text-[#3B3F48] underline-offset-4 group-hover:underline group-focus-visible:underline sm:text-[15px]">{p.display ?? host(p.url)}</span>
        </span>
        <span
          className="grid size-9 place-items-center rounded-full text-white transition-transform duration-200 ease-out group-hover:rotate-45 group-active:scale-90 group-focus-visible:outline-2 group-focus-visible:outline-offset-2 sm:size-[52px]"
          style={{ background: p.accent, outlineColor: p.accent }}
        >
          <ArrowUpRight className="size-4 sm:size-6" strokeWidth={2.2} />
        </span>
      </a>
    </div>
  );
}
