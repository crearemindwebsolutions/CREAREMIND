import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { syncSessionUserToCloud } from "@/lib/admin-users";

/** Current auth session; `ready` is false until the first check finishes. */
export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;

    const handleUserSync = (sess: Session | null) => {
      if (sess?.user && sess.user.email) {
        setTimeout(() => {
          syncSessionUserToCloud(sess.user).catch((e) => {
            console.warn("Auto-sync user to cloud failed:", e);
          });
        }, 500);
      }
    };

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setReady(true);
      handleUserSync(nextSession ?? null);
    });

    supabase.auth
      .getSession()
      .then(({ data: sessionData }) => {
        if (!active) return;
        const nextSession = sessionData.session ?? null;
        setSession(nextSession);
        setReady(true);
        handleUserSync(nextSession);
      })
      .catch(() => {
        if (!active) return;
        setSession(null);
        setReady(true);
      });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  return { session, user: session?.user ?? null, ready };
}
