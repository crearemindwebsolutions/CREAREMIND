import { Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useSiteContent } from "@/lib/site-content";

export function Hero() {
  const { content } = useSiteContent();
  const textRef = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      if (textRef.current) {
        gsap.to(textRef.current, {
          y: -40,
          ease: "none",
          scrollTrigger: {
            trigger: root.current,
            start: "top top",
            end: "bottom top",
            scrub: 0.8,
          },
        });
      }
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={root}
      className="relative overflow-hidden min-h-[68svh] flex flex-col justify-center pt-28 pb-16 sm:pt-36 sm:pb-20 text-white"
      aria-label="Introduction"
    >

      {/* Top Headline and Action Buttons */}
      <div ref={textRef} className="relative z-10 flex flex-col items-center px-4 text-center">
        <h1 className="max-w-[14ch] text-[38px] sm:text-[54px] md:text-[68px] lg:text-[76px] font-medium leading-[1.02] tracking-[-0.035em] text-white">
          {content.hero?.heading || (
            <>
              We build apps,<br />sites & software
            </>
          )}
        </h1>
        <div className="mt-6 sm:mt-7 flex flex-wrap items-center justify-center gap-2 sm:gap-4">
          <Link
            to="/services"
            className="inline-flex h-[36px] px-3.5 sm:h-[48px] sm:w-[200px] sm:px-0 items-center justify-center border text-[11px] sm:text-[14px] font-semibold uppercase tracking-wider backdrop-blur-sm transition-all active:scale-95 border-white/30 bg-white/10 text-white hover:bg-white hover:text-ink"
          >
            Our Services
          </Link>
          <Link
            to="/templates"
            className="inline-flex h-[36px] px-3.5 sm:h-[48px] sm:w-[200px] sm:px-0 items-center justify-center border text-[11px] sm:text-[14px] font-semibold uppercase tracking-wider backdrop-blur-sm transition-all active:scale-95 border-white/30 bg-white/10 text-white hover:bg-white hover:text-ink"
          >
            Our Works
          </Link>
          <Link
            to="/careers"
            className="inline-flex h-[36px] px-3.5 sm:h-[48px] sm:w-[200px] sm:px-0 items-center justify-center border text-[11px] sm:text-[14px] font-semibold uppercase tracking-wider backdrop-blur-sm transition-all active:scale-95 border-white/30 bg-white/10 text-white hover:bg-white hover:text-ink"
          >
            Careers
          </Link>
        </div>
      </div>
    </section>
  );
}
