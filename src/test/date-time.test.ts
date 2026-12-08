import { describe, it, expect } from "vitest";
import {
  parseDateInput,
  getLocalIsoDate,
  formatLocalDateTime,
} from "@/lib/date-time";

describe("date-time international helpers", () => {
  it("parses epoch timestamps, ISO strings, and Supabase +00 timestamps", () => {
    expect(parseDateInput(1796749200000)).not.toBeNull();
    expect(parseDateInput("2026-12-08 16:47:58.570000+00")?.toISOString()).toBe(
      "2026-12-08T16:47:58.570Z"
    );
    expect(parseDateInput("")).toBeNull();
  });

  it("formats local ISO date without UTC off-by-one shift", () => {
    const localMid = new Date(2026, 11, 8, 0, 15, 0); // 08 Dec 2026 00:15 local
    expect(getLocalIsoDate(localMid)).toBe("2026-12-08");
  });

  it("formats UTC timestamp in viewer local time with fallback", () => {
    const formatted = formatLocalDateTime(Date.UTC(2026, 11, 8, 12, 0), "fallback");
    expect(formatted).not.toBe("fallback");
    expect(formatted).toContain("at");
    expect(formatLocalDateTime(null, "fallback")).toBe("fallback");
  });
});
