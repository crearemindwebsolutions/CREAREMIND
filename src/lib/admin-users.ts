import type { User } from "@supabase/supabase-js";
import { supabasePublic } from "@/lib/supabase-public";
import { isAdmin, ADMIN_EMAILS } from "@/lib/admin";
import { format8DigitUserId } from "@/lib/user-id";
import {
  addLocalDeletedId,
  deleteCloudMediaRecord,
  getLocalDeletedIds,
} from "@/lib/deletion-sync";

const DELETED_USERS_KEY = "creare_deleted_users";

export interface ManagedUser {
  id: string; // Unique 8-digit User ID
  name: string;
  email: string;
  phone: string;
  provider: "Google OAuth" | "Email / Password" | "Phone OTP" | "GitHub";
  role: "Super Admin" | "Admin" | "Intern" | "Customer";
  joinedDate: string;
  company?: string;
  avatarUrl?: string;
  internDetails?: {
    roleTitle?: string;
    college?: string;
    department?: string;
    mentorName?: string;
    startDate?: string;
    endDate?: string;
    paymentReferenceId?: string;
    paymentScreenshotUrl?: string;
  };
}

export const DEFAULT_MANAGED_USERS: ManagedUser[] = [
  {
    id: "54360931",
    name: "Gowthaman PR",
    email: "gowthamandharshan4@gmail.com",
    phone: "6382068495",
    provider: "Google OAuth",
    role: "Super Admin",
    joinedDate: "15 Oct 2026",
    company: "Creare Mind Founder",
  },
  {
    id: "80721960",
    name: "Ajith",
    email: "ajith2801p@gmail.com",
    phone: "—",
    provider: "Google OAuth",
    role: "Super Admin",
    joinedDate: "18 Nov 2026",
    company: "Creare Mind Leadership",
  },
  {
    id: "10000001",
    name: "CREARE MIND",
    email: "crearemindwebsolutions@gmail.com",
    phone: "6382068495",
    provider: "Google OAuth",
    role: "Super Admin",
    joinedDate: "16 Oct 2026",
    company: "Creare Mind Administration",
  },
];

const STORAGE_KEY = "creare_admin_users_list";

const DUMMY_EMAILS = new Set([
  "sarah.jenkins@quickcartpos.com",
  "liam.vance@aetherstudio.design",
  "elena@luminuxeskincare.com",
  "m.rossi@verveoptics.it",
  "alice@example.com",
  "bob@example.com",
  "test@example.com",
  "kavitha.creare@gmail.com",
  "testsyncer@example.com",
  "realcustomer@example.com",
  "testgoogleuser1794676237047@gmail.com",
]);

/**
 * Normalizes email address to clean key for Supabase record identification
 */
export function getEmailStorageKey(email: string): string {
  return `CREARE_USER_${email.trim().toLowerCase().replace(/[^a-z0-9]/g, "_")}`;
}

/**
 * Cleans list, removes dummy placeholders, dedupes by email, ensures 8-digit IDs.
 * Preserves caller order so newer cloud updates take precedence over stale caches.
 */
