import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export function ProjectBriefDownload({ teamId, accountEmail, readOnlyPreview = false }: {
  teamId: string; accountEmail?: string | undefined; readOnlyPreview?: boolean;
}) {
  const email = accountEmail?.trim().toLowerCase() ?? "";
  const scope = JSON.stringify([teamId, email, readOnlyPreview]);
  const latest = useRef(scope);
  latest.current = scope;
  const task = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    setBusy(false); setMessage("");
    return () => task.current?.abort();
  }, [scope]);
  const download = async () => {
    if (!email || task.current) return;
    const controller = new AbortController();
    task.current = controller;
    setBusy(true); setMessage("");
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    const stillCurrent = () => latest.current === scope && !controller.signal.aborted;
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const actor = session?.user.email?.trim().toLowerCase();
      if (!session?.access_token || !actor || (!readOnlyPreview && actor !== email)) throw new Error("Sign in again to download your project PDF.");
      const response = await fetch("/api/intern-team-project-brief?teamId=" + encodeURIComponent(teamId), {
        method: readOnlyPreview ? "POST" : "GET",
        headers: { Authorization: "Bearer " + session.access_token,
          ...(readOnlyPreview ? { "Content-Type": "application/json" } : {}) },
        ...(readOnlyPreview ? { body: JSON.stringify({ targetEmail: email }) } : {}),
        signal: controller.signal,
        cache: "no-store",
      });
      if (response.status === 404) throw new Error("No PDF is available for your current project.");
      if (!response.ok || !response.headers.get("Content-Type")?.startsWith("application/pdf")) throw new Error("Could not download the project PDF. Please try again.");
      const blob = await response.blob();
      const { data: { session: current } } = await supabase.auth.getSession();
      if (!stillCurrent() || current?.user.email?.trim().toLowerCase() !== actor) return;
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = teamId.replace(/^TEAM-/, "") + ".pdf";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (err) {
      if (latest.current === scope) setMessage(err instanceof Error && err.name !== "AbortError" ? err.message : "Could not download the project PDF. Please try again.");
    } finally {
      window.clearTimeout(timeout);
      if (task.current === controller) task.current = null;
      if (latest.current === scope) setBusy(false);
    }
  };
  return <div className="flex flex-col items-start gap-1">
    <button type="button" onClick={() => void download()} disabled={!email || busy}
      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50">
      <Download className="h-3.5 w-3.5" /> {busy ? "Downloading…" : "Download Project PDF"}
    </button>
    {message && <p role="status" className="text-xs text-neutral-600">{message}</p>}
  </div>;
}
