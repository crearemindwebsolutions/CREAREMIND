import { supabase } from "@/integrations/supabase/client";
import type { TeamAcceptance } from "./team-acceptance";

async function request<T>(query: string, rosterKey?: string, signal?: AbortSignal): Promise<T> {
  const { data } = await supabase.auth.getSession();
  if (!data.session?.access_token) throw new Error("Sign in to view team acceptance.");
  const response = await fetch(`/api/intern-team-acceptance?${query}`, {
    method: rosterKey === undefined ? "GET" : "POST",
    cache: "no-store",
    ...(signal ? { signal } : {}),
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(rosterKey === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(rosterKey === undefined ? {} : { body: JSON.stringify({ rosterKey }) }),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || "Could not load team acceptance.");
  return body as T;
}

export const requestMyTeamAcceptance = (id: string, rosterKey?: string, signal?: AbortSignal) =>
  request<TeamAcceptance>(new URLSearchParams({ teamId: id }).toString(), rosterKey, signal);

export const requestAdminTeamAcceptance = (signal?: AbortSignal) =>
  request<{ teams: Record<string, TeamAcceptance> }>("admin=1", undefined, signal);
