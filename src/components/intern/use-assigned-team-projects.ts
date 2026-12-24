import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { AssignedTeamProject } from "@/lib/assigned-team-projects";

type LoadState = {
  scope: string;
  status: "loading" | "ready" | "error";
  projects: AssignedTeamProject[];
};

const REFRESH_INTERVAL_MS = 30_000;

export function useAssignedTeamProjects(
  accountEmail: string | undefined,
  readOnlyPreview: boolean,
  enabled: boolean,
) {
  const email = accountEmail?.trim().toLowerCase() ?? "";
  const scope = JSON.stringify([email, readOnlyPreview, enabled]);
  const [state, setState] = useState<LoadState>({ scope, status: "loading", projects: [] });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!enabled || !email) return;
    let active = true;
    let pending = false;
    let version = 0;
    let lastChecked = 0;
    let authenticatedActor: string | undefined;
    let controller: AbortController | undefined;

    const refresh = async (force = false) => {
      if (!active || pending || (!force && Date.now() - lastChecked < REFRESH_INTERVAL_MS)) return;
      pending = true;
      lastChecked = Date.now();
      const requestVersion = ++version;
      controller = new AbortController();
      const requestController = controller;
      const timeout = window.setTimeout(() => requestController.abort(), 12000);
      const isCurrent = () => active && requestVersion === version;
      try {
        const { data } = await supabase.auth.getSession();
        const session = data.session;
        if (
          !session?.access_token ||
          (!readOnlyPreview && session.user.email?.trim().toLowerCase() !== email)
        ) {
          if (isCurrent()) setState({ scope, status: "error", projects: [] });
          return;
        }
        authenticatedActor = session.user.email?.trim().toLowerCase();
        const response = await fetch("/api/intern-team-projects", {
          method: readOnlyPreview ? "POST" : "GET",
          headers: {
            Authorization: "Bearer " + session.access_token,
            ...(readOnlyPreview ? { "Content-Type": "application/json" } : {}),
          },
          ...(readOnlyPreview ? { body: JSON.stringify({ targetEmail: email }) } : {}),
          cache: "no-store",
          signal: requestController.signal,
        });
        if (!response.ok) throw new Error("Unable to check assigned team projects");
        const body = (await response.json()) as { teamProjects?: unknown };
        if (!Array.isArray(body.teamProjects)) throw new Error("Invalid team project response");
        if (isCurrent()) setState({ scope, status: "ready", projects: body.teamProjects });
      } catch {
        if (isCurrent()) setState({ scope, status: "error", projects: [] });
      } finally {
        window.clearTimeout(timeout);
        if (isCurrent()) pending = false;
      }
    };

    void refresh(true);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    // Invalidate old requests/results on sign-out or account switch, just as
    // the authenticated My Team resources do.
    const subscription = supabase.auth.onAuthStateChange?.((_event, session) => {
      const nextActor = session?.user.email?.trim().toLowerCase();
      if (
        !nextActor ||
        (authenticatedActor && nextActor !== authenticatedActor) ||
        (!readOnlyPreview && nextActor !== email)
      ) {
        version++;
        pending = false;
        controller?.abort();
        setState({ scope, status: "error", projects: [] });
      }
    });

    return () => {
      active = false;
      controller?.abort();
      subscription?.data.subscription.unsubscribe();
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [email, enabled, readOnlyPreview, retry, scope]);

  const current = !enabled
    ? { status: "ready" as const, projects: [] }
    : !email
      ? { status: "error" as const, projects: [] }
      : state.scope === scope
        ? state
        : { status: "loading" as const, projects: [] };
  return {
    ...current,
    retry: () => {
      setState({ scope, status: "loading", projects: [] });
      setRetry((value) => value + 1);
    },
  };
}