export function sanitizeAndDedupeUsers(list: ManagedUser[]): ManagedUser[] {
  const seenEmails = new Set<string>();
  const seenIds = new Set<string>();
  const cleaned: ManagedUser[] = [];

  for (const u of list) {
    if (!u) continue;
    const emailKey = String(u.email || "").trim().toLowerCase();
    if (!emailKey) continue;
    if ((u as any).isDeleted || (u as any).isPurged || (u as any).role === "Deleted" || (u as any).role === "Purged") continue;
    if (DUMMY_EMAILS.has(emailKey) || emailKey.startsWith("testgoogleuser")) continue;
    if (seenEmails.has(emailKey)) continue;
    seenEmails.add(emailKey);

    const defaultMeta = DEFAULT_MANAGED_USERS.find(
      (d) => d.email.toLowerCase() === emailKey
    );

    let currentId = String(u.id || "").trim();
    if (defaultMeta?.id) {
      currentId = defaultMeta.id;
    } else if (!/^\d{8}$/.test(currentId) || seenIds.has(currentId)) {
      currentId = format8DigitUserId(currentId || emailKey);
    }
    seenIds.add(currentId);

    const safeName =
      String(u.name || "").trim() ||
      defaultMeta?.name ||
      emailKey.split("@")[0] ||
      "User";
    const safePhone =
      u.phone && u.phone !== "—"
        ? String(u.phone).trim()
        : defaultMeta?.phone || "—";
    const safeProvider = (u.provider || defaultMeta?.provider || "Email / Password") as ManagedUser["provider"];
    const isPrimaryFounder = ADMIN_EMAILS.slice(0, 2).some((a) => a.toLowerCase() === emailKey);
    const safeRole = (isPrimaryFounder ? "Super Admin" : u.role || defaultMeta?.role || "Customer") as ManagedUser["role"];
    const safeJoinedDate = String(u.joinedDate || defaultMeta?.joinedDate || "Recently").trim();
    const safeCompany = u.company ? String(u.company).trim() : defaultMeta?.company;

    cleaned.push({
      id: currentId,
      name: safeName,
      email: emailKey,
      phone: safePhone,
      provider: safeProvider,
      role: safeRole,
      joinedDate: safeJoinedDate,
      company: safeCompany,
      avatarUrl: u.avatarUrl ? String(u.avatarUrl) : undefined,
      internDetails: (u as any).internDetails || undefined,
    });
  }

  return cleaned.length > 0 ? cleaned : DEFAULT_MANAGED_USERS;
}

/**
 * Retrieve users synchronously from localStorage (offline/initial fallback)
 */
export function getStoredUsers(): ManagedUser[] {
  if (typeof window === "undefined") return DEFAULT_MANAGED_USERS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return sanitizeAndDedupeUsers(parsed);
      }
    }
  } catch (e) {
    console.warn("Failed to load users from localStorage:", e);
  }
  return DEFAULT_MANAGED_USERS;
}

/**
 * Write users to local storage and dispatch cross-tab synchronization event
 */
export function saveUsersToLocalStorage(users: ManagedUser[]): void {
  if (typeof window === "undefined") return;
  const cleaned = sanitizeAndDedupeUsers(users);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Evict bloated offer-letter cache if localStorage quota was exceeded and retry once
    try {
      localStorage.removeItem("creare_intern_offer_letters");
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    } catch (e) {
      console.warn("Failed to save users to localStorage:", e);
    }
  }
  try {
    window.dispatchEvent(new CustomEvent("creare_users_updated", { detail: cleaned }));
    const bc = new BroadcastChannel("creare_admin_channel");
    bc.postMessage({ type: "users_updated", users: cleaned });
    bc.close();
  } catch {}
}

const USERS_CACHE_TTL_MS = 30_000;
let inFlightUsersFetch: Promise<ManagedUser[]> | null = null;
let cachedUsersResult: { data: ManagedUser[]; at: number } | null = null;

/**
 * Fetches ALL live registered users from Supabase cloud database
 */
