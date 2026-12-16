import { useEffect, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { requestMyTeamAcceptance } from "@/lib/team-acceptance-client";
import type { TeamAcceptance } from "@/lib/team-acceptance";

export function AcceptTeamButton({ teamId, rosterKey }: { teamId: string; rosterKey: string }) {
  const [status, setStatus] = useState<TeamAcceptance | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  async function load(accept: boolean, signal?: AbortSignal) {
    setBusy(true);
    setError("");
    try {
      const result = await requestMyTeamAcceptance(teamId, accept ? rosterKey : undefined, signal);
      if (result.rosterKey !== rosterKey) throw new Error("Team changed. Refresh My Team and try again.");
      if (!signal?.aborted) setStatus(result);
    } catch (error) {
      if (!signal?.aborted) setError(error instanceof Error ? error.message : "Could not save your acceptance.");
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    void load(false, controller.signal);
    return () => controller.abort();
    // The parent remounts this control whenever the account or roster changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamId, rosterKey]);

  return (
    <div className="flex max-w-52 flex-col items-start gap-1">
      <button
        type="button"
        disabled={busy || status?.accepted}
        onClick={() => void load(Boolean(status))}
        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-default disabled:opacity-70"
      >
        {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
        {status?.accepted && <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />}
        {status?.accepted ? "Team Accepted" : error && !status ? "Retry" : "Accept Team"}
      </button>
      {error && <span role="alert" className="text-[11px] text-red-700">{error}</span>}
    </div>
  );
}
