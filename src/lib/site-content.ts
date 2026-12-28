import { applyMediaRestore, isCompleteSiteContent } from "./site-content-policy";
import { useEffect, useState, useCallback, useRef } from "react";

import tplAgency from "@/assets/templates/tpl-agency.jpg";
import tplSneakers from "@/assets/templates/tpl-ecom-sneakers.jpg";
import tplCoffee from "@/assets/templates/tpl-ecom-coffee.jpg";
import tplJewelry from "@/assets/templates/tpl-ecom-jewelry.jpg";
import tplPos from "@/assets/templates/tpl-pos.jpg";
import tplBeauty from "@/assets/templates/tpl-ecom-beauty.jpg";
import tplCeramics from "@/assets/templates/tpl-ecom-ceramics.jpg";
import tplEyewear from "@/assets/templates/tpl-ecom-eyewear.jpg";
import tplFashion from "@/assets/templates/tpl-fashion.jpg";
import tplSaas from "@/assets/templates/tpl-saas.jpg";
import tplArch from "@/assets/templates/tpl-architecture.jpg";
import tplCreative from "@/assets/templates/tpl-creative-dev.jpg";
import tplMobile from "@/assets/templates/tpl-mobile.jpg";
import tplDashboard from "@/assets/templates/tpl-ecom-dashboard.jpg";
import tplEditorial from "@/assets/templates/tpl-editorial.jpg";
import tplDesignSystem from "@/assets/templates/tpl-ui-system.jpg";

import {
  getDeletedMediaKeys, fetchUserMedia,
  syncSiteContentToCloud,
  fetchSiteContentFromCloud,
} from "./cloudinary";

/**
 * Verified hero background videos served from Google Cloud Storage.
 * Strictly excludes AI placeholder or legacy demo videos.
 */
export const DATABASE_HERO_VIDEOS: string[] = [
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/a9c9bb2edd4fca7679e0bfd2a9796cb7f6c2a3d273f0b05160626b1698dd4fe5.mp4",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/99f35141b76300723c57a65f50771d87b343a87d4608f8b2109d2aa5349a5fa4.mp4",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/84b6af29445ed3ffc93313fcccb890a7bc5137c5c28e196f6952f89f9cbe9064.mp4",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/d94f88711487ba603cb9c863a2394bc7e134684564d8593c1e2f90b9eef688c6.mp4",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/4cd851f32d91cb3912f4f478b65cffc3b9913432924127ea58cb77a6e7f4c43c.mp4",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/1c3481f2ff97aa8396600ad298eb66aa16cefbc9de1cb1d35fcb8555e1e511dc.mp4",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/320ba93c79ccd9585a2d49d79b0fd042eaf21706646d16a1d57c7e3d2499e172.mp4",
];

export const LEGACY_AI_MEDIA_BLACKLIST = new Set([
  "gm33q3bquos8hs0fwrzo",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/fdb602ad69ded9e6d807fc417109374625ff6fd11564381e390328919cd80a9a.mp4",
  "kwkab3etojeikeclxnx5",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/aa31245bae43dca2bc7b5b8a2d7e7c0ecb17907e45397467790d6fbff71aa270.mp4",
  "jum4pj3cdzvninwtdvfp",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/73919caaf09671c0d50876e27a01e0bef8f5ea5eab15b9aa6794e56f36773a75.mp4",
  "kwfqzovj8xfkvvph1z1y",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/b4a3641d00803c2c7f182b1d7ae5184f193a14da8f45354eb377654033bfaff6.mp4",
  "ow7c0uatyd1bx6hl7skg",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/e31516f566abfd11af308c4419424108df94bf31484394a0c1d889788782f041.mp4",
  "qhs7uxfjnmhclfsvl92g",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/8f2e0247725d5d84c834ef290dcfbcccaf1ffe28945c35d44fa810884e16ea2a.mp4",
  "vlln111ls8isi7ydnxpe",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/8abedb5fdc18ff709257892a19b0938b670b7946670a40d9d8ac811ec9bc77b0.mp4",
  "frzn8lxk1eefwk2yplhp",
  "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/a26dea0bafb1239227c61d57a9ad71ac6f25a66c80063882b3ea3ae801feea9b.mp4",
]);

