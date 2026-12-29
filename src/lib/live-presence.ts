import { supabase } from "@/integrations/supabase/client";

export interface LivePresenceUser {
  id: string;
  path: string;
  email?: string;
  name?: string;
  role: string;
  onlineAt: number;
}

type PresenceListener = (users: LivePresenceUser[]) => void;
const listeners = new Set<PresenceListener>();
let currentUsers: LivePresenceUser[] = [];
let currentPath = "/";
let key: string | null = null;
let heartbeatTimer: number | null = null;
let pollTimer: number | null = null;
let lastActivity = Date.now();
let lastHeartbeat = 0;
let identityHint = "";
let bound = false;
let generation = 0;
function getKey() {
  if (!key) key = crypto.randomUUID();
  return key;
}
async function authHeaders(): Promise<Record<string,string>> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ? {Authorization:`Bearer ${data.session.access_token}`} : {};
  } catch { return {}; }
}
async function heartbeat(action: "heartbeat" | "leave" = "heartbeat") {
  try {
    await fetch("/api/gcp-presence", {
      method:"POST", cache:"no-store",
      headers:{"Content-Type":"application/json",...await authHeaders()},
      body: JSON.stringify({ action, key:getKey(), path:currentPath }),
      keepalive:action==="leave"
    });
  } catch { /* best-effort analytics */ }
}
function publish(users: LivePresenceUser[]) {
  const unique = new Map<string, LivePresenceUser>();
  for (const u of users) {
    if (!u || typeof u.id !== "string" || typeof u.role !== "string") continue;
    const key = u.email ? "email:"+u.email.toLowerCase() : "visitor:"+u.id;
    const old = unique.get(key);
    if (!old || u.onlineAt >= old.onlineAt) unique.set(key, u);
  }
  currentUsers = [...unique.values()];
  for (const listener of listeners) listener(currentUsers);
}
async function poll() {
  const version = generation;
  try {
    const headers = await authHeaders();
    if (!headers.Authorization) { if (version===generation) publish([]); return; }
    const res = await fetch("/api/gcp-presence", {method:"GET",cache:"no-store",headers});
    if (!res.ok) { if (version===generation) publish([]); return; }
    const json = await res.json();
    if (version===generation) publish(Array.isArray(json.users) ? json.users : []);
  } catch { if (version===generation) publish([]); }
}
function bind() {
  if (bound || typeof window === "undefined") return;
  bound = true;
  let lastActivityPing = 0;
  for (const event of ["pointerdown","keydown","scroll","touchstart"] as const) {
    window.addEventListener(event,()=>{
      const now=Date.now();
      lastActivity=now;
      if (now-lastActivityPing >= 15000 && document.visibilityState!=="hidden") {
        lastActivityPing=now;
        void heartbeat();
      }
    },{passive:true});
  }
  document.addEventListener("visibilitychange",()=>{
    if (document.visibilityState==="hidden") {
      void heartbeat("leave");
      generation++;
      publish([]);
    } else {
      lastActivity=Date.now();
      void heartbeat();
      if(listeners.size) void poll();
    }
  });
  supabase.auth.onAuthStateChange(()=>{
    generation++;
    publish([]);
    // Supabase auth callbacks must not synchronously invoke getSession.
    window.setTimeout(()=>{
      void heartbeat();
      if(listeners.size) void poll();
    },0);
  });
}
/** UI identity hints affect timing only and are never serialized or trusted by the server. */
export function trackLivePresence(input:{path:string;email?:string|null;name?:string|null;role?:string|null}) {
  if (typeof window==="undefined") return;
  bind();
  currentPath=input.path||"/";
  lastActivity=Date.now();
  const now=Date.now();
  const nextHint=input.email||"";
  if (nextHint!==identityHint || now-lastHeartbeat>=60_000) {
    if (nextHint!==identityHint) {
      generation++;
      publish([]);
    }
    identityHint=nextHint;
    lastHeartbeat=now;
    void heartbeat();
  }
  if (heartbeatTimer===null) heartbeatTimer=window.setInterval(()=>{
    if(document.visibilityState!=="hidden" && Date.now()-lastActivity<5*60*1000) void heartbeat();
  },90_000);
}
export function subscribeLivePresence(listener:PresenceListener):()=>void {
  if(typeof window==="undefined") return ()=>{};
  bind();
  listeners.add(listener);
  // Don't emit a previous authenticated user's cached list to a new subscriber.
  listener([]);
  void poll();
  if(pollTimer===null) pollTimer=window.setInterval(()=>{
    if(document.visibilityState!=="hidden") void poll();
  },45_000);
  return ()=>{
    listeners.delete(listener);
    if(!listeners.size) {
      generation++;
      currentUsers=[];
      if(pollTimer!==null) window.clearInterval(pollTimer);
      pollTimer=null;
    }
  };
}
