import React, { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Laptop,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { SITE_URL, DEFAULT_OG_IMAGE } from "@/lib/seo";
import { PageSkeleton } from "@/components/ui/SiteSkeletons";
import { submitInternshipApplication, INTERNSHIP_DOMAINS } from "@/lib/intern-applications";
import { useSession } from "@/hooks/use-session";
import { uploadToCloudinary } from "@/lib/cloudinary";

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
  const [paymentReferenceId, setPaymentReferenceId] = useState("");
  const [paymentScreenshotUrl, setPaymentScreenshotUrl] = useState("");
  const [uploadingProof, setUploadingProof] = useState(false);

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
    setPaymentReferenceId("");
    setPaymentScreenshotUrl("");
  };

  const handlePaymentScreenshotUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file (PNG, JPG, or WEBP) of your payment receipt.");
      return;
    }
    setUploadingProof(true);
    try {
      const uploaded = await uploadToCloudinary(file);
      setPaymentScreenshotUrl(uploaded.secure_url);
      toast.success("Payment screenshot uploaded.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload payment screenshot.");
    } finally {
      setUploadingProof(false);
    }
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
      !joinedWhatsApp ||
      !paymentReferenceId.trim() ||
      !paymentScreenshotUrl
    ) {
      toast.error("Please complete all required (*) fields, including payment screenshot and reference ID.");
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
        paymentReferenceId,
        paymentScreenshotUrl,
        paymentMethod: "UPI QR",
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
            CREARE MIND STUDIO · INDUSTRIAL INTERNSHIP
          </p>
          <h1
            className="text-3xl sm:text-5xl font-medium tracking-tight text-slate-900 leading-[1.12]"
            style={displayFont}
          >
            1-Month Training &amp;{" "}
            <span className="italic text-[#8B122B]">Internship Application</span>
          </h1>
          <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
            Includes <span className="font-semibold text-slate-900">2 weeks of live training via Zoom Meet</span>, followed by 3+ real-world production projects with direct engineering mentorship and your verified official offer letter.
          </p>

          {/* Compact Program Strip */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 text-xs font-medium text-slate-700">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50/70 px-3.5 py-1.5 shadow-2xs text-blue-800 font-semibold">
              <Video className="h-3.5 w-3.5 text-blue-700" />
              2-Week Training via Zoom Meet
            </span>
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
              MSME &amp; Completion Certificate
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 shadow-2xs">
              <Briefcase className="h-3.5 w-3.5 text-[#0F2744]" />
              Offer Letter in 24–48 hrs
            </span>
          </div>
        </div>

        {/* Main Content */}
        {!ready ? (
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
                <span className="font-mono text-xs font-semibold text-[#8B122B]">{email}</span> within 24–48 hours.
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
                        {INTERNSHIP_DOMAINS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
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

                {/* Section 04: QR Payment & Proof */}
                <section className="space-y-5">
                  <div className="flex items-center gap-3 border-b border-slate-100 pb-3.5">
                    <span className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-700 text-xs font-bold text-white">
                      04
                    </span>
                    <div>
                      <h2 className="text-base sm:text-lg font-bold text-slate-900">
                        Program Fee Payment &amp; Verification
                      </h2>
                      <p className="text-xs text-slate-500">
                        Scan the UPI QR code to pay, then upload your payment screenshot and UTR / Reference ID.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                    {/* QR Code & Save Button */}
                    <div className="md:col-span-5 flex flex-col items-center space-y-3">
                      <img
                        src="/payment-qr.jpg"
                        alt="Creare Mind UPI Payment QR Code"
                        className="w-56 h-auto object-contain rounded-xl"
                      />
                      <a
                        href="/payment-qr.jpg"
                        download="creare-mind-payment-qr.jpg"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Save QR Code</span>
                      </a>
                    </div>

                    {/* Reference ID + Screenshot Upload */}
                    <div className="md:col-span-7 space-y-4">
                      <div>
                        <label className={labelClass}>
                          UPI Transaction / UTR Reference ID <span className="text-[#8B122B]">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={paymentReferenceId}
                          onChange={(e) => setPaymentReferenceId(e.target.value)}
                          placeholder="e.g., 432198765432 or T261204123456"
                          className={inputClass}
                        />
                        <p className="mt-1 text-[11px] text-slate-400">
                          Enter the 12-digit UTR number or UPI Transaction ID shown in your payment app.
                        </p>
                      </div>

                      <div>
                        <label className={labelClass}>
                          Upload Payment Screenshot <span className="text-[#8B122B]">*</span>
                        </label>

                        {paymentScreenshotUrl ? (
                          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3.5 flex items-center gap-3.5">
                            <a
                              href={paymentScreenshotUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="shrink-0 rounded-xl overflow-hidden border border-slate-200 bg-white"
                            >
                              <img
                                src={paymentScreenshotUrl}
                                alt="Uploaded payment screenshot"
                                className="h-16 w-16 object-cover"
                              />
                            </a>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                <span>Screenshot attached</span>
                              </p>
                              <a
                                href={paymentScreenshotUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900 underline"
                              >
                                <span>View full image</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                            <button
                              type="button"
                              onClick={() => setPaymentScreenshotUrl("")}
                              className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:text-red-600 hover:border-red-200 transition-colors cursor-pointer"
                              title="Remove screenshot"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 hover:bg-slate-50 hover:border-[#0F2744]/40 px-4 py-6 text-center transition-colors cursor-pointer">
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              onChange={handlePaymentScreenshotUpload}
                              disabled={uploadingProof}
                              className="hidden"
                            />
                            {uploadingProof ? (
                              <>
                                <Loader2 className="h-6 w-6 text-[#0F2744] animate-spin mb-2" />
                                <span className="text-xs font-semibold text-slate-700">
                                  Uploading screenshot...
                                </span>
                              </>
                            ) : (
                              <>
                                <div className="h-10 w-10 rounded-xl bg-white border border-slate-200 grid place-items-center mb-2 shadow-2xs">
                                  <Upload className="h-4 w-4 text-slate-700" />
                                </div>
                                <span className="text-xs font-semibold text-slate-800">
                                  Click to upload payment screenshot
                                </span>
                                <span className="mt-0.5 text-[11px] text-slate-400 flex items-center gap-1">
                                  <ImageIcon className="h-3 w-3" />
                                  PNG, JPG, or WEBP
                                </span>
                              </>
                            )}
                          </label>
                        )}
                      </div>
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
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0F2744] hover:bg-[#16365e] px-7 py-3.5 text-xs sm:text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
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
              </div>
            </form>

            {/* Bottom 3-Column Outcomes & Perks Grid */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4">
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
              <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
                <p className="text-xs font-bold text-emerald-700 uppercase tracking-wider mb-1.5">
                  Fast Verification
                </p>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Offer letters are dispatched to your email within 24–48 hours of verification.
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
