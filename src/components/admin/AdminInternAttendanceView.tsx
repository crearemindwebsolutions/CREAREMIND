import { getLocalIsoDate } from "@/lib/date-time";
import { attendanceStatusLabels, normalizeSundayAttendance, sundayHolidayDates } from "@/lib/intern-attendance";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarCheck2,
  Download,
  RefreshCw,
  Search,
  ShieldCheck,
  Clock,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import { FernlyRiseTitle } from "@/components/admin/corbel-theme";
import { supabasePublic } from "@/lib/supabase-public";
import {
  getMissedAttendanceDates,
  getTodayIstIsoDate,
  saveCloudAttendance,
  type CloudAttendanceDay,
} from "@/lib/intern-cloud";
import type { ManagedUser } from "@/lib/admin-users";
import type { OfferLetterRecord } from "@/lib/offer-letters";

interface AdminInternAttendanceViewProps {
  users: ManagedUser[];
  offerLetters: OfferLetterRecord[];
}

function dedupeAttendance(rows: CloudAttendanceDay[]): CloudAttendanceDay[] {
  const byKey = new Map<string, CloudAttendanceDay>();
  for (const row of rows) {
    if (!row || row.isDeleted || !row.email || !row.date) continue;
    const cleanEmail = row.email.trim().toLowerCase();
    const key = `${cleanEmail}__${(row.domain || "").trim().toLowerCase()}__${row.date}`;
    const existing = byKey.get(key);
    if (!existing || (existing.status !== "present" && row.status === "present")) {
      byKey.set(key, {
        ...row,
        email: cleanEmail,
      });
    }
  }
  return Array.from(byKey.values()).sort((a, b) => {
    const dateCmp = b.date.localeCompare(a.date);
    if (dateCmp !== 0) return dateCmp;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}

export function AdminInternAttendanceView({
  users,
  offerLetters,
}: AdminInternAttendanceViewProps) {
  const todayIso = getTodayIstIsoDate();
  const [records, setRecords] = useState<CloudAttendanceDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingAbsences, setSyncingAbsences] = useState(false);
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState<string>(todayIso);
  const [domainFilter, setDomainFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | CloudAttendanceDay["status"]>("ALL");

  const nameLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of offerLetters) {
      const em = (o.candidateEmail || "").trim().toLowerCase();
      if (em && o.candidateName && !map.has(em)) {
        map.set(em, o.candidateName);
      }
    }
    for (const u of users) {
      const em = (u.email || "").trim().toLowerCase();
      if (em && u.name && !map.has(em)) {
        map.set(em, u.name);
      }
    }
    return map;
  }, [users, offerLetters]);

  const activeInternOffers = useMemo(() => {
    const seen = new Set<string>();
    const out: { email: string; domain: string; startDate?: string; endDate?: string }[] = [];
    for (const o of offerLetters) {
      if (!o || o.isDeleted || o.status === "revoked") continue;
      const email = (o.candidateEmail || "").trim().toLowerCase();
      const domain = (o.domain || "").trim();
      if (!email) continue;
      const key = `${email}__${domain.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ email, domain, startDate: o.startDate, endDate: o.endDate });
    }
    return out;
  }, [offerLetters]);

  const fetchAttendance = useCallback(async (showToast = false) => {
    try {
      const { data, error } = await supabasePublic
        .from("media")
        .select("url, created_at")
        .eq("resource_type", "intern_attendance")
        .order("created_at", { ascending: false });

      if (!error && Array.isArray(data)) {
        const parsed: CloudAttendanceDay[] = [];
        for (const row of data) {
          if (!row?.url) continue;
          try {
            const obj = JSON.parse(row.url) as CloudAttendanceDay;
            if (obj?.email && obj?.date) parsed.push(obj);
          } catch {}
        }
        setRecords(dedupeAttendance(parsed));
        if (showToast) toast.success(`Synced ${parsed.length} attendance record(s)`);
      }
    } catch {
      if (showToast) toast.error("Failed to sync intern attendance");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchAttendance(false);
    const channel = supabasePublic
      .channel("admin_intern_attendance_live")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "media",
          filter: "resource_type=eq.intern_attendance",
        },
        (payload) => {
          const rec = payload.new as { url?: string } | undefined;
          if (!rec?.url) {
            fetchAttendance(false);
            return;
          }
          try {
            const parsed = JSON.parse(rec.url) as CloudAttendanceDay;
            if (parsed?.email && parsed?.date) {
              setRecords((prev) => dedupeAttendance([parsed, ...prev]));
            }
          } catch {
            fetchAttendance(false);
          }
        }
      )
      .subscribe();

    return () => {
      supabasePublic.removeChannel(channel);
    };
  }, [fetchAttendance]);

  // Compute virtual + DB-recorded absent rows for missed past days (< todayIso)
  const { combinedRecords, missingDbAbsences } = useMemo(() => {
    const byKey = new Set(
      records.map((r) => `${r.email}__${(r.domain || "").trim().toLowerCase()}__${r.date}`)
    );
    const virtualAbsences: CloudAttendanceDay[] = [];
    const virtualHolidays: CloudAttendanceDay[] = [];

    for (const intern of activeInternOffers) {
      const internDates = new Set(
        records
          .filter(
            (r) =>
              r.email === intern.email &&
              (r.status === "present" ||
                (r.domain || "").trim().toLowerCase() === intern.domain.toLowerCase())
          )
          .map((r) => r.date)
      );
      for (const date of sundayHolidayDates(todayIso, intern.startDate, intern.endDate)) {
        const key = intern.email + "__" + intern.domain.toLowerCase() + "__" + date;
        if (byKey.has(key)) continue;
        // A legacy record without a domain already accounts for this date.
        if (byKey.has(intern.email + "____" + date) && intern.domain) continue;
        byKey.add(key);
        virtualHolidays.push({ email: intern.email, domain: intern.domain, date, status: "holiday", totalHours: "Holiday" });
      }
      const missed = getMissedAttendanceDates(internDates, todayIso);
      for (const date of missed) {
        const key = `${intern.email}__${intern.domain.toLowerCase()}__${date}`;
        if (!byKey.has(key)) {
          byKey.add(key);
          virtualAbsences.push({
            email: intern.email,
            domain: intern.domain,
            date,
            status: "absent",
            checkIn: "—",
            checkOut: "Missed",
            totalHours: "Absent",
          });
        }
      }
    }

    return {
      combinedRecords: dedupeAttendance([...records, ...virtualAbsences, ...virtualHolidays]).map(normalizeSundayAttendance),
      missingDbAbsences: virtualAbsences,
    };
  }, [records, activeInternOffers, todayIso]);

  const handleSyncMissedAbsences = async () => {
    if (missingDbAbsences.length === 0) {
      toast.info("All missed past days are already recorded as Absent in the database.");
      return;
    }
    setSyncingAbsences(true);
    let savedCount = 0;
    try {
      for (const abs of missingDbAbsences) {
        const ok = await saveCloudAttendance(abs);
        if (ok) savedCount++;
      }
      toast.success(`Recorded ${savedCount} missed check-in(s) as Absent in database.`);
      await fetchAttendance(false);
    } catch {
      toast.error("Failed to sync some missed absences");
    } finally {
      setSyncingAbsences(false);
    }
  };

  const presentTodayCount = useMemo(
    () => combinedRecords.filter((r) => r.date === todayIso && r.status === "present").length,
    [combinedRecords, todayIso]
  );

  const absentCount = useMemo(
    () => combinedRecords.filter((r) => r.status === "absent").length,
    [combinedRecords]
  );

  const domains = useMemo(
    () => Array.from(new Set(combinedRecords.map((r) => r.domain).filter(Boolean) as string[])).sort(),
    [combinedRecords]
  );

  const dates = useMemo(
    () =>
      Array.from(new Set([todayIso, ...combinedRecords.map((r) => r.date).filter(Boolean)])).sort(
        (a, b) => b.localeCompare(a)
      ),
    [combinedRecords, todayIso]
  );

  const uniqueInternCount = useMemo(
    () => new Set(combinedRecords.map((r) => r.email)).size,
    [combinedRecords]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return combinedRecords.filter((r) => {
      if (dateFilter !== "ALL" && r.date !== dateFilter) return false;
      if (domainFilter !== "ALL" && (r.domain || "") !== domainFilter) return false;
      if (statusFilter !== "ALL" && r.status !== statusFilter) return false;
      if (!q) return true;
      const internName = nameLookup.get(r.email) || "";
      return (
        r.email.toLowerCase().includes(q) ||
        internName.toLowerCase().includes(q) ||
        (r.domain || "").toLowerCase().includes(q)
      );
    });
  }, [combinedRecords, dateFilter, domainFilter, statusFilter, search, nameLookup]);

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const headers = ["Name", "Email", "Domain", "Date", "Check-In Time", "Status"];
    const rows = filtered.map((r) =>
      [
        nameLookup.get(r.email) || r.email.split("@")[0],
        r.email,
        r.domain || "General",
        r.date,
        r.status === "holiday" ? "-" : r.checkIn || "-",
        attendanceStatusLabels[r.status] ?? r.status,
      ]
        .map((v) => `"${String(v || "").replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows].join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csv);
    link.download = `creare-mind-intern-attendance-${getLocalIsoDate()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Exported Intern Attendance to CSV");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 mb-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            LIVE DAILY CHECK-INS
          </div>
          <div className="mt-1">
            <FernlyRiseTitle text="Intern Attendance" />
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            Sundays are holidays. Missed check-ins on past working days are marked Absent.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {missingDbAbsences.length > 0 && (
            <button
              type="button"
              disabled={syncingAbsences}
              onClick={handleSyncMissedAbsences}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <AlertCircle className="h-3.5 w-3.5" />
              {syncingAbsences ? "Syncing..." : `Mark ${missingDbAbsences.length} Missed Absent`}
            </button>
          )}
          <button
            type="button"
            disabled={refreshing}
            onClick={() => {
              setRefreshing(true);
              fetchAttendance(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-700">
            Present Today
          </p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{presentTodayCount}</p>
        </div>
        <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-rose-700">
            Absent Logs
          </p>
          <p className="text-2xl font-bold text-rose-700 mt-1">{absentCount}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
            Active Domains
          </p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">{domains.length}</p>
        </div>
        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">
            Tracked Interns
          </p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">{uniqueInternCount}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by intern name, email, or domain..."
            className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8.5 pr-3 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
          />
        </div>
        <select
          aria-label="Filter attendance by date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700"
        >
          <option value={todayIso}>Today ({todayIso})</option>
          <option value="ALL">All Dates ({combinedRecords.length})</option>
          {dates
            .filter((d) => d !== todayIso)
            .map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
        </select>
        <select
          aria-label="Filter attendance by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as "ALL" | CloudAttendanceDay["status"])}
          className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700"
        >
          <option value="ALL">All Statuses</option>
          <option value="present">Present</option>
          <option value="absent">Absent</option>
          <option value="holiday">Holiday</option>
        </select>
        <select
          aria-label="Filter attendance by domain"
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value)}
          className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700"
        >
          <option value="ALL">All Domains ({domains.length})</option>
          {domains.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </div>

      {/* Attendance Table */}
      <div className="rounded-2xl border border-neutral-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-neutral-500">
            Loading live intern attendance...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <CalendarCheck2 className="h-9 w-9 text-neutral-300 mx-auto mb-2.5" />
            <p className="text-sm font-semibold text-neutral-800">No attendance records match</p>
            <p className="text-xs text-neutral-500 mt-1">
              When an intern clicks Check In Now, their Present record appears here live. Sundays are holidays; missed working days are Absent.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-200 bg-neutral-50/70 text-neutral-500 font-mono text-[10px] uppercase">
                <tr>
                  <th className="py-3 px-4">Intern</th>
                  <th className="py-3 px-4">Domain</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Check-In Time</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {filtered.map((row, idx) => {
                  const name = nameLookup.get(row.email) || row.email.split("@")[0];
                  const isPresent = row.status === "present";
                  const isHoliday = row.status === "holiday";
                  const isAbsent = row.status === "absent";
                  return (
                    <tr key={`${row.email}-${row.domain || ""}-${row.date}-${idx}`} className="hover:bg-neutral-50">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-neutral-900">{name}</p>
                        <p className="text-[11px] text-neutral-500 font-mono">{row.email}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center rounded-md bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-700">
                          {row.domain || "General"}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-neutral-700">{row.date}</td>
                      <td className="py-3 px-4 font-mono text-neutral-700">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-neutral-400" />
                          {isHoliday ? "-" : row.checkIn || "-"}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        {isAbsent ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[10.5px] font-semibold text-rose-700 border border-rose-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                            Absent
                          </span>
                        ) : isPresent ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-700 border border-emerald-200">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Present
                          </span>
                        ) : (
                          <span className="rounded bg-neutral-100 px-2.5 py-0.5 text-[10.5px] font-semibold text-neutral-600">
                            {attendanceStatusLabels[row.status] ?? row.status}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {isAbsent ? (
                          <span className="text-[11px] font-medium text-rose-600">
                            Missed Check-In
                          </span>
                        ) : isPresent ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                            Verified
                          </span>
                        ) : (
                          <span className="text-[11px] text-neutral-500">{isHoliday ? "No Check-In Required" : "-"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
