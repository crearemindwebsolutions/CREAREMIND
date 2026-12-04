import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ShieldCheck,
  Code2,
  CheckCircle2,
  ArrowRight,
  HeartHandshake,
  Zap,
  Building2,
} from "lucide-react";
import WavyBackground from "@/components/ui/blue-meshy-background";
import { GetStartedLink } from "@/components/site/GetStartedLink";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo";
import { PageSkeleton } from "@/components/ui/SiteSkeletons";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Us — Creare Mind | Software Development & Engineering Studio" },
      {
        name: "description",
        content:
          "Learn about Creare Mind (crearemind.in) — a software engineering studio building custom websites, mobile apps, shop billing POS systems, and creative digital products.",
      },
      {
        name: "keywords",
        content:
          "About Creare Mind, software engineering studio India, custom software development, mobile apps, shop billing POS, crearemind",
      },
      { property: "og:site_name", content: "Creare Mind" },
      { property: "og:title", content: "About Us — Creare Mind Engineering Studio" },
      {
        property: "og:description",
        content:
          "Learn about Creare Mind. High-velocity software development, mobile apps, shop billing POS, and creative media.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/about` },
      { property: "og:image", content: DEFAULT_OG_IMAGE },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "About Us — Creare Mind" },
      {
        name: "twitter:description",
        content: "Discover the vision, values, and engineering philosophy behind Creare Mind.",
      },
      { name: "twitter:image", content: DEFAULT_OG_IMAGE },
    ],
    links: [
      { rel: "canonical", href: `${SITE_URL}/about` },
    ],
  }),
  component: AboutPage,
  pendingComponent: PageSkeleton,
});

const VALUES = [
  {
    icon: Code2,
    title: "Radical Craftsmanship",
    desc: "We write clean, strictly-typed code that is maintainable, modular, and built to stand the test of time — never bloated page-builder templates.",
  },
  {
    icon: ShieldCheck,
    title: "100% Client Code Ownership",
    desc: "You own all source code, design files, databases, and deployment pipelines. No locked-in vendor traps or proprietary black boxes.",
  },
  {
    icon: Zap,
    title: "High-Velocity Sprints",
    desc: "Structured weekly milestone demos, transparent communication via WhatsApp/Slack, and rapid shipping cadence without cutting corners.",
  },
  {
    icon: HeartHandshake,
    title: "End-to-End Partnership",
    desc: "From initial napkin wireframes and custom UI design to POS thermal hardware setup and viral social video production, we deliver the complete loop.",
  },
];

