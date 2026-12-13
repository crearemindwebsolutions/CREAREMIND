import { resolveSingleInternId } from "./user-id";

export interface InternAccountOption {
  accountId: string;
  internId: string;
  candidateName?: string;
  offerId?: string;
  applicationId?: string;
  domain: string;
  roleTitle: string;
  department: string;
  college?: string;
  mentorName?: string;
  startDate?: string;
  endDate?: string;
  stipend?: string;
  workMode?: string;
  statusLabel: string;
}

export function buildInternAccountsForUser(params: {
  email?: string | null;
  managedUser?: {
    id: string;
    name?: string;
    email?: string;
    role?: string;
    internDetails?: {
      roleTitle?: string;
      college?: string;
      department?: string;
      mentorName?: string;
      startDate?: string;
      endDate?: string;
    };
  } | null;
  applications?: Array<{
    id: string;
    fullName?: string;
    email: string;
    domain: string;
    collegeName?: string;
    status: string;
    isDeleted?: boolean;
  }>;
  offerLetters?: Array<{
    id: string;
    internId?: string;
    candidateName?: string;
    candidateEmail: string;
    domain: string;
    roleTitle: string;
    collegeName?: string;
    mentorName?: string;
    startDate?: string;
    endDate?: string;
    stipend?: string;
    workMode?: string;
    applicationId?: string;
    status?: string;
    isDeleted?: boolean;
  }>;
}): InternAccountOption[] {
  const emailLower = (params.email || params.managedUser?.email || "").trim().toLowerCase();
  const baseInternId = resolveSingleInternId(emailLower, params.managedUser?.id);
  const byDomain = new Map<string, InternAccountOption>();

  const apps = (params.applications || []).filter(
    (a) =>
      a &&
      !a.isDeleted &&
      (!emailLower || (a.email || "").trim().toLowerCase() === emailLower) &&
      a.status === "Approved as Intern"
  );

  const offers = (params.offerLetters || []).filter(
    (o) =>
      o &&
      !o.isDeleted &&
      o.status !== "revoked" &&
      (!emailLower || (o.candidateEmail || "").trim().toLowerCase() === emailLower)
  );

  for (const offer of offers) {
    const domain = (offer.domain || "").trim() || "Software Engineering";
    const key = domain.toLowerCase();
    if (byDomain.has(key)) continue;
    const matchedApp = apps.find(
      (a) =>
        (offer.applicationId && a.id === offer.applicationId) ||
        (a.domain || "").trim().toLowerCase() === key
    );
    byDomain.set(key, {
      accountId: offer.id || matchedApp?.id || `${baseInternId}-${key}`,
      internId: baseInternId,
      candidateName: matchedApp?.fullName?.trim() || offer.candidateName?.trim() || undefined,
      offerId: offer.id,
      applicationId: offer.applicationId || matchedApp?.id,
      domain,
      roleTitle: offer.roleTitle || `${domain} Intern`,
      department: domain,
      college: offer.collegeName || matchedApp?.collegeName || params.managedUser?.internDetails?.college,
      mentorName: offer.mentorName || params.managedUser?.internDetails?.mentorName || "Gowthaman PR",
      startDate: offer.startDate || params.managedUser?.internDetails?.startDate,
      endDate: offer.endDate || params.managedUser?.internDetails?.endDate,
      stipend: offer.stipend,
      workMode: offer.workMode,
      statusLabel: "Approved · Offer Issued",
    });
  }

  for (const app of apps) {
    const domain = (app.domain || "").trim() || "Software Engineering";
    const key = domain.toLowerCase();
    if (byDomain.has(key)) continue;
    byDomain.set(key, {
      accountId: app.id || `${baseInternId}-${key}`,
      internId: baseInternId,
      candidateName: app.fullName?.trim() || undefined,
      applicationId: app.id,
      domain,
      roleTitle: `${domain} Intern`,
      department: domain,
      college: app.collegeName || params.managedUser?.internDetails?.college,
      mentorName: params.managedUser?.internDetails?.mentorName || "Gowthaman PR",
      startDate: params.managedUser?.internDetails?.startDate,
      endDate: params.managedUser?.internDetails?.endDate,
      statusLabel: "Approved Intern",
    });
  }

  if (byDomain.size > 0) {
    return Array.from(byDomain.values());
  }

  const fallbackDomain =
    params.managedUser?.internDetails?.department?.trim() || "Software Engineering";
  return [
    {
      accountId: `${baseInternId}-default`,
      internId: baseInternId,
      domain: fallbackDomain,
      roleTitle: params.managedUser?.internDetails?.roleTitle || `${fallbackDomain} Intern`,
      department: fallbackDomain,
      college: params.managedUser?.internDetails?.college,
      mentorName: params.managedUser?.internDetails?.mentorName || "Gowthaman PR",
      startDate: params.managedUser?.internDetails?.startDate,
      endDate: params.managedUser?.internDetails?.endDate,
      statusLabel:
        params.managedUser?.role === "Super Admin" || params.managedUser?.role === "Admin"
          ? "Admin Workspace Preview"
          : "Active Intern",
    },
  ];
}