/**
 * Detect whether a media URL points to a video file or Cloudinary video resource.
 */
export function isVideoMedia(url?: string | null): boolean {
  if (!url || typeof url !== "string") return false;
  const clean = url.split("?")[0].toLowerCase();
  return (
    clean.endsWith(".mp4") ||
    clean.endsWith(".webm") ||
    clean.endsWith(".mov") ||
    clean.endsWith(".m4v") ||
    clean.endsWith(".ogg") ||
    url.includes("/video/upload/") ||
    url.includes("resource_type=video") ||
    url.startsWith("data:video/")
  );
}

export interface WheelItemData {
  id?: string;
  title: string;
  category: string;
  image: string;
  href: string;
}

export interface TemplateItemData {
  id?: string;
  name: string;
  cat: string;
  tagline: string;
  img: string;
}

export interface FeatureCardItemData {
  id?: string;
  t: string;
  d: string;
  img: string;
  link: string;
}

export interface FeatureTabItemData {
  id?: string;
  tab: string;
  page: string;
  serifTitle: string;
  subtitle: string;
  bgImage: string;
  theme?: "dark" | "cream";
  mockupHeader: string;
  mockupTitle: string;
  mockupMainImage: string;
  mockupSideTop: string;
  mockupSideBottom: string;
}

export interface HeroCardData {
  id: string;
  name: string;
  title?: string;
  subtitle?: string;
  image: string;
  image2?: string;
  image3?: string;
}

export interface ServiceCardData {
  id: string;
  category: string;
  title: string;
  subtitle?: string;
  description?: string;
  img: string;
  turnaround?: string;
}

export interface StreamImageData {
  id?: string;
  src: string;
  alt: string;
}

export interface SiteContent {
  branding: {
    name: string;
    tagline: string;
    phone: string;
    email: string;
    address: string;
    workingHours: string;
    instagramUrl: string;
    linkedinUrl: string;
    youtubeUrl: string;
    githubUrl: string;
    announcement: {
      enabled: boolean;
      text: string;
      linkText: string;
      linkUrl: string;
    };
  };
  hero: {
    badge: string;
    heading: string;
    subheading: string;
    ctaPrimaryText: string;
    ctaPrimaryLink: string;
    ctaSecondaryText: string;
    ctaSecondaryLink: string;
    videos: string[];
    cards: HeroCardData[];
  };
  worksWheel: {
    label: string;
    heading: string;
    subtitle: string;
    items: WheelItemData[];
  };
  templates: {
    heading: string;
    subtitle: string;
    items: TemplateItemData[];
  };
  featureCards: {
    heading: string;
    items: FeatureCardItemData[];
  };
  featureTabs: {
    heading: string;
    subtitle: string;
    items: FeatureTabItemData[];
  };
  services: {
    items: ServiceCardData[];
  };
  streamImages: {
    items: StreamImageData[];
  };
}