export function AboutPage() {
  return (
    <div className="bg-paper text-ink">
      {/* ─── Company Overview Header ─── */}
      <section className="relative overflow-hidden bg-[#FAF8F5] text-ink px-5 pt-28 sm:pt-32 pb-12 md:pb-16">
        <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full bg-gradient-to-br from-[#FDE8DF]/70 via-[#F7DED4]/40 to-transparent blur-3xl" />
        <div className="relative mx-auto max-w-[1360px]">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-black/5 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-neutral-700">
              <Building2 className="h-3 w-3 text-neutral-800" />
              About Creare Mind
            </span>
            <h1 className="mt-4 text-3xl font-medium tracking-tight sm:text-5xl md:text-6xl font-serif leading-[1.08]">
              Engineering digital systems built for real-world scale.
            </h1>
            <p className="mt-4 text-sm sm:text-base text-neutral-600 leading-relaxed max-w-2xl">
              Creare Mind is a software development and digital engineering studio building custom web platforms, mobile applications, shop billing POS systems, and creative digital experiences for ambitious businesses.
            </p>
          </div>
        </div>
      </section>

      {/* ─── Company Story & Mission (Origin & Values) ─── */}
      <section className="border-t border-ink/10 px-5 py-12 md:px-10 md:py-18">
        <div className="mx-auto max-w-[1360px]">
          <div className="grid gap-10 lg:grid-cols-12 lg:gap-14 items-start">
            <div className="lg:col-span-5 space-y-4 sm:space-y-5">
              <span className="text-[11px] font-bold uppercase tracking-widest text-ink-muted">
                Our Origin & Mission
              </span>
              <h2 className="text-2xl font-medium tracking-tight sm:text-3xl md:text-4xl leading-tight">
                Why we built Creare Mind
              </h2>
              <p className="text-sm sm:text-base text-ink-muted leading-relaxed">
                Most businesses looking to build digital tools face an agonizing dilemma: either pay
                astronomical agency retainers for slow delivery, or settle for fragile off-the-shelf
                templates that crumble as transaction volume grows.
              </p>
              <p className="text-sm sm:text-base text-ink-muted leading-relaxed">
                We started Creare Mind to offer a fundamentally better path. We pair elite software
                architects with world-class product designers to deliver bespoke, production-grade
                solutions with high velocity, total transparency, and unwavering focus on your ROI.
              </p>
            </div>

            <div className="lg:col-span-7 grid gap-4 sm:grid-cols-2 sm:gap-5">
              {VALUES.map((v) => {
                const Icon = v.icon;
                return (
                  <div
                    key={v.title}
                    className="group rounded-[8px] border border-ink/10 bg-paper-2/60 p-5 sm:p-6 transition-all duration-300 hover:border-ink/25 hover:bg-paper-2 hover:shadow-md"
                  >
                    <div className="grid h-10 w-10 place-items-center rounded-[8px] bg-ink text-paper transition-transform duration-300 group-hover:scale-105">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-base font-semibold tracking-tight text-ink sm:text-lg">
                      {v.title}
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-sm text-ink-muted leading-relaxed">
                      {v.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ─── Engineering Standards ─── */}
      <section className="border-t border-ink/10 bg-ink text-paper px-5 py-12 md:px-10 md:py-18">
        <div className="mx-auto max-w-[1360px]">
          <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
            <span className="text-[11px] font-bold uppercase tracking-widest text-paper/60">
              Our Principles
            </span>
            <h2 className="mt-1.5 text-2xl font-medium tracking-tight sm:text-3xl md:text-4xl text-paper">
              How we work with our clients
            </h2>
            <p className="mt-2 text-xs sm:text-sm text-paper/70">
              Clear commitments that eliminate risk, delay, and miscommunication.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
            {[
              {
                t: "Direct Engineering Access",
                d: "You speak directly with the senior engineers who build your system. No account managers playing telephone.",
              },
              {
                t: "Strict Sprint Milestones",
                d: "Every week features live working demos in a staging environment so you can test features as they are built.",
              },
              {
                t: "Hardware Verification",
                d: "For POS and billing systems, we physically test receipt thermal printers, barcode scanners, and cash drawer triggers.",
              },
              {
                t: "Post-Launch Warranty",
                d: "30 days of complimentary bug-fixing and cloud tuning post-deployment to ensure your rollout is 100% stable.",
              },
            ].map((c) => (
              <div
                key={c.t}
                className="rounded-[8px] border border-white/10 bg-white/5 p-5 backdrop-blur-sm transition-colors hover:border-white/20 hover:bg-white/10"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-400/20 text-emerald-400 mb-3">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </div>
                <h3 className="text-base font-semibold tracking-tight text-white">{c.t}</h3>
                <p className="mt-1.5 text-xs text-paper/70 leading-relaxed">{c.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Closing CTA with Luxury Cream Waves (About Page Exclusive) ─── */}
      <section className="relative overflow-hidden bg-[#0c0a09] text-white text-center">
        {/* Luxury Cream Wavy GLSL Mesh Background */}
        <div className="pointer-events-none absolute inset-0 z-0 opacity-75">
          <WavyBackground theme="cream" className="h-full w-full" />
        </div>
        <div className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-t from-[#0c0a09] via-transparent to-[#0c0a09]/50" />
        <div className="pointer-events-none absolute inset-0 z-0 bg-[radial-gradient(circle_at_center,rgba(245,235,215,0.22)_0%,transparent_75%)]" />

        <div className="relative z-10 flex min-h-[460px] flex-col items-center justify-center px-5 py-20 text-center">
          <div className="mx-auto max-w-2xl">
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#e8d5c4]">
              Start Your Project
            </span>
            <h2 className="mt-3 text-3xl font-medium tracking-tight sm:text-4xl md:text-5xl leading-tight text-white">
              Ready to build something extraordinary?
            </h2>
            <p className="mt-3.5 text-xs sm:text-sm text-neutral-300 sm:text-base leading-relaxed max-w-xl mx-auto">
              Let's discuss your requirements, define your scope, and engineer software that drives
              real business revenue.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <GetStartedLink className="btn-solid !px-8 !py-3 !text-xs sm:!text-sm">
                Start a Conversation <ArrowRight className="ml-1.5 h-3.5 w-3.5 inline" />
              </GetStartedLink>
              <Link
                to="/services"
                className="rounded-full border border-white/20 bg-white/10 px-6 py-3 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-white hover:text-black sm:text-sm"
              >
                Explore All Services
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
