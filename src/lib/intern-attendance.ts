import type { AttendanceDay } from "./intern-data";

export const ATTENDANCE_TRACKING_START_DATE = "2026-12-10";

function isoDate(value: string): Date | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value + "T00:00:00.000Z");
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : undefined;
}

// Attendance dates already represent calendar days in Asia/Kolkata.
export function isSundayHoliday(date: string): boolean {
  return isoDate(date)?.getUTCDay() === 0;
}

export function normalizeSundayAttendance<T extends AttendanceDay>(row: T): T {
  return isSundayHoliday(row.date) ? { ...row, status: "holiday", totalHours: "Holiday" } : row;
}

// Accept both ISO values and the English "10-Dec-2026" dates on offer letters.
export function offerAttendanceDate(value?: string): string | undefined {
  if (!value) return undefined;
  if (isoDate(value)) return value;
  const match = /^(\d{1,2})[ -]([A-Za-z]+)[ -](\d{4})$/.exec(value.trim());
  if (!match) return undefined;
  const date = new Date(match[1] + " " + match[2] + " " + match[3] + " UTC");
  return !Number.isNaN(date.getTime()) && date.getUTCDate() === Number(match[1])
    ? date.toISOString().slice(0, 10)
    : undefined;
}

// Generate holidays on read: no intern check-in or scheduled database write is required.
export function sundayHolidayDates(today: string, start?: string, end?: string): string[] {
  const startIso = offerAttendanceDate(start);
  const endIso = offerAttendanceDate(end);
  const from = startIso && startIso > ATTENDANCE_TRACKING_START_DATE ? startIso : ATTENDANCE_TRACKING_START_DATE;
  const until = endIso && endIso < today ? endIso : today;
  const cursor = isoDate(from);
  if (!cursor || !isoDate(until)) return [];
  cursor.setUTCDate(cursor.getUTCDate() + ((7 - cursor.getUTCDay()) % 7));
  const result: string[] = [];
  for (const end = Date.parse(until + "T00:00:00.000Z"); cursor.getTime() <= end;) {
    result.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }
  return result;
}

export function attendanceWithSundayHolidays(rows: AttendanceDay[], dates: string[]): AttendanceDay[] {
  const byDate = new Map(rows.map((row) => [row.date, normalizeSundayAttendance(row)]));
  for (const date of dates) {
    if (!byDate.has(date)) byDate.set(date, { date, status: "holiday", totalHours: "Holiday" });
  }
  return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
}

export const attendanceStatusLabels: Record<AttendanceDay["status"], string> = {
  present: "Present", absent: "Absent", holiday: "Holiday", weekend: "Weekend", leave: "Leave",
};
