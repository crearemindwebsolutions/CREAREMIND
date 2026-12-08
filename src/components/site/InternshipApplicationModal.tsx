import React, { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  X,
  CheckCircle2,
  ExternalLink,
  Sparkles,
  Award,
  Briefcase,
  Loader2,
  ArrowRight,
  RotateCcw,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import {
  submitInternshipApplication,
  fetchApplicationsFromCloud,
  getStoredApplications,
  getUserAppliedDomains,
  normalizeDomain,
  type InternshipApplication,
} from "@/lib/intern-applications";
import {
  fetchManagedDomainsFromCloud,
  getDomainAvailability,
  getStoredManagedDomains,
  type ManagedInternDomain,
} from "@/lib/intern-domains";
import { useSession } from "@/hooks/use-session";

interface InternshipApplicationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function InternshipApplicationModal({ isOpen, onClose }: InternshipApplicationModalProps) {
  const { user, ready } = useSession();
  const [step, setStep] = useState<"form" | "submitted">("form");
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState("");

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
  const [appliedDomains, setAppliedDomains] = useState<string[]>([]);
  const [managedDomains, setManagedDomains] = useState<ManagedInternDomain[]>(() =>
    getStoredManagedDomains()
  );
  const [allApplications, setAllApplications] = useState<InternshipApplication[]>(() =>
    getStoredApplications()
  );

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    Promise.all([fetchManagedDomainsFromCloud(), fetchApplicationsFromCloud()])
      .then(([doms, apps]) => {
        if (!active) return;
        setManagedDomains(doms);
        setAllApplications(apps);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.email, isOpen]);

  useEffect(() => {
    const activeEmail = (email || user?.email || "").trim().toLowerCase();
    setAppliedDomains(activeEmail ? getUserAppliedDomains(activeEmail, allApplications) : []);
  }, [email, user?.email, allApplications]);

  useEffect(() => {
    if (user?.email && !email) {
      setEmail(user.email);
    }
  }, [user?.email, email]);

  if (!isOpen) return null;

  const handleClear = () => {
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
      toast.error("Please fill all required (*) fields before submitting.");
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
      setSubmittedId(res.application.id);
      setAllApplications((prev) => [res.application, ...prev]);
      setAppliedDomains((prev) =>
        prev.some((d) => normalizeDomain(d) === normalizeDomain(domain))
          ? prev
          : [...prev, domain]
      );
      setStep("submitted");
      toast.success("Internship application submitted! Reference: " + res.application.id);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to submit application. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-neutral-950/60 backdrop-blur-xs overflow-y-auto px-3 py-6 sm:py-10">
      <div className="mx-auto w-full max-w-2xl">
        {/* Close Bar */}
        <div className="mb-3 flex items-center justify-between px-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-[11px] font-mono font-semibold text-neutral-800 shadow-xs">
            <Sparkles className="h-3 w-3 text-red-600" />
            CREARE MIND · INTERNSHIP PORTAL
          </span>
          <button
            type="button"
            onClick={() => {
              setStep("form");
              onClose();
            }}
            className="grid h-8 w-8 place-items-center rounded-full bg-white text-neutral-700 shadow-md hover:bg-neutral-100 transition-colors cursor-pointer"
            aria-label="Close application form"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!ready ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-10 shadow-2xl text-center space-y-3">
            <Loader2 className="h-6 w-6 animate-spin mx-auto text-neutral-500" />
            <p className="text-xs text-neutral-500">Checking your account session...</p>
          </div>
        ) : !user ? (
          <div className="rounded-2xl border-t-4 border-t-neutral-900 border border-neutral-200 bg-white p-6 sm:p-8 shadow-2xl space-y-5 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-neutral-100 text-neutral-900">
              <Lock className="h-5 w-5" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-neutral-900 tracking-tight">
                Log in to Apply for Internship
              </h2>
              <p className="text-xs sm:text-sm text-neutral-600 max-w-md mx-auto leading-relaxed">
                Please sign in or create a Creare Mind account before filling out the internship application form.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                to="/auth"
                search={{ redirect: "/internship-apply" }}
                onClick={onClose}
                className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-neutral-800 transition-colors"
              >
                Log in / Sign up
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : step === "submitted" ? (
          <div className="rounded-2xl border-t-4 border-t-neutral-900 border border-neutral-200 bg-white p-6 sm:p-8 shadow-2xl space-y-5 text-left">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Application Received · {submittedId}
            </div>

            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-bold text-neutral-900 tracking-tight">
                INTERNSHIP REGISTRATION FORM — 1 MONTH
              </h2>
              <p className="text-xs sm:text-sm text-neutral-600">
                Thank you, <strong className="text-neutral-900">{fullName}</strong>! Your details have been sent to the Creare Mind review team. Your Internship Offer Letter will be released once verified and approved.
              </p>
            </div>

            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 space-y-3 text-xs text-neutral-700">
              <div>
                <p className="font-bold text-neutral-900 uppercase tracking-wide text-[11px]">
                  Join Our Community for Further Updates:
                </p>
                <a
                  href="https://crearemind.in/contact"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-blue-600 underline font-medium mt-1"
                >
                  Creare Mind Official Portal &amp; Updates <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="text-neutral-600 leading-relaxed">
                Keep an eye on your email (<span className="font-mono font-semibold">{email}</span>) and WhatsApp (<span className="font-mono font-semibold">{contactNumber}</span>) for onboarding instructions and workspace access.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  handleClear();
                  setStep("form");
                }}
                className="text-xs font-medium text-neutral-500 hover:text-neutral-900 underline cursor-pointer"
              >
                Submit another response
              </button>
              <button
                type="button"
                onClick={() => {
                  setStep("form");
                  onClose();
                }}
                className="rounded-xl bg-neutral-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                Back to Careers
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 text-left">
            {/* Program Overview Header Card */}
            <div className="rounded-2xl border-t-4 border-t-red-600 border border-neutral-200 bg-white p-6 shadow-md space-y-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-widest text-red-600 font-semibold">
                  Creare Mind Engineering
                </p>
                <h2 className="text-2xl font-bold text-neutral-900 tracking-tight mt-1">
                  INTERNSHIP REGISTRATION FORM — 1 MONTH
                </h2>
              </div>

              <div className="text-xs sm:text-sm text-neutral-600 space-y-3 leading-relaxed">
                <p>
                  <strong className="text-neutral-900">Hello Student,</strong> Greetings from <strong className="text-neutral-900">Creare Mind</strong>! We are organizing a hands-on <strong className="text-neutral-900">Training + Industrial Internship</strong> program.
                </p>

                <div className="rounded-xl bg-neutral-50 border border-neutral-200/80 p-3.5 space-y-2">
                  <p className="font-semibold text-neutral-900 flex items-center gap-1.5 text-xs">
                    <Briefcase className="h-3.5 w-3.5 text-red-600" />
                    Industrial Internship Highlights
                  </p>
                  <p className="text-xs text-neutral-600">
                    Gain practical experience with <strong>3+ real-world projects</strong> and a final-week capstone project mentored by our core engineering team.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-neutral-200/80 p-3 space-y-1.5">
                    <p className="font-semibold text-neutral-900 flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5 text-emerald-600" />
                      After Completion You Receive:
                    </p>
                    <ul className="space-y-1 text-neutral-600">
                      <li>✓ Program Completion Certificate</li>
                      <li>✓ 1-Month Internship Certificate</li>
                      <li>✓ Letter of Recommendation (performance-based)</li>
                    </ul>
                  </div>
                  <div className="rounded-xl border border-neutral-200/80 p-3 space-y-1.5">
                    <p className="font-semibold text-neutral-900 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
                      Perks &amp; Benefits:
                    </p>
                    <ul className="space-y-1 text-neutral-600">
                      <li>✓ Mock Interview Preparation Tips</li>
                      <li>✓ Resume Building Sessions</li>
                      <li>✓ Live Project Workspace &amp; Mentorship</li>
                    </ul>
                  </div>
                </div>

                <p className="text-[11px] text-neutral-500">
                  <strong>Note:</strong> Please do not spam or apply multiple times for the same domain. <span className="text-red-600 font-semibold">* Indicates required question</span>
                </p>
              </div>
            </div>

            {/* Q1: Email */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                Email ID <span className="text-red-600">*</span>
              </label>
              <p className="text-xs text-neutral-500">
                Make sure this is correct, as your offer letter will be sent to this email.
              </p>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="your.email@example.com"
                className="w-full border-b border-neutral-300 py-2 text-sm text-neutral-900 placeholder-neutral-400 focus:border-red-600 focus:outline-hidden bg-transparent"
              />
            </div>

            {/* Q2: Name */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                Full Name <span className="text-red-600">*</span>
              </label>
              <p className="text-xs text-neutral-500">
                Enter your full name as you want it on the offer letter.
              </p>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your full name"
                className="w-full border-b border-neutral-300 py-2 text-sm text-neutral-900 placeholder-neutral-400 focus:border-red-600 focus:outline-hidden bg-transparent"
              />
            </div>

            {/* Q3: Gender */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                Gender <span className="text-red-600">*</span>
              </label>
              <select
                required
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full sm:w-64 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-red-600 focus:outline-hidden"
              >
                <option value="">Choose</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>

            {/* Q4: Contact Number */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                Contact Number (WhatsApp) <span className="text-red-600">*</span>
              </label>
              <input
                type="tel"
                required
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full border-b border-neutral-300 py-2 text-sm text-neutral-900 placeholder-neutral-400 focus:border-red-600 focus:outline-hidden bg-transparent"
              />
            </div>

            {/* Q5: Country */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                Country <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="India"
                className="w-full border-b border-neutral-300 py-2 text-sm text-neutral-900 placeholder-neutral-400 focus:border-red-600 focus:outline-hidden bg-transparent"
              />
            </div>

            {/* Q6: College Name */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                College Name <span className="text-red-600">*</span>
              </label>
              <p className="text-xs text-neutral-500">
                Enter the full name of your college / university.
              </p>
              <input
                type="text"
                required
                value={collegeName}
                onChange={(e) => setCollegeName(e.target.value)}
                placeholder="Your college or university name"
                className="w-full border-b border-neutral-300 py-2 text-sm text-neutral-900 placeholder-neutral-400 focus:border-red-600 focus:outline-hidden bg-transparent"
              />
            </div>

            {/* Q7: Highest Academic Qualification */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                Highest Academic Qualification <span className="text-red-600">*</span>
              </label>
              <select
                required
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                className="w-full sm:w-72 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-red-600 focus:outline-hidden"
              >
                <option value="">Choose</option>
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

            {/* Q8: Current Year of Course */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                Current year of your course (B.Tech, B.Sc, BCA, BA, M.Sc &amp; MBA etc.)? <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={currentYear}
                onChange={(e) => setCurrentYear(e.target.value)}
                placeholder="e.g., 3rd Year / Final Year / Graduate"
                className="w-full border-b border-neutral-300 py-2 text-sm text-neutral-900 placeholder-neutral-400 focus:border-red-600 focus:outline-hidden bg-transparent"
              />
            </div>

            {/* Q9: Internship Domain */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                Internship Domain <span className="text-red-600">*</span>
              </label>
              <select
                required
                value={domain}
                onChange={(e) => setDomain(e.target.value)}
                className="w-full sm:w-80 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-red-600 focus:outline-hidden"
              >
                <option value="">Choose</option>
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
                <p className="text-[11px] text-amber-700">
                  Already applied: {appliedDomains.join(", ")}. You can apply for another domain.
                </p>
              )}
            </div>

            {/* Q10: Where did you learn about Creare Mind? */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                Where did you learn about Creare Mind? <span className="text-red-600">*</span>
              </label>
              <p className="text-xs text-neutral-500">Help us improve our online presence.</p>
              <select
                required
                value={referralSource}
                onChange={(e) => setReferralSource(e.target.value)}
                className="w-full sm:w-72 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-red-600 focus:outline-hidden"
              >
                <option value="">Choose</option>
                <option value="LinkedIn">LinkedIn</option>
                <option value="Instagram">Instagram</option>
                <option value="College / Friend Referral">College / Friend Referral</option>
                <option value="WhatsApp Community">WhatsApp Community</option>
                <option value="Google Search">Google Search</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {/* Q11: Follow LinkedIn */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                Follow our LinkedIn page for internship updates &amp; opportunities <span className="text-red-600">*</span>
              </label>
              <p className="text-xs text-neutral-500">
                Followed LinkedIn Page (A mandatory requirement) —{" "}
                <a
                  href="https://www.linkedin.com"
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 underline font-medium"
                >
                  Click here
                </a>
              </p>
              <select
                required
                value={followedLinkedIn}
                onChange={(e) => setFollowedLinkedIn(e.target.value)}
                className="w-full sm:w-56 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-red-600 focus:outline-hidden"
              >
                <option value="">Choose</option>
                <option value="Yes, Followed">Yes, Followed</option>
                <option value="Will Follow Shortly">Will Follow Shortly</option>
              </select>
            </div>

            {/* Q12: Join WhatsApp Group */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-2">
              <label className="block text-sm font-semibold text-neutral-900">
                Join Creare Mind WhatsApp Community <span className="text-red-600">*</span>
              </label>
              <p className="text-xs text-neutral-500">
                Joined WhatsApp Group (A mandatory requirement) —{" "}
                <a
                  href="https://crearemind.in/contact"
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 underline font-medium"
                >
                  Click here
                </a>
              </p>
              <select
                required
                value={joinedWhatsApp}
                onChange={(e) => setJoinedWhatsApp(e.target.value)}
                className="w-full sm:w-56 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-red-600 focus:outline-hidden"
              >
                <option value="">Choose</option>
                <option value="Yes, Joined">Yes, Joined</option>
                <option value="Will Join Shortly">Will Join Shortly</option>
              </select>
            </div>

            {/* Form Actions */}
            <div className="flex items-center justify-between pt-2 pb-4">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 hover:bg-neutral-800 px-6 py-2.5 text-sm font-semibold text-white shadow-md transition-colors disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    Submit Application
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-600 hover:text-neutral-900 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear form
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
