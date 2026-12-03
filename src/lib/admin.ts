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

/**
 * Check if the given user has administrative rights via whitelist or auth metadata.
 * Cloud-appointed roles (Admin / Super Admin in Supabase user_account) are resolved
 * via getUserRoleAsync() in routes that enforce admin access.
 */
export function isAdmin(user: User | null | undefined): boolean {
  if (!user || !user.email) return false;
  const email = user.email.trim().toLowerCase();
  if (ADMIN_EMAILS.some((adm) => adm.toLowerCase() === email)) {
    return true;
  }

  const normalizedRole = String(
    user.user_metadata?.["role"] ||
      user.app_metadata?.["role"] ||
      user.user_metadata?.["user_role"] ||
      ""
  )
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

  return ["admin", "superadmin", "owner"].includes(normalizedRole);
}
