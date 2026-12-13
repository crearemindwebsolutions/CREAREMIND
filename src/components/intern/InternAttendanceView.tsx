import { attendanceStatusLabels, isSundayHoliday } from "@/lib/intern-attendance";
import { getTodayIstIsoDate } from "@/lib/intern-cloud";
import {
  Clock,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import type { AttendanceDay } from "@/lib/intern-data";
import type { CloudInternLeaveRequest } from "@/lib/intern-cloud";
import { FernlyRiseTitle } from "./fernly-theme";

interface InternAttendanceViewProps {
  attendance: AttendanceDay[];
  isCheckedIn: boolean;
  checkInTime: string;
  checkOutTime: string;
  onToggleCheckIn: () => void;
  allowSelfCheckIn?: boolean;
  leaveRequests?: CloudInternLeaveRequest[];
  onSubmitLeaveRequest?: (input: { date: string; reason: string }) => Promise<unknown>;
}

export function InternAttendanceView({
  attendance,
  isCheckedIn,
  checkInTime,
  onToggleCheckIn,
  allowSelfCheckIn = true,
}: InternAttendanceViewProps) {
  const isHolidayToday = isSundayHoliday(getTodayIstIsoDate());
  const presentDays = attendance.filter((a) => a.status === "present").length;
  const totalWorkingDays = attendance.filter((a) => a.status !== "weekend" && a.status !== "holiday").length;
  const attendancePercentage =
    totalWorkingDays > 0
      ? ((presentDays / totalWorkingDays) * 100).toFixed(1)
      : "100.0";

  return (
    <div className="space-y-6 w-full">
      <div className="mb-1">
        <FernlyRiseTitle text="Attendance" />
        <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
          Daily check-ins and live attendance history. One check-in per working day marks you Present.
        </p>
      </div>

      {/* Top Banner & Check-In Action Card */}
      <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <h2 className="text-xl sm:text-2xl font-bold text-neutral-900">
              Daily Attendance &amp; Logs
            </h2>
            <p className="text-xs sm:text-sm text-neutral-500">
              Check in once on working days. Sundays are holidays and no check-in is required.
            </p>
          </div>

          {/* Real-time Check-in Box */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 bg-neutral-50 p-4 rounded-xl border border-neutral-200">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-neutral-400 block">
                Today&apos;s Status
              </span>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    isCheckedIn && !isHolidayToday ? "bg-emerald-500 animate-pulse" : "bg-neutral-400"
                  }`}
                />
                <span className="text-sm font-bold text-neutral-900">
                  {isHolidayToday ? "Holiday" : isCheckedIn ? "Present (Checked In)" : "Not Checked In"}
                </span>
              </div>
              <p className="text-[11px] text-neutral-500 mt-0.5 font-mono">
                {isHolidayToday ? "No check-in required" : isCheckedIn && checkInTime
                  ? `Checked in at ${checkInTime} • Marked Present`
                  : "Single check-in marks you Present today"}
              </p>
            </div>

            {isHolidayToday ? null : isCheckedIn ? (
              <button
                type="button"
                disabled
                aria-label="Checked In Today"
                title="Checked In Today"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs cursor-default"
              >
                <CheckCircle2 className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!allowSelfCheckIn}
                onClick={onToggleCheckIn}
                className="rounded-lg bg-neutral-900 hover:bg-neutral-800 disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-all cursor-pointer"
              >
                Check In Now
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3 Attendance Statistics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-neutral-200/80 bg-white p-4 shadow-xs">
          <span className="font-['Plus_Jakarta_Sans',sans-serif] text-[11px] font-semibold uppercase tracking-wider text-neutral-400 block">
            Attendance Rate
          </span>
          <span className="mt-1 text-2xl font-bold text-neutral-900 font-['Plus_Jakarta_Sans',sans-serif] tabular-nums block">
            {attendancePercentage}%
          </span>
          <span className="mt-1 block text-[11px] text-emerald-600 font-medium">
            Exceeds 85% requirement
          </span>
        </div>

        <div className="rounded-xl border border-neutral-200/80 bg-white p-4 shadow-xs">
          <span className="font-['Plus_Jakarta_Sans',sans-serif] text-[11px] font-semibold uppercase tracking-wider text-neutral-400 block">
            Days Present
          </span>
          <span className="mt-1 text-2xl font-bold text-neutral-900 font-['Plus_Jakarta_Sans',sans-serif] tabular-nums block">
            {presentDays} Days
          </span>
          <span className="mt-1 block text-[11px] text-neutral-500">
            Out of {totalWorkingDays} working days
          </span>
        </div>

        <div className="rounded-xl border border-neutral-200/80 bg-white p-4 shadow-xs">
          <span className="font-['Plus_Jakarta_Sans',sans-serif] text-[11px] font-semibold uppercase tracking-wider text-neutral-400 block">
            Today&apos;s Check-In
          </span>
          <span className="mt-1 text-2xl font-bold text-neutral-900 font-['Plus_Jakarta_Sans',sans-serif] tabular-nums block">
            {isHolidayToday ? "Holiday" : isCheckedIn && checkInTime ? checkInTime : "Pending"}
          </span>
          <span className="mt-1 block text-[11px] text-neutral-500">
            {isHolidayToday ? "No check-in required" : isCheckedIn ? "Marked Present for today" : "Single daily check-in"}
          </span>
        </div>
      </div>

      {/* Daily Attendance Log Table */}
      <div className="rounded-xl border border-neutral-200/80 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-neutral-200 p-4 bg-neutral-50/70">
          <div>
            <h3 className="text-sm font-bold text-neutral-900">
              Attendance Log Sheet{" "}
              {!allowSelfCheckIn && !isHolidayToday && (
                <span className="ml-2 text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                  Self Check-In Locked by Admin
                </span>
              )}
            </h3>
            <p className="text-[11px] text-neutral-500">
              Verified daily check-ins recorded through Creare Mind internal portal.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-200/80 bg-white text-neutral-500 font-mono text-[10px] uppercase">
              <tr>
                <th className="py-2.5 px-4">Date</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Check-In Time</th>
                <th className="py-2.5 px-4">Mode</th>
                <th className="py-2.5 px-4 text-right">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {attendance.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-neutral-400">
                    <Clock className="h-6 w-6 mx-auto mb-2 text-neutral-300" />
                    <p className="font-semibold text-neutral-700">No attendance logs recorded yet</p>
                    <p className="text-[11px] text-neutral-400 mt-0.5">
                      Click &ldquo;Check In Now&rdquo; above to mark today&apos;s attendance as Present.
                    </p>
                  </td>
                </tr>
              ) : (
                attendance.map((row, i) => {
                  const isHoliday = row.status === "holiday";
                  const isWeekend = row.status === "weekend" || isHoliday;
                  return (
                    <tr
                      key={`${row.date}-${i}`}
                      className={`transition-colors ${
                        isWeekend ? "bg-neutral-50/40 text-neutral-400" : "hover:bg-neutral-50"
                      }`}
                    >
                      <td className="py-3 px-4 font-mono font-medium">{row.date}</td>
                      <td className="py-3 px-4">
                        {row.status === "present" ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Present
                          </span>
                        ) : row.status === "absent" ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 border border-rose-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                            Absent
                          </span>
                        ) : (
                          <span className="rounded bg-neutral-100 px-2 py-0.5 text-[10px] font-medium text-neutral-500">
                            {attendanceStatusLabels[row.status]}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono text-neutral-700">
                        {isHoliday ? "-" : row.checkIn || "-"}
                      </td>
                      <td className="py-3 px-4 text-neutral-600">
                        {isHoliday ? "No Check-In Required" : row.status === "absent" ? "Missed Check-In" : row.status === "present" ? "Single Check-In" : "-"}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {row.status === "present" ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                            Verified
                          </span>
                        ) : row.status === "absent" ? (
                          <span className="text-rose-600 text-[11px] font-medium">Marked Absent</span>
                        ) : (
                          <span className="text-neutral-400 text-[11px]">&mdash;</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
