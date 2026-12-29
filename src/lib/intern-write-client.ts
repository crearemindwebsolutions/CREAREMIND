import { supabase } from "@/integrations/supabase/client";

export async function writeOwnInternRecord<T>(body: Record<string, unknown>, expectedEmail: string): Promise<T> {
  const {data} = await supabase.auth.getSession();
  if (!data.session?.access_token || data.session.user.email?.trim().toLowerCase() !== expectedEmail) throw new Error("Sign in again before saving.");
  const response = await fetch("/api/intern-write", { method:"POST", cache:"no-store", headers:{Authorization:`Bearer ${data.session.access_token}`,"Content-Type":"application/json"}, body:JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok || !result.data) throw new Error(result.error || "Could not save changes.");
  return result.data as T;
}
