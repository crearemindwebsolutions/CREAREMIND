import { supabasePublic } from "@/lib/supabase-public";
import { INTERNSHIP_DOMAINS, normalizeDomain, type InternshipApplication } from "@/lib/intern-applications";

export interface ManagedInternDomain {
  id: string;
  name: string;
  description?: string;
  maxApplications: number | null; // null or <= 0 means Unlimited
  isOpen: boolean;
  featured?: boolean;
  badge?: string;
  updatedAt: number;
}

const STORAGE_KEY = "creare_managed_intern_domains_v1";
const CLOUD_RESOURCE_TYPE = "internship_domains_config";
const CLOUD_PUBLIC_ID = "CREARE_INTERN_DOMAINS_V1";
export const MANAGED_DOMAINS_EVENT = "creare:managed-domains-updated";

export function buildDefaultManagedDomains(): ManagedInternDomain[] {
  const now = Date.now();
  return INTERNSHIP_DOMAINS.map((name, idx) => ({
    id: `dom-${idx + 1}-${name.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
    name,
    description: "",
    maxApplications: null,
    isOpen: true,
    featured: idx < 2,
    badge: idx === 0 ? "Popular" : "",
    updatedAt: now,
  }));
}

export function getStoredManagedDomains(): ManagedInternDomain[] {
  if (typeof window === "undefined") return buildDefaultManagedDomains();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ManagedInternDomain[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {}
  return buildDefaultManagedDomains();
}

export function saveStoredManagedDomains(domains: ManagedInternDomain[], emitEvent = true): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(domains));
    if (emitEvent) {
      window.dispatchEvent(new CustomEvent(MANAGED_DOMAINS_EVENT, { detail: domains }));
    }
  } catch {}
}

const DOMAINS_CACHE_TTL_MS = 60_000;
let inFlightDomainsFetch: Promise<ManagedInternDomain[]> | null = null;
let cachedDomainsResult: { data: ManagedInternDomain[]; at: number } | null = null;

export async function fetchManagedDomainsFromCloud(force = false): Promise<ManagedInternDomain[]> {
  const isTestEnv = typeof import.meta !== "undefined" && (import.meta as any).env?.MODE === "test";
  if (!isTestEnv && !force && cachedDomainsResult && Date.now() - cachedDomainsResult.at < DOMAINS_CACHE_TTL_MS) {
    return cachedDomainsResult.data;
  }
  if (!force && inFlightDomainsFetch) {
    return inFlightDomainsFetch;
  }

  inFlightDomainsFetch = (async () => {
    try {
      const { data, error } = await supabasePublic
        .from("media")
        .select("url, created_at")
        .eq("resource_type", CLOUD_RESOURCE_TYPE)
        .order("created_at", { ascending: false })
        .limit(1);

      if (!error && Array.isArray(data) && data[0]?.url) {
        const parsed = JSON.parse(data[0].url) as ManagedInternDomain[];
        if (Array.isArray(parsed)) {
          saveStoredManagedDomains(parsed, false);
          cachedDomainsResult = { data: parsed, at: Date.now() };
          return parsed;
        }
      }
    } catch (err) {
      console.warn("Could not fetch managed domains from cloud:", err);
    } finally {
      inFlightDomainsFetch = null;
    }
    return getStoredManagedDomains();
  })();

  return inFlightDomainsFetch;
}

export async function saveManagedDomainsToCloud(domains: ManagedInternDomain[]): Promise<boolean> {
  saveStoredManagedDomains(domains);
  cachedDomainsResult = { data: domains, at: Date.now() };
  try {
    await supabasePublic.from("media").delete().eq("public_id", CLOUD_PUBLIC_ID);
    const { error } = await supabasePublic.from("media").insert({
      public_id: CLOUD_PUBLIC_ID,
      resource_type: CLOUD_RESOURCE_TYPE,
      url: JSON.stringify(domains),
      original_filename: "internship_domains_config",
    });
    return !error;
  } catch (err) {
    console.warn("Could not save managed domains to cloud:", err);
    return false;
  }
}

const PORTAL_STORAGE_KEY = "creare_application_portal_open_v1";
const PORTAL_RESOURCE_TYPE = "internship_portal_config";
const PORTAL_PUBLIC_ID = "CREARE_INTERN_PORTAL_CONFIG_V1";
export const APPLICATION_PORTAL_EVENT = "creare:application-portal-updated";

export function getStoredApplicationPortalOpen(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = localStorage.getItem(PORTAL_STORAGE_KEY);
    if (raw === null) return true;
    const parsed = JSON.parse(raw) as { isOpen?: boolean } | boolean;
    if (typeof parsed === "boolean") return parsed;
    if (parsed && typeof parsed.isOpen === "boolean") return parsed.isOpen;
  } catch {}
  return true;
}

export function saveStoredApplicationPortalOpen(isOpen: boolean, emitEvent = true): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PORTAL_STORAGE_KEY, JSON.stringify({ isOpen, updatedAt: Date.now() }));
    if (emitEvent) {
      window.dispatchEvent(new CustomEvent(APPLICATION_PORTAL_EVENT, { detail: isOpen }));
    }
  } catch {}
}

let cachedPortalOpenResult: { data: boolean; at: number } | null = null;
let inFlightPortalOpenFetch: Promise<boolean> | null = null;

export async function fetchApplicationPortalOpenFromCloud(force = false): Promise<boolean> {
  const isTestEnv = typeof import.meta !== "undefined" && (import.meta as any).env?.MODE === "test";
  if (!isTestEnv && !force && cachedPortalOpenResult && Date.now() - cachedPortalOpenResult.at < DOMAINS_CACHE_TTL_MS) {
    return cachedPortalOpenResult.data;
  }
  if (!force && inFlightPortalOpenFetch) {
    return inFlightPortalOpenFetch;
  }

  inFlightPortalOpenFetch = (async () => {
    try {
      const { data, error } = await supabasePublic
        .from("media")
        .select("url, created_at")
        .eq("resource_type", PORTAL_RESOURCE_TYPE)
        .order("created_at", { ascending: false })
        .limit(1);

      if (!error && Array.isArray(data) && data[0]?.url) {
        const parsed = JSON.parse(data[0].url) as { isOpen?: boolean };
        if (typeof parsed?.isOpen === "boolean") {
          saveStoredApplicationPortalOpen(parsed.isOpen, false);
          cachedPortalOpenResult = { data: parsed.isOpen, at: Date.now() };
          return parsed.isOpen;
        }
      }
    } catch (err) {
      console.warn("Could not fetch application portal config from cloud:", err);
    } finally {
      inFlightPortalOpenFetch = null;
    }
    return getStoredApplicationPortalOpen();
  })();

  return inFlightPortalOpenFetch;
}

export async function saveApplicationPortalOpenToCloud(isOpen: boolean): Promise<boolean> {
  saveStoredApplicationPortalOpen(isOpen);
  cachedPortalOpenResult = { data: isOpen, at: Date.now() };
  try {
    await supabasePublic.from("media").delete().eq("public_id", PORTAL_PUBLIC_ID);
    const { error } = await supabasePublic.from("media").insert({
      public_id: PORTAL_PUBLIC_ID,
      resource_type: PORTAL_RESOURCE_TYPE,
      url: JSON.stringify({ isOpen, updatedAt: Date.now() }),
      original_filename: "internship_portal_config",
    });
    return !error;
  } catch (err) {
    console.warn("Could not save application portal config to cloud:", err);
    return false;
  }
}

const MULTI_DOMAIN_HOLD_STORAGE_KEY = "creare_multi_domain_hold_v1";
const MULTI_DOMAIN_HOLD_RESOURCE_TYPE = "internship_multi_domain_hold";
const MULTI_DOMAIN_HOLD_PUBLIC_ID = "CREARE_INTERN_MULTI_DOMAIN_HOLD_V1";
export const MULTI_DOMAIN_HOLD_EVENT = "creare:multi-domain-hold-updated";
export const ADMIN_WHATSAPP_NUMBER = "9123599849";
export const ADMIN_WHATSAPP_DISPLAY = "+91 91235 99849";

export function getStoredMultiDomainHold(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(MULTI_DOMAIN_HOLD_STORAGE_KEY);
    if (raw === null) return false;
    const parsed = JSON.parse(raw) as { isHeld?: boolean } | boolean;
    if (typeof parsed === "boolean") return parsed;
    if (parsed && typeof parsed.isHeld === "boolean") return parsed.isHeld;
  } catch {}
  return false;
}

export function saveStoredMultiDomainHold(isHeld: boolean, emitEvent = true): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(MULTI_DOMAIN_HOLD_STORAGE_KEY, JSON.stringify({ isHeld, updatedAt: Date.now() }));
    if (emitEvent) {
      window.dispatchEvent(new CustomEvent(MULTI_DOMAIN_HOLD_EVENT, { detail: isHeld }));
    }
  } catch {}
}

let cachedMultiHoldResult: { data: boolean; at: number } | null = null;
let inFlightMultiHoldFetch: Promise<boolean> | null = null;

export async function fetchMultiDomainHoldFromCloud(force = false): Promise<boolean> {
  const isTestEnv = typeof import.meta !== "undefined" && (import.meta as any).env?.MODE === "test";
  if (!isTestEnv && !force && cachedMultiHoldResult && Date.now() - cachedMultiHoldResult.at < DOMAINS_CACHE_TTL_MS) {
    return cachedMultiHoldResult.data;
  }
  if (!force && inFlightMultiHoldFetch) {
    return inFlightMultiHoldFetch;
  }

  inFlightMultiHoldFetch = (async () => {
    try {
      const { data, error } = await supabasePublic
        .from("media")
        .select("url, created_at")
        .eq("resource_type", MULTI_DOMAIN_HOLD_RESOURCE_TYPE)
        .order("created_at", { ascending: false })
        .limit(1);

      if (!error && Array.isArray(data) && data[0]?.url) {
        const parsed = JSON.parse(data[0].url) as { isHeld?: boolean };
        if (typeof parsed?.isHeld === "boolean") {
          saveStoredMultiDomainHold(parsed.isHeld, false);
          cachedMultiHoldResult = { data: parsed.isHeld, at: Date.now() };
          return parsed.isHeld;
        }
      }
    } catch (err) {
      console.warn("Could not fetch multi-domain hold config from cloud:", err);
    } finally {
      inFlightMultiHoldFetch = null;
    }
    return getStoredMultiDomainHold();
  })();

  return inFlightMultiHoldFetch;
}

export async function saveMultiDomainHoldToCloud(isHeld: boolean): Promise<boolean> {
  saveStoredMultiDomainHold(isHeld);
  cachedMultiHoldResult = { data: isHeld, at: Date.now() };
  try {
    await supabasePublic.from("media").delete().eq("public_id", MULTI_DOMAIN_HOLD_PUBLIC_ID);
    const { error } = await supabasePublic.from("media").insert({
      public_id: MULTI_DOMAIN_HOLD_PUBLIC_ID,
      resource_type: MULTI_DOMAIN_HOLD_RESOURCE_TYPE,
      url: JSON.stringify({ isHeld, updatedAt: Date.now() }),
      original_filename: "internship_multi_domain_hold",
    });
    return !error;
  } catch (err) {
    console.warn("Could not save multi-domain hold config to cloud:", err);
    return false;
  }
}

export function hasMultipleAppliedDomains(
  email: string,
  applications: Array<Pick<InternshipApplication, "email" | "domain" | "isDeleted">>,
  offerLetters: Array<{ candidateEmail?: string; domain?: string; isDeleted?: boolean; status?: string }> = []
): boolean {
  const cleanEmail = (email || "").trim().toLowerCase();
  if (!cleanEmail) return false;
  let activeAppCount = 0;
  const distinctDomains = new Set<string>();
  for (const app of applications) {
    if (!app || app.isDeleted) continue;
    if ((app.email || "").trim().toLowerCase() !== cleanEmail) continue;
    activeAppCount += 1;
    if (app.domain) distinctDomains.add(normalizeDomain(app.domain));
  }
  for (const offer of offerLetters) {
    if (!offer || offer.isDeleted || offer.status === "revoked") continue;
    if ((offer.candidateEmail || "").trim().toLowerCase() !== cleanEmail) continue;
    if (offer.domain) distinctDomains.add(normalizeDomain(offer.domain));
  }
  return activeAppCount >= 2 || distinctDomains.size >= 2;
}

export function countApplicationsByDomain(
  applications: Array<Pick<InternshipApplication, "domain" | "isDeleted">>
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const app of applications) {
    if (!app || app.isDeleted || !app.domain) continue;
    const key = normalizeDomain(app.domain);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return counts;
}

export function getDomainAvailability(
  domainName: string,
  managedDomains: ManagedInternDomain[],
  applications: Array<Pick<InternshipApplication, "domain" | "isDeleted">>
): {
  config: ManagedInternDomain | null;
  isOpen: boolean;
  maxApplications: number | null;
  currentCount: number;
  isFull: boolean;
  remaining: number | null;
} {
  const norm = normalizeDomain(domainName);
  const config =
    managedDomains.find((d) => normalizeDomain(d.name) === norm) || null;
  const counts = countApplicationsByDomain(applications);
  const currentCount = counts.get(norm) || 0;

  if (!config) {
    return {
      config: null,
      isOpen: true,
      maxApplications: null,
      currentCount,
      isFull: false,
      remaining: null,
    };
  }

  const maxCap =
    config.maxApplications !== null && config.maxApplications > 0
      ? config.maxApplications
      : null;
  const isFull = maxCap !== null && currentCount >= maxCap;
  const remaining = maxCap !== null ? Math.max(0, maxCap - currentCount) : null;

  return {
    config,
    isOpen: config.isOpen,
    maxApplications: maxCap,
    currentCount,
    isFull,
    remaining,
  };
}

export type DomainCategory = "Web & Fullstack" | "Mobile" | "AI & Automation" | "Design";

const DEFAULT_ROLE_META: Record<string, { category: DomainCategory; summary: string; skills: string[] }> = {
  "generative ai": {
    category: "AI & Automation",
    summary:
      "Build LLM-powered features, RAG pipelines, prompt workflows, and intelligent assistants for real-world client products.",
    skills: ["LLMs", "Prompt Engineering", "RAG", "APIs", "Python / TypeScript"],
  },
  "ui/ux development": {
    category: "Design",
    summary:
      "Design clean user interfaces, design systems, interactive prototypes, and responsive layouts from Figma to code.",
    skills: ["Figma", "Design Systems", "Wireframing", "Prototyping", "UX Flows"],
  },
  "web development": {
    category: "Web & Fullstack",
    summary:
      "Develop fast, SEO-friendly websites and business landing pages with modern responsive styling and interactive components.",
    skills: ["HTML5", "CSS3", "JavaScript", "Tailwind CSS", "Responsive UI"],
  },
  "frontend development": {
    category: "Web & Fullstack",
    summary:
      "Craft interactive React & TypeScript user interfaces, state management, and smooth animations for production web apps.",
    skills: ["React", "TypeScript", "Tailwind CSS", "REST APIs", "Component Architecture"],
  },
  "backend development": {
    category: "Web & Fullstack",
    summary:
      "Build secure REST APIs, database schemas, authentication flows, and cloud integrations for scalable applications.",
    skills: ["Node.js", "PostgreSQL / Supabase", "REST APIs", "Auth & Security", "Cloud Functions"],
  },
  "fullstack development": {
    category: "Web & Fullstack",
    summary:
      "Ship end-to-end web applications from frontend UI to backend APIs, database modeling, and cloud deployment.",
    skills: ["React", "TypeScript", "Node.js", "Supabase / SQL", "Deployment"],
  },
  "flutter development": {
    category: "Mobile",
    summary:
      "Build cross-platform Android & iOS apps using Flutter and Dart with clean state management and API integration.",
    skills: ["Flutter", "Dart", "State Management", "REST / Firebase", "Mobile UI"],
  },
  "mobile app development": {
    category: "Mobile",
    summary:
      "Develop modern mobile applications with responsive screens, local storage, push notifications, and smooth navigation.",
    skills: ["Mobile UI", "Cross-Platform", "API Integration", "Offline Sync", "Testing"],
  },
  "ai automations": {
    category: "AI & Automation",
    summary:
      "Create automated business workflows connecting webhooks, CRMs, WhatsApp, email, and AI agents.",
    skills: ["Workflow Automation", "Webhooks", "AI Agents", "API Integrations", "No-Code / Code"],
  },
};

export function inferDomainRoleMeta(
  domainName: string,
  customDescription?: string
): { category: DomainCategory; summary: string; skills: string[] } {
  const norm = normalizeDomain(domainName);
  const preset = DEFAULT_ROLE_META[norm];
  if (preset) {
    return {
      category: preset.category,
      summary: customDescription?.trim() || preset.summary,
      skills: preset.skills,
    };
  }

  let category: DomainCategory = "Web & Fullstack";
  if (/\b(ai|ml|data|automation|agent|llm|python|bot)\b/i.test(domainName)) {
    category = "AI & Automation";
  } else if (/\b(mobile|flutter|android|ios|react native)\b/i.test(domainName)) {
    category = "Mobile";
  } else if (/\b(ui|ux|design|figma|graphic|product design)\b/i.test(domainName)) {
    category = "Design";
  }

  return {
    category,
    summary:
      customDescription?.trim() ||
      `Work on real-world ${domainName} projects, sprint deliverables, and production engineering mentorship.`,
    skills: ["Real-World Projects", "Code Reviews", "Sprint Milestones", "Mentorship"],
  };
}
