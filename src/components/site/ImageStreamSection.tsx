import { Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles, Layers } from "lucide-react";
import { ArcGallery, type ArcItem } from "@/components/ui/arc-gallery";

const WORK = [
  { name: "Afterglow", line: "Identity and site for a night of dance, built around one long exposure.", photo: "violet-blur" },
  { name: "Heat", line: "A booking site for a movement studio, with classes that fill themselves.", photo: "orange-dancers" },
  { name: "Turn", line: "Season pages for a folk dance company, from the poster to the box office.", photo: "spinning-dress" },
  { name: "Green Room", line: "A casting agency site that opens on the reel and gets out of the way.", photo: "green-dancer" },
  { name: "Tide", line: "A swimwear shop that feels like the last hour on the beach.", photo: "beach-blur" },
  { name: "Encore", line: "Listings and tickets for a dance hall, readable from the back row.", photo: "stage-dancers" },
  { name: "Night Market", line: "Maps, stalls and opening times for a city market after dark.", photo: "neon-crowd" },
  { name: "Procession", line: "A fashion lookbook told in long exposures, one frame at a time.", photo: "yellow-walk" },
];

const ITEMS: ArcItem[] = WORK.map((w) => ({
  image: `https://reacthive.dev/library/photos/${w.photo}.webp`,
  title: w.name,
  caption: w.line,
  href: "/templates",
}));

export function ImageStreamSection() {
  return (
    <section className="relative overflow-hidden bg-[#111111] text-[#f2f2f2] border-y border-white/10 select-none">
      <ArcGallery
        items={ITEMS}
        curve={1}
        split={1}
        parallax={1}
        accent="#f2f2f2"
        ink="rgba(242,242,242,0.66)"
        titleWeight={400}
        captionWeight={300}
        cursor={
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f2f2f2] text-[12px] font-semibold text-[#111111] shadow-[0_16px_36px_-12px_rgba(0,0,0,0.7)]">
            View
          </span>
        }
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 mx-auto max-w-4xl px-5 pt-10 sm:pt-14 text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-black/70 px-4 py-1.5 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-white shadow-lg backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
            <span>Production Corridor • 120+ Deployments</span>
          </span>
          <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-5xl md:text-6xl text-white leading-[1.08]">
            Your work, front and centre.
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-balance text-xs sm:text-sm md:text-base text-neutral-300 leading-relaxed">
            Scroll or drag to browse our showcase. Every system, app, and platform we engineer is
            built for extreme velocity, conversion, and total source code ownership.
          </p>
        </div>
      </ArcGallery>

      {/* Bottom Action Bar */}
      <div className="relative z-20 flex flex-wrap items-center justify-center gap-3 sm:gap-4 px-5 pb-12 pt-2">
        <Link
          to="/templates"
          className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-7 py-3 text-xs sm:text-sm font-semibold tracking-wider text-black shadow-xl transition-all duration-300 hover:bg-neutral-200 hover:scale-105 active:scale-95"
        >
          <span>EXPLORE ALL CLIENT WORK</span>
          <ArrowRight className="h-4 w-4" />
        </Link>

        <Link
          to="/contact"
          className="inline-flex items-center justify-center gap-2 rounded-full border border-white/20 bg-neutral-900/80 px-7 py-3 text-xs sm:text-sm font-semibold tracking-wider text-white backdrop-blur-md transition-all duration-300 hover:border-white/40 hover:bg-neutral-800 hover:scale-105 active:scale-95"
        >
          <Layers className="h-4 w-4" />
          <span>START A PROJECT</span>
        </Link>
      </div>
    </section>
  );
}

export default ImageStreamSection;