export interface InternProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatarUrl?: string;
  college: string;
  department: string;
  role: string;
  startDate: string;
  endDate: string;
  mentorName: string;
  mentorRole: string;
  mentorEmail: string;
  bio: string;
  githubUrl: string;
  linkedinUrl: string;
  portfolioUrl: string;
  emergencyContact: string;
  skills: string[];
  company?: string;
  // Extended Identity & Personal
  headline?: string;
  dateOfBirth?: string;
  gender?: string;
  languages?: string;
  // Extended Contact & Location
  emergencyContactName?: string;
  emergencyRelation?: string;
  city?: string;
  state?: string;
  country?: string;
  pincode?: string;
  address?: string;
  // Extended Academic & Education
  institutionName?: string;
  degree?: string;
  specialization?: string;
  academicYear?: string;
  graduationYear?: string;
  cgpa?: string;
  // Work Preferences & Availability
  workModePreference?: string;
  availabilityHours?: string;
  deviceSpec?: string;
  internetStatus?: string;
  tshirtSize?: string;
  // Additional Social & Resume
  resumeUrl?: string;
  resumeFilename?: string;
  // Tools, Certifications & Featured Project
  tools?: string;
  certifications?: string;
  featuredProjectTitle?: string;
  featuredProjectUrl?: string;
  featuredProjectDesc?: string;
}

export function computeProfileCompletion(
  profile: Partial<InternProfile> & { institutionName?: string },
  skillsOverride?: string[]
): {
  completionPct: number;
  missingLabels: string[];
  strengthMessage: string;
  hasAvatar: boolean;
} {
  const skills = skillsOverride ?? profile.skills ?? [];
  const collegeVal = (profile.institutionName || profile.college || "").trim();
  const hasCollege = Boolean(collegeVal && collegeVal !== "—");
  const hasAvatar = Boolean(profile.avatarUrl?.trim());

  const checks: Array<{ label: string; ok: boolean }> = [
    { label: "Display Name", ok: Boolean(profile.name?.trim()) },
    { label: "Profile Image", ok: hasAvatar },
    { label: "Contact Phone", ok: Boolean(profile.phone?.trim() && profile.phone.trim() !== "—") },
    { label: "Profile Headline", ok: Boolean(profile.headline?.trim()) },
    { label: "Date of Birth", ok: Boolean(profile.dateOfBirth?.trim()) },
    { label: "Gender", ok: Boolean(profile.gender?.trim()) },
    { label: "City & Country", ok: Boolean(profile.city?.trim() && profile.country?.trim()) },
    { label: "PIN / Postal Code", ok: Boolean(profile.pincode?.trim()) },
    { label: "College / University", ok: hasCollege },
    { label: "Degree & Graduation Year", ok: Boolean(profile.degree?.trim() && profile.graduationYear?.trim()) },
    { label: "Professional Bio", ok: Boolean(profile.bio?.trim()) },
    {
      label: "GitHub / LinkedIn / Portfolio URL",
      ok: Boolean(profile.githubUrl?.trim() || profile.linkedinUrl?.trim() || profile.portfolioUrl?.trim()),
    },
    { label: "Daily Availability", ok: Boolean(profile.availabilityHours?.trim()) },
    { label: "Resume Upload", ok: Boolean(profile.resumeUrl?.trim()) },
    {
      label: "Tools or Certifications",
      ok: Boolean(profile.tools?.trim() || profile.certifications?.trim()),
    },
    { label: "Technical Skills", ok: skills.length > 0 },
  ];

  const missingLabels = checks.filter((c) => !c.ok).map((c) => c.label);
  const done = checks.length - missingLabels.length;
  const completionPct = Math.round((done / checks.length) * 100);
  const strengthMessage =
    completionPct >= 100
      ? "Workspace identity complete!"
      : completionPct >= 80
      ? "Almost complete · Finish remaining fields"
      : completionPct >= 40
      ? "Good progress · Add more details"
      : "Complete your workspace identity";

  return { completionPct, missingLabels, strengthMessage, hasAvatar };
}

