/**
 * Timezone-safe date/time helpers for international users across any country.
 * Always stores/reads UTC timestamps and formats into the viewer's local timezone.
 */

export function parseDateInput(input: number | string | Date | null | undefined): Date | null {
  if (input === null || input === undefined || input === "") return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input <= 0) return null;
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const raw = String(input).trim();
  if (!raw) return null;
  // Normalize Supabase/Postgres timestamps like "2026-12-08 16:47:58.570000+00"
  const normalized = raw.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Returns local YYYY-MM-DD in the user's current browser timezone (never UTC-shifted). */
export function getLocalIsoDate(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  } catch {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
}

/** Formats a timestamp/ISO date into the viewer's local date & time. */
export function formatLocalDateTime(
  input: number | string | Date | null | undefined,
  fallback = "—"
): string {
  const d = parseDateInput(input);
  if (!d) return fallback;
  try {
    const datePart = d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    const timePart = d.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${datePart} at ${timePart}`;
  } catch {
    return fallback;
  }
}

/** Formats a timestamp/ISO date into the viewer's local date (DD MMM YYYY). */
export function formatLocalDate(
  input: number | string | Date | null | undefined,
  fallback = "—"
): string {
  const d = parseDateInput(input);
  if (!d) return fallback;
  try {
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return fallback;
  }
}

/** Formats a timestamp/ISO date into the viewer's local time (HH:MM). */
export function formatLocalTime(
  input: number | string | Date | null | undefined,
  fallback = "—"
): string {
  const d = parseDateInput(input);
  if (!d) return fallback;
  try {
    return d.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return fallback;
  }
}
