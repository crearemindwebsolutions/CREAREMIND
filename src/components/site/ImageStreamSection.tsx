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
    <section className="relative overflow-hidden bg-black text-[#f2f2f2] border-b border-white/10 select-none">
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
      />
    </section>
  );
}

export default ImageStreamSection;
