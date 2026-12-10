import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  User,
  Phone,
  GraduationCap,
  Briefcase,
  Calendar,
  ShieldCheck,
  Globe,
  Save,
  Check,
  X,
  Camera,
  MapPin,
  Clock,
  Award,
  FolderGit2,
  Sparkles,
  FileText,
  Upload,
  ExternalLink,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import {
  computeProfileCompletion,
  buildAcceptedInternSnapshot,
  type InternProfile,
} from "@/lib/intern-data";
import { uploadInternResume, openOrDownloadResume } from "@/lib/intern-applications";
import {
  fetchOfferLettersForIntern,
  acceptOfferLetterByIntern,
  type OfferLetterRecord,
} from "@/lib/offer-letters";
import { formatLocalDateTime } from "@/lib/date-time";
import { verifyHumanFace } from "@/lib/face-verification";
import { FernlyRiseTitle } from "./fernly-theme";

interface InternProfileViewProps {
  profile: InternProfile;
  onUpdateProfile: (updated: Partial<InternProfile>) => void;
  onOfferAccepted?: (offer: OfferLetterRecord) => void;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-neutral-300 bg-white p-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden";

const QUICK_SKILLS = [
  "React",
  "Next.js",
  "TypeScript",
  "Node.js",
  "Python",
  "Tailwind CSS",
  "Figma",
  "PostgreSQL",
  "Docker",
  "Flutter",
  "AI / ML",
  "Git",
];

type ProfileFormFields = {
  name: string;
  avatarUrl: string;
  headline: string;
  dateOfBirth: string;
  gender: string;
  languages: string;
  bio: string;
  phone: string;
  city: string;
  state: string;
  country: string;
  pincode: string;
  address: string;
  institutionName: string;
  degree: string;
  specialization: string;
  academicYear: string;
  graduationYear: string;
  cgpa: string;
  workModePreference: string;
  availabilityHours: string;
  deviceSpec: string;
  internetStatus: string;
  tshirtSize: string;
  portfolioUrl: string;
  githubUrl: string;
  linkedinUrl: string;
  resumeUrl: string;
  resumeFilename: string;
  tools: string;
  certifications: string;
  featuredProjectTitle: string;
  featuredProjectUrl: string;
  featuredProjectDesc: string;
};

function buildInitialForm(profile: InternProfile): ProfileFormFields {
  return {
    name: profile.name || "",
    avatarUrl: profile.avatarUrl || "",
    headline: profile.headline || "",
    dateOfBirth: profile.dateOfBirth || "",
    gender: profile.gender || "",
    languages: profile.languages || "",
    bio: profile.bio || "",
    phone: profile.phone || "",
    city: profile.city || "",
    state: profile.state || "",
    country: profile.country || "",
    pincode: profile.pincode || "",
    address: profile.address || "",
    institutionName:
      profile.institutionName || (profile.college && profile.college !== "—" ? profile.college : ""),
    degree: profile.degree || "",
    specialization: profile.specialization || "",
    academicYear: profile.academicYear || "",
    graduationYear: profile.graduationYear || "",
    cgpa: profile.cgpa || "",
    workModePreference: profile.workModePreference || "Remote",
    availabilityHours: profile.availabilityHours || "",
    deviceSpec: profile.deviceSpec || "",
    internetStatus: profile.internetStatus || "",
    tshirtSize: profile.tshirtSize || "",
    portfolioUrl: profile.portfolioUrl || "",
    githubUrl: profile.githubUrl || "",
    linkedinUrl: profile.linkedinUrl || "",
    resumeUrl: profile.resumeUrl || "",
    resumeFilename: profile.resumeFilename || "",
    tools: profile.tools || "",
    certifications: profile.certifications || "",
    featuredProjectTitle: profile.featuredProjectTitle || "",
    featuredProjectUrl: profile.featuredProjectUrl || "",
    featuredProjectDesc: profile.featuredProjectDesc || "",
  };
}

function SectionHeader({
  icon: Icon,
  title,
  subtitle,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="border-b border-neutral-100 pb-3">
      <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
        <Icon className="h-4 w-4 text-neutral-600" />
        <span>{title}</span>
      </h3>
      <p className="text-[11px] text-neutral-500 mt-0.5">{subtitle}</p>
    </div>
  );
}

export function InternProfileView({
  profile,
  onUpdateProfile,
  onOfferAccepted,
}: InternProfileViewProps) {
  const [formData, setFormData] = useState<ProfileFormFields>(() => buildInitialForm(profile));
  const [skills, setSkills] = useState<string[]>(profile.skills || []);
  const [newSkill, setNewSkill] = useState("");
  const [isSaved, setIsSaved] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const dirtyFieldsRef = useRef<Set<keyof ProfileFormFields>>(new Set());
  const skillsDirtyRef = useRef(false);
  const [uploadingResume, setUploadingResume] = useState(false);
  const [resumeError, setResumeError] = useState("");
  const [verifyingAvatar, setVerifyingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [activeOffer, setActiveOffer] = useState<OfferLetterRecord | null>(null);
  const [loadingOffer, setLoadingOffer] = useState(false);
  const [acceptingOffer, setAcceptingOffer] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const resumeInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!profile.email) return;
    let active = true;
    setLoadingOffer(true);
    const offerTimer = window.setTimeout(() => {
      if (active) setLoadingOffer(false);
    }, 4000);
    fetchOfferLettersForIntern(profile.email, profile.id)
      .then((list) => {
        if (!active) return;
        const matched =
          list.find((o) => o.domain?.toLowerCase() === profile.department?.toLowerCase()) ||
          list[0] ||
          null;
        setActiveOffer(matched);
      })
      .catch(() => {})
      .finally(() => {
        window.clearTimeout(offerTimer);
        if (active) setLoadingOffer(false);
      });
    return () => {
      active = false;
      window.clearTimeout(offerTimer);
    };
  }, [profile.email, profile.id, profile.department]);

  const displayOffer: OfferLetterRecord = useMemo(() => {
    if (activeOffer) return activeOffer;
    return {
      id: `CM-OFR-${(profile.id || "INT").toString().slice(0, 8)}`,
      internId: profile.id,
      candidateName: formData.name || profile.name,
      candidateEmail: profile.email,
      candidatePhone: formData.phone || profile.phone || "—",
      collegeName: formData.institutionName || profile.college || "—",
      domain: profile.department || "Software Engineering",
      roleTitle: profile.role || `${profile.department || "Engineering"} Intern`,
      duration: "Internship Term",
      startDate: profile.startDate || "—",
      endDate: profile.endDate || "—",
      stipend: "Performance-based",
      workMode: formData.workModePreference || "Remote",
      mentorName: profile.mentorName || "Gowthaman PR",
      issuedDate: profile.startDate || "—",
      emailStatus: "Sent",
      status: "issued",
      timestamp: Date.now(),
    };
  }, [activeOffer, profile, formData.name, formData.phone, formData.institutionName, formData.workModePreference]);

  const handleAcceptOffer = async () => {
    if (acceptingOffer || displayOffer.acceptedByIntern) return;
    if (completionPct < 100 || !hasAvatar) {
      toast.error(
        `Complete 100% Profile Strength and set your Profile Image before accepting (${missingLabels.slice(0, 3).join(", ")}${missingLabels.length > 3 ? "..." : ""}).`
      );
      return;
    }
    setAcceptingOffer(true);
    try {
      if (isDirty) {
        onUpdateProfile({
          ...formData,
          college: formData.institutionName.trim() || profile.college,
          skills,
        });
        setIsDirty(false);
      }
      const snapshot = buildAcceptedInternSnapshot(formData, skills);
      const updated = await acceptOfferLetterByIntern(
        displayOffer.id,
        snapshot,
        displayOffer
      );
      if (updated) {
        setActiveOffer(updated);
        onOfferAccepted?.(updated);
        toast.success("Offer letter accepted! All your profile details are now saved in Approved Interns.");
      }
    } catch {
      toast.error("Could not accept offer letter right now. Please try again.");
    } finally {
      setAcceptingOffer(false);
    }
  };

  useEffect(() => {
    const incoming = buildInitialForm(profile);
    if (!isDirty) {
      setFormData(incoming);
      setSkills(profile.skills || []);
      return;
    }
    // Merge any non-empty cloud fields the user hasn't touched yet so slow cloud loads never get overwritten
    setFormData((prev) => {
      const merged = { ...prev };
      for (const key of Object.keys(incoming) as Array<keyof ProfileFormFields>) {
        if (!dirtyFieldsRef.current.has(key) && incoming[key]) {
          merged[key] = incoming[key];
        }
      }
      return merged;
    });
    if (!skillsDirtyRef.current && profile.skills?.length) {
      setSkills(profile.skills);
    }
  }, [profile, isDirty]);

  const updateField = <K extends keyof ProfileFormFields>(key: K, value: ProfileFormFields[K]) => {
    dirtyFieldsRef.current.add(key);
    setIsDirty(true);
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const loadAndVerifyAvatarFile = (file: File): Promise<{ compressedUrl: string }> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Failed to read image"));
      reader.onload = () => {
        const rawUrl = typeof reader.result === "string" ? reader.result : "";
        if (!rawUrl) {
          reject(new Error("Empty image"));
          return;
        }
        const img = new Image();
        img.onerror = () => reject(new Error("Could not decode that image file."));
        img.onload = async () => {
          try {
            const check = await verifyHumanFace(img);
            if (!check.verified) {
              reject(new Error(check.reason || "No human face detected in image."));
              return;
            }
            const size = 320;
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              resolve({ compressedUrl: rawUrl });
              return;
            }
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            const minSide = Math.min(img.width, img.height);
            const sx = (img.width - minSide) / 2;
            const sy = (img.height - minSide) / 2;
            ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
            const webp = canvas.toDataURL("image/webp", 0.8);
            const jpeg = canvas.toDataURL("image/jpeg", 0.82);
            const compressed =
              webp.startsWith("data:image/webp") && webp.length < jpeg.length
                ? webp
                : jpeg;
            resolve({ compressedUrl: compressed });
          } catch (err) {
            reject(
              err instanceof Error
                ? err
                : new Error("Could not verify face in that image.")
            );
          }
        };
        img.src = rawUrl;
      };
      reader.readAsDataURL(file);
    });
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAvatarError("");
    if (file.size > 5_000_000) {
      const msg = "Please choose an image smaller than 5 MB.";
      setAvatarError(msg);
      toast.error(msg);
      return;
    }
    setVerifyingAvatar(true);
    try {
      const { compressedUrl } = await loadAndVerifyAvatarFile(file);
      setFormData((prev) => ({ ...prev, avatarUrl: compressedUrl }));
      onUpdateProfile({ avatarUrl: compressedUrl });
      toast.success("Human face verified! Profile image updated.");
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2500);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "No human face detected. Please upload a clear portrait photo.";
      setAvatarError(msg);
      toast.error(msg);
    } finally {
      setVerifyingAvatar(false);
    }
  };

  const handleRemoveAvatar = () => {
    setFormData((prev) => ({ ...prev, avatarUrl: "" }));
    onUpdateProfile({ avatarUrl: "" });
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setResumeError("");
    if (file.size > 2 * 1024 * 1024) {
      setResumeError("Keep resume compact (under 2 MB PDF/DOC/DOCX) for fast loading & low storage.");
      return;
    }
    setUploadingResume(true);
    try {
      const { resumeUrl, resumeFilename } = await uploadInternResume(file);
      setFormData((prev) => ({ ...prev, resumeUrl, resumeFilename }));
      onUpdateProfile({ resumeUrl, resumeFilename });
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2500);
    } catch (err) {
      setResumeError(err instanceof Error ? err.message : "Resume upload failed.");
    } finally {
      setUploadingResume(false);
    }
  };

  const handleRemoveResume = () => {
    setFormData((prev) => ({ ...prev, resumeUrl: "", resumeFilename: "" }));
    onUpdateProfile({ resumeUrl: "", resumeFilename: "" });
  };

  const handleAddSkill = (skillToAdd: string) => {
    const trimmed = skillToAdd.trim();
    if (trimmed && !skills.includes(trimmed)) {
      skillsDirtyRef.current = true;
      setIsDirty(true);
      setSkills((prev) => [...prev, trimmed]);
    }
  };

  const handleRemoveSkill = (skillToRemove: string) => {
    skillsDirtyRef.current = true;
    setIsDirty(true);
    setSkills((prev) => prev.filter((s) => s !== skillToRemove));
  };

  const { completionPct, missingLabels, strengthMessage, hasAvatar } = useMemo(
    () => computeProfileCompletion(formData, skills),
    [formData, skills]
  );
  const canAcceptOffer = completionPct === 100 && hasAvatar;

  const latestStateRef = useRef({ formData, skills, isDirty, college: profile.college });
  latestStateRef.current = { formData, skills, isDirty, college: profile.college };
  const onUpdateProfileRef = useRef(onUpdateProfile);
  onUpdateProfileRef.current = onUpdateProfile;

  useEffect(() => {
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      const patch: Partial<InternProfile> = {};
      for (const key of dirtyFieldsRef.current) {
        (patch as any)[key] = formData[key];
        if (key === "institutionName" && formData.institutionName.trim()) {
          patch.college = formData.institutionName.trim();
        }
      }
      if (skillsDirtyRef.current) {
        patch.skills = skills;
      }
      if (Object.keys(patch).length > 0) {
        onUpdateProfileRef.current(patch);
      }
      dirtyFieldsRef.current.clear();
      skillsDirtyRef.current = false;
      setIsDirty(false);
      setIsSaved(true);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [formData, skills, isDirty]);

  useEffect(() => {
    if (!isSaved) return;
    const timer = window.setTimeout(() => setIsSaved(false), 2500);
    return () => window.clearTimeout(timer);
  }, [isSaved]);

  useEffect(() => {
    return () => {
      if (latestStateRef.current.isDirty && (dirtyFieldsRef.current.size > 0 || skillsDirtyRef.current)) {
        const patch: Partial<InternProfile> = {};
        for (const key of dirtyFieldsRef.current) {
          (patch as any)[key] = latestStateRef.current.formData[key];
          if (key === "institutionName" && latestStateRef.current.formData.institutionName.trim()) {
            patch.college = latestStateRef.current.formData.institutionName.trim();
          }
        }
        if (skillsDirtyRef.current) {
          patch.skills = latestStateRef.current.skills;
        }
        if (Object.keys(patch).length > 0) {
          onUpdateProfileRef.current(patch);
        }
      }
    };
  }, []);

  const displayInitials = (formData.name || profile.name || "IN")
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-6 w-full">
      <div className="mb-1">
        <FernlyRiseTitle text="Profile" />
        <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
          Complete your personal, academic, availability, portfolio, and technical profile.
        </p>
      </div>

      {/* Top Profile Summary + Profile Strength Card */}
      <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 min-w-0 flex-1">
            {/* Avatar with Image Preview & Upload */}
            <div className="relative group shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Set profile image"
                className="block rounded-2xl focus:outline-none focus:ring-2 focus:ring-[#1b46b5] cursor-pointer"
              >
                {formData.avatarUrl ? (
                  <img
                    src={formData.avatarUrl}
                    alt={formData.name || profile.name}
                    className="h-20 w-20 rounded-2xl object-cover border border-neutral-200 shadow-xs"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[#1951fc] text-white text-2xl font-black shadow-xs font-mono">
                    {displayInitials}
                  </div>
                )}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Upload profile image"
                onChange={handleAvatarChange}
                className="hidden"
              />
              <button
                type="button"
                disabled={verifyingAvatar}
                onClick={() => fileInputRef.current?.click()}
                title="Upload profile avatar (human face verified)"
                aria-label="Change profile image"
                className="absolute -bottom-1 -right-1 grid h-7 w-7 place-items-center rounded-full bg-white text-neutral-700 shadow-md border border-neutral-200 hover:text-neutral-900 disabled:opacity-60 cursor-pointer"
              >
                {verifyingAvatar ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1951fc]" />
                ) : (
                  <Camera className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <div className="text-center sm:text-left flex-1 min-w-0 w-full">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <span className="font-mono text-xs font-semibold text-neutral-400">
                  #{profile.id}
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-100">
                  Active Intern
                </span>
                {formData.workModePreference && (
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-semibold text-blue-700 border border-blue-100">
                    {formData.workModePreference}
                  </span>
                )}
                {formData.avatarUrl && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    className="text-[10px] font-medium text-neutral-400 hover:text-rose-600 cursor-pointer"
                  >
                    Remove photo
                  </button>
                )}
              </div>
              <div className="mt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <h2 className="text-xl sm:text-2xl font-bold text-neutral-900">
                  {formData.name || profile.name}
                </h2>
                {Boolean(displayOffer.acceptedByIntern) && missingLabels.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
                    Missing: {missingLabels.join(", ")}
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm font-medium text-neutral-600">
                {formData.headline || profile.role}
              </p>

              <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-4 text-xs text-neutral-500">
                <span className="flex items-center gap-1.5">
                  <GraduationCap className="h-3.5 w-3.5 text-neutral-400" />
                  {formData.institutionName || profile.college || "—"}
                </span>
                {(formData.city || formData.country) && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-neutral-400" />
                    {[formData.city, formData.country].filter(Boolean).join(", ")}
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-neutral-400" />
                  {profile.startDate} &mdash; {profile.endDate}
                </span>
              </div>

              {verifyingAvatar && (
                <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-[#1951fc]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Verifying human face in photo...
                </p>
              )}
              {avatarError && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{avatarError}</span>
                </p>
              )}
            </div>
          </div>

          {!formData.avatarUrl && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-300/90 bg-amber-50/90 px-3.5 py-2 text-xs font-medium text-amber-900 hover:bg-amber-100/80 transition-colors cursor-pointer shrink-0 lg:self-start"
            >
              <Camera className="h-3.5 w-3.5 text-amber-700 shrink-0" />
              <span>Set your DP to complete the profile strength</span>
            </button>
          )}

          {/* Cobalt Profile Strength Widget */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#1b46b5] to-[#12338c] px-5 py-4 text-white shadow-sm w-full lg:w-[290px] shrink-0">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-10 -right-8 h-32 w-32 rounded-full border-[14px] border-white/10"
            />
            <div className="relative z-10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-200/90">
                  Profile Strength
                </span>
                <span className="font-mono text-xs font-bold text-white">
                  {completionPct}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#59e5a8] transition-all duration-500"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
              <p className="text-xs font-semibold text-blue-50">
                {strengthMessage}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Profile Fields */}
      <form onSubmit={(e) => e.preventDefault()} className="space-y-6">
        {/* Section 1: Verified Internship Details (Read-only) */}
        <div className="rounded-xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-neutral-900 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                Verified Internship Terms (Official Record)
              </h3>
              <p className="text-[11px] text-neutral-500">
                These fields are locked by HR and engineering administration.
              </p>
            </div>
            <span className="text-[10px] font-mono text-neutral-400 uppercase">Read Only</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-200/60">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block">
                Official Email
              </span>
              <span className="text-xs font-semibold text-neutral-800">{profile.email}</span>
            </div>

            <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-200/60">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block">
                Assigned Mentor
              </span>
              <span className="text-xs font-semibold text-neutral-800">
                {profile.mentorName} ({profile.mentorRole.split("&")[0]})
              </span>
            </div>

            <div className="rounded-lg bg-neutral-50 p-3 border border-neutral-200/60">
              <span className="text-[10px] font-mono uppercase text-neutral-400 block">
                Degree &amp; Department
              </span>
              <span className="text-xs font-semibold text-neutral-800 truncate block">
                {profile.department}
              </span>
            </div>
          </div>

          {/* Offer Letter Details & Acceptance */}
          <div className="pt-2 border-t border-neutral-100">
            {loadingOffer ? (
              <div className="flex items-center gap-2 text-xs text-neutral-500 py-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Checking issued Offer Letter details...</span>
              </div>
            ) : (
              <div
                className={`rounded-xl p-4 space-y-3 transition-colors ${
                  displayOffer.acceptedByIntern
                    ? "border border-emerald-200 bg-emerald-50/35"
                    : "border-2 border-amber-400 bg-amber-50/40"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-neutral-900">
                        <Award className="h-4 w-4 text-[#8B122B]" />
                        Offer Letter Details
                      </span>
                      <span className="font-mono text-[10px] rounded bg-white border border-neutral-200 px-1.5 py-0.5 text-neutral-700">
                        {displayOffer.id}
                      </span>
                      {displayOffer.acceptedByIntern && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          Offer Accepted
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-neutral-600 mt-0.5">
                      {displayOffer.acceptedByIntern
                        ? `Accepted on ${formatLocalDateTime(displayOffer.acceptedAt)}`
                        : "Review your official offer terms below and click Accept Offer Letter to confirm."}
                    </p>
                  </div>

                  {!displayOffer.acceptedByIntern && (
                    <button
                      type="button"
                      disabled={acceptingOffer || !canAcceptOffer}
                      onClick={handleAcceptOffer}
                      title={
                        canAcceptOffer
                          ? "Accept official Offer Letter"
                          : "Reach 100% Profile Strength & upload a Profile Image to unlock"
                      }
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors shrink-0 ${
                        canAcceptOffer
                          ? "bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                          : "bg-neutral-400 cursor-not-allowed opacity-80"
                      }`}
                    >
                      {acceptingOffer ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Accepting...</span>
                        </>
                      ) : !canAcceptOffer ? (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          <span>Accept Offer Letter</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Accept Offer Letter</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {!displayOffer.acceptedByIntern && !canAcceptOffer && (
                  <div className="rounded-lg border border-amber-300 bg-amber-100/70 px-3 py-2 text-[11px] text-amber-900">
                    <span className="font-semibold">
                      Complete 100% Profile Strength &amp; set a Profile Image to unlock ({completionPct}% done).
                    </span>{" "}
                    {missingLabels.length > 0 && (
                      <span className="text-amber-800">
                        Missing: {missingLabels.slice(0, 5).join(", ")}
                        {missingLabels.length > 5 ? ` +${missingLabels.length - 5} more` : ""}.
                      </span>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-[11px]">
                  <div className="rounded-lg bg-white/90 border border-neutral-200/70 p-2">
                    <span className="text-[9.5px] font-mono uppercase text-neutral-400 block">Role</span>
                    <span className="font-semibold text-neutral-800 block truncate">{displayOffer.roleTitle}</span>
                  </div>
                  <div className="rounded-lg bg-white/90 border border-neutral-200/70 p-2">
                    <span className="text-[9.5px] font-mono uppercase text-neutral-400 block">Domain</span>
                    <span className="font-semibold text-neutral-800 block truncate">{displayOffer.domain}</span>
                  </div>
                  <div className="rounded-lg bg-white/90 border border-neutral-200/70 p-2">
                    <span className="text-[9.5px] font-mono uppercase text-neutral-400 block">Duration</span>
                    <span className="font-semibold text-neutral-800 block truncate">{displayOffer.duration}</span>
                  </div>
                  <div className="rounded-lg bg-white/90 border border-neutral-200/70 p-2">
                    <span className="text-[9.5px] font-mono uppercase text-neutral-400 block">Schedule</span>
                    <span className="font-semibold text-neutral-800 block truncate">
                      {displayOffer.startDate} – {displayOffer.endDate}
                    </span>
                  </div>
                  <div className="rounded-lg bg-white/90 border border-neutral-200/70 p-2">
                    <span className="text-[9.5px] font-mono uppercase text-neutral-400 block">Work Mode</span>
                    <span className="font-semibold text-neutral-800 block truncate">{displayOffer.workMode}</span>
                  </div>
                  <div className="rounded-lg bg-white/90 border border-neutral-200/70 p-2">
                    <span className="text-[9.5px] font-mono uppercase text-neutral-400 block">Stipend</span>
                    <span className="font-semibold text-neutral-800 block truncate">{displayOffer.stipend}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Section 2: Personal & Identity Details */}
        <div className="rounded-xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <SectionHeader
            icon={User}
            title="Personal & Identity Details"
            subtitle="Your display name, headline, personal demographics, and short introduction."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Display Name *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => updateField("name", e.target.value)}
                className={INPUT_CLASS}
                required
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Profile Headline / Tagline
              </label>
              <input
                type="text"
                value={formData.headline}
                onChange={(e) => updateField("headline", e.target.value)}
                placeholder="e.g. Frontend Engineering Intern · Final Year CSE"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Date of Birth
              </label>
              <input
                type="date"
                value={formData.dateOfBirth}
                onChange={(e) => updateField("dateOfBirth", e.target.value)}
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Gender
              </label>
              <select
                value={formData.gender}
                onChange={(e) => updateField("gender", e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Non-binary">Non-binary</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Languages Known
              </label>
              <input
                type="text"
                value={formData.languages}
                onChange={(e) => updateField("languages", e.target.value)}
                placeholder="e.g. English, Tamil, Hindi"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Short Professional Bio
              </label>
              <textarea
                rows={3}
                value={formData.bio}
                onChange={(e) => updateField("bio", e.target.value)}
                placeholder="Tell your mentor and team about your interests, strengths, and internship goals..."
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* Section 3: Contact, Location & Address */}
        <div className="rounded-xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <SectionHeader
            icon={Phone}
            title="Contact, Location & Address Details"
            subtitle="Keep your phone, current location, PIN code, and shipping address updated."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Contact Phone Number *
              </label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => updateField("phone", e.target.value)}
                placeholder="+91 98765 43210"
                className={INPUT_CLASS}
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                City
              </label>
              <input
                type="text"
                value={formData.city}
                onChange={(e) => updateField("city", e.target.value)}
                placeholder="e.g. Chennai"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                State / Province
              </label>
              <input
                type="text"
                value={formData.state}
                onChange={(e) => updateField("state", e.target.value)}
                placeholder="e.g. Tamil Nadu"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Country
              </label>
              <input
                type="text"
                value={formData.country}
                onChange={(e) => updateField("country", e.target.value)}
                placeholder="e.g. India"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                PIN / Postal Code
              </label>
              <input
                type="text"
                value={formData.pincode}
                onChange={(e) => updateField("pincode", e.target.value)}
                placeholder="e.g. 637001"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Current Residential / Shipping Address (for Welcome Kit / Certificate dispatch)
              </label>
              <input
                type="text"
                value={formData.address}
                onChange={(e) => updateField("address", e.target.value)}
                placeholder="Street, Area, Landmark"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* Section 4: Academic & Education Details */}
        <div className="rounded-xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <SectionHeader
            icon={GraduationCap}
            title="Academic & Education Details"
            subtitle="College, degree, specialization, current semester/year, and academic record."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                College / University Name
              </label>
              <input
                type="text"
                value={formData.institutionName}
                onChange={(e) => updateField("institutionName", e.target.value)}
                placeholder="e.g. Anna University / MIT"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Degree / Qualification
              </label>
              <select
                value={formData.degree}
                onChange={(e) => updateField("degree", e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select Degree</option>
                {["B.E.", "B.Tech", "B.Sc", "BCA", "M.E.", "M.Tech", "MCA", "M.Sc", "MBA", "Diploma", "Other"].map(
                  (deg) => (
                    <option key={deg} value={deg}>
                      {deg}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Branch / Specialization
              </label>
              <input
                type="text"
                value={formData.specialization}
                onChange={(e) => updateField("specialization", e.target.value)}
                placeholder="e.g. Computer Science & Engineering"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Current Academic Year
              </label>
              <select
                value={formData.academicYear}
                onChange={(e) => updateField("academicYear", e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select Year</option>
                <option value="1st Year">1st Year</option>
                <option value="2nd Year">2nd Year</option>
                <option value="3rd Year">3rd Year</option>
                <option value="4th Year / Final Year">4th Year / Final Year</option>
                <option value="Graduated">Graduated</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Expected Graduation Year
              </label>
              <input
                type="text"
                value={formData.graduationYear}
                onChange={(e) => updateField("graduationYear", e.target.value)}
                placeholder="e.g. 2027"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                CGPA / Percentage
              </label>
              <input
                type="text"
                value={formData.cgpa}
                onChange={(e) => updateField("cgpa", e.target.value)}
                placeholder="e.g. 8.6 CGPA or 85%"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* Section 5: Work Preferences & Availability */}
        <div className="rounded-xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <SectionHeader
            icon={Clock}
            title="Work Preferences & Logistics"
            subtitle="Help your mentor schedule standups, task load, and equipment expectations."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Preferred Work Mode
              </label>
              <select
                value={formData.workModePreference}
                onChange={(e) => updateField("workModePreference", e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="Remote">Remote</option>
                <option value="Hybrid">Hybrid</option>
                <option value="On-site">On-site</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Daily Availability
              </label>
              <select
                value={formData.availabilityHours}
                onChange={(e) => updateField("availabilityHours", e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select Availability</option>
                <option value="2-3 hrs/day (Part-time)">2-3 hrs/day (Part-time)</option>
                <option value="4-5 hrs/day">4-5 hrs/day</option>
                <option value="6-8 hrs/day (Full-time)">6-8 hrs/day (Full-time)</option>
                <option value="Flexible / Weekends">Flexible / Weekends</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Primary Device &amp; OS
              </label>
              <input
                type="text"
                value={formData.deviceSpec}
                onChange={(e) => updateField("deviceSpec", e.target.value)}
                placeholder="e.g. Windows 11 · 16GB RAM / MacBook Air"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Internet Connectivity
              </label>
              <select
                value={formData.internetStatus}
                onChange={(e) => updateField("internetStatus", e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select Connectivity</option>
                <option value="High-Speed Fiber / Wi-Fi">High-Speed Fiber / Wi-Fi</option>
                <option value="5G / Mobile Hotspot">5G / Mobile Hotspot</option>
                <option value="Both Fiber & Backup Hotspot">Both Fiber &amp; Backup Hotspot</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                T-Shirt / Merch Size
              </label>
              <select
                value={formData.tshirtSize}
                onChange={(e) => updateField("tshirtSize", e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select Size</option>
                {["XS", "S", "M", "L", "XL", "XXL"].map((sz) => (
                  <option key={sz} value={sz}>
                    {sz}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Section 6: Portfolio Links & Resume Upload */}
        <div className="rounded-xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <SectionHeader
            icon={Globe}
            title="Portfolio, Social Links & Resume"
            subtitle="Share your GitHub, LinkedIn, personal website, and upload a compact resume for admin review."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                GitHub Profile URL
              </label>
              <input
                type="text"
                value={formData.githubUrl}
                onChange={(e) => updateField("githubUrl", e.target.value)}
                placeholder="https://github.com/username"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                LinkedIn Profile URL
              </label>
              <input
                type="text"
                value={formData.linkedinUrl}
                onChange={(e) => updateField("linkedinUrl", e.target.value)}
                placeholder="https://linkedin.com/in/username"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Portfolio / Personal Website URL
              </label>
              <input
                type="text"
                value={formData.portfolioUrl}
                onChange={(e) => updateField("portfolioUrl", e.target.value)}
                placeholder="https://yourname.dev"
                className={INPUT_CLASS}
              />
            </div>
          </div>

          {/* Resume Upload Box */}
          <div className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white border border-neutral-200 text-neutral-700">
                <FileText className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-neutral-900">
                  {formData.resumeUrl
                    ? formData.resumeFilename || "Uploaded Resume"
                    : "Upload Resume (PDF, DOC, DOCX · Max 2 MB)"}
                </p>
                <p className="text-[11px] text-neutral-500 truncate">
                  {formData.resumeUrl
                    ? "Stored in compact cloud storage · Admins can open this directly."
                    : "Stored cleanly in cloud storage so admins and mentors can view it anytime."}
                </p>
                {resumeError && (
                  <p className="text-[11px] font-medium text-rose-600 mt-1">{resumeError}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <input
                ref={resumeInputRef}
                type="file"
                accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                aria-label="Upload resume file"
                onChange={handleResumeUpload}
                className="hidden"
              />
              {formData.resumeUrl && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      openOrDownloadResume(formData.resumeUrl, formData.resumeFilename || "resume.pdf").catch(
                        (err) => setResumeError(err instanceof Error ? err.message : "Could not open resume.")
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    View
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveResume}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    Remove
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={uploadingResume}
                onClick={() => resumeInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                {uploadingResume ? "Uploading..." : formData.resumeUrl ? "Replace" : "Upload Resume"}
              </button>
            </div>
          </div>
        </div>

        {/* Section 7: Technical Skills, Tools & Certifications */}
        <div className="rounded-xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <SectionHeader
            icon={Award}
            title="Technical Skills, Tools & Certifications"
            subtitle="Add your tech stack, daily tools, and certifications."
          />

          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-2.5 py-1 text-xs font-semibold text-neutral-700"
              >
                <span>{skill}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveSkill(skill)}
                  className="text-neutral-400 hover:text-neutral-900 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 max-w-sm pt-1">
            <input
              type="text"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddSkill(newSkill);
                  setNewSkill("");
                }
              }}
              placeholder="e.g. Docker, GraphQL, Redis..."
              className="flex-1 rounded-lg border border-neutral-300 p-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
            />
            <button
              type="button"
              onClick={() => {
                handleAddSkill(newSkill);
                setNewSkill("");
              }}
              className="rounded-lg bg-neutral-900 hover:bg-neutral-800 text-white px-3 py-2 text-xs font-semibold cursor-pointer"
            >
              Add Skill
            </button>
          </div>

          {/* Quick-add suggestions */}
          <div className="pt-1">
            <span className="text-[11px] font-medium text-neutral-500 flex items-center gap-1 mb-1.5">
              <Sparkles className="h-3 w-3 text-amber-500" />
              Quick-add popular skills:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_SKILLS.filter((s) => !skills.includes(s)).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => handleAddSkill(s)}
                  className="rounded-md border border-dashed border-neutral-300 bg-neutral-50/70 px-2 py-0.5 text-[11px] font-medium text-neutral-600 hover:border-neutral-900 hover:text-neutral-900 cursor-pointer"
                >
                  + {s}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Tools &amp; Software
              </label>
              <input
                type="text"
                value={formData.tools}
                onChange={(e) => updateField("tools", e.target.value)}
                placeholder="e.g. VS Code, Postman, Figma, Notion, Linear"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Certifications &amp; Achievements
              </label>
              <input
                type="text"
                value={formData.certifications}
                onChange={(e) => updateField("certifications", e.target.value)}
                placeholder="e.g. AWS Cloud Practitioner, Smart India Hackathon Finalist"
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* Section 8: Featured Project Showcase (Optional) */}
        <div className="rounded-xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <SectionHeader
            icon={FolderGit2}
            title="Featured Project Showcase (Optional)"
            subtitle="Optional: highlight a project so mentors can review your architecture and code style."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Project Title
              </label>
              <input
                type="text"
                value={formData.featuredProjectTitle}
                onChange={(e) => updateField("featuredProjectTitle", e.target.value)}
                placeholder="e.g. AI Resume Screener"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Live Demo / Repository URL
              </label>
              <input
                type="text"
                value={formData.featuredProjectUrl}
                onChange={(e) => updateField("featuredProjectUrl", e.target.value)}
                placeholder="https://github.com/username/project"
                className={INPUT_CLASS}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                Project Description &amp; Tech Used
              </label>
              <textarea
                rows={2}
                value={formData.featuredProjectDesc}
                onChange={(e) => updateField("featuredProjectDesc", e.target.value)}
                placeholder="Briefly describe what you built, your role, and the stack used..."
                className={INPUT_CLASS}
              />
            </div>
          </div>
        </div>

        {/* Auto-save Status Bar */}
        <div className="flex items-center justify-between rounded-xl border border-neutral-200 bg-white px-4 py-3 shadow-xs">
          <div className="text-xs text-neutral-500">
            {isDirty ? (
              <span className="flex items-center gap-1.5 font-medium text-neutral-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1951fc]" />
                Auto-saving changes...
              </span>
            ) : isSaved ? (
              <span className="flex items-center gap-1.5 font-semibold text-emerald-700">
                <Check className="h-4 w-4" /> All changes auto-saved!
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-neutral-500">
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Auto-save is active · Changes save automatically.
              </span>
            )}
          </div>
          <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400">
            Auto-save on
          </span>
        </div>
      </form>
    </div>
  );
}
