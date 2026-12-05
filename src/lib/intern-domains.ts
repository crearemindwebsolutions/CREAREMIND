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

export function saveStoredManagedDomains(domains: ManagedInternDomain[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(domains));
  } catch {}
}

export async function fetchManagedDomainsFromCloud(): Promise<ManagedInternDomain[]> {
  try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url, created_at")
      .eq("resource_type", CLOUD_RESOURCE_TYPE)
      .order("created_at", { ascending: false })
      .limit(1);

    if (!error && Array.isArray(data) && data[0]?.url) {
      const parsed = JSON.parse(data[0].url) as ManagedInternDomain[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        saveStoredManagedDomains(parsed);
        return parsed;
      }
    }
  } catch (err) {
    console.warn("Could not fetch managed domains from cloud:", err);
  }
  return getStoredManagedDomains();
}

export async function saveManagedDomainsToCloud(domains: ManagedInternDomain[]): Promise<boolean> {
  saveStoredManagedDomains(domains);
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
