import { useEffect, useMemo, useState } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { syncSessionUserToCloud } from "@/lib/admin-users";
import { isAdmin } from "@/lib/admin";
import {
  ADMIN_PREVIEW_EVENT,
  getAdminPreviewUser,
  stopAdminPreviewUser,
  type AdminPreviewTarget,
} from "@/lib/admin-impersonation";

const USER_SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const lastUserSyncAt = new Map<string, number>();

export interface UseSessionOptions {
  ignorePreview?: boolean;
}

/** Current auth session; `ready` is false until the first check finishes. */
export function useSession(options?: UseSessionOptions) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<AdminPreviewTarget | null>(() =>
    getAdminPreviewUser()
  );

  useEffect(() => {
    const syncPreview = () => setPreviewTarget(getAdminPreviewUser());
    window.addEventListener(ADMIN_PREVIEW_EVENT, syncPreview);
    return () => window.removeEventListener(ADMIN_PREVIEW_EVENT, syncPreview);
  }, []);

  useEffect(() => {
    let active = true;

    const handleUserSync = (sess: Session | null) => {
      const email = sess?.user?.email?.trim().toLowerCase();
      if (sess?.user && email) {
        const now = Date.now();
        const prev = lastUserSyncAt.get(email) ?? 0;
        if (now - prev < USER_SYNC_COOLDOWN_MS) return;
        lastUserSyncAt.set(email, now);
        setTimeout(() => {
          syncSessionUserToCloud(sess.user).catch((e) => {
            console.warn("Auto-sync user to cloud failed:", e);
          });
        }, 500);
      } else if (!sess?.user) {
        stopAdminPreviewUser();
      }
    };

    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setReady(true);
      handleUserSync(nextSession ?? null);
    });

    const safetyTimer = window.setTimeout(() => {
      if (active) setReady(true);
    }, 10000);

    supabase.auth
      .getSession()
      .then(({ data: sessionData }) => {
        if (!active) return;
        window.clearTimeout(safetyTimer);
        const nextSession = sessionData.session ?? null;
        setSession(nextSession);
        setReady(true);
        handleUserSync(nextSession);
      })
      .catch(() => {
        if (!active) return;
        window.clearTimeout(safetyTimer);
        setSession(null);
        setReady(true);
      });

    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
      data.subscription.unsubscribe();
    };
  }, []);

  const realUser = session?.user ?? null;
  const realEmail = realUser?.email?.trim().toLowerCase() || "";
  const canPreview =
    Boolean(realUser && previewTarget) &&
    (isAdmin(realEmail) || previewTarget?.adminEmail === realEmail);

  const isAdminPreview = !options?.ignorePreview && canPreview;

  const effectiveUser = useMemo<User | null>(() => {
    if (!isAdminPreview || !previewTarget || !realUser) {
      return realUser;
    }
    const cleanPhone =
      previewTarget.targetPhone && previewTarget.targetPhone !== "—"
        ? previewTarget.targetPhone
        : "";
    return {
      ...realUser,
      id: previewTarget.targetId || realUser.id,
      email: previewTarget.targetEmail,
      phone: cleanPhone,
      created_at: previewTarget.targetJoinedDate || realUser.created_at,
      app_metadata: {
        provider: previewTarget.targetProvider?.toLowerCase().includes("google")
          ? "google"
          : "email",
      },
      user_metadata: {
        full_name: previewTarget.targetName,
        name: previewTarget.targetName,
        phone: cleanPhone,
      },
    };
  }, [isAdminPreview, previewTarget, realUser]);

  return {
    session,
    user: effectiveUser,
    realUser,
    ready,
    isAdminPreview,
    previewTarget: canPreview ? previewTarget : null,
  };
}
