import React, { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo";
import { PageSkeleton } from "@/components/ui/SiteSkeletons";
import { submitInternshipApplication } from "@/lib/intern-applications";

export const Route = createFileRoute("/internship-apply")({
  head: () => ({
    meta: [
      { title: "Apply for Internship — Creare Mind Studio" },
      {
        name: "description",
        content:
          "Apply for the 1-Month Industrial Training & Internship Program at Creare Mind. Work on 3+ real-world projects with direct engineering mentorship.",
      },
      { property: "og:title", content: "Apply for Internship — Creare Mind Studio" },
      { property: "og:url", content: `${SITE_URL}/internship-apply` },
      { property: "og:image", content: DEFAULT_OG_IMAGE },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/internship-apply` }],
  }),
  component: InternshipApplyPage,
  pendingComponent: PageSkeleton,
});

function InternshipApplyPage() {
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

  const handleReset = () => {
    setEmail("");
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
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      });
      setSubmittedAppId(res.application.id);
      window.scrollTo({ top: 0, behavior: "smooth" });
      toast.success(`Application submitted (${res.application.id})`);
    } catch {
      toast.error("Unable to submit application. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-neutral-200 bg-[#FAF9F7] px-3.5 py-2.5 text-sm font-sans text-neutral-900 placeholder-neutral-400 transition-colors focus:border-neutral-900 focus:bg-white focus:outline-hidden";
  const labelClass = "block text-xs font-semibold tracking-tight text-neutral-800 mb-1.5";

  return (
    <div className="relative min-h-screen bg-[#FAF8F5] text-neutral-900 pt-28 sm:pt-32 pb-24 px-5 sm:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Top Back Navigation */}
        <div className="mb-8">
          <Link
            to="/careers"
            className="inline-flex items-center gap-2 text-xs font-medium text-neutral-500 hover:text-neutral-900 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Careers</span>
          </Link>
        </div>

        {/* Page Title */}
        <div className="max-w-3xl mb-12">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-neutral-500 mb-3">
            CREARE MIND STUDIO · INDUSTRIAL INTERNSHIP
          </p>
          <h1 className="font-heading text-3xl sm:text-5xl font-medium tracking-tight text-neutral-900 leading-[1.1]">
            1-Month Training &amp;{" "}
            <span className="font-serif italic font-normal text-neutral-500">
              Internship Application
            </span>
          </h1>
          <p className="mt-4 font-sans text-sm sm:text-base text-neutral-600 leading-relaxed">
            Join our engineering and design studio to build real production deliverables, receive direct mentorship, and earn verified industry credentials.
          </p>
        </div>

        {submittedAppId ? (
          <div className="mx-auto max-w-2xl rounded-2xl border border-neutral-200 bg-white p-8 sm:p-10 shadow-xs space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Application Submitted · {submittedAppId}
            </div>

            <div className="space-y-2">
              <h2 className="font-heading text-2xl font-semibold tracking-tight text-neutral-900">
                Thank you, {fullName}.
              </h2>
              <p className="font-sans text-sm text-neutral-600 leading-relaxed">
                Your internship registration for <strong className="text-neutral-900">{domain}</strong> has been forwarded to our review team. Your Internship Offer Letter will be issued to{" "}
                <span className="font-mono text-xs font-semibold text-neutral-900">{email}</span> within 24–48 hours.
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-[#FAF8F5] p-5 space-y-3 text-xs text-neutral-600">
              <p className="font-semibold text-neutral-900 uppercase tracking-wider text-[11px]">
                Next Steps &amp; Community Updates
              </p>
              <p>
                Keep your WhatsApp (<span className="font-mono font-medium text-neutral-900">{contactNumber}</span>) and email active for onboarding updates and studio workspace credentials.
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
                  className="inline-flex items-center gap-1 font-semibold text-blue-700 underline"
                >
                  Follow on LinkedIn <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-neutral-100">
              <button
                type="button"
                onClick={() => {
                  handleReset();
                  setSubmittedAppId(null);
                }}
                className="text-xs font-medium text-neutral-500 hover:text-neutral-900 underline cursor-pointer"
              >
                Submit another application
              </button>
              <Link
                to="/careers"
                className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-neutral-800 transition-colors"
              >
                Return to Careers
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Left Column: Program Details */}
            <aside className="lg:col-span-5 space-y-5 lg:sticky lg:top-28">
              <div className="rounded-2xl border border-neutral-200/90 bg-white p-6 sm:p-7 shadow-xs space-y-6">
                <div>
                  <span className="font-mono text-[10px] uppercase tracking-widest text-neutral-400">
                    Program Structure
                  </span>
                  <h2 className="font-heading text-lg font-semibold text-neutral-900 mt-1">
                    Industrial Internship Overview
                  </h2>
                  <p className="mt-2 font-sans text-xs sm:text-sm text-neutral-600 leading-relaxed">
                    Gain hands-on experience across <strong>3+ practical projects</strong> alongside guided studio training, concluding with a final-week capstone project.
                  </p>
                </div>

                <div className="border-t border-neutral-100 pt-5 space-y-3">
                  <p className="font-heading text-xs font-semibold uppercase tracking-wider text-neutral-800 flex items-center gap-2">
                    <Award className="h-4 w-4 text-neutral-700" />
                    Certification &amp; Outcomes
                  </p>
                  <ul className="space-y-2 text-xs text-neutral-600 font-sans">
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-600 font-bold">✓</span>
                      <span>Program Completion Certificate</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-600 font-bold">✓</span>
                      <span>1-Month Industrial Internship Certificate</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-emerald-600 font-bold">✓</span>
                      <span>Letter of Recommendation (performance-based)</span>
                    </li>
                  </ul>
                </div>

                <div className="border-t border-neutral-100 pt-5 space-y-3">
                  <p className="font-heading text-xs font-semibold uppercase tracking-wider text-neutral-800 flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-neutral-700" />
                    Perks &amp; Mentorship
                  </p>
                  <ul className="space-y-2 text-xs text-neutral-600 font-sans">
                    <li className="flex items-start gap-2">
                      <span className="text-neutral-900 font-bold">•</span>
                      <span>Mock Interview Preparation &amp; Career Guidance</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-neutral-900 font-bold">•</span>
                      <span>Resume &amp; Portfolio Review Sessions</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="text-neutral-900 font-bold">•</span>
                      <span>Direct Access to the Creare Mind Intern Workspace</span>
                    </li>
                  </ul>
                </div>

                <div className="rounded-xl bg-[#FAF8F5] border border-neutral-200/80 p-4 text-xs text-neutral-600 leading-relaxed">
                  <p className="font-semibold text-neutral-900 flex items-center gap-1.5 mb-1">
                    <Briefcase className="h-3.5 w-3.5" />
                    Offer Letter Dispatch
                  </p>
                  Offer letters are released within <strong>24–48 hours</strong> after verification. Please submit only once per domain; duplicate entries are automatically marked invalid.
                </div>
              </div>
            </aside>

            {/* Right Column: Clean Multi-Section Form */}
            <form
              onSubmit={handleSubmit}
              className="lg:col-span-7 rounded-2xl border border-neutral-200/90 bg-white p-6 sm:p-8 shadow-xs space-y-8"
            >
              {/* Section 1 */}
              <div className="space-y-4">
                <div className="border-b border-neutral-100 pb-3">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-neutral-400">
                    Section 01
                  </span>
                  <h3 className="font-heading text-base font-semibold text-neutral-900">
                    Personal &amp; Contact Information
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className={labelClass}>
                      Full Name (as it should appear on Offer Letter) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Aarav Sharma"
                      className={inputClass}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className={labelClass}>
                      Email Address (Offer letter will be sent here) <span className="text-red-500">*</span>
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
                      Gender <span className="text-red-500">*</span>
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
                      Contact Number (WhatsApp) <span className="text-red-500">*</span>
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
                      Country <span className="text-red-500">*</span>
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
              </div>

              {/* Section 2 */}
              <div className="space-y-4">
                <div className="border-b border-neutral-100 pb-3">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-neutral-400">
                    Section 02
                  </span>
                  <h3 className="font-heading text-base font-semibold text-neutral-900">
                    Academic Background
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className={labelClass}>
                      College / University Name <span className="text-red-500">*</span>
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
                      Highest Academic Qualification <span className="text-red-500">*</span>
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
                      Current Year of Course <span className="text-red-500">*</span>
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
                </div>
              </div>

              {/* Section 3 */}
              <div className="space-y-4">
                <div className="border-b border-neutral-100 pb-3">
                  <span className="font-mono text-[10px] uppercase tracking-widest text-neutral-400">
                    Section 03
                  </span>
                  <h3 className="font-heading text-base font-semibold text-neutral-900">
                    Domain &amp; Community Verification
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>
                      Internship Domain <span className="text-red-500">*</span>
                    </label>
                    <select
                      required
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                      className={inputClass}
                    >
                      <option value="">Select domain</option>
                      <option value="Web Development">Web Development</option>
                      <option value="Full-Stack React & Node">Full-Stack React &amp; Node</option>
                      <option value="UI/UX Design">UI/UX Design</option>
                      <option value="Mobile App Development">Mobile App Development</option>
                      <option value="Python / AI & ML">Python / AI &amp; ML</option>
                      <option value="Video Editing & Social Media">Video Editing &amp; Social Media</option>
                      <option value="Software Testing & QA">Software Testing &amp; QA</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>
                      Where did you learn about Creare Mind? <span className="text-red-500">*</span>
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

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-semibold tracking-tight text-neutral-800">
                        Follow LinkedIn for Updates <span className="text-red-500">*</span>
                      </label>
                    </div>
                    <a
                      href="https://www.linkedin.com/company/creare-mind/"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100/70 transition-colors"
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

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-semibold tracking-tight text-neutral-800">
                        Join WhatsApp Community <span className="text-red-500">*</span>
                      </label>
                    </div>
                    <a
                      href="https://chat.whatsapp.com/DprA1Pmk3H33UIcbN9W7SO?s=cl&p=a&iam=2"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100/70 transition-colors"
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
              </div>

              {/* Submit Actions */}
              <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear form
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 px-6 py-3 text-xs sm:text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Submitting Application...
                    </>
                  ) : (
                    <>
                      Submit Application
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
