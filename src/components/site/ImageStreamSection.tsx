import { Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles, Layers } from "lucide-react";
import { CurvedLensCarousel, type LensSlide } from "@/components/ui/3d-curved-carousel";
import { useSiteContent } from "@/lib/site-content";

import tplCoffee from "@/assets/templates/tpl-ecom-coffee.jpg";
import tplMobile from "@/assets/templates/tpl-mobile.jpg";
import tplSneakers from "@/assets/templates/tpl-ecom-sneakers.jpg";
import tplPos from "@/assets/templates/tpl-pos.jpg";
import tplSaas from "@/assets/templates/tpl-saas.jpg";
import tplFashion from "@/assets/templates/tpl-fashion.jpg";
import tplEcomDashboard from "@/assets/templates/tpl-ecom-dashboard.jpg";
import tplEcomPantry from "@/assets/templates/tpl-ecom-pantry.jpg";
import tplEcomMobile from "@/assets/templates/tpl-ecom-mobile.jpg";
import tplAgency from "@/assets/templates/tpl-agency.jpg";
import tplBeauty from "@/assets/templates/tpl-ecom-beauty.jpg";
import tplJewelry from "@/assets/templates/tpl-ecom-jewelry.jpg";

type StreamImage = {
  src: string;
  alt: string;
};

const STREAM_IMAGES: StreamImage[] = [
  {
    src: tplCoffee,
    alt: "Amber & Ash Coffee — Specialty Roastery & E-Commerce Store",
  },
  {
    src: tplMobile,
    alt: "Mira Native Mobile App — iOS & Android Fintech Wallet",
  },
  {
    src: tplSneakers,
    alt: "Hyperdrive Sneaker Lab — Interactive 3D E-Commerce Drop",
  },
  {
    src: tplPos,
    alt: "QuickCart POS — High-Speed Retail Barcode & Thermal Billing",
  },
  {
    src: tplSaas,
    alt: "CloudScale Enterprise SaaS — Analytics & Billing Engine",
  },
  {
    src: tplFashion,
    alt: "Aura Luxury Linen — Editorial Seasonal E-Commerce",
  },
  {
    src: tplEcomDashboard,
    alt: "Performance Analytics Dashboard — Real-time telemetry",
  },
  {
    src: tplEcomPantry,
    alt: "Organic Grocer & Artisan Pantry Storefront",
  },
  {
    src: tplEcomMobile,
    alt: "Crypto Portfolio & Asset Management App",
  },
  {
    src: tplAgency,
    alt: "Aether Motion Creative Studio — WebGL Experience",
  },
  {
    src: tplBeauty,
    alt: "Luminuxe Botanical Skincare — Luxury Digital Boutique",
  },
  {
    src: tplJewelry,
    alt: "Solis High Jewelry — Custom Diamond Craftsmanship",
  },
];

function toLensSlide(item: StreamImage, idx: number): LensSlide {
  const parts = item.alt.split(/\s+[—-]\s+/);
  const title = (parts[0] || `Project ${idx + 1}`).trim();
  const caption = parts.slice(1).join(" — ").trim() || "Production-grade digital architecture engineered by Creare Mind.";
  return {
    title,
    kicker: "CREARE MIND · DEPLOYMENT",
    caption,
    image: item.src,
    alt: item.alt,
  };
}

export function ImageStreamSection() {
  const { content } = useSiteContent();
  const streamImages: StreamImage[] = content.streamImages?.items?.length
    ? content.streamImages.items.map((item) => ({ src: item.src, alt: item.alt }))
    : STREAM_IMAGES;
  const slides: LensSlide[] = streamImages.map(toLensSlide);

  return (
    <section className="relative overflow-hidden bg-[#0b0c0e] text-white border-y border-white/10 select-none">
      {/* Section Header */}
      <div className="relative z-10 mx-auto max-w-4xl px-5 pt-14 sm:pt-20 pb-6 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-black/70 px-4 py-1.5 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-white shadow-lg backdrop-blur-md">
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
          <span>Production Corridor • 120+ Deployments</span>
        </span>
        <h2 className="mt-5 text-balance text-4xl font-semibold tracking-tight sm:text-5xl md:text-6xl text-white leading-[1.08]">
          Your work, front and centre.
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-balance text-xs sm:text-sm md:text-base text-neutral-300 leading-relaxed">
          Every system, app, and platform we engineer is built for extreme velocity, conversion,
          and total source code ownership.
        </p>
      </div>

      {/* 3D Curved Lens Carousel */}
      <CurvedLensCarousel
        slides={slides}
        label="CREARE MIND — WORK STREAM"
        bend={0.42}
        background="#0b0c0e"
        ink="#f4f3ef"
        height="540px"
        className="sm:h-[600px]"
      />

      {/* Bottom Action Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-center gap-3 sm:gap-4 px-5 pt-4 pb-14 sm:pb-20">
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