export const DEFAULT_SITE_CONTENT: SiteContent = {
  branding: {
    name: "CREARE MIND",
    tagline: "Software & Digital Experiences",
    phone: "+91 63820 68495",
    email: "crearemindwebsolutions@gmail.com",
    address: "Coimbatore, Tamil Nadu, India",
    workingHours: "Mon – Sat: 9:00 AM – 7:00 PM IST",
    instagramUrl: "https://instagram.com/crearemind",
    linkedinUrl: "https://linkedin.com/company/crearemind",
    youtubeUrl: "https://youtube.com/@crearemind",
    githubUrl: "https://github.com/crearemind",
    announcement: {
      enabled: true,
      text: "Accepting new digital projects & custom software clients for 2026",
      linkText: "Get in touch",
      linkUrl: "/contact",
    },
  },
  hero: {
    badge: "CREARE MIND · 2026 EDITION",
    heading: "We build digital systems that move markets.",
    subheading: "Custom software, shop billing POS, mobile applications, and viral social media production for modern brands.",
    ctaPrimaryText: "Explore Works",
    ctaPrimaryLink: "/templates",
    ctaSecondaryText: "Start a Project",
    ctaSecondaryLink: "/contact",
    videos: DATABASE_HERO_VIDEOS,
    cards: [
      {
        id: "card-vintage-tee",
        name: "Vintage Graphic Tee Showcase",
        title: "Vintage Graphic Tee",
        subtitle: "Streetwear Editorial Apparel",
        image: "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/3e7768deb8acce17b5497507a88ed4b188d958a050f089f1b3935f8717a96bd9.jpg",
      },
      {
        id: "card-silk-sarees",
        name: "Silk Sarees Heritage",
        title: "Silk Sarees Heritage",
        subtitle: "Traditional Luxury Weaves",
        image: "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/7995766c7bf5f9c2c4cd6e2bb6e19fc23b2c5ae3471d9e3eb50e8acb81965ee7.jpg",
      },
      {
        id: "card-green-saree",
        name: "Green Silk Saree",
        title: "Green Silk Saree",
        subtitle: "Artisan Handloom Collection",
        image: "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/337a7c6de81a11eab51599aab23759490202e1be6c7b86cc93c28a160a7710ee.jpg",
      },
      {
        id: "card-chanderi-saree",
        name: "Chanderi Silk Saree",
        title: "Chanderi Silk Saree",
        subtitle: "Heritage Royal Drape",
        image: "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/a5a54cb029e7b7147fe7d0be88726991937551c8bc1b6c3396f149d8afd7ce9a.jpg",
      },
      {
        id: "card-striped-shirt",
        name: "Modern Striped Shirt",
        title: "Modern Striped Shirt",
        subtitle: "Contemporary Menswear",
        image: "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/2436f57fd3fdcd64ef044dd199016db8cd34dbb190d9c7128bbc4a51604db391.jpg",
      },
      {
        id: "card-luxury-watch",
        name: "Chronos Titanium Watch",
        title: "Chronos Titanium Watch",
        subtitle: "Luxury Swiss Horology",
        image: "https://storage.googleapis.com/crearemind-media-prod/site-media/cloudinary-migration/425606e06c5f07b5674927c3f41383fc884d90ffcb54fc0e4a456bbeadb8a647.jpg",
      },
    ],
  },
  worksWheel: {
    label: "Creare '26",
    heading: "Selected works & systems",
    subtitle: "Turn the 3D wheel with your mouse wheel, drag the drum, or select any project on the right to browse our client archive.",
    items: [
      {
        id: "wheel-1",
        title: "Aether Motion Showcase",
        image: tplAgency,
        href: "/templates",
        category: "Custom Website",
      },
      {
        id: "wheel-2",
        title: "Hyperdrive Sneaker Lab",
        image: tplSneakers,
        href: "/templates",
        category: "Streetwear & Video",
      },
      {
        id: "wheel-3",
        title: "Amber & Ash Coffee",
        image: tplCoffee,
        href: "/templates",
        category: "Retail & Commerce",
      },
      {
        id: "wheel-4",
        title: "Solis High Jewelry",
        image: tplJewelry,
        href: "/templates",
        category: "Luxury Boutique",
      },
      {
        id: "wheel-5",
        title: "QuickCart POS System",
        image: tplPos,
        href: "/templates",
        category: "Shop Billing POS",
      },
      {
        id: "wheel-6",
        title: "Luminuxe Skincare",
        image: tplBeauty,
        href: "/templates",
        category: "Botanical Beauty",
      },
      {
        id: "wheel-7",
        title: "Terra & Stone Pottery",
        image: tplCeramics,
        href: "/templates",
        category: "Ceramic Craft",
      },
      {
        id: "wheel-8",
        title: "Verve Italian Optics",
        image: tplEyewear,
        href: "/templates",
        category: "Custom Eyeworks",
      },
      {
        id: "wheel-9",
        title: "Canvas Design Systems",
        image: tplDesignSystem,
        href: "/templates",
        category: "SaaS & Dashboards",
      },
    ],
  },
  templates: {
    heading: "Templates & Client Deliverables",
    subtitle: "Every system engineered with meticulous attention to detail, micro-interactions, and conversion-ready architecture.",
    items: [
      {
        id: "tpl-1",
        name: "Aether Creative Agency",
        img: tplAgency,
        cat: "Custom Websites",
        tagline: "Editorial Swiss-style design portfolio with high-impact kinetic typography.",
      },
      {
        id: "tpl-2",
        name: "Hyperdrive Sneaker Lab",
        img: tplSneakers,
        cat: "Social Media & Video",
        tagline: "High-octane streetwear brand showcase with cinematic video loops.",
      },
      {
        id: "tpl-3",
        name: "Amber & Ash Coffee",
        img: tplCoffee,
        cat: "Retail & Commerce",
        tagline: "Artisan roastery e-commerce platform with subscription box ordering.",
      },
      {
        id: "tpl-4",
        name: "Solis High Jewelry",
        img: tplJewelry,
        cat: "Retail & Commerce",
        tagline: "Luxury diamond boutique portal with bespoke concierge consultation.",
      },
      {
        id: "tpl-5",
        name: "QuickCart Retail POS",
        img: tplPos,
        cat: "Shop Billing POS",
        tagline: "Touchscreen iPad cashier checkout with thermal GST receipt printing.",
      },
      {
        id: "tpl-6",
        name: "Luminuxe Botanical Beauty",
        img: tplBeauty,
        cat: "Retail & Commerce",
        tagline: "Organic skincare shop with ingredient breakdowns and customer reviews.",
      },
      {
        id: "tpl-7",
        name: "Terra & Stone",
        img: tplCeramics,
        cat: "Custom Websites",
        tagline: "Handcrafted ceramics catalog with workshop booking integration.",
      },
      {
        id: "tpl-8",
        name: "Verve Italian Optics",
        img: tplEyewear,
        cat: "Retail & Commerce",
        tagline: "Handmade eyewear boutique with virtual try-on and prescription order flow.",
      },
      {
        id: "tpl-9",
        name: "Canvas Design Systems",
        img: tplSaas,
        cat: "SaaS & Dashboards",
        tagline: "Multi-branch enterprise revenue reports, tax ledger & sales charts.",
      },
    ],
  },
  featureCards: {
    heading: "Everything your business needs to grow",
    items: [
      {
        id: "fc-1",
        t: "Website Development",
        d: "Mobile-friendly websites with WhatsApp chat, online payments & Google search setup.",
        img: tplAgency,
        link: "/services#web-dev",
      },
      {
        id: "fc-2",
        t: "Mobile App Engineering",
        d: "Custom mobile apps on Google Play & App Store with push notifications & live tracking.",
        img: tplMobile,
        link: "/services#mobile-apps",
      },
      {
        id: "fc-3",
        t: "Billing & POS Systems",
        d: "Super-fast barcode billing, thermal GST receipts & live inventory tracking for retail shops.",
        img: tplPos,
        link: "/services#shop-billing",
      },
      {
        id: "fc-4",
        t: "Social Media Team",
        d: "Daily branded graphics, viral reels, engaging captions & organic follower growth.",
        img: tplFashion,
        link: "/services#social-media",
      },
      {
        id: "fc-5",
        t: "Video Production",
        d: "High-retention Instagram Reels & promo video ads with animated captions & sound effects.",
        img: tplCreative,
        link: "/services#video-editing",
      },
    ],
  },
  featureTabs: {
    heading: "Grow your business",
    subtitle: "Everything from web & mobile development to shop billing and digital growth.",
    items: [
      {
        id: "ft-1",
        tab: "Services",
        page: "Web Development",
        serifTitle: "Offer services",
        subtitle: "Promote your experiences and offerings, collect attendee information, and get paid for your work.",
        bgImage: tplAgency,
        theme: "dark",
        mockupHeader: "ACHELOUS SPA",
        mockupTitle: "OUR RETREATS",
        mockupMainImage: tplCreative,
        mockupSideTop: tplArch,
        mockupSideBottom: tplCeramics,
      },
      {
        id: "ft-2",
        tab: "Online Store",
        page: "Web Development",
        serifTitle: "Sell products",
        subtitle: "Merchandise your products, manage inventory and orders, and offer multiple express payment methods.",
        bgImage: tplSneakers,
        theme: "dark",
        mockupHeader: "CREARE STORE",
        mockupTitle: "COLLECTION 2026",
        mockupMainImage: tplCeramics,
        mockupSideTop: tplCreative,
        mockupSideBottom: tplArch,
      },
      {
        id: "ft-3",
        tab: "Invoicing",
        page: "Billing Systems for Shops",
        serifTitle: "Invoice clients",
        subtitle: "Legitimize your business and get paid with professional proposals, computerized billing, and live inventory.",
        bgImage: tplPos,
        theme: "cream",
        mockupHeader: "HEIKKI INTERIORS",
        mockupTitle: "Materials sourcing and curation",
        mockupMainImage: tplCeramics,
        mockupSideTop: tplPos,
        mockupSideBottom: tplDashboard,
      },
      {
        id: "ft-4",
        tab: "Mobile Apps",
        page: "Mobile Apps",
        serifTitle: "Launch native mobile apps",
        subtitle: "Custom iOS and Android apps with biometric login, instant push notifications, and seamless offline data sync.",
        bgImage: tplMobile,
        theme: "dark",
        mockupHeader: "LUMEN APP",
        mockupTitle: "NATIVE IOS & ANDROID",
        mockupMainImage: tplMobile,
        mockupSideTop: tplCreative,
        mockupSideBottom: tplArch,
      },
      {
        id: "ft-5",
        tab: "Social Media",
        page: "Social Media Management",
        serifTitle: "Scale your social media",
        subtitle: "Daily branded graphics, high-retention viral reels, engaging carousels, and rapid follower growth for your brand.",
        bgImage: tplFashion,
        theme: "dark",
        mockupHeader: "CREARE CREATIVE",
        mockupTitle: "VIRAL FEED & REELS",
        mockupMainImage: tplFashion,
        mockupSideTop: tplCreative,
        mockupSideBottom: tplArch,
      },
      {
        id: "ft-6",
        tab: "Video Editing",
        page: "Video Editing & Reels",
        serifTitle: "Produce viral video ads",
        subtitle: "Scroll-stopping Instagram Reels, YouTube Shorts, and promo commercials with animated kinetic captions.",
        bgImage: tplCreative,
        theme: "dark",
        mockupHeader: "TIMELINE PRO",
        mockupTitle: "CINEMATIC 4K EDIT",
        mockupMainImage: tplCreative,
        mockupSideTop: tplEditorial,
        mockupSideBottom: tplArch,
      },
      {
        id: "ft-7",
        tab: "Portfolio",
        page: "UI/UX Design",
        serifTitle: "Showcase your work",
        subtitle: "Build a portfolio website to highlight projects, share your story, and help clients get in contact.",
        bgImage: tplArch,
        theme: "dark",
        mockupHeader: "NIA DESIGN",
        mockupTitle: "NIA DESIGN",
        mockupMainImage: tplArch,
        mockupSideTop: tplCreative,
        mockupSideBottom: tplCeramics,
      },
    ],
  },
  services: {
    items: [
      {
        id: "web-dev",
        category: "Software & Web",
        title: "Custom Websites & Web Applications",
        subtitle: "Modern, high-converting websites designed to turn visitors into paying customers",
        description: "We design and build clean, attractive websites and online stores that look stunning on any smartphone, tablet, or computer.",
        img: tplAgency,
        turnaround: "1 – 3 Weeks",
      },
      {
        id: "mobile-apps",
        category: "Mobile Apps",
        title: "iOS & Android Mobile Apps",
        subtitle: "Custom apps for your business published directly on Google Play Store & Apple App Store",
        description: "Give your customers a seamless mobile app on their phone. Design, development, and store launch from start to finish.",
        img: tplMobile,
        turnaround: "3 – 5 Weeks",
      },
      {
        id: "shop-billing",
        category: "Retail & Billing POS",
        title: "Shop Billing & Retail POS Systems",
        subtitle: "Lightning-fast computerized billing, barcode scanning & inventory management for your store",
        description: "Cut down long customer queues, print professional thermal GST bills in 2 seconds, and track daily sales.",
        img: tplPos,
        turnaround: "1 – 2 Weeks",
      },
      {
        id: "social-media",
        category: "Social Media Growth",
        title: "Dedicated Social Media Management",
        subtitle: "Hands-free Instagram, Facebook & LinkedIn management that brings real inquiries to your business",
        description: "Our creative team takes full care of your brand online—planning high-performing content calendars and posting daily.",
        img: tplFashion,
        turnaround: "Monthly Dedicated Service",
      },
      {
        id: "video-editing",
        category: "Video & Motion",
        title: "Viral Video Editing & Commercial Ads",
        subtitle: "Attention-grabbing Instagram Reels, YouTube Shorts & promo videos that hook viewers in 3 seconds",
        description: "Turn raw smartphone clips or product photos into viral, cinematic short-form videos with subtitles and music.",
        img: tplCreative,
        turnaround: "48-Hour Delivery / Video",
      },
      {
        id: "custom-software",
        category: "Custom Software & Cloud",
        title: "Custom Business Software & Automation",
        subtitle: "Tailor-made software to automate your daily operations, billing, and staff workflows",
        description: "Automate manual paperwork, manage customer inquiries, track staff tasks, and generate automated invoices.",
        img: tplSaas,
        turnaround: "3 – 6 Weeks",
      },
    ],
  },
  streamImages: {
    items: [
      { id: "stream-1", src: tplCoffee, alt: "Amber & Ash Coffee — Specialty Roastery & E-Commerce Store" },
      { id: "stream-2", src: tplMobile, alt: "Mira Native Mobile App — iOS & Android Fintech Wallet" },
      { id: "stream-3", src: tplSneakers, alt: "Hyperdrive Sneaker Lab — Interactive 3D E-Commerce Drop" },
      { id: "stream-4", src: tplPos, alt: "QuickCart POS — High-Speed Retail Barcode & Thermal Billing" },
      { id: "stream-5", src: tplSaas, alt: "CloudScale Enterprise SaaS — Analytics & Billing Engine" },
      { id: "stream-6", src: tplFashion, alt: "Aura Luxury Linen — Editorial Seasonal E-Commerce" },
      { id: "stream-7", src: tplDashboard, alt: "Performance Analytics Dashboard — Real-time telemetry" },
      { id: "stream-8", src: tplAgency, alt: "Aether Motion Creative — WebGL Experience" },
      { id: "stream-9", src: tplBeauty, alt: "Luminuxe Botanical Skincare — Luxury Digital Boutique" },
      { id: "stream-10", src: tplJewelry, alt: "Solis High Jewelry — Custom Diamond Craftsmanship" },
    ],
  },
};

