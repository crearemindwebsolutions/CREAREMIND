import React, { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  ExternalLink,
  FileText,
  Laptop,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo";
import { PageSkeleton } from "@/components/ui/SiteSkeletons";
import {
  submitInternshipApplication,
  uploadInternResume,
  openOrDownloadResume,
  fetchApplicationsFromCloud,
  getStoredApplications,
  getUserAppliedDomains,
  normalizeDomain,
  type InternshipApplication,
} from "@/lib/intern-applications";
import {
  APPLICATION_PORTAL_EVENT,
  fetchApplicationPortalOpenFromCloud,
  fetchManagedDomainsFromCloud,
  getDomainAvailability,
  getStoredApplicationPortalOpen,
  getStoredManagedDomains,
  MANAGED_DOMAINS_EVENT,
  type ManagedInternDomain,
} from "@/lib/intern-domains";
import { useSession } from "@/hooks/use-session";

export const Route = createFileRoute("/internship-apply")({
  validateSearch: (search: Record<string, unknown>): { domain?: string } => ({
    domain: typeof search.domain === "string" ? search.domain : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Apply for Internship — Creare Mind" },
      {
        name: "description",
        content:
          "Apply for the 1-Month Industrial Training & Internship Program at Creare Mind. Work on 3+ real-world projects with direct engineering mentorship.",
      },
      { property: "og:title", content: "Apply for Internship — Creare Mind" },
      { property: "og:url", content: `${SITE_URL}/internship-apply` },
      { property: "og:image", content: DEFAULT_OG_IMAGE },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/internship-apply` }],
  }),
  component: InternshipApplyPage,
  pendingComponent: PageSkeleton,
});

export function InternshipApplyPage() {
  const { user, ready } = useSession();
  const [submittedAppId, setSubmittedAppId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState("");
  const [contactNumber, setContactNumber] = useState("");
  const [country, setCountry] = useState("India");
  const [collegeName, setCollegeName] = useState("");
  const [qualification, setQualification] = useState("");
  const [currentYear, setCurrentYear] = useState("");
  const [domain, setDomain] = useState("");
  const [referralSource, setReferralSource] = useState("");
  const [followedLinkedIn, setFollowedLinkedIn] = useState("");
  const [joinedWhatsApp, setJoinedWhatsApp] = useState("");
  const [resumeUrl, setResumeUrl] = useState("");
  const [resumeFilename, setResumeFilename] = useState("");
  const [uploadingResume, setUploadingResume] = useState(false);
  const [appliedDomains, setAppliedDomains] = useState<string[]>([]);
  const [managedDomains, setManagedDomains] = useState<ManagedInternDomain[]>(() =>
    getStoredManagedDomains()
  );
  const [allApplications, setAllApplications] = useState<InternshipApplication[]>(() =>
    getStoredApplications()
  );
  const [portalOpen, setPortalOpen] = useState<boolean>(() => getStoredApplicationPortalOpen());

  useEffect(() => {
    let active = true;
    const searchDomain =
      typeof window !== "undefined"
        ? new URLSearchParams(window.location.search).get("domain") || ""
        : "";
    const syncDomainsAndApps = () => {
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

          // Pre-select domain from ?domain=... if valid & open, or clear stale unavailable selection
          setDomain((prev) => {
            const candidate = prev || searchDomain || "";
            if (!candidate) return "";
            const match = doms.find((d) => normalizeDomain(d.name) === normalizeDomain(candidate));
            if (!match) return "";
            const avail = getDomainAvailability(match.name, doms, apps);
            if (!avail.isOpen || avail.isFull) return "";
            return match.name;
          });
        })
        .catch(() => {});
    };

    syncDomainsAndApps();

    const handleDomainEvent = (e: Event) => {
      const detail = (e as CustomEvent<ManagedInternDomain[] | undefined>).detail;
      setManagedDomains(Array.isArray(detail) && detail.length ? detail : getStoredManagedDomains());
    };
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key.includes("managed_intern_domains")) {
        setManagedDomains(getStoredManagedDomains());
      }
      if (!e.key || e.key.includes("application_portal_open")) {
        setPortalOpen(getStoredApplicationPortalOpen());
      }
      if (!e.key || e.key.includes("creare_internship_applications")) {
        setAllApplications(getStoredApplications());
      }
    };
    const handlePortalEvent = (e: Event) => {
      if (e instanceof CustomEvent && typeof e.detail === "boolean") {
        setPortalOpen(e.detail);
      } else {
        setPortalOpen(getStoredApplicationPortalOpen());
      }
    };

    window.addEventListener("focus", syncDomainsAndApps);
    window.addEventListener("storage", handleStorage);
    window.addEventListener(MANAGED_DOMAINS_EVENT, handleDomainEvent);
    window.addEventListener(APPLICATION_PORTAL_EVENT, handlePortalEvent);
    return () => {
      active = false;
      window.removeEventListener("focus", syncDomainsAndApps);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(MANAGED_DOMAINS_EVENT, handleDomainEvent);
      window.removeEventListener(APPLICATION_PORTAL_EVENT, handlePortalEvent);
    };
  }, [user?.email]);

  useEffect(() => {
    const activeEmail = (email || user?.email || "").trim().toLowerCase();
    const userApplied = activeEmail ? getUserAppliedDomains(activeEmail, allApplications) : [];
    setAppliedDomains(userApplied);
    setDomain((prev) => {
      if (!prev) return "";
      const already = userApplied.some((a) => normalizeDomain(a) === normalizeDomain(prev));
      return already ? "" : prev;
    });
  }, [email, user?.email, allApplications]);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user?.email, email]);

  const handleReset = () => {
    setEmail(user?.email || "");
    setFullName("");
    setGender("");
    setContactNumber("");
    setCountry("India");
    setCollegeName("");
    setQualification("");
    setCurrentYear("");
    setDomain("");
    setReferralSource("");
    setFollowedLinkedIn("");
    setJoinedWhatsApp("");
    setResumeUrl("");
    setResumeFilename("");
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingResume(true);
    try {
      const uploaded = await uploadInternResume(file);
      setResumeUrl(uploaded.resumeUrl);
      setResumeFilename(uploaded.resumeFilename);
      toast.success("Resume uploaded successfully.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload resume.");
    } finally {
      setUploadingResume(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalOpen) {
      toast.error("Application Closed — internship applications are currently disabled.");
      return;
    }
    if (!user) {
      toast.error("Please log in before submitting your internship application.");
      return;
    }
    if (
      !email.trim() ||
      !fullName.trim() ||
      !gender ||
      !contactNumber.trim() ||
      !country.trim() ||
      !collegeName.trim() ||
      !qualification ||
      !currentYear.trim() ||
      !domain ||
      !referralSource ||
      !followedLinkedIn ||
      !joinedWhatsApp
    ) {
      toast.error("Please complete all required (*) fields.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitInternshipApplication({
        email,
        fullName,
        gender,
        contactNumber,
        country,
        collegeName,
        qualification,
        currentYear,
        domain,
        referralSource,
        followedLinkedIn,
        joinedWhatsApp,
        resumeUrl: resumeUrl || undefined,
        resumeFilename: resumeFilename || undefined,
      });
      setSubmittedAppId(res.application.id);
      setAllApplications((prev) => [res.application, ...prev]);
      setAppliedDomains((prev) =>
        prev.some((d) => normalizeDomain(d) === normalizeDomain(domain))
          ? prev
          : [...prev, domain]
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
      toast.success(`Application submitted (${res.application.id})`);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Unable to submit application. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const displayFont = { fontFamily: "'Fraunces', Georgia, serif" };
  const bodyFont = { fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" };

  const inputClass =
    "w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 transition-all focus:border-[#0F2744] focus:bg-white focus:ring-2 focus:ring-[#0F2744]/10 focus:outline-hidden";
  const labelClass = "block text-xs font-semibold tracking-tight text-slate-700 mb-1.5";

  return (
    <div
      className="relative min-h-screen bg-[#F7F8FC] text-slate-900 pt-28 sm:pt-32 pb-24 px-4 sm:px-8"
      style={bodyFont}
    >
      {/* Subtle Light Ambient Tint */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[360px]"
        style={{
          background:
            "radial-gradient(ellipse 75% 60% at 50% 0%, rgba(15, 39, 68, 0.07), rgba(139, 18, 43, 0.04) 55%, transparent 100%)",
        }}
        aria-hidden="true"
      />

      <div className="relative z-10 mx-auto max-w-4xl">
        {/* Top Navigation */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/careers"
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-2xs hover:border-slate-300 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Careers</span>
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#8B122B]/20 bg-[#8B122B]/5 px-3.5 py-1 text-[11px] font-semibold text-[#8B122B]">
            <CalendarDays className="h-3.5 w-3.5" />
            Upcoming Batch: 10 Dec 2026 – 10 Jan 2027
          </span>
        </div>

        {/* Centered Editorial Header */}
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#0F2744]/70 mb-3">
            CREARE MIND · INDUSTRIAL INTERNSHIP
          </p>
          <h1
            className="text-3xl sm:text-5xl font-medium tracking-tight text-slate-900 leading-[1.12]"
            style={displayFont}
          >
            1-Month Training &amp;{" "}
            <span className="italic text-[#8B122B]">Internship Application</span>
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
            Build 3+ real-world production projects with direct engineering mentorship and receive your verified official offer letter.
          </p>

          {/* Compact Program Strip */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 text-xs font-medium text-slate-700">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 shadow-2xs">
              <Laptop className="h-3.5 w-3.5 text-[#0F2744]" />
              Virtual Mode
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 shadow-2xs">
              <Sparkles className="h-3.5 w-3.5 text-[#8B122B]" />
              3+ Hands-On Projects
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 shadow-2xs">
              <Award className="h-3.5 w-3.5 text-emerald-600" />
              Completion Certificate
            </span>
          </div>
        </div>

        {/* Main Content */}
        {!portalOpen ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-rose-200 bg-white p-8 sm:p-10 text-center shadow-[0_18px_50px_rgba(15,39,68,0.06)] space-y-5">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-rose-600 border border-rose-200">
              <Lock className="h-5 w-5" />
            </div>
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 border border-rose-200 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-rose-700">
                Application Closed
              </span>
              <h2 className="text-2xl font-medium tracking-tight text-slate-900" style={displayFont}>
                Application Closed
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Internship applications are currently closed across all domains. Please check back later when the next intake opens.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to="/careers"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F2744] px-6 py-3 text-xs font-semibold text-white hover:bg-[#16365e] transition-colors shadow-xs"
              >
                Return to Careers
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : !ready ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-12 text-center shadow-sm space-y-3">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-[#0F2744]" />
            <p className="text-xs font-medium text-slate-500">Checking your account session...</p>
          </div>
        ) : !user ? (
          <div className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-8 sm:p-10 text-center shadow-[0_18px_50px_rgba(15,39,68,0.06)] space-y-5">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#0F2744]/8 text-[#0F2744]">
              <Lock className="h-5 w-5" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-medium tracking-tight text-slate-900" style={displayFont}>
                Sign in required to apply
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Please log in or create a Creare Mind account first. You cannot fill out the internship application without signing in.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to="/auth"
                search={{ redirect: "/internship-apply" }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F2744] px-6 py-3 text-xs font-semibold text-white hover:bg-[#16365e] transition-colors shadow-xs"
              >
                Log in to Continue
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/careers"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Back to Careers
              </Link>
            </div>
          </div>
        ) : submittedAppId ? (
          <div className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 sm:p-10 shadow-[0_18px_50px_rgba(15,39,68,0.06)] space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3.5 py-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Application Submitted · {submittedAppId}
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-slate-900" style={displayFont}>
                Thank you, {fullName}.
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Your internship registration for <strong className="text-slate-900">{domain}</strong> has been forwarded to our review team. Your official Internship Offer Letter will be issued to{" "}
                <span className="font-mono text-xs font-semibold text-[#8B122B]">{email}</span> once verified and approved.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-5 space-y-3 text-xs text-slate-600">
              <p className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                Next Steps &amp; Community Updates
              </p>
              <p>
                Keep your WhatsApp (<span className="font-mono font-semibold text-slate-900">{contactNumber}</span>) and email active for onboarding updates and offer letter delivery.
              </p>
              <div className="pt-1 flex flex-wrap gap-4">
                <a
                  href="https://chat.whatsapp.com/DprA1Pmk3H33UIcbN9W7SO?s=cl&p=a&iam=2"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-emerald-700 underline"
                >
                  Join WhatsApp Community <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href="https://www.linkedin.com/company/creare-mind/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#0F2744] underline"
                >
                  Follow on LinkedIn <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  handleReset();
                  setSubmittedAppId(null);
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 underline cursor-pointer"
              >
                Submit another application
              </button>
              <Link
                to="/careers"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0F2744] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#16365e] transition-colors"
              >
                Return to Careers
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Single-Flow Elevated White Form Card */}
            <form
              onSubmit={handleSubmit}
              className="overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_18px_50px_rgba(15,39,68,0.06)]"
            >
              {/* Brand Top Accent Bar */}
              <div className="h-1.5 w-full bg-gradient-to-r from-[#0F2744] via-[#5A1833] to-[#8B122B]" />

              <div className="p-6 sm:p-10 space-y-10">
                {/* Section 01 */}
                <section className="space-y-5">
                  <div className="flex items-center gap-3 border-b border-slate-100 pb-3.5">
                    <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#0F2744] text-xs font-bold text-white">
                      01
                    </span>
                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-slate-900">
                        Personal &amp; Contact Information
                      </h2>
                      <p className="text-xs text-slate-500">
                        Details used to personalize your official internship offer letter.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>
                        Full Name (for Offer Letter) <span className="text-[#8B122B]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g., Bhuvanesh V"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>
                        Email Address <span className="text-[#8B122B]">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>
                        Gender <span className="text-[#8B122B]">*</span>
                      </label>
                      <select
                        required
                        value={gender}
                        onChange={(e) => setGender(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Non-binary">Non-binary</option>
                        <option value="Prefer not to say">Prefer not to say</option>
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>
                        Contact Number (WhatsApp) <span className="text-[#8B122B]">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={contactNumber}
                        onChange={(e) => setContactNumber(e.target.value)}
                        placeholder="+91 98765 43210"
                        className={inputClass}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className={labelClass}>
                        Country <span className="text-[#8B122B]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={country}
                        onChange={(e) => setCountry(e.target.value)}
                        placeholder="India"
                        className={inputClass}
                      />
                    </div>
                  </div>
                </section>

                {/* Section 02 */}
                <section className="space-y-5">
                  <div className="flex items-center gap-3 border-b border-slate-100 pb-3.5">
                    <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#0F2744] text-xs font-bold text-white">
                      02
                    </span>
                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-slate-900">
                        Academic Background
                      </h2>
                      <p className="text-xs text-slate-500">
                        Your college/university and current academic track.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className={labelClass}>
                        College / University Name <span className="text-[#8B122B]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={collegeName}
                        onChange={(e) => setCollegeName(e.target.value)}
                        placeholder="Enter the full name of your institution"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>
                        Highest Academic Qualification <span className="text-[#8B122B]">*</span>
                      </label>
                      <select
                        required
                        value={qualification}
                        onChange={(e) => setQualification(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select qualification</option>
                        <option value="B.Tech / B.E.">B.Tech / B.E.</option>
                        <option value="B.Sc">B.Sc</option>
                        <option value="BCA">BCA</option>
                        <option value="B.A.">B.A.</option>
                        <option value="M.Tech / M.E.">M.Tech / M.E.</option>
                        <option value="M.Sc">M.Sc</option>
                        <option value="MCA">MCA</option>
                        <option value="MBA">MBA</option>
                        <option value="Diploma">Diploma</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>
                        Current Year of Course <span className="text-[#8B122B]">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={currentYear}
                        onChange={(e) => setCurrentYear(e.target.value)}
                        placeholder="e.g., 3rd Year / Final Year"
                        className={inputClass}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className={labelClass}>
                        Upload Resume / CV <span className="font-normal text-slate-400">(Optional)</span>
                      </label>
                      {resumeUrl ? (
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-10 w-10 rounded-xl bg-white border border-emerald-200 grid place-items-center shrink-0">
                              <FileText className="h-4 w-4 text-emerald-700" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-900 truncate">
                                {resumeFilename || "Resume attached"}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  openOrDownloadResume(resumeUrl, resumeFilename).catch((err) =>
                                    toast.error(err instanceof Error ? err.message : "Could not open resume.")
                                  )
                                }
                                className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:underline font-medium cursor-pointer"
                              >
                                <span>View uploaded resume</span>
                                <ExternalLink className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setResumeUrl("");
                              setResumeFilename("");
                            }}
                            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:text-red-600 hover:border-red-200 transition-colors cursor-pointer shrink-0"
                            title="Remove resume"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex items-center justify-between gap-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 hover:bg-slate-50 hover:border-[#0F2744]/40 px-4 py-3.5 transition-colors cursor-pointer">
                          <input
                            type="file"
                            accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                            onChange={handleResumeUpload}
                            disabled={uploadingResume}
                            className="hidden"
                          />
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="h-9 w-9 rounded-xl bg-white border border-slate-200 grid place-items-center shrink-0 shadow-2xs">
                              {uploadingResume ? (
                                <Loader2 className="h-4 w-4 text-[#0F2744] animate-spin" />
                              ) : (
                                <Upload className="h-4 w-4 text-slate-700" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-800">
                                {uploadingResume ? "Uploading resume..." : "Choose Resume (PDF, DOC, DOCX)"}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                Optional — helpful for faster shortlisting (max 5 MB)
                              </p>
                            </div>
                          </div>
                          <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-slate-700 shrink-0">
                            Browse
                          </span>
                        </label>
                      )}
                    </div>
                  </div>
                </section>

                {/* Section 03 */}
                <section className="space-y-5">
                  <div className="flex items-center gap-3 border-b border-slate-100 pb-3.5">
                    <span className="grid h-8 w-8 place-items-center rounded-xl bg-[#8B122B] text-xs font-bold text-white">
                      03
                    </span>
                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-slate-900">
                        Domain &amp; Community Verification
                      </h2>
                      <p className="text-xs text-slate-500">
                        Choose your internship track and join our announcement channels.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>
                        Internship Domain <span className="text-[#8B122B]">*</span>
                      </label>
                      <select
                        required
                        value={domain}
                        onChange={(e) => setDomain(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select domain</option>
                        {managedDomains.map((d) => {
                          const isApplied = appliedDomains.some(
                            (a) => normalizeDomain(a) === normalizeDomain(d.name)
                          );
                          const avail = getDomainAvailability(d.name, managedDomains, allApplications);
                          const isDisabled = isApplied || !avail.isOpen || avail.isFull;
                          const suffix = isApplied
                            ? " (Already Applied)"
                            : !avail.isOpen
                            ? " (Paused)"
                            : avail.isFull
                            ? " (Slots Filled)"
                            : "";
                          return (
                            <option key={d.id} value={d.name} disabled={isDisabled}>
                              {d.name}
                              {suffix}
                            </option>
                          );
                        })}
                      </select>
                      {appliedDomains.length > 0 && (
                        <p className="mt-1.5 text-[11px] text-amber-700">
                          Already applied: {appliedDomains.join(", ")}. Choose a different domain to submit another application.
                        </p>
                      )}
                    </div>

                    <div>
                      <label className={labelClass}>
                        Where did you learn about Creare Mind? <span className="text-[#8B122B]">*</span>
                      </label>
                      <select
                        required
                        value={referralSource}
                        onChange={(e) => setReferralSource(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select source</option>
                        <option value="LinkedIn">LinkedIn</option>
                        <option value="Instagram">Instagram</option>
                        <option value="College / Friend Referral">College / Friend Referral</option>
                        <option value="WhatsApp Community">WhatsApp Community</option>
                        <option value="Google Search">Google Search</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>

                    <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                      <label className="block text-xs font-semibold tracking-tight text-slate-800">
                        Follow LinkedIn for Updates <span className="text-[#8B122B]">*</span>
                      </label>
                      <a
                        href="https://www.linkedin.com/company/creare-mind/"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 transition-colors"
                      >
                        <span>Follow Creare Mind on LinkedIn</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <select
                        required
                        value={followedLinkedIn}
                        onChange={(e) => setFollowedLinkedIn(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select confirmation</option>
                        <option value="Yes, Followed">Yes, Followed</option>
                        <option value="Will Follow Shortly">Will Follow Shortly</option>
                      </select>
                    </div>

                    <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4">
                      <label className="block text-xs font-semibold tracking-tight text-slate-800">
                        Join WhatsApp Community <span className="text-[#8B122B]">*</span>
                      </label>
                      <a
                        href="https://chat.whatsapp.com/DprA1Pmk3H33UIcbN9W7SO?s=cl&p=a&iam=2"
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 transition-colors"
                      >
                        <span>Join WhatsApp Community</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <select
                        required
                        value={joinedWhatsApp}
                        onChange={(e) => setJoinedWhatsApp(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">Select confirmation</option>
                        <option value="Yes, Joined">Yes, Joined</option>
                        <option value="Will Join Shortly">Will Join Shortly</option>
                      </select>
                    </div>
                  </div>
                </section>

                {/* Submit Bar */}
                <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Clear form
                  </button>

                  <button
                    type="submit"
                    disabled={submitting || uploadingResume}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0F2744] hover:bg-[#16365e] px-7 py-3.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Submitting Application...
                      </>
                    ) : uploadingResume ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Uploading Resume...
                      </>
                    ) : (
                      <>
                        Submit Application
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>

            {/* Bottom 3-Column Outcomes & Perks Grid */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                <p className="text-xs font-bold text-[#0F2744] uppercase tracking-wider mb-1.5">
                  Verified Credentials
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Receive an official Offer Letter, Completion Certificate, and performance-based LoR.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                <p className="text-xs font-bold text-[#8B122B] uppercase tracking-wider mb-1.5">
                  Mentorship &amp; Reviews
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Mock interviews, resume &amp; portfolio reviews, and direct engineering feedback.
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
