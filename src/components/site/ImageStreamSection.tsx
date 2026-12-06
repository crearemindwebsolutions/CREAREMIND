import { ArcGallery, type ArcItem } from "@/components/ui/arc-gallery";

const WORK = [
  { name: "Afterglow", line: "Night dance identity & site.", photo: "violet-blur" },
  { name: "Heat", line: "Movement classes booking site.", photo: "orange-dancers" },
  { name: "Turn", line: "Folk dance season & tickets.", photo: "spinning-dress" },
  { name: "Green Room", line: "Reel-first casting agency.", photo: "green-dancer" },
  { name: "Tide", line: "Coastal swimwear storefront.", photo: "beach-blur" },
  { name: "Encore", line: "Live hall tickets & listings.", photo: "stage-dancers" },
  { name: "Night Market", line: "City night market guide.", photo: "neon-crowd" },
  { name: "Procession", line: "Editorial fashion lookbook.", photo: "yellow-walk" },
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
