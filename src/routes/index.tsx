import { createFileRoute } from "@tanstack/react-router";
import { Hero } from "@/components/site/Hero";
import { Stats } from "@/components/site/Stats";
import { FeatureTabs } from "@/components/site/FeatureTabs";
import { FeatureCards } from "@/components/site/FeatureCards";
import { GetStarted } from "@/components/site/GetStarted";
import { ImageStreamSection } from "@/components/site/ImageStreamSection";
import { Cta } from "@/components/site/Cta";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo";
import { HomeSkeleton } from "@/components/ui/SiteSkeletons";
import AnimatedGradient from "@/components/ui/animated-gradient";
import { ProjectDeck } from "@/components/ui/scroll-stacking-cards";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Creare Mind — Software Development & Digital Agency | crearemind.in" },
      {
        name: "description",
        content:
          "Official website of Creare Mind (crearemind.in). We engineer high-velocity custom websites, mobile applications (iOS & Android), shop billing POS systems, video editing, and social media growth.",
      },
      {
        name: "keywords",
        content:
          "Creare Mind, crearemind, crearemind.in, Creare Mind Technologies, software agency, web design company, mobile app developers, shop billing software, POS retail counter, video editing studio, digital marketing India",
      },
      { property: "og:site_name", content: "Creare Mind" },
      { property: "og:title", content: "Creare Mind — Software Development & Digital Agency" },
      {
        property: "og:description",
        content:
          "Official website of Creare Mind (crearemind.in). Custom websites, mobile apps, shop billing POS counters, video editing, and social media management.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/` },
      { property: "og:image", content: DEFAULT_OG_IMAGE },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Creare Mind — Software Development & Digital Agency" },
      {
        name: "twitter:description",
        content:
          "Official website of Creare Mind. Custom software, mobile apps, shop billing systems, and creative digital media.",
      },
      { name: "twitter:image", content: DEFAULT_OG_IMAGE },
    ],
    links: [
      { rel: "canonical", href: `${SITE_URL}/` },
    ],
  }),
  component: Index,
  pendingComponent: HomeSkeleton,
});

function Index() {
  return (
    <>
      <main>
        <div className="relative bg-[#07080a] overflow-hidden">
          <AnimatedGradient
            config={{
              preset: "custom",
              color1: "#050505",
              color2: "#66B3FF",
              color3: "#FFFFFF",
              rotation: 0,
              proportion: 22,
              scale: 0.01,
              speed: 8,
              distortion: 4,
              swirl: 50,
              swirlIterations: 16,
              softness: 55,
              offset: 0,
              shape: "Checks",
              shapeSize: 45,
            }}
            noise={{ opacity: 0.14, scale: 1 }}
            style={{ zIndex: 0 }}
          />
          <div className="scrim absolute inset-0 z-[1] pointer-events-none" />
          <div className="relative z-10">
            <Hero />
            <Stats />
          </div>
        </div>
        <FeatureTabs />
        <FeatureCards />
        <ProjectDeck ground="#ffffff" className="bg-paper" />
        <GetStarted />
        <ImageStreamSection />
        <Cta />
      </main>
    </>
  );
}
