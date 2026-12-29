import type { User } from "@supabase/supabase-js";

/**
 * Primary administrator email specified by the system owner.
 */
export const PRIMARY_ADMIN_EMAIL = "gowthamandharshan4@gmail.com";

/**
 * List of authorized admin emails who have full system access.
 */
export const ADMIN_EMAILS: readonly string[] = [
  "gowthamandharshan4@gmail.com",
  "crearemindwebsolutions@gmail.com",
  "ajith2801p@gmail.com",
  "admin@crearemind.in",
];

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  return ADMIN_EMAILS.some((adm) => adm.toLowerCase() === clean);
}

/**
 * Check if the given user has administrative rights via whitelist or server-controlled app_metadata.
 * NEVER trust user_metadata here because authenticated users can self-edit user_metadata.
 * Legacy media-backed user_account roles may be displayed in the browser, but
 * are not authoritative for server-side privileged actions. Migrate approved
 * administrator grants into server-controlled Auth app_metadata.
 */
export function isAdmin(user: User | null | undefined): boolean {
  if (!user || !user.email) return false;
  const email = user.email.trim().toLowerCase();
  if (ADMIN_EMAILS.some((adm) => adm.toLowerCase() === email)) {
    return true;
  }

  const normalizedRole = String(user.app_metadata?.["role"] || "")
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

  return ["admin", "superadmin", "owner"].includes(normalizedRole);
}
