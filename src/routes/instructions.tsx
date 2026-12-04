import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Laptop,
  ShieldCheck,
} from "lucide-react";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo";
import { PageSkeleton } from "@/components/ui/SiteSkeletons";

export const Route = createFileRoute("/instructions")({
  head: () => ({
    meta: [
      { title: "Internship Instructions & Guidelines — Creare Mind" },
      {
        name: "description",
        content:
          "Step-by-step application instructions, internship program rules, task submission workflow, and certification criteria at Creare Mind.",
      },
      { property: "og:site_name", content: "Creare Mind" },
      { property: "og:title", content: "Internship Instructions & Guidelines — Creare Mind" },
      { property: "og:url", content: `${SITE_URL}/instructions` },
      { property: "og:image", content: DEFAULT_OG_IMAGE },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/instructions` }],
  }),
  component: InstructionsPage,
  pendingComponent: PageSkeleton,
});

const STEPS = [
  {
    step: "01",
    title: "Create Account & Sign In",
    desc: "Sign in on Creare Mind using Google or your email before filling out the internship application.",
  },
  {
    step: "02",
    title: "Submit Accurate Application Details",
    desc: "Enter your full name exactly as it should appear on your Offer Letter and Certificate, select your domain, and optionally attach your resume.",
  },
  {
    step: "03",
    title: "Receive Offer Letter & Workspace Access",
    desc: "Once approved, your official Offer Letter is emailed to you and your Intern Dashboard (/intern) is unlocked automatically.",
  },
  {
    step: "04",
    title: "Complete Assigned Tasks & Projects",
    desc: "Log in to your Intern Dashboard, check daily tasks & milestones, and submit your GitHub / live demo links before deadlines.",
  },
];

const RULES = [
  "Maintain original code and honest project submissions — plagiarized work leads to immediate disqualification.",
  "Mark daily attendance and check announcements in the Intern Dashboard and official WhatsApp group.",
  "Use your registered email consistently across applications, task submissions, and offer letter verification.",
  "Complete at least 3+ assigned practical deliverables during the 1-month tenure to qualify for the Completion Certificate.",
  "Performance-based Letters of Recommendation (LoR) are awarded to interns demonstrating strong code quality and consistency.",
];

export function InstructionsPage() {
  const displayFont = { fontFamily: "'Fraunces', Georgia, serif" };
  const bodyFont = { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" };

  return (
    <div
      className="min-h-screen bg-[#FAF8F5] text-neutral-900 pt-28 sm:pt-32 pb-24 px-5 sm:px-8"
      style={bodyFont}
    >
      <div className="mx-auto max-w-4xl space-y-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/careers"
            className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-700 hover:text-neutral-900 shadow-2xs transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Careers</span>
          </Link>

          <Link
            to="/internship-apply"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#8B122B] hover:bg-[#730E23] px-4 py-1.5 text-xs font-semibold text-white transition-colors"
          >
            <span>Apply for Internship</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <header className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#8B122B]/20 bg-[#8B122B]/5 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#8B122B]">
            <BookOpen className="h-3.5 w-3.5" />
            Program Guidelines
          </span>
          <h1
            className="text-3xl sm:text-5xl font-medium tracking-tight text-neutral-900 leading-[1.1]"
            style={displayFont}
          >
            Internship Instructions &amp; Guidelines
          </h1>
          <p className="text-sm sm:text-base text-neutral-600 leading-relaxed max-w-2xl">
            Everything you need to know about applying, completing tasks on the Intern Dashboard, and earning your verified Creare Mind credentials.
          </p>
        </header>

        {/* Step-by-Step Guide */}
        <section className="space-y-5">
          <h2 className="text-xl sm:text-2xl font-medium text-neutral-900 flex items-center gap-2" style={displayFont}>
            <ClipboardList className="h-5 w-5 text-[#0F2744]" />
            How the Program Works
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-neutral-200 bg-white p-5 space-y-2 shadow-2xs"
              >
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#0F2744] text-xs font-bold text-white font-mono">
                  {item.step}
                </span>
                <h3 className="text-sm font-bold text-neutral-900">{item.title}</h3>
                <p className="text-xs text-neutral-600 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Code of Conduct & Completion Rules */}
        <section className="rounded-3xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-5 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <Award className="h-5 w-5 text-emerald-600" />
            <h2 className="text-xl font-medium text-neutral-900" style={displayFont}>
              Certification &amp; Conduct Rules
            </h2>
          </div>

          <ul className="space-y-3">
            {RULES.map((rule) => (
              <li key={rule} className="flex items-start gap-2.5 text-xs sm:text-sm text-neutral-700 leading-relaxed">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{rule}</span>
              </li>
            ))}
          </ul>

          <div className="pt-4 border-t border-neutral-100 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4 text-neutral-500">
              <Link to="/privacy" className="inline-flex items-center gap-1 hover:text-neutral-900 underline">
                <ShieldCheck className="h-3.5 w-3.5" />
                Privacy Policy
              </Link>
              <Link to="/terms" className="inline-flex items-center gap-1 hover:text-neutral-900 underline">
                <Laptop className="h-3.5 w-3.5" />
                Terms &amp; Conditions
              </Link>
            </div>
            <Link
              to="/internship-apply"
              className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 px-4 py-2 font-semibold text-white transition-colors"
            >
              <span>Proceed to Application</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
