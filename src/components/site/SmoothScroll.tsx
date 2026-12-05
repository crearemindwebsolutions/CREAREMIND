import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type Lenis from "lenis";

export const lenisInstance: Lenis | null = null;

export function scrollToEl(el: Element | null, offset = -80) {
  if (!el || typeof window === "undefined") return;
  const top = el.getBoundingClientRect().top + window.scrollY + offset;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
}

/** Native compositor-driven smooth scrolling + lightweight IntersectionObserver & GSAP ScrollTrigger reveals. */
export function SmoothScroll() {
  const path = useRouterState({ select: (s) => s.location.pathname });

  // Compositor-only scroll progress bar (rAF-throttled passive scroll listener)
  useEffect(() => {
    if (typeof window === "undefined") return;
    let rafId = 0;
    const updateProgress = () => {
      rafId = 0;
      const progressEl = document.getElementById("scroll-progress");
      if (!progressEl) return;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      progressEl.style.transform = `scaleX(${pct.toFixed(4)})`;
    };
    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updateProgress);
    };
    updateProgress();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [path]);

  // Set up lightweight scroll animations per route without ResizeObserver thrashing
  useEffect(() => {
    if (typeof window === "undefined") return;

    if (window.location.hash) {
      const id = window.location.hash.slice(1);
      const el = document.getElementById(id);
      if (el) {
        window.setTimeout(() => scrollToEl(el, -90), 80);
      }
    } else {
      window.scrollTo({ top: 0, behavior: "auto" });
    }

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gsap.registerPlugin(ScrollTrigger);

    // 1. Lightweight IntersectionObserver for all [data-reveal] elements (no ScrollTrigger overhead)
    const revealEls = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    const io =
      !reduced && typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                const el = entry.target as HTMLElement;
                const isStagger = el.dataset["reveal"] === "stagger";
                const targets = isStagger && el.children.length > 0 ? Array.from(el.children) : [el];
                gsap.fromTo(
                  targets,
                  { opacity: 0, y: 20 },
                  {
                    opacity: 1,
                    y: 0,
                    duration: 0.5,
                    stagger: isStagger ? 0.05 : 0,
                    ease: "power2.out",
                    overwrite: "auto",
                    clearProps: "transform,opacity",
                  }
                );
                io.unobserve(el);
              }
            },
            { threshold: 0.01, rootMargin: "60px 0px" }
          )
        : null;

    if (io) {
      revealEls.forEach((el) => io.observe(el));
    }

    // 2. GSAP ScrollTrigger only for scrubbed effects when elements exist on the page
    const hasScrubbed =
      !reduced &&
      Boolean(
        document.querySelector(
          "[data-parallax], [data-words], [data-dim], [data-rise], [data-scroll-zoom], [data-scroll-content], [data-bg-shift]"
        )
      );

    const ctx = hasScrubbed
      ? gsap.context(() => {
          gsap.utils.toArray<HTMLElement>("[data-parallax]").forEach((el) => {
            const s = parseFloat(el.dataset["parallax"] || "12");
            const triggerEl = el.parentElement || el;
            gsap.fromTo(
              el,
              { yPercent: -s },
              {
                yPercent: s,
                ease: "none",
                scrollTrigger: {
                  trigger: triggerEl,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.5,
                },
              }
            );
          });

          gsap.utils.toArray<HTMLElement>("[data-words]").forEach((el) => {
            const spans = el.querySelectorAll("span");
            if (spans.length > 0) {
              gsap.fromTo(
                spans,
                { opacity: 0.2, y: 4 },
                {
                  opacity: 1,
                  y: 0,
                  stagger: 0.08,
                  ease: "power2.out",
                  scrollTrigger: {
                    trigger: el,
                    start: "top 85%",
                    end: "top 40%",
                    scrub: 0.5,
                  },
                }
              );
            }
          });

          gsap.utils.toArray<HTMLElement>("[data-dim]").forEach((el) => {
            gsap.fromTo(
              el,
              { opacity: 0.35, y: 12 },
              {
                opacity: 1,
                y: 0,
                ease: "power2.out",
                scrollTrigger: {
                  trigger: el,
                  start: "top 90%",
                  end: "top 55%",
                  scrub: 0.5,
                },
              }
            );
          });

          gsap.utils.toArray<HTMLElement>("[data-rise]").forEach((el) => {
            gsap.fromTo(
              el,
              { y: 120, scale: 0.92, opacity: 0.75 },
              {
                y: 0,
                scale: 1,
                opacity: 1,
                ease: "power2.out",
                scrollTrigger: {
                  trigger: el,
                  start: "top bottom",
                  end: "top 30%",
                  scrub: 0.6,
                },
              }
            );
          });

          gsap.utils.toArray<HTMLElement>("[data-scroll-zoom]").forEach((el) => {
            gsap.fromTo(
              el,
              { scale: 1.08 },
              {
                scale: 1,
                ease: "none",
                scrollTrigger: {
                  trigger: el.parentElement || el,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: 0.6,
                },
              }
            );
          });

          gsap.utils.toArray<HTMLElement>("[data-scroll-content]").forEach((el) => {
            const box = el.parentElement;
            if (!box) return;
            gsap.fromTo(
              el,
              { y: 0 },
              {
                y: () => -(el.scrollHeight - box.clientHeight),
                ease: "none",
                scrollTrigger: {
                  trigger: box,
                  start: "top 85%",
                  end: "bottom top",
                  scrub: 0.5,
                  invalidateOnRefresh: true,
                },
              }
            );
          });

          gsap.utils.toArray<HTMLElement>("[data-bg-shift]").forEach((el) => {
            ScrollTrigger.create({
              trigger: el,
              start: "top 72%",
              end: "bottom top",
              onEnter: () => el.classList.add("is-light"),
              onLeaveBack: () => el.classList.remove("is-light"),
              onEnterBack: () => el.classList.add("is-light"),
            });
          });
        })
      : null;

    const refreshTimer = hasScrubbed
      ? window.setTimeout(() => {
          ScrollTrigger.refresh();
        }, 250)
      : undefined;

    return () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      io?.disconnect();
      ctx?.revert();
    };
  }, [path]);

  return (
    <div
      id="scroll-progress"
      aria-hidden="true"
      className="pointer-events-none fixed left-0 top-0 z-[9999] h-[2.5px] w-full origin-left scale-x-0 bg-gradient-to-r from-paper/60 via-paper to-paper/60"
    />
  );
}

export function Words({ text, className }: { text: string; className?: string }) {
  return (
    <span data-words className={className}>
      {text.split(" ").map((w, i) => (
        <span key={i} className="inline-block">{w}&nbsp;</span>
      ))}
    </span>
  );
}
