import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { InternAttendanceView } from "@/components/intern/InternAttendanceView";
import { attendanceWithSundayHolidays, sundayHolidayDates } from "@/lib/intern-attendance";
import { getMissedAttendanceDates, getTodayIstIsoDate } from "@/lib/intern-cloud";

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Sunday attendance", () => {
  it("starts at Sunday midnight IST and leaves Saturday as a working day", () => {
    expect(sundayHolidayDates(getTodayIstIsoDate(new Date("2026-12-12T18:29:59Z")))).toEqual([]);
    expect(sundayHolidayDates(getTodayIstIsoDate(new Date("2026-12-12T18:30:00Z")))).toEqual(["2026-12-13"]);
    expect(getMissedAttendanceDates(new Set(), "2026-12-14")).toEqual(["2026-12-10", "2026-12-11", "2026-12-12"]);
  });
  it("generates only elapsed Sundays during the internship and normalizes an existing check-in", () => {
    expect(sundayHolidayDates("2026-12-30", "14-Dec-2026", "21-Dec-2026")).toEqual(["2026-12-20"]);
    expect(attendanceWithSundayHolidays([
      { date: "2026-12-12", status: "present" },
      { date: "2026-12-13", status: "present", checkIn: "9:00 AM" },
    ], ["2026-12-13", "2026-12-20"])).toEqual([
      { date: "2026-12-20", status: "holiday", totalHours: "Holiday" },
      { date: "2026-12-13", status: "holiday", checkIn: "9:00 AM", totalHours: "Holiday" },
      { date: "2026-12-12", status: "present" },
    ]);
  });
  it("shows Holiday, hides the check-in button and excludes Sunday from the rate", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-13T03:00:00Z"));
    render(<InternAttendanceView attendance={[
      { date: "2026-12-13", status: "holiday", checkIn: "9:00 AM" },
      { date: "2026-12-12", status: "present" },
    ]} isCheckedIn checkInTime="9:00 AM" checkOutTime="" onToggleCheckIn={vi.fn()} />);
    expect(screen.getAllByText("Holiday")).toHaveLength(3);
    expect(screen.queryByText("9:00 AM")).toBeNull();
    expect(screen.getByText("100.0%")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Check In Now/i })).toBeNull();
  });
  it("keeps weekday check-in available", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-14T03:00:00Z"));
    render(<InternAttendanceView attendance={[]} isCheckedIn={false} checkInTime="" checkOutTime="" onToggleCheckIn={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Check In Now" })).toHaveProperty("disabled", false);
  });
});
