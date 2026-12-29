import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const SUPABASE_URL =
  import.meta.env["VITE_SUPABASE_URL"] ||
  process.env["SUPABASE_URL"] ||
  "https://nlmzvgnaghqbfacjviyf.supabase.co";

const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
  process.env["SUPABASE_PUBLISHABLE_KEY"] ||
  "sb_publishable_WRtxVxpsaL2ubSXPACevbg_cMrCYFjA";

const USE_GCP_BACKEND =
  (import.meta.env["VITE_USE_GCP_BACKEND"] ||
    (typeof process !== "undefined" ? process.env?.["VITE_USE_GCP_BACKEND"] : "")) === "true";

const GCS_BUCKET =
  import.meta.env["VITE_GCP_BUCKET_NAME"] ||
  (typeof process !== "undefined" ? process.env?.["GCP_BUCKET_NAME"] : "") ||
  "crearemind-media-prod";

function getApiBaseUrl(): string {
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return (
    (typeof process !== "undefined" && process.env?.["APP_ORIGIN"]) ||
    "http://127.0.0.1:3000"
  );
}

type GcpFilterOp =
  | "eq"
  | "in"
  | "neq"
  | "ilike"
  | "like"
  | "is"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "or";

function createGcpQueryBuilder(table: string) {
  const state = {
    action: "select" as "select" | "insert" | "upsert" | "update" | "delete",
    table,
    columns: "*",
    filters: [] as Array<{ op: GcpFilterOp; column: string; value: unknown }>,
    order: null as { column: string; ascending: boolean } | null,
    limit: null as number | null,
    range: null as { from: number; to: number } | null,
    payload: undefined as unknown,
    single: false,
  };

  const execute = async (): Promise<{ data: any; error: any }> => {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (typeof window !== "undefined") {
        try {
          const { supabase } = await import("@/integrations/supabase/client");
          const { data } = await supabase.auth.getSession();
          if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
        } catch { /* Server authorization remains fail-closed. */ }
      }
      const res = await fetch(`${getApiBaseUrl()}/api/gcp-db`, {
        method: "POST",
        headers,
        body: JSON.stringify(state),
      });
      const json = await res.json();
      if (!res.ok) {
        return { data: null, error: json?.error || { message: `HTTP ${res.status}` } };
      }
      return { data: json?.data ?? null, error: json?.error ?? null };
    } catch (err) {
      return {
        data: null,
        error: { message: err instanceof Error ? err.message : "Network error" },
      };
    }
  };

  const builder: any = {
    select(columns = "*") {
      if (state.action === "select") {
        state.columns = columns;
      }
      return builder;
    },
    insert(payload: unknown) {
      state.action = "insert";
      state.payload = payload;
      return builder;
    },
    upsert(payload: unknown, _options?: unknown) {
      state.action = "upsert";
      state.payload = payload;
      return builder;
    },
    update(payload: unknown) {
      state.action = "update";
      state.payload = payload;
      return builder;
    },
    delete() {
      state.action = "delete";
      return builder;
    },
    eq(column: string, value: unknown) {
      state.filters.push({ op: "eq", column, value });
      return builder;
    },
    neq(column: string, value: unknown) {
      state.filters.push({ op: "neq", column, value });
      return builder;
    },
    in(column: string, value: unknown[]) {
      state.filters.push({ op: "in", column, value });
      return builder;
    },
    ilike(column: string, value: unknown) {
      state.filters.push({ op: "ilike", column, value });
      return builder;
    },
    like(column: string, value: unknown) {
      state.filters.push({ op: "like", column, value });
      return builder;
    },
    is(column: string, value: unknown) {
      state.filters.push({ op: "is", column, value });
      return builder;
    },
    gt(column: string, value: unknown) {
      state.filters.push({ op: "gt", column, value });
      return builder;
    },
    gte(column: string, value: unknown) {
      state.filters.push({ op: "gte", column, value });
      return builder;
    },
    lt(column: string, value: unknown) {
      state.filters.push({ op: "lt", column, value });
      return builder;
    },
    lte(column: string, value: unknown) {
      state.filters.push({ op: "lte", column, value });
      return builder;
    },
    or(expression: string) {
      state.filters.push({ op: "or", column: "", value: expression });
      return builder;
    },
    order(column: string, opts?: { ascending?: boolean }) {
      state.order = { column, ascending: opts?.ascending !== false };
      return builder;
    },
    limit(n: number) {
      state.limit = n;
      return builder;
    },
    range(from: number, to: number) {
      state.range = { from, to };
      return builder;
    },
    single() {
      state.single = true;
      return builder;
    },
    maybeSingle() {
      state.single = true;
      return builder;
    },
    then(onFulfilled: (v: any) => any, onRejected?: (e: any) => any) {
      return execute().then(onFulfilled, onRejected);
    },
  };

  return builder;
}

