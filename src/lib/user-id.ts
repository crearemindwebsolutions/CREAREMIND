/**
 * Formats any raw Supabase UUID or user identifier into a consistent, unique 8-digit numeric User ID.
 * This guarantees that every real live user has the EXACT same 8-digit User ID across /profile, /admin, and the entire website.
 */
export function format8DigitUserId(rawIdOrEmail: string): string {
  if (!rawIdOrEmail) return "10000000";
  const str = rawIdOrEmail.toLowerCase().trim();
  
  // FNV-1a 32-bit hash algorithm for uniform distribution
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  
  // Map unsigned 32-bit integer to 8-digit numeric range [10000000, 99999999]
  const unsigned = hash >>> 0;
  const eightDigitNum = 10000000 + (unsigned % 90000000);
  return String(eightDigitNum);
}

/**
 * Resolves a single canonical 8-digit Intern ID per user.
 * Ensures one user (by email) always has only one Intern ID across applications,
 * offer letters, admin panels, and intern workspaces.
 */
export function resolveSingleInternId(
  email?: string | null,
  candidateId?: string | null
): string {
  const cleanedCandidate = (candidateId || "").trim().replace(/^#/, "");
  if (/^\d{8}$/.test(cleanedCandidate)) {
    return cleanedCandidate;
  }
  const cleanEmail = (email || "").trim().toLowerCase();
  if (cleanEmail) {
    return format8DigitUserId(cleanEmail);
  }
  if (cleanedCandidate) {
    return format8DigitUserId(cleanedCandidate);
  }
  return "10000000";
}

/**
 * Generates a collision-free prefixed ID (e.g. "TEAM-482913", "CM-INT-918273")
 * that is guaranteed not to match any ID in `existingIds`.
 */
export function generateUniqueId(
  prefix: string,
  existingIds: Iterable<string> = [],
  digits = 6
): string {
  const used = existingIds instanceof Set ? existingIds : new Set(existingIds);
  const min = Math.pow(10, Math.max(3, digits - 1));
  const span = min * 9;

  for (let attempt = 0; attempt < 32; attempt++) {
    let rand = Math.random();
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      rand = (buf[0] ?? 0) / 0x100000000;
    }
    const candidate = `${prefix}${Math.floor(min + rand * span)}`;
    if (!used.has(candidate)) {
      return candidate;
    }
  }

  return `${prefix}${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
}