export async function fetchUsersFromCloud(force = false): Promise<ManagedUser[]> {
  const isTestEnv = typeof import.meta !== "undefined" && (import.meta as any).env?.MODE === "test";
  if (!isTestEnv && !force && cachedUsersResult && Date.now() - cachedUsersResult.at < USERS_CACHE_TTL_MS) {
    return cachedUsersResult.data;
  }
  if (!force && inFlightUsersFetch) {
    return inFlightUsersFetch;
  }

  inFlightUsersFetch = (async () => {
    try {
    const { data, error } = await supabasePublic
      .from("media")
      .select("url, created_at, original_filename")
      .eq("resource_type", "user_account")
      .order("created_at", { ascending: false });

    if (error || !Array.isArray(data)) {
      const localFallback = getStoredUsers();
      return localFallback.length > 0 ? localFallback : DEFAULT_MANAGED_USERS;
    }

    const rowsByEmail = new Map<string, (ManagedUser & { isDeleted?: boolean; isPurged?: boolean; orig_fn?: string | null })[]>();

    for (const row of data) {
        try {
          if (row.url) {
            const parsed = JSON.parse(row.url) as ManagedUser & { isDeleted?: boolean; isPurged?: boolean };
            const emailKey = (
              parsed?.email ||
              row.original_filename?.replace(/^DELETED_/, "").replace(/^PURGED_/, "") ||
              ""
            )
              .trim()
              .toLowerCase();
            if (emailKey) {
              if (!rowsByEmail.has(emailKey)) rowsByEmail.set(emailKey, []);
              rowsByEmail.get(emailKey)!.push({ ...parsed, orig_fn: row.original_filename });
            }
          }
        } catch {}
      }

    const cloudUsers: ManagedUser[] = [];
    const deletedEmails = new Set<string>(getLocalDeletedIds(DELETED_USERS_KEY));

    for (const [emailKey, rows] of rowsByEmail.entries()) {
      if (deletedEmails.has(emailKey) || DUMMY_EMAILS.has(emailKey) || emailKey.startsWith("testgoogleuser")) continue;

      // Authoritative: Inspect the NEWEST record for this email
      const newest = rows[0];
      const isRemoved = Boolean(
        newest?.isPurged ||
          newest?.isDeleted ||
          (newest as any)?.role === "Purged" ||
          (newest as any)?.role === "Deleted" ||
          newest?.orig_fn?.startsWith("PURGED_") ||
          newest?.orig_fn?.startsWith("DELETED_")
      );
      if (isRemoved) {
        deletedEmails.add(emailKey);
        continue;
      }

      if (newest && (newest.name || newest.role)) {
        cloudUsers.push(newest);
      }
    }

    // Filter localUsers to purge deleted accounts from browser storage
    const localUsers = getStoredUsers().filter(
      (u) => !deletedEmails.has(u.email.trim().toLowerCase()) && !DUMMY_EMAILS.has(u.email.trim().toLowerCase())
    );

    // Combine cloud users, purged local users, and default admin accounts (cloud takes precedence)
    const defaultsNotDeleted = DEFAULT_MANAGED_USERS.filter(
      (d) => !deletedEmails.has(d.email.trim().toLowerCase())
    );
    const combined = sanitizeAndDedupeUsers([...cloudUsers, ...localUsers, ...defaultsNotDeleted]).filter(
      (u) => !deletedEmails.has(u.email.trim().toLowerCase())
    );

      saveUsersToLocalStorage(combined);
      cachedUsersResult = { data: combined, at: Date.now() };
      return combined;
    } catch (err) {
      console.warn("Could not fetch users from Supabase cloud:", err);
      return DEFAULT_MANAGED_USERS;
    } finally {
      inFlightUsersFetch = null;
    }
  })();

  return inFlightUsersFetch;
}

/**
 * Persist an individual user record into Supabase cloud database
 */
export async function saveUserToCloud(user: ManagedUser): Promise<boolean> {
  if (!user || !user.email) return false;
  try {
    const cleanEmail = user.email.trim().toLowerCase();
    const publicId = getEmailStorageKey(cleanEmail);
    const normalizedUser: ManagedUser = {
      ...user,
      email: cleanEmail,
    };

    // Replace prior row for the same public_id so duplicate user_account rows don't bloat the media table
    try {
      const delQuery = supabasePublic.from("media").delete?.();
      if (delQuery?.eq) {
        await delQuery.eq("public_id", publicId);
      }
    } catch {
      // Ignore if delete is unavailable in a minimal test mock
    }
    const { error } = await supabasePublic.from("media").insert({
      public_id: publicId,
      resource_type: "user_account",
      url: JSON.stringify(normalizedUser),
      original_filename: cleanEmail,
    });

    if (error) {
      console.warn("Error inserting user to Supabase:", error.message);
    }

    // Keep local cache updated & broadcast
    const current = getStoredUsers();
    const updated = sanitizeAndDedupeUsers([
      normalizedUser,
      ...current.filter((u) => u.email.toLowerCase() !== cleanEmail),
    ]);
    saveUsersToLocalStorage(updated);

    return !error;
  } catch (err) {
    console.warn("Failed to persist user to Supabase cloud:", err);
    return false;
  }
}

/**
 * Syncs any authenticated Supabase session user into the cloud user directory.
 * Guaranteed to be called when ANY user logs in, signs up, or visits their profile.
 * CRITICAL: Never downgrades an appointed Intern, Admin, or Super Admin to Customer.
 */