async function storageAuthHeaders(): Promise<Record<string, string>> {
  if (typeof window !== "undefined") {
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) return { Authorization: `Bearer ${data.session.access_token}` };
    } catch { /* server denies unauthorized requests */ }
  }
  return {};
}

export function createGcpClient() {
  const noopChannel: any = {
    on() {
      return noopChannel;
    },
    subscribe() {
      return noopChannel;
    },
    track() {
      return Promise.resolve("ok");
    },
    presenceState() {
      return {};
    },
  };

  return {
    from(table: string) {
      return createGcpQueryBuilder(table);
    },
    channel() {
      return noopChannel;
    },
    removeChannel() {
      return Promise.resolve("ok");
    },
    storage: {
      from(bucket: string) {
        return {
          async upload(
            path: string,
            file: Blob,
            opts?: { contentType?: string; cacheControl?: string }
          ) {
            const form = new FormData();
            form.append("action", "upload");
            form.append("folder", bucket);
            form.append("path", path);
            if (opts?.contentType) form.append("contentType", opts.contentType);
            if (opts?.cacheControl) {
              const sec = String(opts.cacheControl).replace(/[^0-9]/g, "") || "31536000";
              form.append("cacheControl", `public, max-age=${sec}`);
            }
            form.append("file", file);
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 45_000);
            try {
              const res = await fetch(`${getApiBaseUrl()}/api/gcp-storage`, {
                method: "POST",
                headers: await storageAuthHeaders(),
                body: form,
                signal: controller.signal,
              });
              if (res.status === 413) {
                return {
                  data: null,
                  error: { message: "File is too large for upload (max 4 MB). Please compress or export as PDF." },
                };
              }
              const json = await res.json().catch(() => null);
              if (!res.ok) {
                return {
                  data: null,
                  error: json?.error || { message: `Upload failed (HTTP ${res.status})` },
                };
              }
              return { data: json?.data ?? null, error: json?.error ?? null };
            } catch (err: any) {
              if (err?.name === "AbortError") {
                return {
                  data: null,
                  error: { message: "Upload timed out after 45s. Please check your connection or use a smaller file." },
                };
              }
              return {
                data: null,
                error: { message: err instanceof Error ? err.message : "Upload failed" },
              };
            } finally {
              clearTimeout(timer);
            }
          },
          getPublicUrl(path: string) {
            const clean = String(path).replace(/^\/+/, "");
            const fullPath = clean.startsWith(`${bucket}/`) ? clean : `${bucket}/${clean}`;
            const encoded = fullPath.split("/").map(encodeURIComponent).join("/");
            return {
              data: {
                publicUrl: `https://storage.googleapis.com/${GCS_BUCKET}/${encoded}`,
              },
            };
          },
          async remove(paths: string[]) {
            const form = new FormData();
            form.append("action", "remove");
            form.append("folder", bucket);
            form.append("paths", JSON.stringify(paths));
            const res = await fetch(`${getApiBaseUrl()}/api/gcp-storage`, {
              method: "POST",
              headers: await storageAuthHeaders(),
              body: form,
            });
            const json = await res.json();
            return { data: json?.data ?? null, error: json?.error ?? null };
          },
        };
      },
    },
  };
}

const rawSupabasePublic = createClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

const isTestEnv =
  typeof import.meta !== "undefined" && (import.meta as any).env?.MODE === "test";

/**
 * Global synchronized store client.
 * Routes all data & storage traffic to Google Cloud SQL + Google Cloud Storage
 * when VITE_USE_GCP_BACKEND=true, while preserving Supabase Auth separately.
 */
export const supabasePublic: typeof rawSupabasePublic =
  USE_GCP_BACKEND && !isTestEnv
    ? (createGcpClient() as unknown as typeof rawSupabasePublic)
    : rawSupabasePublic;
