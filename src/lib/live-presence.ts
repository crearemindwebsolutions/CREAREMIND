import { supabasePublic } from "./supabase-public";
import type { RealtimeChannel } from "@supabase/supabase-js";

export interface LivePresenceUser {
  id: string;
  path: string;
  email?: string;
  name?: string;
  role: string;
  onlineAt: number;
}

type PresenceListener = (users: LivePresenceUser[]) => void;

const PRESENCE_CHANNEL = "site:live-presence";
const SESSION_KEY_STORAGE = "cm_live_presence_key";

let sharedChannel: RealtimeChannel | null = null;
let isSubscribed = false;
let currentPayload: LivePresenceUser | null = null;
let currentUsers: LivePresenceUser[] = [];
const listeners = new Set<PresenceListener>();
let hiddenDisconnectTimer: number | null = null;
let idleDisconnectTimer: number | null = null;
let visibilityBound = false;
const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes of no user activity

function teardownChannel() {
  if (!sharedChannel) return;
  try {
    supabasePublic.removeChannel(sharedChannel);
  } catch {
    // ignore cleanup errors
  }
  sharedChannel = null;
  isSubscribed = false;
}

function pauseForIdleOrHidden() {
  if (listeners.size === 0) {
    teardownChannel();
  } else if (sharedChannel && isSubscribed) {
    sharedChannel.untrack().catch(() => {});
  }
}

function resumeFromIdleOrHidden() {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
  if (!currentPayload) return;
  const ch = ensureChannel();
  if (ch && isSubscribed) {
    ch.track(currentPayload).catch(() => {});
  }
}

function resetIdleTimer() {
  if (typeof window === "undefined") return;
  if (idleDisconnectTimer) window.clearTimeout(idleDisconnectTimer);
  idleDisconnectTimer = window.setTimeout(() => {
    pauseForIdleOrHidden();
  }, IDLE_TIMEOUT_MS);
}

function bindVisibilityLifecycle() {
  if (visibilityBound || typeof document === "undefined" || typeof window === "undefined") return;
  visibilityBound = true;

  let lastActivityPing = 0;
  const onUserActivity = () => {
    const now = Date.now();
    if (now - lastActivityPing < 15000) return;
    lastActivityPing = now;
    resetIdleTimer();
    resumeFromIdleOrHidden();
  };

  for (const evt of ["pointerdown", "keydown", "scroll", "touchstart"] as const) {
    window.addEventListener(evt, onUserActivity, { passive: true });
  }
  resetIdleTimer();

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (hiddenDisconnectTimer) window.clearTimeout(hiddenDisconnectTimer);
      // Release Realtime connection & untrack presence after 15s in background tab
      hiddenDisconnectTimer = window.setTimeout(() => {
        if (document.visibilityState === "hidden") {
          pauseForIdleOrHidden();
        }
      }, 15000);
    } else {
      if (hiddenDisconnectTimer) {
        window.clearTimeout(hiddenDisconnectTimer);
        hiddenDisconnectTimer = null;
      }
      resetIdleTimer();
      resumeFromIdleOrHidden();
    }
  });
}

function getPresenceKey(): string {
  if (typeof window === "undefined") return "ssr-anon";
  try {
    const existing = window.sessionStorage.getItem(SESSION_KEY_STORAGE);
    if (existing) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `vis-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    window.sessionStorage.setItem(SESSION_KEY_STORAGE, generated);
    return generated;
  } catch {
    return `vis-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }
}

function parsePresenceState(state: Record<string, unknown[]>): LivePresenceUser[] {
  const byKey = new Map<string, LivePresenceUser>();
  for (const [key, metas] of Object.entries(state || {})) {
    if (!Array.isArray(metas) || metas.length === 0) continue;
    const latest = metas[metas.length - 1] as Partial<LivePresenceUser> | undefined;
    if (!latest) continue;
    const dedupeKey = latest.email ? `email:${String(latest.email).toLowerCase()}` : `tab:${key}`;
    const existing = byKey.get(dedupeKey);
    const onlineAt = typeof latest.onlineAt === "number" ? latest.onlineAt : Date.now();
    if (!existing || onlineAt >= existing.onlineAt) {
      byKey.set(dedupeKey, {
        id: String(latest.id || key),
        path: String(latest.path || "/"),
        ...(latest.email ? { email: String(latest.email) } : {}),
        ...(latest.name ? { name: String(latest.name) } : {}),
        role: String(latest.role || "Guest"),
        onlineAt,
      });
    }
  }
  return Array.from(byKey.values()).sort((a, b) => b.onlineAt - a.onlineAt);
}

function notifyListeners() {
  if (!sharedChannel) return;
  try {
    const state = sharedChannel.presenceState() as Record<string, unknown[]>;
    currentUsers = parsePresenceState(state);
    for (const listener of listeners) {
      listener(currentUsers);
    }
  } catch {
    // ignore presence parse errors
  }
}

function ensureChannel(): RealtimeChannel | null {
  if (typeof window === "undefined") return null;
  if (sharedChannel) return sharedChannel;
  if (typeof supabasePublic?.channel !== "function") return null;

  const key = getPresenceKey();
  const ch = supabasePublic.channel(PRESENCE_CHANNEL, {
    config: { presence: { key } },
  });

  ch.on("presence", { event: "sync" }, notifyListeners)
    .on("presence", { event: "join" }, notifyListeners)
    .on("presence", { event: "leave" }, notifyListeners)
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        isSubscribed = true;
        if (currentPayload) {
          ch.track(currentPayload).catch(() => {});
        }
        notifyListeners();
      } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        isSubscribed = false;
      }
    });

  sharedChannel = ch;
  bindVisibilityLifecycle();
  return ch;
}

const PRESENCE_TRACK_THROTTLE_MS = 30_000;
let lastTrackedAt = 0;
let lastTrackedIdentity = "";

/**
 * Tracks the current visitor/user in Supabase Realtime Presence (zero DB writes/egress).
 */
export function trackLivePresence(input: {
  path: string;
  email?: string | null;
  name?: string | null;
  role?: string | null;
}): void {
  if (typeof window === "undefined") return;
  const key = getPresenceKey();
  const nextIdentity = `${input.email || ""}|${input.role || ""}`;
  currentPayload = {
    id: key,
    path: input.path || "/",
    ...(input.email ? { email: input.email } : {}),
    ...(input.name ? { name: input.name } : {}),
    role: input.role || (input.email ? "User" : "Guest"),
    onlineAt: currentPayload?.onlineAt || Date.now(),
  };

  const ch = ensureChannel();
  if (ch && isSubscribed) {
    const now = Date.now();
    if (nextIdentity !== lastTrackedIdentity || now - lastTrackedAt >= PRESENCE_TRACK_THROTTLE_MS) {
      lastTrackedAt = now;
      lastTrackedIdentity = nextIdentity;
      ch.track(currentPayload).catch(() => {});
    }
  }
}

/**
 * Subscribes to the live online users list from Supabase Realtime Presence.
 */
export function subscribeLivePresence(listener: PresenceListener): () => void {
  listeners.add(listener);
  ensureChannel();
  listener(currentUsers);
  return () => {
    listeners.delete(listener);
  };
}
