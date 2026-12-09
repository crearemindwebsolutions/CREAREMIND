import { useMemo, useState } from "react";
import {
  Clock,
  Video,
  AlertCircle,
  MapPin,
} from "lucide-react";
import type { ScheduleItem } from "@/lib/intern-data";
import { getLocalIsoDate } from "@/lib/date-time";
import { TearOffCalendar, type CalendarNotes } from "@/components/ui/tear-off-calendar";
import { FernlyRiseTitle } from "./fernly-theme";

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
  const [selectedMeeting, setSelectedMeeting] = useState<ScheduleItem | null>(null);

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

  const mergedNotes = useMemo<CalendarNotes>(
    () => ({
      ...scheduleNotes,
      ...personalNotes,
    }),
    [scheduleNotes, personalNotes]
  );

  const handleNotesChange = (next: CalendarNotes) => {
    const updatedPersonal: CalendarNotes = {};
    for (const [k, v] of Object.entries(next)) {
      if (
        !scheduleNotes[k] ||
        scheduleNotes[k].text !== v.text ||
        scheduleNotes[k].color !== v.color
      ) {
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

  const sortedSchedule = useMemo(
    () =>
      [...schedule].sort((a, b) =>
        String(a.date || todayIso).localeCompare(String(b.date || todayIso))
      ),
    [schedule, todayIso]
  );

  return (
    <div className="space-y-6 w-full">
      <div className="mb-1">
        <FernlyRiseTitle text="Calendar" />
        <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
          Pull the sheet to tear off months, click any date to pin sticky notes, and track deadlines &amp; standups.
        </p>
      </div>

      {/* Tear-Off Calendar Pad */}
      <TearOffCalendar
        accent="#1951fc"
        notes={mergedNotes}
        onNotesChange={handleNotesChange}
      />

      {/* Scheduled Events & Deadlines List */}
      <div className="rounded-2xl border border-neutral-200/80 bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-neutral-900">
              Scheduled Events &amp; Deadlines
            </h3>
            <p className="text-xs text-neutral-500">
              Official meetings, reviews, and submission deadlines assigned by your mentor.
            </p>
          </div>
          <span className="text-xs text-neutral-500 font-medium">
            {sortedSchedule.length} {sortedSchedule.length === 1 ? "Event" : "Events"}
          </span>
        </div>

        <div className="space-y-2.5">
          {sortedSchedule.length === 0 ? (
            <div className="py-8 text-center rounded-xl border border-dashed border-neutral-200">
              <p className="text-xs font-medium text-neutral-500">
                No scheduled events or deadlines yet.
              </p>
            </div>
          ) : (
            sortedSchedule.map((item) => {
              const isDeadline = String(item.type || "").toLowerCase() === "deadline";
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedMeeting(item)}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl border border-neutral-200 hover:border-neutral-300 hover:bg-neutral-50 transition-all cursor-pointer group"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`grid h-8 w-8 place-items-center rounded-lg shrink-0 ${
                        isDeadline
                          ? "bg-amber-50 text-amber-700 border border-amber-200"
                          : "bg-neutral-100 text-neutral-800"
                      }`}
                    >
                      {isDeadline ? <AlertCircle className="h-4 w-4" /> : <Video className="h-4 w-4" />}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-xs sm:text-sm font-bold text-neutral-900 group-hover:text-neutral-700 transition-colors">
                          {item.title}
                        </h4>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            isDeadline
                              ? "bg-amber-50 border-amber-200 text-amber-800"
                              : "bg-blue-50 border-blue-200 text-blue-800"
                          }`}
                        >
                          {item.type}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-neutral-500">
                        <span className="font-mono font-semibold text-neutral-700">
                          {item.date || todayIso}
                        </span>
                        <span>&bull;</span>
                        <span className="flex items-center gap-1 font-mono">
                          <Clock className="h-3 w-3" />
                          {isDeadline ? `Due by ${item.time}` : `${item.time} (${item.duration})`}
                        </span>
                        {!isDeadline && (
                          <>
                            <span>&bull;</span>
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {item.location}
                            </span>
                          </>
                        )}
                        <span>&bull;</span>
                        <span>
                          {isDeadline ? `Assigned by: ${item.mentor}` : `Host: ${item.mentor}`}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center">
                    {isDeadline ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMeeting(item);
                        }}
                        className="rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 px-3.5 py-1.5 text-xs font-semibold text-amber-900 transition-colors cursor-pointer"
                      >
                        View Deadline
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          alert(`Joining meeting room: ${item.title} (${item.location})`);
                        }}
                        className="rounded-lg bg-neutral-900 hover:bg-neutral-800 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors cursor-pointer"
                      >
                        Join Call
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Event / Deadline Details Modal */}
      {selectedMeeting &&
        (() => {
          const isDeadline = String(selectedMeeting.type || "").toLowerCase() === "deadline";
          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-neutral-900/50 backdrop-blur-xs">
              <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-6 shadow-2xl space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span
                      className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        isDeadline
                          ? "bg-amber-50 border-amber-200 text-amber-800"
                          : "bg-neutral-100 border-neutral-200 text-neutral-800"
                      }`}
                    >
                      {selectedMeeting.type}
                    </span>
                    <h4 className="mt-2 text-base font-bold text-neutral-900">
                      {selectedMeeting.title}
                    </h4>
                  </div>
                  <button
                    onClick={() => setSelectedMeeting(null)}
                    className="text-neutral-400 hover:text-neutral-600 cursor-pointer text-lg leading-none"
                  >
                    &times;
                  </button>
                </div>

                <div className="space-y-2 text-xs text-neutral-600 bg-neutral-50 p-3.5 rounded-xl border border-neutral-200">
                  <div className="flex items-center justify-between">
                    <span>Date:</span>
                    <strong className="text-neutral-900 font-mono">
                      {selectedMeeting.date || todayIso}
                    </strong>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>{isDeadline ? "Due Time:" : "Time:"}</span>
                    <strong className="text-neutral-900 font-mono">{selectedMeeting.time}</strong>
                  </div>
                  {!isDeadline && (
                    <div className="flex items-center justify-between">
                      <span>Location:</span>
                      <strong className="text-neutral-900">{selectedMeeting.location}</strong>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span>{isDeadline ? "Assigned by:" : "Conducted by:"}</span>
                    <strong className="text-neutral-900">{selectedMeeting.mentor}</strong>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    onClick={() => setSelectedMeeting(null)}
                    className="rounded-lg border border-neutral-200 px-3.5 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    Close
                  </button>
                  {!isDeadline && (
                    <button
                      onClick={() => {
                        alert(`Connecting to ${selectedMeeting.title}`);
                        setSelectedMeeting(null);
                      }}
                      className="rounded-lg bg-neutral-900 hover:bg-neutral-800 px-4 py-1.5 text-xs font-semibold text-white shadow-xs cursor-pointer"
                    >
                      Launch Meeting
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