const STORAGE_KEY = "creare_site_content_v1";
const EVENT_NAME = "creare_site_content_updated";

/** The cache is display-only and can never become an admin editing baseline. */
export function getSavedSiteContent(): SiteContent {
  if (typeof window === "undefined") return DEFAULT_SITE_CONTENT;
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return isCompleteSiteContent(parsed) ? parsed as unknown as SiteContent : DEFAULT_SITE_CONTENT;
  } catch { return DEFAULT_SITE_CONTENT; }
}
function displayPublished(content: SiteContent) {
  try { localStorage.setItem(STORAGE_KEY,JSON.stringify(content)); } catch {}
  window.dispatchEvent(new CustomEvent(EVENT_NAME,{detail:content}));
}

/** Deletion and legacy filtering is presentation-only; never write this derivative. */
export function filterPublicSiteContent(content: SiteContent, deleted: Set<string>): SiteContent {
  const clean = (url?:string) => typeof url === "string" && !!url && !deleted.has(url) &&
    !url.includes("/__l5e/") && !/hero-(?:v?[123]|library)/.test(url) &&
    ![...LEGACY_AI_MEDIA_BLACKLIST].some(bad=>url.includes(bad));
  const keep = (id:string|undefined,url:string|undefined)=>!deleted.has(id||"") && typeof url==="string" && !deleted.has(url);
  const videos=content.hero.videos.filter(clean);
  return {...content, hero:{...content.hero,
    videos:content.hero.videos.length && !videos.length ? DATABASE_HERO_VIDEOS.filter(clean) : videos,
    cards:content.hero.cards.filter(item=>keep(item.id,item.image))},
    worksWheel:{...content.worksWheel,items:content.worksWheel.items.filter(item=>keep(item.id,item.image))},
    templates:{...content.templates,items:content.templates.items.filter(item=>keep(item.id,item.img))},
    featureCards:{...content.featureCards,items:content.featureCards.items.filter(item=>keep(item.id,item.img))},
    featureTabs:{...content.featureTabs,items:content.featureTabs.items.filter(item=>keep(item.id,item.bgImage))},
    services:{...content.services,items:content.services.items.filter(item=>keep((item as ServiceCardData & {id?:string}).id,item.img))},
    streamImages:{...content.streamImages,items:content.streamImages.items.filter(item=>keep(item.id,item.src))}};
}
let mediaRefresh:Promise<unknown>|null=null;
let mediaRefreshedAt=0;
function refreshPublicMedia() {
  if(mediaRefresh)return mediaRefresh;
  if(Date.now()-mediaRefreshedAt<5*60*1000)return Promise.resolve();
  mediaRefresh=fetchUserMedia().catch(()=>[]).finally(()=>{mediaRefreshedAt=Date.now();mediaRefresh=null});
  return mediaRefresh;
}
type SaveState = "loading" | "ready" | "saving" | "saved" | "error";
export function useSiteContent(options?: { editable: boolean; accountEmail: string }) {
  const editable = !!options?.editable;
  const scope = editable ? options?.accountEmail || "" : "";
  const [content,setContent] = useState<SiteContent>(getSavedSiteContent);
  const [status,setStatus] = useState<SaveState>("loading");
  const [error,setError] = useState("");
  const [,setMediaTick]=useState(0);
  const [reload,setReload] = useState(0);
  const baseline = useRef<{revision:string;content:SiteContent}|null>(null);
  const generation = useRef(0);
  const draft = useRef<SiteContent|null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sending = useRef(false);
  const restoring = useRef(false);
  const editableRef = useRef(scope);
  editableRef.current = scope;

  useEffect(() => {
    let active = true;
    const version = ++generation.current;
    baseline.current = null; draft.current = null; sending.current = false; restoring.current = false;
    setStatus("loading");setError("");
    if (timer.current) clearTimeout(timer.current);
    const onPublished = (e: Event) => {
      if (editable) return;
      const incoming = (e as CustomEvent<SiteContent>).detail;
      if (incoming && isCompleteSiteContent(incoming)) setContent(incoming);
    };
    window.addEventListener(EVENT_NAME,onPublished);
    void fetchSiteContentFromCloud(editable).then((snapshot) => {
      if (!active || version !== generation.current || editableRef.current !== scope) return;
      if (!snapshot || !isCompleteSiteContent(snapshot.content)) {
        setStatus("error"); setError("Published content could not be verified. Refresh before editing."); return;
      }
      const published = snapshot.content as unknown as SiteContent;
      baseline.current = {revision:snapshot.revision,content:published};
      setContent(published);setStatus("ready");
      displayPublished(published);
    });
    return () => {active=false;generation.current++;if(timer.current) clearTimeout(timer.current);window.removeEventListener(EVENT_NAME,onPublished)};
  },[editable,scope,reload]);

  useEffect(()=>{if(editable)return;let active=true;void refreshPublicMedia().then(()=>{if(active)setMediaTick(x=>x+1)});return()=>{active=false}},[editable]);

  const flush = useCallback(async () => {
    if (sending.current || !baseline.current || !draft.current || !scope || editableRef.current !== scope) return;
    const version = generation.current;
    sending.current = true;
    try {
      while (draft.current && baseline.current && version === generation.current && editableRef.current === scope) {
        const saving = draft.current;
        draft.current = null;
        const result = await syncSiteContentToCloud(saving,baseline.current.revision,scope);
        if (version !== generation.current || editableRef.current !== scope) return;
        baseline.current = {revision:result.revision,content:result.content};
        displayPublished(result.content);
      }
      if (version === generation.current) setStatus("saved");
    } catch (err) {
      if (version === generation.current) {
        // Conflict/failure: stop, never replay a stale draft over a newer revision.
        baseline.current = null;draft.current = null;
        setError(err instanceof Error ? err.message : "Could not save website content.");
        setStatus("error");
      }
    } finally { if (version === generation.current) sending.current=false; }
  },[scope]);

  const updateContent = useCallback((updater:(previous:SiteContent)=>SiteContent) => {
    if (!scope || editableRef.current !== scope || !baseline.current || restoring.current) return;
    // Event handlers are the only writers. No side effects in React state updaters.
    const previous = draft.current || content;
    const next = updater(previous);
    if (JSON.stringify(next) === JSON.stringify(previous)) return;
    draft.current = next;setContent(next);setStatus("saving");setError("");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(()=>void flush(),700);
  },[content,scope,flush]);
  const updateSection = useCallback(<K extends keyof SiteContent>(section:K,data:Partial<SiteContent[K]>) =>
    updateContent(previous=>({...previous,[section]:{...previous[section],...data}})),[updateContent]);
  const restoreMedia = async (changes:unknown) => {
    if (!scope || !baseline.current || sending.current || draft.current || (status !== "ready" && status !== "saved")) throw Error("Wait until website content is fully loaded and saved.");
    const version = generation.current;
    const before = baseline.current;
    applyMediaRestore(before.content,changes); // local preview validation; server repeats under transaction lock
    sending.current=true;restoring.current=true;setStatus("saving");setError("");
    try {
      const result = await syncSiteContentToCloud(undefined,before.revision,scope,changes);
      if (version !== generation.current || editableRef.current !== scope) return;
      baseline.current={revision:result.revision,content:result.content};setContent(result.content);
      displayPublished(result.content);setStatus("saved");
    } catch(err) {
      if (version===generation.current){ baseline.current=null;setError(err instanceof Error?err.message:"Restore failed.");setStatus("error"); }
      throw err;
    } finally {if(version===generation.current){sending.current=false;restoring.current=false;}}
  };
  return {content:editable?content:filterPublicSiteContent(content,typeof window==="undefined"?new Set():getDeletedMediaKeys()),updateContent,updateSection,restoreMedia,resetToDefaults:()=>updateContent(()=>DEFAULT_SITE_CONTENT),
    canEdit:editable && !!scope && !!baseline.current && status !== "loading" && status !== "error",
    status,error,reloadContent:()=>setReload(x=>x+1)};
}
