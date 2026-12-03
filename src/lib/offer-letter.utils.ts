import { addDays, addMonths, format, isValid, parseISO } from "date-fns";

export const DURATION_PRESETS = [
  "15 Days",
  "1 Month",
  "2 Months",
  "3 Months",
  "6 Months",
  "Custom Duration",
] as const;

export type DurationPreset = (typeof DURATION_PRESETS)[number];

/** Returns current date (YYYY-MM-DD) in Asia/Kolkata timezone. */
export function getTodayKolkataIsoDate(): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const year = parts.find((p) => p.type === "year")?.value;
    const month = parts.find((p) => p.type === "month")?.value;
    const day = parts.find((p) => p.type === "day")?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fallback below
  }
  return format(new Date(), "yyyy-MM-dd");
}

/** Parses either YYYY-MM-DD or DD-MMM-YYYY / Date string safely into a local Date. */
export function parseFlexibleDate(input: string): Date | null {
  const trimmed = (input || "").trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const d = parseISO(trimmed);
    return isValid(d) ? d : null;
  }
  const parsed = new Date(trimmed);
  return isValid(parsed) ? parsed : null;
}

/** Formats any date string to YYYY-MM-DD (e.g. 2026-11-01). */
export function formatOfferIssueDate(input: string): string {
  const trimmed = (input || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const parsed = parseFlexibleDate(trimmed);
  if (!parsed) return trimmed || getTodayKolkataIsoDate();
  return format(parsed, "yyyy-MM-dd");
}

/** Formats any date string to dd-MMM-yyyy (e.g. 01-Nov-2026). */
export function formatOfferPeriodDate(input: string): string {
  const trimmed = (input || "").trim();
  if (/^\d{2}-[A-Za-z]{3}-\d{4}$/.test(trimmed)) return trimmed;
  const parsed = parseFlexibleDate(trimmed);
  if (!parsed) return trimmed;
  return format(parsed, "dd-MMM-yyyy");
}

/** Converts any date string to YYYY-MM-DD for <input type="date" />. */
export function toDateInputValue(input: string): string {
  const parsed = parseFlexibleDate(input);
  return parsed ? format(parsed, "yyyy-MM-dd") : getTodayKolkataIsoDate();
}

/**
 * Calculates end date (YYYY-MM-DD) from start date using exact calendar months or 15 days.
 * Returns empty string for Custom Duration when no preset rule applies.
 */
export function suggestEndDateIso(startDateInput: string, duration: string): string {
  const start = parseFlexibleDate(startDateInput);
  if (!start) return "";

  const normalized = duration.trim().toLowerCase();
  if (normalized === "15 days") {
    return format(addDays(start, 15), "yyyy-MM-dd");
  }
  if (normalized === "1 month") {
    return format(addMonths(start, 1), "yyyy-MM-dd");
  }
  if (normalized === "2 months") {
    return format(addMonths(start, 2), "yyyy-MM-dd");
  }
  if (normalized === "3 months") {
    return format(addMonths(start, 3), "yyyy-MM-dd");
  }
  if (normalized === "6 months") {
    return format(addMonths(start, 6), "yyyy-MM-dd");
  }
  const monthMatch = normalized.match(/^(\d+)\s*month/);
  if (monthMatch) {
    return format(addMonths(start, Number(monthMatch[1])), "yyyy-MM-dd");
  }
  const dayMatch = normalized.match(/^(\d+)\s*day/);
  if (dayMatch) {
    return format(addDays(start, Number(dayMatch[1])), "yyyy-MM-dd");
  }
  return "";
}

/** Sanitizes intern name into CREARE_MIND_Offer_Letter_<Name>.<ext> */
export function sanitizeOfferFilename(internName: string, ext: "pdf" | "png"): string {
  const cleaned = (internName || "Candidate")
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `CREARE_MIND_Offer_Letter_${cleaned || "Candidate"}.${ext}`;
}
