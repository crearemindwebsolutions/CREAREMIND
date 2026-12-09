import { useMemo, useState } from "react";
import type { ScheduleItem } from "@/lib/intern-data";
import { getLocalIsoDate } from "@/lib/date-time";
import { TearOffCalendar, type CalendarNotes } from "@/components/ui/tear-off-calendar";

interface InternCalendarViewProps {
  schedule: ScheduleItem[];
}

const PERSONAL_NOTES_KEY = "creare_intern_calendar_notes_v1";
const DISMISSED_SCHEDULE_KEY = "creare_intern_calendar_dismissed_v1";

function loadPersonalNotes(): CalendarNotes {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PERSONAL_NOTES_KEY);
    return raw ? (JSON.parse(raw) as CalendarNotes) : {};
  } catch {
    return {};
  }
}

function loadDismissedKeys(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DISMISSED_SCHEDULE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : [];
  } catch {
    return [];
  }
}

export function InternCalendarView({ schedule }: InternCalendarViewProps) {
  const todayIso = getLocalIsoDate();
  const [personalNotes, setPersonalNotes] = useState<CalendarNotes>(() => loadPersonalNotes());
  const [dismissedKeys, setDismissedKeys] = useState<string[]>(() => loadDismissedKeys());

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
        };
      }
    }
    return map;
  }, [schedule, todayIso]);

  const mergedNotes = useMemo<CalendarNotes>(() => {
    const dismissedSet = new Set(dismissedKeys);
    const merged: CalendarNotes = {};
    for (const [k, v] of Object.entries(scheduleNotes)) {
      if (!dismissedSet.has(k)) {
        merged[k] = v;
      }
    }
    for (const [k, v] of Object.entries(personalNotes)) {
      merged[k] = v;
    }
    return merged;
  }, [scheduleNotes, personalNotes, dismissedKeys]);

  const handleNotesChange = (next: CalendarNotes) => {
    const updatedPersonal: CalendarNotes = {};
    const nextDismissed = new Set(dismissedKeys);

    for (const k of Object.keys(scheduleNotes)) {
      if (!next[k]) {
        nextDismissed.add(k);
      } else {
        nextDismissed.delete(k);
      }
    }

    for (const [k, v] of Object.entries(next)) {
      if (
        !scheduleNotes[k] ||
        scheduleNotes[k].text !== v.text ||
        scheduleNotes[k].color !== v.color
      ) {
        updatedPersonal[k] = v;
        nextDismissed.delete(k);
      }
    }

    const updatedDismissed = Array.from(nextDismissed);
    setPersonalNotes(updatedPersonal);
    setDismissedKeys(updatedDismissed);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(PERSONAL_NOTES_KEY, JSON.stringify(updatedPersonal));
        window.localStorage.setItem(DISMISSED_SCHEDULE_KEY, JSON.stringify(updatedDismissed));
      } catch {
        // ignore storage errors
      }
    }
  };

  return (
    <div className="w-full py-1">
      <TearOffCalendar
        accent="#1951fc"
        notes={mergedNotes}
        onNotesChange={handleNotesChange}
      />
    </div>
  );
}