export async function syncSessionUserToCloud(user: User, fallbackName?: string): Promise<ManagedUser | null> {
  if (!user || !user.email) return null;

  const email = user.email.trim().toLowerCase();
  let realName = (
    (user.user_metadata?.full_name as string) ||
    (user.user_metadata?.name as string) ||
    ""
  ).trim();

  if (!realName) {
    if (fallbackName && fallbackName.trim()) {
      realName = fallbackName.trim();
    } else {
      realName = email.split("@")[0] || "User";
    }
  }

  const realPhone = (
    (user.user_metadata?.phone as string) ||
    (user.phone as string) ||
    ""
  ).trim();

  const realProvider = (
    user.app_metadata?.provider === "google"
      ? "Google OAuth"
      : user.app_metadata?.provider === "github"
      ? "GitHub"
      : "Email / Password"
  ) as ManagedUser["provider"];

  // Check locally first
  const existingUsers = getStoredUsers();
  let existingUser = existingUsers.find((u) => u.email.toLowerCase() === email);

  // Authoritative check against Supabase cloud using the newest record for this email
  let hasCloudRecord = false;
  let cloudCheckSucceeded = false;
  try {
    const pubId = getEmailStorageKey(email);
    const { data, error: cloudLookupError } = await supabasePublic
      .from("media")
      .select("url, original_filename, created_at")
      .eq("resource_type", "user_account")
      .or(`public_id.eq.${pubId},original_filename.ilike.%${email}%`)
      .order("created_at", { ascending: false });

    if (!cloudLookupError) {
      cloudCheckSucceeded = true;
    }

    if (!cloudLookupError && data && data.length > 0) {
      for (const row of data) {
        try {
          const parsed = JSON.parse(row.url || "{}") as ManagedUser & { isDeleted?: boolean; isPurged?: boolean };
          const rowEmail = (
            parsed?.email ||
            row.original_filename?.replace(/^DELETED_/, "").replace(/^PURGED_/, "") ||
            ""
          )
            .trim()
            .toLowerCase();
          if (rowEmail !== email) continue;

          hasCloudRecord = true;
          if (
            parsed?.isPurged ||
            parsed?.isDeleted ||
            (parsed as any)?.role === "Purged" ||
            (parsed as any)?.role === "Deleted" ||
            row.original_filename?.startsWith("PURGED_") ||
            row.original_filename?.startsWith("DELETED_")
          ) {
            // Tombstone is newest: stop scanning older rows and do not re-create active record
            return null;
          }
          existingUser = parsed;
          break;
        } catch {}
      }
    }
  } catch (err) {
    console.warn("Could not check cloud role in syncSessionUserToCloud:", err);
  }

  // Preserve elevated role assigned by admin (e.g. Intern, Admin, Super Admin)
  let realRole: ManagedUser["role"] = "Customer";
  if (isAdmin(user) || ADMIN_EMAILS.some((a) => a.toLowerCase() === email)) {
    realRole = "Super Admin";
  } else if (existingUser?.role) {
    realRole = existingUser.role;
  } else if (user.user_metadata?.role === "intern" || user.user_metadata?.role === "Intern") {
    realRole = "Intern";
  }

  const realJoinDate = existingUser?.joinedDate || (user.created_at
    ? new Date(user.created_at).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Recently");

  const real8DigitId = existingUser?.id || format8DigitUserId(user.id || email);

  const managedUser: ManagedUser = {
    id: real8DigitId,
    name: realName || existingUser?.name || "User",
    email,
    phone: (realPhone && realPhone !== "—") ? realPhone : (existingUser?.phone || "—"),
    provider: realProvider,
    role: realRole,
    joinedDate: realJoinDate,
    company: existingUser?.company,
    avatarUrl: existingUser?.avatarUrl,
    internDetails: existingUser?.internDetails,
  };

  if (cloudCheckSucceeded || existingUser || realRole !== "Customer") {
    const current = getStoredUsers();
    saveUsersToLocalStorage(
      sanitizeAndDedupeUsers([
        managedUser,
        ...current.filter((u) => u.email.toLowerCase() !== email),
      ])
    );
  }

  // Only upload to cloud if cloud lookup succeeded and user is brand new or phone/elevated role updated
  const shouldSave =
    cloudCheckSucceeded &&
    (!hasCloudRecord ||
      !existingUser ||
      (existingUser.role !== realRole && realRole !== "Customer") ||
      (realPhone && realPhone !== "—" && existingUser.phone !== realPhone));

  if (shouldSave) {
    try {
      await saveUserToCloud(managedUser);
    } catch (err) {
      console.warn("Background user cloud sync error:", err);
    }
  }

  return managedUser;
}

/**
 * Authoritative async helper to retrieve a user's exact assigned role directly from Supabase.
 */
export async function getUserRoleAsync(email: string): Promise<"Super Admin" | "Admin" | "Intern" | "Customer"> {
  if (!email) return "Customer";
  const safeEmail = email.trim().toLowerCase();
  if (typeof window !== "undefined") {
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user?.email?.trim().toLowerCase() === safeEmail) {
        const { fetchOwnInternEnrollment } = await import("./intern-enrollment-client");
        return (await fetchOwnInternEnrollment(safeEmail)).role;
      }
      if (!session?.user || !isAdmin(session.user)) return "Customer";
    } catch { return "Customer"; }
  }
  if (ADMIN_EMAILS.some((a) => a.toLowerCase() === safeEmail)) {
    return "Super Admin";
  }

  let isExplicitlyPurgedOrDeleted = false;
  let resolvedRole: "Super Admin" | "Admin" | "Intern" | "Customer" | null = null;

  try {
    const pubId = getEmailStorageKey(safeEmail);
    const { data } = await supabasePublic
      .from("media")
      .select("url, original_filename, created_at")
      .eq("resource_type", "user_account")
      .or(`public_id.eq.${pubId},original_filename.ilike.%${safeEmail}%`)
      .order("created_at", { ascending: false });

    if (data && data.length > 0) {
      for (const row of data) {
        try {
          const parsed = JSON.parse(row.url || "{}") as any;
          const rowEmail = (
            parsed?.email ||
            row.original_filename?.replace(/^DELETED_/, "").replace(/^PURGED_/, "") ||
            ""
          )
            .trim()
            .toLowerCase();
          if (rowEmail !== safeEmail) continue;

          if (
            parsed?.isPurged ||
            parsed?.isDeleted ||
            parsed?.role === "Purged" ||
            parsed?.role === "Deleted" ||
            row.original_filename?.startsWith("PURGED_") ||
            row.original_filename?.startsWith("DELETED_")
          ) {
            isExplicitlyPurgedOrDeleted = true;
            return "Customer";
          }
          if (
            parsed?.role === "Super Admin" ||
            parsed?.role === "Admin" ||
            parsed?.role === "Intern"
          ) {
            return parsed.role;
          }
          if (parsed?.role === "Customer") {
            resolvedRole = "Customer";
            break;
          }
        } catch {}
      }
    }
  } catch (err) {
    console.warn("Error getting user role async:", err);
  }

  // Fallback safeguard: if user_account is missing, failed, or mistakenly Customer
  // (and not purged/deleted), verify against active offer letters or approved applications.
  if (!isExplicitlyPurgedOrDeleted) {
    try {
      const { data: approvalRows } = await supabasePublic
        .from("media")
        .select("resource_type, url, public_id")
        .in("resource_type", ["intern_offer_letter", "internship_application"])
        .ilike("original_filename", safeEmail);

      if (approvalRows && approvalRows.length > 0) {
        for (const row of approvalRows) {
          if (row.public_id?.startsWith("DELETED_") || row.public_id?.startsWith("DELETED:")) continue;
          try {
            const parsed = JSON.parse(row.url || "{}") as any;
            if (parsed?.isDeleted) continue;
            const rowEmail = String(parsed?.internEmail || parsed?.email || safeEmail).trim().toLowerCase();
            if (rowEmail !== safeEmail) continue;

            if (row.resource_type === "intern_offer_letter" && String(parsed?.status || "").toLowerCase() !== "revoked") {
              return "Intern";
            }
            if (row.resource_type === "internship_application" && parsed?.status === "Approved as Intern") {
              return "Intern";
            }
          } catch {}
        }
      }
    } catch (err) {
      console.warn("Error checking intern approval fallback:", err);
    }
  }

  const local = getStoredUsers().find((u) => u.email.toLowerCase() === safeEmail);
  return local?.role || resolvedRole || "Customer";
}

