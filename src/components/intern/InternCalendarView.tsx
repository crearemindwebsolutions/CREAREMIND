import { useMemo, useState } from "react";
import type { ScheduleItem } from "@/lib/intern-data";
import { getLocalIsoDate } from "@/lib/date-time";
import { TearOffCalendar, type CalendarNotes } from "@/components/ui/tear-off-calendar";

interface InternCalendarViewProps {
  schedule: ScheduleItem[];
}

const PERSONAL_NOTES_KEY = "creare_intern_calendar_notes_v1";

function loadPersonalNotes(): CalendarNotes {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(PERSONAL_NOTES_KEY);
    return raw ? (JSON.parse(raw) as CalendarNotes) : {};
  } catch {
    return {};
  }
}

export function InternCalendarView({ schedule }: InternCalendarViewProps) {
  const todayIso = getLocalIsoDate();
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
    return map;
  }, [schedule, todayIso]);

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
    <div className="w-full py-1">
      <TearOffCalendar
        accent="#1951fc"
        notes={mergedNotes}
        onNotesChange={handleNotesChange}
      />
    </div>
  );
}
