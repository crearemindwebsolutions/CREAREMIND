import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { InternCalendarView } from "@/components/intern/InternCalendarView";
import type { CalendarNotes } from "@/components/ui/tear-off-calendar";
vi.mock("@/components/ui/tear-off-calendar", () => ({
  TearOffCalendar: ({ notes }: { notes: CalendarNotes }) => <div>{Object.entries(notes).map(([date, note]) => <p key={date}>{date}: {note.text}</p>)}</div>,
}));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it("cleans only the reported legacy browser note, not other notes or scheduled items", () => {
  const values = new Map();
  vi.stubGlobal("localStorage", { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) });
  const key = "creare_intern_calendar_notes_v1";
  localStorage.setItem(key, JSON.stringify({ "2026-12-10": { text: " OK " }, "2026-12-11": { text: "ok" } }));
  render(<InternCalendarView schedule={[{ id: "1", date: "2026-12-10", title: "Team review", time: "10 AM", type: "Meeting", location: "Online", mentor: "", duration: "1h" }]} />);
  expect(screen.getByText("2026-12-10: Team review @ 10 AM")).toBeTruthy();
  expect(screen.getByText("2026-12-11: ok")).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ "2026-12-11": { text: "ok" } });
});