/**
 * Permanently deletes a user from cloud database and local cache
 */
export async function deleteUserFromCloud(userId: string, email: string): Promise<boolean> {
  const cleanEmail = email.trim().toLowerCase();
  addLocalDeletedId(DELETED_USERS_KEY, cleanEmail);
  const current = getStoredUsers();
  const updated = current.filter(
    (u) => u.id !== userId && u.email.toLowerCase() !== cleanEmail
  );
  saveUsersToLocalStorage(updated);

  return deleteCloudMediaRecord(supabasePublic, {
    publicId: getEmailStorageKey(cleanEmail),
    resourceType: "user_account",
    payload: { email: cleanEmail, isDeleted: true, id: userId, role: "Deleted" },
    deletedFilename: `DELETED_${cleanEmail}`,
  });
}

/**
 * Generates unique 8-digit User ID for manually added users
 */
export function generateUnique8DigitId(existingList: ManagedUser[]): string {
  const existing = new Set(existingList.map((u) => u.id));
  let id = "";
  let attempts = 0;
  do {
    const num = Math.floor(10000000 + Math.random() * 90000000);
    id = String(num);
    attempts++;
  } while (existing.has(id) && attempts < 1000);
  return id;
}

/**
 * Export users directory to CSV file
 */
export function exportUsersToCsv(users: ManagedUser[]): void {
  if (typeof window === "undefined" || users.length === 0) return;

  const headers = [
    "User ID",
    "Customer Name",
    "Email Address",
    "Mobile Number",
    "Sign-up Provider",
    "Account Role",
    "Joined Date",
    "Company / Store",
  ];

  const rows = users.map((u) => [
    `"${u.id}"`,
    `"${(u.name || "").replace(/"/g, '""')}"`,
    `"${(u.email || "").replace(/"/g, '""')}"`,
    `"${(u.phone || "").replace(/"/g, '""')}"`,
    `"${u.provider}"`,
    `"${u.role}"`,
    `"${u.joinedDate}"`,
    `"${(u.company || "").replace(/"/g, '""')}"`,
  ]);

  const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `creare_mind_users_${new Date().toISOString().split("T")[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Checks if the given authenticated user is authorized to access the Intern Workspace.
 * Access is granted ONLY if:
 * 1. The user is a Super Admin or listed in ADMIN_EMAILS.
 * 2. The user has been appointed as an "Intern" by the Admin in User Management.
 */
export function isInternOrAdmin(
  user: User | null | undefined,
  cachedUsers?: ManagedUser[]
): {
  allowed: boolean;
  role: "Super Admin" | "Admin" | "Intern" | "Customer" | null;
  managedUser: ManagedUser | null;
} {
  if (!user || !user.email) {
    return { allowed: false, role: null, managedUser: null };
  }

  const email = user.email.trim().toLowerCase();

  // Super Admins always have oversight access
  if (isAdmin(user) || ADMIN_EMAILS.some((adm) => adm.toLowerCase() === email)) {
    const list = cachedUsers && cachedUsers.length > 0 ? cachedUsers : getStoredUsers();
    const match = list.find((u) => u.email.trim().toLowerCase() === email) || null;
    return { allowed: true, role: "Super Admin", managedUser: match };
  }

  // Check user metadata if role was set directly
  const metaRole = String(user.user_metadata?.role || user.app_metadata?.role || "").toLowerCase();
  if (metaRole === "intern") {
    const list = cachedUsers && cachedUsers.length > 0 ? cachedUsers : getStoredUsers();
    const match = list.find((u) => u.email.trim().toLowerCase() === email) || null;
    return { allowed: true, role: "Intern", managedUser: match };
  }

  const list = cachedUsers && cachedUsers.length > 0 ? cachedUsers : getStoredUsers();
  const match = list.find((u) => u.email.trim().toLowerCase() === email);

  if (match) {
    if (match.role === "Intern" || match.role === "Admin" || match.role === "Super Admin") {
      return { allowed: true, role: match.role, managedUser: match };
    }
    return { allowed: false, role: match.role, managedUser: match };
  }

  return { allowed: false, role: "Customer", managedUser: null };
}