export function buildAcceptedInternSnapshot(
  profile: Partial<InternProfile> & { institutionName?: string },
  skillsOverride?: string[]
) {
  return {
    phone: profile.phone,
    college: profile.institutionName || profile.college,
    avatarUrl: profile.avatarUrl,
    githubUrl: profile.githubUrl,
    linkedinUrl: profile.linkedinUrl,
    portfolioUrl: profile.portfolioUrl,
    resumeUrl: profile.resumeUrl,
    resumeFilename: profile.resumeFilename,
    headline: profile.headline,
    dateOfBirth: profile.dateOfBirth,
    gender: profile.gender,
    languages: profile.languages,
    bio: profile.bio,
    emergencyContactName: profile.emergencyContactName,
    emergencyRelation: profile.emergencyRelation,
    emergencyContact: profile.emergencyContact,
    city: profile.city,
    state: profile.state,
    country: profile.country,
    pincode: profile.pincode,
    address: profile.address,
    degree: profile.degree,
    specialization: profile.specialization,
    academicYear: profile.academicYear,
    graduationYear: profile.graduationYear,
    cgpa: profile.cgpa,
    workModePreference: profile.workModePreference,
    availabilityHours: profile.availabilityHours,
    deviceSpec: profile.deviceSpec,
    internetStatus: profile.internetStatus,
    tshirtSize: profile.tshirtSize,
    skills: skillsOverride ?? profile.skills,
    tools: profile.tools,
    certifications: profile.certifications,
    featuredProjectTitle: profile.featuredProjectTitle,
    featuredProjectUrl: profile.featuredProjectUrl,
    featuredProjectDesc: profile.featuredProjectDesc,
  };
}

export interface SubmittedDeliverableFile {
  name: string;
  url: string;
  size: string;
  type: "ppt" | "pptx" | "pdf";
}

export interface InternTask {
  id: string;
  taskCode?: string;
  taskImageId?: string;
  taskImageName?: string;
  taskImageUrl?: string;
  title: string;
  project: string;
  assignedDate: string;
  dueDate: string;
  priority: "High" | "Medium" | "Low";
  status: "Not Started" | "In Progress" | "Under Review" | "Completed";
  description: string;
  deliverables: string[];
  attachments: { name: string; size: string; type: string }[];
  /** A one-time exception set by an admin for this assignment only. */
  resubmissionUnlocked?: boolean;
  submission?: {
    notes: string;
    link: string;
    prototypeLink?: string;
    submittedAt: string;
    fileCount: number;
    files?: SubmittedDeliverableFile[];
  };
  feedback?: {
    mentorName: string;
    rating: number;
    comment: string;
    date: string;
  };
}

export interface InternProject {
  id: string;
  name: string;
  description: string;
  mentor: string;
  progress: number;
  deadline: string;
  status: "In Progress" | "Testing" | "Review" | "Completed";
  teamMembers: { name: string; role: string }[];
  milestones: { title: string; completed: boolean; dueDate: string }[];
  resources: { name: string; url: string; type: "Figma" | "GitHub" | "API Docs" | "Notion" }[];
}

export interface ScheduleItem {
  id: string;
  title: string;
  type: "Meeting" | "Review" | "Deadline" | "Discussion";
  date?: string; // Optional YYYY-MM-DD
  time: string;
  duration: string;
  location: string;
  mentor: string;
  completed?: boolean;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  category: "Company" | "Engineering" | "Mentor" | "Event";
  content: string;
  timestamp: string;
  author: string;
  authorRole: string;
  unread: boolean;
  priority?: "Normal" | "Urgent";
}

export interface ActivityItem {
  id: string;
  title: string;
  type: "task_completed" | "task_assigned" | "project_updated" | "feedback_received" | "announcement";
  timestamp: string;
  detail: string;
}

export interface AttendanceDay {
  date: string;
  status: "present" | "absent" | "weekend" | "holiday" | "leave";
  checkIn?: string;
  checkOut?: string;
  totalHours?: string;
}

export interface ResourceItem {
  id: string;
  title: string;
  category: "Guidelines" | "Engineering" | "Design" | "Videos";
  format: "PDF" | "Doc" | "Figma" | "Video" | "Repo";
  sizeOrDuration: string;
  description: string;
  url: string;
}

export const INITIAL_INTERN_PROFILE: InternProfile = {
  id: "INT-00000000",
  name: "Intern Engineer",
  email: "",
  phone: "—",
  college: "—",
  department: "Creare Mind Engineering",
  role: "Intern Engineer",
  company: "Creare Mind",
  startDate: "—",
  endDate: "—",
  mentorName: "Gowthaman PR",
  mentorRole: "Head of Engineering & Founder",
  mentorEmail: "gowthamandharshan4@gmail.com",
  bio: "Engineering Intern contributing to Creare Mind software systems and digital platforms.",
  githubUrl: "",
  linkedinUrl: "",
  portfolioUrl: "https://crearemind.in",
  emergencyContact: "—",
  skills: [
    "React",
    "TypeScript",
    "Tailwind CSS",
    "Git",
  ],
};

