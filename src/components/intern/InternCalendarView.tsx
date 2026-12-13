import { useMemo, useState } from "react";
import type { InternTask, ScheduleItem } from "@/lib/intern-data";
import { getTodayIstIsoDate } from "@/lib/intern-cloud";
import { TearOffCalendar, type CalendarNotes } from "@/components/ui/tear-off-calendar";

interface InternCalendarViewProps {
  schedule: ScheduleItem[];
  tasks?: InternTask[];
}

const PERSONAL_NOTES_KEY = "creare_intern_calendar_notes_v1";
const NOTE_CLEANUP_KEY = PERSONAL_NOTES_KEY + "_dec10_cleanup";

function loadPersonalNotes(): CalendarNotes {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PERSONAL_NOTES_KEY);
    const notes: CalendarNotes = raw ? JSON.parse(raw) : {};
    // Legacy personal notes used the same key across accounts in one browser.
    // Remove just the reported note once, without touching any other dates or notes.
    if (!window.localStorage.getItem(NOTE_CLEANUP_KEY)) {
      const entry = notes["2026-12-10"];
      if (!entry?.locked && entry?.text?.trim().toLowerCase() === "ok") {
        delete notes["2026-12-10"];
        window.localStorage.setItem(PERSONAL_NOTES_KEY, JSON.stringify(notes));
      }
      window.localStorage.setItem(NOTE_CLEANUP_KEY, "1");
    }
    return notes;
  } catch {
    return {};
  }
}

function parseIsoToLocalDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function InternCalendarView({ schedule, tasks = [] }: InternCalendarViewProps) {
  const todayIso = getTodayIstIsoDate();
  const istTodayDate = useMemo(() => parseIsoToLocalDate(todayIso), [todayIso]);
  const [personalNotes, setPersonalNotes] = useState<CalendarNotes>(() => loadPersonalNotes());

  const scheduleNotes = useMemo(() => {
    const map: CalendarNotes = {};
    for (const item of schedule) {
      const dateKey = item.date || todayIso;
      const isDeadline = String(item.type || "").toLowerCase() === "deadline";
      const label = isDeadline
        ? `Deadline: ${item.title} (${item.time})`
        : `${item.title} @ ${item.time}`;
      if (!map[dateKey]) {
        map[dateKey] = {
          text: label.slice(0, 84),
          color: isDeadline ? "pink" : "sky",
          locked: true,
        };
      }
    }
    for (const task of tasks) {
      const due = (task.dueDate || "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) continue;
      const prefix = task.taskCode ? `[${task.taskCode}] ` : "";
      const label = `Due: ${prefix}${task.title}`;
      if (!map[due]) {
        map[due] = {
          text: label.slice(0, 84),
          color: "pink",
          locked: true,
        };
      }
    }
    return map;
  }, [schedule, tasks, todayIso]);

  const mergedNotes = useMemo<CalendarNotes>(() => {
    return {
      ...personalNotes,
      ...scheduleNotes,
    };
  }, [scheduleNotes, personalNotes]);

  const handleNotesChange = (next: CalendarNotes) => {
    const updatedPersonal: CalendarNotes = {};
    for (const [k, v] of Object.entries(next)) {
      if (!v.locked && !scheduleNotes[k]) {
        updatedPersonal[k] = v;
      }
    }
    setPersonalNotes(updatedPersonal);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(PERSONAL_NOTES_KEY, JSON.stringify(updatedPersonal));
      } catch {
        // ignore storage errors
      }
    }
  };

  return (
    <div className="w-full py-1 space-y-2.5">
      <div className="flex justify-end">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-2.5 py-1 text-[10.5px] font-medium text-neutral-500">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Workspace Calendar · IST (UTC+05:30)
        </span>
      </div>
      <TearOffCalendar
        accent="#1951fc"
        today={istTodayDate}
        defaultMonth={istTodayDate}
        notes={mergedNotes}
        onNotesChange={handleNotesChange}
      />
    </div>
  );
}
