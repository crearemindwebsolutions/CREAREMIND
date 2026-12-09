import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CalendarDays,
  Code2,
  Compass,
  FileText,
  Laptop,
  Lock,
  Mail,
  MapPin,
  Rocket,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo";
import { PageSkeleton } from "@/components/ui/SiteSkeletons";
import {
  fetchApplicationsFromCloud,
  getStoredApplications,
  type InternshipApplication,
} from "@/lib/intern-applications";
import {
  APPLICATION_PORTAL_EVENT,
  fetchApplicationPortalOpenFromCloud,
  fetchManagedDomainsFromCloud,
  getDomainAvailability,
  getStoredApplicationPortalOpen,
  getStoredManagedDomains,
  inferDomainRoleMeta,
  MANAGED_DOMAINS_EVENT,
  type DomainCategory,
  type ManagedInternDomain,
} from "@/lib/intern-domains";

export const Route = createFileRoute("/careers")({
  head: () => ({
    meta: [
      { title: "Careers & Internships — Creare Mind" },
      {
        name: "description",
        content:
          "Careers & Internship Opportunities at Creare Mind (crearemind.in). Explore open engineering, mobile, UI/UX design, AI automation roles, and our 1-month industrial internship program.",
      },
      {
        name: "keywords",
        content:
          "Creare Mind careers, software engineering jobs, Flutter developer, React developer, UI/UX designer, tech internships India, Creare Mind hiring",
      },
      { property: "og:site_name", content: "Creare Mind" },
      {
        property: "og:title",
        content: "Careers & Internships — Creare Mind",
      },
      {
        property: "og:description",
        content:
          "Explore open engineering roles and hands-on 1-month industrial internships at Creare Mind.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: `${SITE_URL}/careers` },
      { property: "og:image", content: DEFAULT_OG_IMAGE },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/careers` }],
  }),
  component: CareersPage,
  pendingComponent: PageSkeleton,
});

type RoleCategory = "All" | DomainCategory;

interface InternshipRoleCard {
  id: string;
  domainName: string;
  title: string;
  category: DomainCategory;
  type: string;
  location: string;
  summary: string;
  skills: string[];
  badge?: string;
  featured?: boolean;
  isOpen: boolean;
  isFull: boolean;
  remaining: number | null;
  maxApplications: number | null;
}

const STUDIO_PERKS = [
  {
    icon: Code2,
    title: "Ship Real Production Code",
    desc: "Work directly on live client platforms, mobile apps, and POS systems rather than throwaway exercises.",
  },
  {
    icon: Users,
    title: "Direct Engineering Mentorship",
    desc: "Get regular code reviews, architecture walkthroughs, and product feedback from senior engineering leads.",
  },
  {
    icon: Laptop,
    title: "Remote-First Flexibility",
    desc: "Collaborate asynchronously with clear sprint milestones and focused deep-work blocks.",
  },
  {
    icon: Award,
    title: "Verified Credentials & Growth",
    desc: "Earn official offer letters, completion certificates, and performance-based Letters of Recommendation.",
  },
];

export function CareersPage() {
  const [selectedCategory, setSelectedCategory] = useState<RoleCategory>("All");
  const [managedDomains, setManagedDomains] = useState<ManagedInternDomain[]>(() =>
    getStoredManagedDomains()
  );
  const [allApplications, setAllApplications] = useState<InternshipApplication[]>(() =>
    getStoredApplications()
  );
  const [portalOpen, setPortalOpen] = useState<boolean>(() => getStoredApplicationPortalOpen());

  useEffect(() => {
    let active = true;
    const syncData = () => {
      Promise.all([
        fetchManagedDomainsFromCloud(),
        fetchApplicationsFromCloud(),
        fetchApplicationPortalOpenFromCloud(),
      ])
        .then(([doms, apps, isPortalOpen]) => {
          if (!active) return;
          setManagedDomains(doms);
          setAllApplications(apps);
          setPortalOpen(isPortalOpen);
        })
        .catch(() => {});
    };

    syncData();
    const handleStorage = (e: StorageEvent) => {
      if (
        !e.key ||
        e.key.includes("managed_intern_domains") ||
        e.key.includes("application_portal_open") ||
        e.key.includes("intern")
      ) {
        syncData();
      }
    };
    const handleDomainEvent = (e: Event) => {
      if (e instanceof CustomEvent && Array.isArray(e.detail)) {
        setManagedDomains(e.detail as ManagedInternDomain[]);
      }
      syncData();
    };
    const handlePortalEvent = (e: Event) => {
      if (e instanceof CustomEvent && typeof e.detail === "boolean") {
        setPortalOpen(e.detail);
      }
      syncData();
    };
    window.addEventListener("focus", syncData);
    window.addEventListener("storage", handleStorage);
    window.addEventListener(MANAGED_DOMAINS_EVENT, handleDomainEvent);
    window.addEventListener(APPLICATION_PORTAL_EVENT, handlePortalEvent);
    return () => {
      active = false;
      window.removeEventListener("focus", syncData);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(MANAGED_DOMAINS_EVENT, handleDomainEvent);
      window.removeEventListener(APPLICATION_PORTAL_EVENT, handlePortalEvent);
    };
  }, []);

  const liveRoles: InternshipRoleCard[] = useMemo(() => {
    return managedDomains.map((d) => {
      const meta = inferDomainRoleMeta(d.name, d.description);
      const avail = getDomainAvailability(d.name, managedDomains, allApplications);
      return {
        id: d.id,
        domainName: d.name,
        title: `${d.name} Intern`,
        category: meta.category,
        type: "1-Month Internship",
        location: "Virtual / Remote",
        summary: meta.summary,
        skills: meta.skills,
        badge: d.badge,
        featured: d.featured,
        isOpen: avail.isOpen,
        isFull: avail.isFull,
        remaining: avail.remaining,
        maxApplications: avail.maxApplications,
      };
    });
  }, [managedDomains, allApplications]);

  const filteredRoles =
    selectedCategory === "All"
      ? liveRoles
      : liveRoles.filter((role) => role.category === selectedCategory);

  const displayFont = { fontFamily: "'Fraunces', Georgia, serif" };
  const bodyFont = { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" };

  return (
    <div
      className="relative min-h-screen bg-[#FAF8F5] text-neutral-900 pt-28 sm:pt-32 pb-24"
      style={bodyFont}
    >
      {/* Subtle Ambient Glow */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px]"
        style={{
          background:
            "radial-gradient(ellipse 75% 60% at 50% 0%, rgba(15, 39, 68, 0.07), rgba(139, 18, 43, 0.05) 55%, transparent 100%)",
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-6xl px-5 sm:px-8 space-y-20">
        {/* ─── Hero Section ─── */}
        <section className="max-w-3xl mx-auto text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#8B122B]/20 bg-[#8B122B]/6 px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-[#8B122B]">
            <Sparkles className="h-3 w-3" />
            Creare Mind · Careers
          </span>

          <h1
            className="mt-5 text-4xl sm:text-5xl md:text-6xl font-medium tracking-tight text-neutral-900 leading-[1.08]"
            style={displayFont}
          >
            Build products that{" "}
            <span className="italic text-[#8B122B]">matter</span> with us.
          </h1>

          <p className="mt-5 text-sm sm:text-lg text-neutral-600 leading-relaxed max-w-2xl mx-auto">
            Join an engineering and design team shipping custom web platforms, Flutter mobile apps, AI automations, and retail POS systems for ambitious businesses.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/intern"
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 px-5 py-3 text-xs sm:text-sm font-semibold text-neutral-800 shadow-2xs transition-colors"
            >
              <span>Intern Dashboard</span>
            </Link>
            <a
              href="#open-roles"
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 bg-white hover:bg-neutral-50 px-5 py-3 text-xs sm:text-sm font-semibold text-neutral-800 shadow-2xs transition-colors"
            >
              <span>View Open Roles</span>
            </a>
          </div>
        </section>

        {/* ─── Featured Internship Program ─── */}
        <section className="rounded-3xl border border-neutral-200/90 bg-white p-6 sm:p-10 shadow-[0_20px_50px_-24px_rgba(15,39,68,0.12)]">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                {portalOpen ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-semibold text-emerald-700">
                    <CalendarDays className="h-3.5 w-3.5" />
                    Applications Open · Batch: 10 Dec 2026 – 10 Jan 2027
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-1 text-[11px] font-semibold text-rose-700">
                    <Lock className="h-3.5 w-3.5" />
                    Application Closed
                  </span>
                )}
                <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-100 px-3 py-1 text-[11px] font-semibold text-neutral-700">
                  Virtual / Remote
                </span>
              </div>
              <h2
                className="text-2xl sm:text-3xl font-medium tracking-tight text-neutral-900"
                style={displayFont}
              >
                1-Month Industrial Training &amp; Internship Program
              </h2>
              <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                Designed for students and aspiring engineers to build 3+ production-grade projects, receive direct code reviews, and earn an official Offer Letter, Completion Certificate, and performance-based LoR.
              </p>
            </div>

            {portalOpen ? (
              <Link
                to="/internship-apply"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0F2744] hover:bg-[#16365e] px-6 py-3.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-colors shrink-0"
              >
                <span>Apply Now</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <span className="inline-flex items-center justify-center gap-2 rounded-xl bg-neutral-200 px-6 py-3.5 text-xs sm:text-sm font-semibold text-neutral-600 cursor-not-allowed shrink-0">
                <Lock className="h-4 w-4" />
                <span>Application Closed</span>
              </span>
            )}
          </div>
        </section>

        {/* ─── Open Internship Roles ─── */}
        <section id="open-roles" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#8B122B]">
                <Briefcase className="h-3.5 w-3.5" />
                Open Internship Positions
              </span>
              <h2
                className="mt-1.5 text-2xl sm:text-4xl font-medium tracking-tight text-neutral-900"
                style={displayFont}
              >
                Internship Roles
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(["All", "Web & Fullstack", "Mobile", "AI & Automation", "Design"] as RoleCategory[]).map(
                (cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? "bg-neutral-900 text-white"
                          : "border border-neutral-200 bg-white text-neutral-600 hover:text-neutral-900"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {!portalOpen && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 flex items-center gap-3 text-xs sm:text-sm text-rose-800">
              <Lock className="h-4 w-4 text-rose-600 shrink-0" />
              <span>
                <strong>Application Closed:</strong> All internship applications are currently closed. Please check back later when the next intake opens.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredRoles.map((role) => {
              const disabled = !portalOpen || !role.isOpen || role.isFull;
              return (
                <div
                  key={role.id}
                  className={`flex flex-col justify-between rounded-2xl border bg-white p-6 shadow-2xs transition-colors space-y-5 ${
                    disabled
                      ? "border-neutral-200/70 opacity-80"
                      : "border-neutral-200/90 hover:border-neutral-300"
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="rounded-full bg-[#8B122B]/8 border border-[#8B122B]/15 px-2.5 py-0.5 font-semibold text-[#8B122B]">
                        {role.category}
                      </span>
                      <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 font-medium text-neutral-700">
                        {role.type}
                      </span>
                      {role.badge && (
                        <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 font-semibold text-amber-800">
                          {role.badge}
                        </span>
                      )}
                      {!portalOpen ? (
                        <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 font-semibold text-rose-700">
                          Application Closed
                        </span>
                      ) : !role.isOpen ? (
                        <span className="rounded-full bg-neutral-200 px-2.5 py-0.5 font-semibold text-neutral-700">
                          Paused
                        </span>
                      ) : role.isFull ? (
                        <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 font-semibold text-rose-700">
                          Slots Filled
                        </span>
                      ) : role.remaining !== null ? (
                        <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 font-semibold text-emerald-700">
                          {role.remaining} slots left
                        </span>
                      ) : null}
                      <span className="inline-flex items-center gap-1 text-neutral-500">
                        <MapPin className="h-3 w-3" />
                        {role.location}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold tracking-tight text-neutral-900">
                      {role.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-600 leading-relaxed">
                      {role.summary}
                    </p>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {role.skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-lg border border-neutral-200/80 bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-medium text-neutral-700"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-neutral-100 flex items-center justify-between gap-3">
                    {disabled ? (
                      <span className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-200 px-4 py-2 text-xs font-semibold text-neutral-600 cursor-not-allowed">
                        <Lock className="h-3.5 w-3.5" />
                        <span>
                          {!portalOpen
                            ? "Application Closed"
                            : !role.isOpen
                              ? "Applications Paused"
                              : "Slots Filled"}
                        </span>
                      </span>
                    ) : (
                      <Link
                        to="/internship-apply"
                        search={{ domain: role.domainName }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 px-4 py-2 text-xs font-semibold text-white transition-colors"
                      >
                        <span>Apply Now</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                    <span className="text-[11px] font-medium text-neutral-500">
                      Batch: 10 Dec 2026
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ─── Why Build With Us ─── */}
        <section className="space-y-6">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-neutral-500">
              <Compass className="h-3.5 w-3.5" />
              Life at Creare Mind
            </span>
            <h2
              className="mt-1.5 text-2xl sm:text-3xl font-medium tracking-tight text-neutral-900"
              style={displayFont}
            >
              Why engineers &amp; designers grow faster here
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {STUDIO_PERKS.map((perk) => {
              const Icon = perk.icon;
              return (
                <div
                  key={perk.title}
                  className="rounded-2xl border border-neutral-200/90 bg-white p-4 sm:p-5 space-y-2.5 sm:space-y-3 shadow-2xs"
                >
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#0F2744] text-white">
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="text-sm font-bold text-neutral-900">{perk.title}</h3>
                  <p className="text-xs text-neutral-600 leading-relaxed">{perk.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* ─── Hiring & Onboarding Process ─── */}
        <section className="rounded-3xl bg-[#0F2744] text-white p-7 sm:p-10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-rose-200">
                <Rocket className="h-3.5 w-3.5" />
                Simple Hiring Flow
              </span>
              <h2 className="text-2xl sm:text-3xl font-medium tracking-tight" style={displayFont}>
                From application to onboarding in 48 hours.
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                No endless rounds. Submit your application or portfolio, complete a quick review with our engineering leads, and receive your official Offer Letter.
              </p>
            </div>

            <div className="flex flex-wrap gap-3 shrink-0">
              {portalOpen ? (
                <Link
                  to="/internship-apply"
                  className="inline-flex items-center gap-2 rounded-xl bg-white hover:bg-neutral-100 px-5 py-3 text-xs sm:text-sm font-semibold text-neutral-900 transition-colors"
                >
                  <span>Apply for Internship</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-xl bg-white/15 border border-white/20 px-5 py-3 text-xs sm:text-sm font-semibold text-white/80 cursor-not-allowed">
                  <Lock className="h-4 w-4" />
                  <span>Application Closed</span>
                </span>
              )}
              <a
                href="mailto:career@crearemind.in"
                className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 hover:bg-white/15 px-5 py-3 text-xs sm:text-sm font-semibold text-white transition-colors"
              >
                <Mail className="h-4 w-4" />
                <span>career@crearemind.in</span>
              </a>
            </div>
          </div>
        </section>

        {/* ─── Instructions, Privacy Policy & Terms & Conditions ─── */}
        <section className="space-y-6">
          <div className="max-w-2xl">
            <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-neutral-500">
              Guidelines &amp; Policies
            </span>
            <h2
              className="mt-1.5 text-2xl sm:text-3xl font-medium tracking-tight text-neutral-900"
              style={displayFont}
            >
              Instructions, Privacy &amp; Terms
            </h2>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
            <Link
              to="/instructions"
              className="group rounded-2xl border border-neutral-200/90 bg-white p-4 sm:p-6 shadow-2xs hover:border-[#8B122B]/40 transition-all flex flex-col justify-between space-y-3 sm:space-y-4"
            >
              <div className="space-y-2.5">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#8B122B]/10 text-[#8B122B]">
                  <BookOpen className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-neutral-900">Instructions Page</h3>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Read step-by-step application steps, Intern Dashboard task rules, and certification requirements.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B122B]">
                <span>Read Instructions</span>
                <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>

            <Link
              to="/privacy"
              className="group rounded-2xl border border-neutral-200/90 bg-white p-4 sm:p-6 shadow-2xs hover:border-[#0F2744]/40 transition-all flex flex-col justify-between space-y-3 sm:space-y-4"
            >
              <div className="space-y-2.5">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#0F2744]/10 text-[#0F2744]">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-neutral-900">Privacy Policy</h3>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Learn how we collect, protect, and handle applicant data, resumes, and account credentials.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F2744]">
                <span>View Privacy Policy</span>
                <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>

            <Link
              to="/terms"
              className="col-span-2 md:col-span-1 group rounded-2xl border border-neutral-200/90 bg-white p-4 sm:p-6 shadow-2xs hover:border-neutral-400 transition-all flex flex-col justify-between space-y-3 sm:space-y-4"
            >
              <div className="space-y-2.5">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-100 text-neutral-800">
                  <FileText className="h-4 w-4" />
                </div>
                <h3 className="text-base font-bold text-neutral-900">Terms &amp; Conditions</h3>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  Review program eligibility, code ownership, conduct standards, and official offer terms.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-800">
                <span>View Terms &amp; Conditions</span>
                <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
