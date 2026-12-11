import { describe, it, expect } from "vitest";
import {
  parseDateInput,
  getLocalIsoDate,
  formatLocalDateTime,
} from "@/lib/date-time";
import { getTodayIstIsoDate } from "@/lib/intern-cloud";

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

  it("computes attendance date strictly in IST (Asia/Kolkata) regardless of country", () => {
    // 2026-12-10T17:18:35Z = 22:48:35 IST on Dec 10 (even though Philippines is already Dec 11 01:18 AM)
    expect(getTodayIstIsoDate(new Date("2026-12-10T17:18:35Z"))).toBe("2026-12-10");
    // 2026-12-10T18:29:59Z = 23:59:59 IST on Dec 10
    expect(getTodayIstIsoDate(new Date("2026-12-10T18:29:59Z"))).toBe("2026-12-10");
    // 2026-12-10T18:30:00Z = 00:00:00 IST on Dec 11
    expect(getTodayIstIsoDate(new Date("2026-12-10T18:30:00Z"))).toBe("2026-12-11");
  });
});
