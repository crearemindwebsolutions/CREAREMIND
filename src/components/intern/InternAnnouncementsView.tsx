import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Megaphone,
  Lock,
  CheckCheck,
  ShieldCheck,
} from "lucide-react";
import type { AnnouncementItem } from "@/lib/intern-data";
import { renderTextWithLinks } from "@/lib/linkify";
import { recordCloudAnnouncementViews } from "@/lib/intern-cloud";

interface InternAnnouncementsViewProps {
  announcements: AnnouncementItem[];
  onMarkRead: (id: string) => void;
  viewerEmail?: string;
  viewerName?: string;
  skipViewTracking?: boolean;
}

export function InternAnnouncementsView({
  announcements,
  onMarkRead,
  viewerEmail,
  viewerName,
  skipViewTracking = false,
}: InternAnnouncementsViewProps) {
  const [filter, setFilter] = useState<"All" | "Unread">("All");
  const threadRef = useRef<HTMLDivElement | null>(null);

  // Record a unique view as soon as an intern opens the Announcements page
  useEffect(() => {
    if (skipViewTracking || !viewerEmail || announcements.length === 0) return;
    const ids = announcements.map((a) => a.id).filter(Boolean);
    if (ids.length === 0) return;
    recordCloudAnnouncementViews(viewerEmail, viewerName, ids).catch(() => {});
  }, [announcements, viewerEmail, viewerName, skipViewTracking]);

  // Display messages chronologically like a chat stream (oldest -> newest at bottom)
  const chatMessages = useMemo(() => {
    const filtered = announcements.filter((a) => (filter === "Unread" ? a.unread : true));
    return [...filtered].reverse();
  }, [announcements, filter]);

  // Always open & scroll to the latest message at the bottom
  useLayoutEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [chatMessages.length, filter]);

  const unreadCount = announcements.filter((a) => a.unread).length;

  return (
    <div className="flex flex-col rounded-[22px] border border-neutral-200/80 bg-white shadow-xs overflow-hidden min-h-[640px] h-[calc(100vh-135px)]">
      {/* Chat Channel Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200/80 bg-white px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[#1951fc]/10 text-[#1951fc]">
            <Megaphone className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-neutral-900">
                Announcements
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 border border-neutral-200 px-2 py-0.5 text-[10px] font-semibold text-neutral-600">
                <ShieldCheck className="h-3 w-3 text-[#1951fc]" />
                Admin Only
              </span>
            </div>
            <p className="text-xs text-neutral-500">
              Official broadcasts from Creare Mind admins for all interns.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter("All")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              filter === "All"
                ? "bg-neutral-900 text-white shadow-xs"
                : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
            }`}
          >
            All ({announcements.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("Unread")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
              filter === "Unread"
                ? "bg-neutral-900 text-white shadow-xs"
                : "bg-neutral-100 text-neutral-600 hover:bg-neutral-200"
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>
      </div>

      {/* Chat Messages Thread */}
      <div
        ref={threadRef}
        className="flex-1 overflow-y-auto bg-[#f7f8fc] px-4 py-5 sm:px-6 space-y-4"
      >
        {chatMessages.length === 0 ? (
          <div className="flex h-full min-h-[300px] flex-col items-center justify-center text-center text-neutral-400">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white border border-neutral-200/80 mb-3 shadow-2xs">
              <Megaphone className="h-5 w-5 text-neutral-400" />
            </div>
            <p className="text-sm font-semibold text-neutral-700">
              {filter === "Unread" ? "All announcements caught up" : "No announcements yet"}
            </p>
            <p className="mt-1 max-w-xs text-xs text-neutral-500">
              Messages posted by Creare Mind admins will appear here automatically.
            </p>
          </div>
        ) : (
          chatMessages.map((item) => (
            <div key={item.id} className="flex items-start gap-3 max-w-2xl">
              {/* Admin Avatar */}
              <div className="mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-full bg-neutral-900 text-white text-xs font-bold font-mono shadow-2xs">
                {(item.author?.[0] || "A").toUpperCase()}
              </div>

              {/* Chat Bubble */}
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="text-xs font-bold text-neutral-900">
                    {item.author || "Creare Mind Admin"}
                  </span>
                  <span className="rounded bg-[#1951fc]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[#1951fc]">
                    {item.authorRole || "Admin"}
                  </span>
                  {item.category && (
                    <span className="rounded bg-neutral-200/70 px-1.5 py-0.5 text-[10px] font-mono font-medium text-neutral-600">
                      {item.category}
                    </span>
                  )}
                  {item.priority === "Urgent" && (
                    <span className="rounded bg-amber-100 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                      Important
                    </span>
                  )}
                  <span className="text-[11px] text-neutral-400 font-mono">
                    {item.timestamp}
                  </span>
                </div>

                <div
                  className={`rounded-2xl rounded-tl-sm border px-4 py-3 shadow-2xs transition-colors ${
                    item.unread
                      ? "bg-white border-[#1951fc]/35 ring-1 ring-[#1951fc]/10"
                      : "bg-white border-neutral-200/80"
                  }`}
                >
                  {item.title && item.title.trim() !== (item.content || "").trim() && (
                    <p className="text-xs sm:text-sm font-bold text-neutral-900 mb-1">
                      {item.title}
                    </p>
                  )}
                  <p className="text-xs sm:text-sm text-neutral-700 leading-relaxed whitespace-pre-wrap break-words">
                    {renderTextWithLinks(item.content)}
                  </p>

                  {item.unread && (
                    <div className="mt-2.5 flex items-center justify-between border-t border-neutral-100 pt-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1951fc]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#1951fc]" />
                        New message
                      </span>
                      <button
                        type="button"
                        onClick={() => onMarkRead(item.id)}
                        className="inline-flex items-center gap-1 rounded-md bg-neutral-100 hover:bg-neutral-200 px-2.5 py-1 text-[11px] font-semibold text-neutral-700 transition-colors cursor-pointer"
                      >
                        <CheckCheck className="h-3 w-3" />
                        Mark Read
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Read-Only Footer Bar */}
      <div className="flex items-center justify-center gap-2 border-t border-neutral-200/80 bg-neutral-50 px-4 py-3 text-xs text-neutral-500">
        <Lock className="h-3.5 w-3.5 text-neutral-400" />
        <span>Only admins can send messages in Announcements.</span>
      </div>
    </div>
  );
}
