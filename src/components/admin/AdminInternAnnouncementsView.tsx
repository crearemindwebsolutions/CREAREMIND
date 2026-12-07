import React, { useEffect, useMemo, useState } from "react";
import { Megaphone, Send, Trash2, ShieldCheck, Eye } from "lucide-react";
import { toast } from "sonner";
import {
  fetchInternWorkspaceSnapshot,
  saveCloudAnnouncement,
  deleteCloudAnnouncement,
  getStoredGlobalAnnouncements,
  INTERN_ANNOUNCEMENTS_EVENT,
  type CloudAnnouncementItem,
  type AnnouncementViewerInfo,
} from "@/lib/intern-cloud";
import { renderTextWithLinks } from "@/lib/linkify";

interface AdminInternAnnouncementsViewProps {
  adminName?: string;
}

export function AdminInternAnnouncementsView({
  adminName = "Gowthaman PR",
}: AdminInternAnnouncementsViewProps) {
  const [announcements, setAnnouncements] = useState<CloudAnnouncementItem[]>(() =>
    getStoredGlobalAnnouncements()
  );
  const [announcementViews, setAnnouncementViews] = useState<Record<string, AnnouncementViewerInfo[]>>({});
  const [expandedViewsId, setExpandedViewsId] = useState<string | null>(null);
  const [messageText, setMessageText] = useState("");
  const [titleText, setTitleText] = useState("");
  const [category, setCategory] = useState<CloudAnnouncementItem["category"]>("General");
  const [priority, setPriority] = useState<CloudAnnouncementItem["priority"]>("Normal");
  const [sending, setSending] = useState(false);

  const loadAnnouncements = async () => {
    try {
      const snap = await fetchInternWorkspaceSnapshot();
      setAnnouncements(snap.announcements);
      setAnnouncementViews(snap.announcementViews || {});
    } catch {
      setAnnouncements(getStoredGlobalAnnouncements());
    }
  };

  useEffect(() => {
    loadAnnouncements();
    const onLocalUpdate = () => setAnnouncements(getStoredGlobalAnnouncements());
    window.addEventListener(INTERN_ANNOUNCEMENTS_EVENT, onLocalUpdate);
    return () => window.removeEventListener(INTERN_ANNOUNCEMENTS_EVENT, onLocalUpdate);
  }, []);

  const chatMessages = useMemo(() => [...announcements].reverse(), [announcements]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedContent = messageText.trim();
    if (!trimmedContent || sending) return;

    setSending(true);
    try {
      const now = new Date();
      const timestamp = now.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });

      const item: CloudAnnouncementItem = {
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: titleText.trim() || "Announcement",
        content: trimmedContent,
        category,
        priority,
        author: adminName,
        authorRole: "Admin",
        timestamp,
        unread: true,
        updatedAt: Date.now(),
      };

      await saveCloudAnnouncement(item);
      setAnnouncements((prev) => [item, ...prev.filter((a) => a.id !== item.id)]);
      setMessageText("");
      setTitleText("");
      toast.success("Announcement sent to all interns!");
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteCloudAnnouncement(id);
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    toast.success("Announcement removed");
  };

  return (
    <div className="flex flex-col rounded-2xl border border-neutral-200 bg-white shadow-xs overflow-hidden min-h-[640px] h-[calc(100vh-140px)]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200 bg-white px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-neutral-900 text-white">
            <Megaphone className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-neutral-900">
                Intern Announcements
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                <ShieldCheck className="h-3 w-3" />
                Visible to All &amp; New Interns
              </span>
            </div>
            <p className="text-xs text-neutral-500">
              Messages posted here appear immediately in every intern&apos;s Announcements chat (read-only for interns).
            </p>
          </div>
        </div>

        <span className="text-xs font-semibold text-neutral-500 bg-neutral-100 rounded-lg px-3 py-1.5">
          {announcements.length} {announcements.length === 1 ? "Message" : "Messages"}
        </span>
      </div>

      {/* Messages Stream */}
      <div className="flex-1 overflow-y-auto bg-neutral-50/70 px-4 py-5 sm:px-6 space-y-4">
        {chatMessages.length === 0 ? (
          <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center text-neutral-400">
            <Megaphone className="h-8 w-8 mb-2 text-neutral-300" />
            <p className="text-sm font-semibold text-neutral-700">No announcements sent yet</p>
            <p className="mt-1 max-w-sm text-xs text-neutral-500">
              Send your first announcement below. All current and future interns will see it in their Announcements tab.
            </p>
          </div>
        ) : (
          chatMessages.map((item) => (
            <div key={item.id} className="flex items-start justify-end gap-3">
              <div className="max-w-2xl flex-1 min-w-0 flex flex-col items-end">
                <div className="flex flex-wrap items-center justify-end gap-2 mb-1">
                  <span className="text-[11px] text-neutral-400 font-mono">{item.timestamp}</span>
                  {item.priority === "Urgent" && (
                    <span className="rounded bg-amber-100 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                      Important
                    </span>
                  )}
                  <span className="rounded bg-neutral-200/80 px-1.5 py-0.5 text-[10px] font-mono font-medium text-neutral-700">
                    {item.category}
                  </span>
                  <span className="text-xs font-bold text-neutral-900">{item.author}</span>
                </div>

                <div className="group relative rounded-2xl rounded-tr-sm bg-neutral-900 text-white px-4 py-3 shadow-xs max-w-full">
                  {item.title && item.title.trim() !== item.content.trim() && item.title !== "Announcement" && (
                    <p className="text-xs sm:text-sm font-bold text-white mb-1">{item.title}</p>
                  )}
                  <p className="text-xs sm:text-sm text-neutral-100 leading-relaxed whitespace-pre-wrap break-words">
                    {renderTextWithLinks(
                      item.content,
                      "text-sky-300 underline underline-offset-2 hover:text-sky-200 break-all"
                    )}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-3 border-t border-white/10 pt-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedViewsId((prev) => (prev === item.id ? null : item.id))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200 transition-colors cursor-pointer"
                    >
                      <Eye className="h-3 w-3" />
                      {(announcementViews[item.id]?.length ?? 0)}{" "}
                      {(announcementViews[item.id]?.length ?? 0) === 1 ? "view" : "views"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Delete announcement ${item.title}`}
                      className="inline-flex items-center gap-1 text-[10px] text-neutral-400 hover:text-red-300 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </button>
                  </div>

                  {expandedViewsId === item.id && (
                    <div className="mt-2 rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-[11px] text-neutral-300">
                      {announcementViews[item.id]?.length ? (
                        <div className="space-y-1">
                          <p className="font-semibold text-white/90">Viewed by:</p>
                          <div className="flex flex-wrap gap-1.5">
                            {announcementViews[item.id].map((v) => (
                              <span
                                key={v.email}
                                className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-neutral-200"
                              >
                                {v.name ? `${v.name} (${v.email})` : v.email}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <p className="text-neutral-400">No intern views yet.</p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-full bg-[#1951fc] text-white text-xs font-bold font-mono shadow-2xs">
                {(item.author?.[0] || "A").toUpperCase()}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Admin Composer */}
      <form onSubmit={handleSend} className="border-t border-neutral-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={titleText}
            onChange={(e) => setTitleText(e.target.value)}
            placeholder="Optional subject (e.g. Sprint Demo Tomorrow)"
            className="flex-1 min-w-[180px] rounded-lg border border-neutral-200 px-3 py-1.5 text-xs text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
          />
          <select
            aria-label="Announcement category"
            value={category}
            onChange={(e) => setCategory(e.target.value as CloudAnnouncementItem["category"])}
            className="rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs text-neutral-700 bg-white"
          >
            <option value="General">General</option>
            <option value="Engineering">Engineering</option>
            <option value="Deadline">Deadline</option>
            <option value="Culture">Culture</option>
          </select>
          <select
            aria-label="Announcement priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as CloudAnnouncementItem["priority"])}
            className="rounded-lg border border-neutral-200 px-2.5 py-1.5 text-xs text-neutral-700 bg-white"
          >
            <option value="Normal">Normal</option>
            <option value="Urgent">Important</option>
          </select>
        </div>

        <div className="flex items-end gap-2">
          <textarea
            rows={2}
            required
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Type an announcement message for all interns..."
            className="flex-1 resize-none rounded-xl border border-neutral-200 px-3.5 py-2.5 text-xs sm:text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || !messageText.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-neutral-900 px-4 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Send className="h-3.5 w-3.5" />
            {sending ? "Sending..." : "Send"}
          </button>
        </div>
      </form>
    </div>
  );
}
