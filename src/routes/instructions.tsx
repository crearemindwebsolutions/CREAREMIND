import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  Laptop,
  Layers,
  Phone,
  ShieldCheck,
  Sparkles,
  Lock,
} from "lucide-react";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo";
import { PageSkeleton } from "@/components/ui/SiteSkeletons";
import {
  APPLICATION_PORTAL_EVENT,
  fetchApplicationPortalOpenFromCloud,
  fetchManagedDomainsFromCloud,
  getStoredApplicationPortalOpen,
  getStoredManagedDomains,
  MANAGED_DOMAINS_EVENT,
  type ManagedInternDomain,
} from "@/lib/intern-domains";

export const Route = createFileRoute("/instructions")({
  head: () => ({
    meta: [
      { title: "Internship Instructions & Guidelines — Creare Mind" },
      {
        name: "description",
        content:
          "Creare Mind Internship common instructions: available domains, 1-month remote format, how to join, task evaluation, Certificate & LOR, and batch guidelines.",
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
    title: "Fill the Application Form",
    desc: "Sign in and submit your internship application with accurate personal and domain details.",
  },
  {
    step: "02",
    title: "Share Your Details for Verification",
    desc: "Provide your verification details so our team can confirm your enrollment and domain track.",
  },
  {
    step: "03",
    title: "Receive Your Offer Letter",
    desc: "Once verified and approved, you will receive your official Creare Mind Internship Offer Letter.",
  },
  {
    step: "04",
    title: "Join Interns & Tasks Group / Portal",
    desc: "You will be added to the Interns & Tasks Group and unlocked on the Intern Portal (/intern).",
  },
];

const TASK_EVALUATION = [
  "You will receive weekly tasks related to your chosen domain.",
  "All tasks must be submitted on or before the assigned deadline.",
  "Tasks are evaluated based on quality, creativity, and completion.",
  "Incomplete or copied tasks will not be accepted.",
  "You must complete all assigned tasks to be eligible for the Certificate.",
];

const RULES = [
  "Be respectful and professional in all groups and communications.",
  "Do not share internal tasks, materials, or group links with outsiders.",
  "If you face any issue, inform the team immediately — do not wait till the last date.",
  "If you are unable to continue due to exams or personal reasons, inform us in advance so you can join the next batch.",
];

export function InstructionsPage() {
  const [managedDomains, setManagedDomains] = useState<ManagedInternDomain[]>(() =>
    getStoredManagedDomains()
  );
  const [portalOpen, setPortalOpen] = useState<boolean>(() => getStoredApplicationPortalOpen());

  useEffect(() => {
    let active = true;
    const sync = () => {
      Promise.all([fetchManagedDomainsFromCloud(), fetchApplicationPortalOpenFromCloud()])
        .then(([doms, isOpen]) => {
          if (!active) return;
          setManagedDomains(doms);
          setPortalOpen(isOpen);
        })
        .catch(() => {});
    };
    const onPortalEvent = (e: Event) => {
      if (e instanceof CustomEvent && typeof e.detail === "boolean") {
        setPortalOpen(e.detail);
      }
      sync();
    };
    sync();
    window.addEventListener("focus", sync);
    window.addEventListener(MANAGED_DOMAINS_EVENT, sync);
    window.addEventListener(APPLICATION_PORTAL_EVENT, onPortalEvent);
    return () => {
      active = false;
      window.removeEventListener("focus", sync);
      window.removeEventListener(MANAGED_DOMAINS_EVENT, sync);
      window.removeEventListener(APPLICATION_PORTAL_EVENT, onPortalEvent);
    };
  }, []);

  const displayFont = { fontFamily: "'Fraunces', Georgia, serif" };
  const bodyFont = { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" };

  return (
    <div
      className="min-h-screen bg-[#FAF8F5] text-neutral-900 pt-28 sm:pt-32 pb-24 px-5 sm:px-8"
      style={bodyFont}
    >
      <div className="mx-auto max-w-4xl space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/careers"
            className="inline-flex items-center gap-2 rounded-full border border-neutral-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-neutral-700 hover:text-neutral-900 shadow-2xs transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Careers</span>
          </Link>
        </div>

        <header className="space-y-4">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#8B122B]/20 bg-[#8B122B]/5 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#8B122B]">
            <BookOpen className="h-3.5 w-3.5" />
            Common Instructions for Interns
          </span>
          <h1
            className="text-3xl sm:text-5xl font-medium tracking-tight text-neutral-900 leading-[1.1]"
            style={displayFont}
          >
            Creare Mind Internship Guidelines
          </h1>
          <p className="text-sm sm:text-base text-neutral-600 leading-relaxed max-w-2xl">
            Welcome to the Creare Mind Internship Program — a remote, task-based internship designed to give you real practical experience in your chosen domain.
          </p>
        </header>

        {/* 1 & 2: About Internship, Domains, Duration & Mode */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 space-y-4 shadow-2xs">
            <h2 className="text-lg font-medium text-neutral-900 flex items-center gap-2" style={displayFont}>
              <Layers className="h-4.5 w-4.5 text-[#8B122B]" />
              Available Domains
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {managedDomains.map((d) => (
                <div
                  key={d.id}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                    d.isOpen
                      ? "border-neutral-100 bg-[#FAF8F5] text-neutral-800"
                      : "border-neutral-200/70 bg-neutral-100/70 text-neutral-500"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        d.isOpen ? "text-emerald-600" : "text-neutral-400"
                      }`}
                    />
                    <span className="truncate">{d.name}</span>
                  </span>
                  {!d.isOpen && (
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-neutral-500 shrink-0">
                      Paused
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 space-y-4 shadow-2xs">
            <h2 className="text-lg font-medium text-neutral-900 flex items-center gap-2" style={displayFont}>
              <Clock className="h-4.5 w-4.5 text-[#0F2744]" />
              Duration &amp; Mode
            </h2>
            <ul className="space-y-2.5 text-xs text-neutral-700 leading-relaxed">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0F2744] shrink-0 mt-0.5" />
                <span><strong>Duration:</strong> 1 Month</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0F2744] shrink-0 mt-0.5" />
                <span><strong>Mode:</strong> 100% Remote / Work From Home</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#0F2744] shrink-0 mt-0.5" />
                <span><strong>Flexible Timings:</strong> Complete tasks at your own pace</span>
              </li>
            </ul>
            <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/70 px-3 py-2.5 text-[11.5px] text-emerald-900 leading-relaxed">
              <strong>Training, Tasks, Guidance &amp; Mentorship</strong> are provided as part of the program with no hidden charges.
            </div>
          </div>
        </section>

        {/* 4: How to Join */}
        <section className="space-y-4">
          <h2 className="text-xl sm:text-2xl font-medium text-neutral-900 flex items-center gap-2" style={displayFont}>
            <ClipboardList className="h-5 w-5 text-[#0F2744]" />
            How to Join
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

        {/* 5 & 6: Tasks & Evaluation + Certificate & LOR */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <FileCheck2 className="h-5 w-5 text-[#8B122B]" />
              <h2 className="text-lg font-medium text-neutral-900" style={displayFont}>
                Tasks &amp; Evaluation
              </h2>
            </div>
            <ul className="space-y-2.5">
              {TASK_EVALUATION.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-xs sm:text-sm text-neutral-700 leading-relaxed">
                  <CheckCircle2 className="h-4 w-4 text-[#8B122B] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <Award className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-medium text-neutral-900" style={displayFont}>
                Certificate &amp; LOR
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
              On successful completion of all assigned tasks and evaluation, you will receive:
            </p>
            <ul className="space-y-2.5">
              <li className="flex items-start gap-2.5 text-xs sm:text-sm text-neutral-800 font-medium leading-relaxed">
                <Sparkles className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Internship Completion Certificate</span>
              </li>
              <li className="flex items-start gap-2.5 text-xs sm:text-sm text-neutral-800 font-medium leading-relaxed">
                <Sparkles className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>Letter of Recommendation (LOR) — Based on performance</span>
              </li>
            </ul>
            <p className="text-xs text-neutral-500 leading-relaxed pt-1">
              Certificates are issued only after full task completion and evaluation, with no charges for training, mentorship, or certification.
            </p>
          </div>
        </section>

        {/* 7: Rules & Discipline */}
        <section className="rounded-3xl border border-neutral-200 bg-white p-6 sm:p-8 space-y-5 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#0F2744]" />
            <h2 className="text-xl font-medium text-neutral-900" style={displayFont}>
              Rules &amp; Discipline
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

          {/* 8 & 9: Next Batch & Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="rounded-2xl border border-neutral-100 bg-[#FAF8F5] p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-neutral-900">
                <Calendar className="h-4 w-4 text-[#8B122B]" />
                <span>Next Batch</span>
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">
                If you miss the current batch, you can join the next batch. Please message us in early January for next batch details.
              </p>
            </div>

            <div className="rounded-2xl border border-neutral-100 bg-[#FAF8F5] p-4 space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold text-neutral-900">
                <Phone className="h-4 w-4 text-[#0F2744]" />
                <span>Contact Team Creare Mind</span>
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">
                For any doubts related to tasks, certificate, or batch, reach out to{" "}
                <a href="tel:9123599849" className="font-semibold text-[#0F2744] underline">
                  9123599849
                </a>
                .
              </p>
            </div>
          </div>

          <p className="text-xs text-neutral-500 italic">
            By joining, you agree to follow all the above instructions.
          </p>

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
            {portalOpen ? (
              <Link
                to="/internship-apply"
                className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 px-4 py-2 font-semibold text-white transition-colors"
              >
                <span>Proceed to Application</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-200 px-4 py-2 font-semibold text-neutral-600 cursor-not-allowed">
                <Lock className="h-3.5 w-3.5" />
                <span>Application Closed</span>
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