export function createInitialProfile(
  email?: string,
  name?: string,
  id?: string,
  internDetails?: {
    roleTitle?: string;
    college?: string;
    department?: string;
    mentorName?: string;
    startDate?: string;
    endDate?: string;
  },
  phone?: string,
  company?: string
): InternProfile {
  const safeEmail = (email || "").trim().toLowerCase();
  const safeName = (name || "").trim() || (safeEmail ? safeEmail.split("@")[0] : "Intern");
  const safeId = resolveSingleInternId(safeEmail, id);

  return {
    id: safeId,
    name: safeName,
    email: safeEmail,
    phone: phone && phone !== "—" ? phone : "—",
    college: internDetails?.college || "—",
    department: internDetails?.department || "Creare Mind Engineering",
    role: internDetails?.roleTitle || "Intern Engineer",
    company: company || "Creare Mind",
    startDate: internDetails?.startDate || "—",
    endDate: internDetails?.endDate || "—",
    mentorName: internDetails?.mentorName || "Gowthaman PR",
    mentorRole: "Head of Engineering & Founder",
    mentorEmail: "gowthamandharshan4@gmail.com",
    bio: "Engineering Intern contributing to Creare Mind software systems and digital platforms.",
    githubUrl: "",
    linkedinUrl: "",
    portfolioUrl: "https://crearemind.in",
    emergencyContact: "—",
    skills: ["React", "TypeScript", "Tailwind CSS", "Git"],
  };
}

// Production Mode: Empty arrays for real-data runtime
export const INITIAL_TASKS: InternTask[] = [];

export const INITIAL_PROJECTS: InternProject[] = [];

export const INITIAL_SCHEDULE: ScheduleItem[] = [];

export const INITIAL_ANNOUNCEMENTS: AnnouncementItem[] = [];

export const INITIAL_ACTIVITIES: ActivityItem[] = [];

export const INITIAL_ATTENDANCE: AttendanceDay[] = [];

export const INITIAL_RESOURCES: ResourceItem[] = [
  {
    id: "RES-01",
    title: "Creare Mind Engineering Handbook & Standards",
    category: "Guidelines",
    format: "PDF",
    sizeOrDuration: "2.4 MB",
    description: "Core coding guidelines, Git workflow, branch naming, review process, and code quality standards.",
    url: "#",
  },
  {
    id: "RES-02",
    title: "React 19 & TanStack Start Architectural Blueprint",
    category: "Engineering",
    format: "Doc",
    sizeOrDuration: "18 pages",
    description: "Deep dive into server-side streaming, TanStack Router file-based routing, and Supabase client patterns.",
    url: "#",
  },
  {
    id: "RES-03",
    title: "Creare Mind Design System & Figma Token Library",
    category: "Design",
    format: "Figma",
    sizeOrDuration: "v3.2 Spec",
    description: "Component tokens, color palettes, spacing matrix, typography scales, and Lucide icon usage.",
    url: "#",
  },
  {
    id: "RES-04",
    title: "POS Billing System Architecture Walkthrough",
    category: "Videos",
    format: "Video",
    sizeOrDuration: "28 min",
    description: "Founder walkthrough explaining offline SQLite synchronization, ESC/POS printing, and barcode processing.",
    url: "#",
  },
  {
    id: "RES-05",
    title: "Tailwind CSS v4 Utility Guide & Layout Patterns",
    category: "Engineering",
    format: "Doc",
    sizeOrDuration: "12 pages",
    description: "Best practices for CSS variables, custom breakpoints, dark/light theme tokens, and kinetic micro-animations.",
    url: "#",
  },
  {
    id: "RES-06",
    title: "Internship Milestones & Evaluation Rubric",
    category: "Guidelines",
    format: "PDF",
    sizeOrDuration: "1.1 MB",
    description: "Complete breakdown of bi-weekly sprint reviews, performance scoring criteria, and stipend progression.",
    url: "#",
  },
];

/** Normalize task deliverables from array or delimited string into a clean string list. */
export function normalizeTaskDeliverables(deliverables: unknown): string[] {
  if (Array.isArray(deliverables)) {
    return deliverables.map((d) => String(d || "").trim()).filter(Boolean);
  }
  if (typeof deliverables === "string") {
    return deliverables
      .split(/\r?\n|;|,/)
      .map((d) => d.trim())
      .filter(Boolean);
  }
  return [];
}
