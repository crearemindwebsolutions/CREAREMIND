import React, { useCallback, useEffect, useState } from "react";
import {
  Database,
  RefreshCw,
  HardDrive,
  Users,
  Activity,
  Trash2,
  Download,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  WifiOff,
  Layers,
  Mail,
  Cloud,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { supabasePublic } from "@/lib/supabase-public";
import { getLocalIsoDate } from "@/lib/date-time";
import type { ServerDbStatusResponse } from "@/lib/server-db-status";

interface ResourceBreakdown {
  resourceType: string;
  count: number;
  bytes: number;
}

interface DbStats {
  status: "healthy" | "slow" | "offline";
  source: "management_api" | "gcp_hybrid" | "public_rest";
  provider?: "gcp_hybrid" | "supabase";
  latencyMs: number;
  region?: string;
  postgresVersion?: string;
  totalRows: number;
  duplicateRows: number;
  duplicateIds: string[];
  estimatedBytes: number;
  dbMaxBytes?: number;
  usersCount: number;
  mauThisMonth?: number;
  storageBytes?: number;
  storageMaxBytes?: number;
  storageObjects?: number;
  storageBuckets?: number;
  recentRequests?: {
    rest: number;
    auth: number;
    realtime: number;
    storage: number;
    total?: number;
  };
  gcpSql?: ServerDbStatusResponse["gcpSql"];
  gcpStorage?: ServerDbStatusResponse["gcpStorage"];
  supabaseAuth?: ServerDbStatusResponse["supabaseAuth"];
  resend?: ServerDbStatusResponse["resend"];
  cloudinary?: ServerDbStatusResponse["cloudinary"];
  breakdown: ResourceBreakdown[];
  checkedAt: string;
}

const FREE_PLAN_DB_MAX_BYTES = 500 * 1024 * 1024; // 500 MB (legacy Supabase fallback)
const GCP_SQL_DEFAULT_MAX_BYTES = 10 * 1024 * 1024 * 1024; // 10 GB Cloud SQL SSD
const FREE_PLAN_MAU_MAX = 50_000;
const GCS_FREE_MAX_BYTES = 5 * 1024 * 1024 * 1024; // 5 GB GCS Always-Free

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function AdminDatabaseStatusView() {
  const [stats, setStats] = useState<DbStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [cleaning, setCleaning] = useState(false);
  const [exporting, setExporting] = useState(false);

  const projectId =
    import.meta.env["VITE_SUPABASE_PROJECT_ID"] || "efgpjbprgwojatmrklzm";
  const projectUrl =
    import.meta.env["VITE_SUPABASE_URL"] || `https://${projectId}.supabase.co`;

  const loadStats = useCallback(async () => {
    setLoading(true);
    const start = performance.now();

    // 1. Try server-side Management API endpoint first (exact DB size, auth users, & API counts)
    try {
      let accessToken = "";
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        accessToken = sessionData.session?.access_token || "";
      } catch {}
      const apiRes = await fetch(
        "/api/db-status",
        accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : undefined
      );
      if (apiRes.ok) {
        const srv = (await apiRes.json()) as ServerDbStatusResponse;
        if (srv && (srv.source === "gcp_hybrid" || srv.source === "management_api")) {
          setStats({
            status: srv.projectStatus === "ACTIVE_HEALTHY" ? (srv.latencyMs > 2500 ? "slow" : "healthy") : "slow",
            source: srv.source,
            provider: srv.provider || (srv.gcpSql ? "gcp_hybrid" : "supabase"),
            latencyMs: srv.latencyMs,
            region: srv.region,
            postgresVersion: srv.postgresVersion,
            totalRows: srv.mediaRows,
            duplicateRows: srv.duplicateRows,
            duplicateIds: [],
            estimatedBytes: srv.dbBytes,
            dbMaxBytes: srv.dbMaxBytes,
            usersCount: srv.authUsers,
            mauThisMonth: srv.mauThisMonth,
            storageBytes: srv.storageBytes,
            storageMaxBytes: srv.storageMaxBytes,
            storageObjects: srv.storageObjects,
            storageBuckets: srv.storageBuckets,
            recentRequests: srv.recentRequests,
            gcpSql: srv.gcpSql,
            gcpStorage: srv.gcpStorage,
            supabaseAuth: srv.supabaseAuth,
            resend: srv.resend,
            cloudinary: srv.cloudinary,
            breakdown: srv.breakdown,
            checkedAt: new Date().toLocaleTimeString(),
          });
          setLoading(false);
          return;
        }
      }
    } catch {
      // Fall back to lightweight public REST metadata query
    }

    // 2. Fallback: lightweight metadata query via supabasePublic
    try {
      const { data, error } = await supabasePublic
        .from("media")
        .select("id, public_id, resource_type, bytes, created_at")
        .order("created_at", { ascending: false })
        .limit(5000);

      const latencyMs = Math.round(performance.now() - start);
      if (error || !Array.isArray(data)) {
        setStats({
          status: "offline",
          source: "public_rest",
          latencyMs,
          totalRows: 0,
          duplicateRows: 0,
          duplicateIds: [],
          estimatedBytes: 0,
          usersCount: 0,
          breakdown: [],
          checkedAt: new Date().toLocaleTimeString(),
        });
        return;
      }

      const byType = new Map<string, { count: number; bytes: number }>();
      const seenPublicIds = new Set<string>();
      const duplicateIds: string[] = [];
      let totalBytes = 0;
      let usersCount = 0;

      for (const row of data) {
        const rt = row.resource_type || "unknown";
        const rowBytes =
          typeof row.bytes === "number" && row.bytes > 0
            ? row.bytes
            : 512;
        totalBytes += rowBytes;

        const prev = byType.get(rt) || { count: 0, bytes: 0 };
        prev.count += 1;
        prev.bytes += rowBytes;
        byType.set(rt, prev);

        if (rt === "user_account") usersCount += 1;

        if (row.public_id) {
          if (seenPublicIds.has(row.public_id)) {
            duplicateIds.push(row.id);
          } else {
            seenPublicIds.add(row.public_id);
          }
        }
      }

      const breakdown: ResourceBreakdown[] = Array.from(byType.entries())
        .map(([resourceType, v]) => ({
          resourceType,
          count: v.count,
          bytes: v.bytes,
        }))
        .sort((a, b) => b.bytes - a.bytes);

      setStats({
        status: latencyMs > 1800 ? "slow" : "healthy",
        source: "public_rest",
        latencyMs,
        totalRows: data.length,
        duplicateRows: duplicateIds.length,
        duplicateIds,
        estimatedBytes: totalBytes,
        usersCount,
        breakdown,
        checkedAt: new Date().toLocaleTimeString(),
      });
    } catch {
      setStats({
        status: "offline",
        source: "public_rest",
        latencyMs: Math.round(performance.now() - start),
        totalRows: 0,
        duplicateRows: 0,
        duplicateIds: [],
        estimatedBytes: 0,
        usersCount: 0,
        breakdown: [],
        checkedAt: new Date().toLocaleTimeString(),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const handleCleanDuplicates = async () => {
    if (!stats || stats.duplicateRows === 0 || cleaning) return;
    setCleaning(true);
    try {
      let idsToDelete = stats.duplicateIds;
      if (idsToDelete.length === 0) {
        const { data } = await supabasePublic
          .from("media")
          .select("id, public_id, created_at")
          .order("created_at", { ascending: false })
          .limit(5000);
        const seen = new Set<string>();
        idsToDelete = [];
        for (const r of data || []) {
          if (!r.public_id) continue;
          if (seen.has(r.public_id)) idsToDelete.push(r.id);
          else seen.add(r.public_id);
        }
      }
      let deleted = 0;
      for (let i = 0; i < idsToDelete.length; i += 50) {
        const batch = idsToDelete.slice(i, i + 50);
        const { error } = await supabasePublic.from("media").delete().in("id", batch);
        if (!error) deleted += batch.length;
      }
      toast.success(`Cleaned ${deleted} duplicate database rows`);
      await loadStats();
    } catch {
      toast.error("Failed to clean duplicate rows");
    } finally {
      setCleaning(false);
    }
  };

  const handleExportBackup = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { data, error } = await supabasePublic
        .from("media")
        .select("id, public_id, resource_type, url, original_filename, created_at")
        .order("created_at", { ascending: false })
        .limit(5000);

      if (error || !data) {
        toast.error("Failed to fetch database backup");
        return;
      }

      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `crearemind-db-backup-${getLocalIsoDate()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${data.length} records`);
    } finally {
      setExporting(false);
    }
  };

  const isGcpHybrid = stats?.provider === "gcp_hybrid" || Boolean(stats?.gcpSql);
  const activeDbMaxBytes = stats?.dbMaxBytes || (isGcpHybrid ? GCP_SQL_DEFAULT_MAX_BYTES : FREE_PLAN_DB_MAX_BYTES);
  const activeStorageMaxBytes = stats?.storageMaxBytes || GCS_FREE_MAX_BYTES;
  const dbUsedPct = stats
    ? Math.min(100, (stats.estimatedBytes / activeDbMaxBytes) * 100)
    : 0;
  const usersPct = stats
    ? Math.min(100, (stats.usersCount / FREE_PLAN_MAU_MAX) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3.5">
          <div className="grid h-11 w-11 flex-none place-items-center rounded-xl bg-neutral-900 text-white">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-neutral-900">
                Database Status &amp; Usage
              </h2>
              {stats?.status === "healthy" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" />
                  Healthy · {stats.latencyMs}ms
                </span>
              )}
              {stats?.status === "slow" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                  <AlertTriangle className="h-3 w-3" />
                  Slow · {stats.latencyMs}ms
                </span>
              )}
              {stats?.status === "offline" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                  <WifiOff className="h-3 w-3" />
                  Offline / Unreachable
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-neutral-500">
              {isGcpHybrid ? (
                <>
                  Primary DB:{" "}
                  <span className="font-mono font-semibold text-neutral-700">
                    Google Cloud SQL ({stats?.gcpSql?.databaseName || "crearemind"})
                  </span>{" "}
                  · Storage:{" "}
                  <span className="font-mono font-semibold text-neutral-700">
                    GCS ({stats?.gcpStorage?.bucketName || "crearemind-media-prod"})
                  </span>{" "}
                  · Auth: Supabase Auth
                </>
              ) : (
                <>
                  Project <span className="font-mono font-semibold text-neutral-700">{projectId}</span>{" "}
                  {stats?.region ? `(${stats.region})` : `(${projectUrl})`}
                </>
              )}
              {stats?.postgresVersion ? ` · Postgres ${stats.postgresVersion}` : ""}
              {stats ? ` · Checked ${stats.checkedAt}` : ""}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadStats}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-xl bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-50 cursor-pointer transition-colors"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Checking..." : "Refresh Status"}
        </button>
      </div>

      {/* Usage & Max Limit Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Cloud SQL / Postgres DB Size */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500 flex items-center gap-1.5">
              <HardDrive className="h-4 w-4 text-neutral-700" />
              {isGcpHybrid ? "Cloud SQL Database" : "Database Size"}
            </span>
            <span className="text-[11px] font-mono text-neutral-400">
              Max {isGcpHybrid ? "10 GB" : "500 MB"}
            </span>
          </div>
          <div className="flex items-baseline justify-between">
            <p className="text-2xl font-bold text-neutral-900">
              {stats ? formatBytes(stats.estimatedBytes) : "—"}
            </p>
            <span className="text-xs font-semibold text-neutral-600">
              {dbUsedPct.toFixed(1)}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
            <div
              className={`h-full rounded-full transition-all ${
                dbUsedPct > 80 ? "bg-red-500" : dbUsedPct > 50 ? "bg-amber-500" : "bg-emerald-500"
              }`}
              style={{ width: `${Math.max(dbUsedPct, 2)}%` }}
            />
          </div>
          <p className="text-[11px] text-neutral-500">
            {stats ? `${stats.totalRows.toLocaleString()} total rows in media` : "Loading..."}
          </p>
        </div>

        {/* Users vs 50,000 MAU (Supabase Auth) */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500 flex items-center gap-1.5">
              <Users className="h-4 w-4 text-neutral-700" />
              Auth Users (Supabase)
            </span>
            <span className="text-[11px] font-mono text-neutral-400">Max 50,000 MAU</span>
          </div>
          <div className="flex items-baseline justify-between">
            <p className="text-2xl font-bold text-neutral-900">
              {stats ? stats.usersCount.toLocaleString() : "—"}
            </p>
            <span className="text-xs font-semibold text-neutral-600">
              {usersPct.toFixed(2)}%
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
            <div
              className="h-full rounded-full bg-[#1951fc] transition-all"
              style={{ width: `${Math.max(usersPct, 2)}%` }}
            />
          </div>
          <p className="text-[11px] text-neutral-500">
            {stats ? `${stats.duplicateRows} duplicate rows detected` : "Loading..."}
          </p>
        </div>

        {/* Live System Summary */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-neutral-500 flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-neutral-700" />
              Active Infrastructure
            </span>
            <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
              {isGcpHybrid ? "GCP Cloud SQL + GCS" : "Live Status"}
            </span>
          </div>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-neutral-500">Primary Database</span>
              <span className="font-semibold text-neutral-900">
                {stats
                  ? `${formatBytes(stats.estimatedBytes)} / ${isGcpHybrid ? "10 GB" : "500 MB"}`
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Google Cloud Storage</span>
              <span className="font-semibold text-neutral-900">
                {stats?.gcpStorage?.configured
                  ? stats.gcpStorage.totalBytes > 0
                    ? `${formatBytes(stats.gcpStorage.totalBytes)} (${stats.gcpStorage.objectsCount} files)`
                    : `${stats.gcpStorage.bucketName} · Active`
                  : stats
                    ? `${formatBytes(stats.storageBytes ?? 0)} / 5 GB`
                    : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Live Presence (90s)</span>
              <span className="font-semibold text-neutral-900">
                {stats?.gcpSql ? `${stats.gcpSql.onlineSessions} online` : "—"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Active Intern Tasks</span>
              <span className="font-semibold text-neutral-900">
                {stats?.gcpSql ? stats.gcpSql.activeTasks.toLocaleString() : "—"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Real-Time System Breakdown & Quotas */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-neutral-900">
              Active Systems, Storage &amp; Quotas
            </h3>
            <p className="text-xs text-neutral-500">
              Live health and capacity across Google Cloud SQL, Google Cloud Storage, and Supabase Auth.
            </p>
          </div>
          <a
            href={
              isGcpHybrid
                ? "https://console.cloud.google.com/sql/instances"
                : `https://supabase.com/dashboard/project/${projectId}/settings/billing/usage`
            }
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100"
          >
            <ExternalLink className="h-3 w-3" />
            {isGcpHybrid ? "Google Cloud Console" : "Supabase Usage Meters"}
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              label: "Google Cloud SQL",
              value: stats
                ? `${formatBytes(stats.estimatedBytes)} / ${isGcpHybrid ? "10 GB" : "500 MB"}`
                : "—",
              sub: stats?.gcpSql
                ? `DB "${stats.gcpSql.databaseName}" · Postgres ${stats.gcpSql.postgresVersion} · ${stats.gcpSql.latencyMs}ms`
                : `${stats?.totalRows.toLocaleString() ?? 0} rows · ${dbUsedPct.toFixed(1)}% used`,
              pct: dbUsedPct,
            },
            {
              label: "Google Cloud Storage",
              value: stats?.gcpStorage?.configured
                ? stats.gcpStorage.totalBytes > 0
                  ? `${formatBytes(stats.gcpStorage.totalBytes)} / 5 GB`
                  : "Bucket Active"
                : stats
                  ? `${formatBytes(stats.storageBytes ?? 0)} / 5 GB`
                  : "—",
              sub: stats?.gcpStorage
                ? `${stats.gcpStorage.bucketName} · ${stats.gcpStorage.objectsCount > 0 ? `${stats.gcpStorage.objectsCount} objects` : `Mode: ${stats.gcpStorage.mode.toUpperCase()}`}`
                : "Task images, PPTX/PDF submissions & resumes",
              pct: stats?.gcpStorage?.totalBytes
                ? Math.min(100, (stats.gcpStorage.totalBytes / activeStorageMaxBytes) * 100)
                : 0,
            },
            {
              label: "Supabase Auth (MAU)",
              value: stats
                ? `${(stats.mauThisMonth ?? stats.usersCount).toLocaleString()} / 50,000`
                : "— / 50,000",
              sub: stats
                ? `${stats.usersCount.toLocaleString()} registered users · ${stats.recentRequests?.auth ?? 0} auth reqs`
                : "Google OAuth & Email sign-ins",
              pct: stats
                ? Math.min(100, ((stats.mauThisMonth ?? stats.usersCount) / FREE_PLAN_MAU_MAX) * 100)
                : 0,
            },
            {
              label: "Live Presence & Tasks",
              value: stats?.gcpSql
                ? `${stats.gcpSql.onlineSessions} online · ${stats.gcpSql.activeTasks} tasks`
                : `${stats?.totalRows ?? 0} media records`,
              sub: "Real-time 90s heartbeats & active intern tasks",
              pct: stats?.gcpSql && stats.gcpSql.onlineSessions > 0 ? 15 : 0,
            },
            {
              label: "Query Latency",
              value: stats ? `${stats.latencyMs} ms` : "—",
              sub:
                stats?.status === "healthy"
                  ? "Round-trip database health is optimal"
                  : "Measured via /api/db-status",
              pct: stats ? Math.min(100, Math.round((stats.latencyMs / 2500) * 100)) : 0,
            },
            {
              label: "Data Integrity",
              value: stats ? `${stats.duplicateRows} duplicates` : "—",
              sub:
                stats && stats.duplicateRows === 0
                  ? "Zero duplicate public_id rows detected"
                  : "Duplicate rows can be cleaned below",
              pct: stats && stats.totalRows > 0 ? Math.min(100, (stats.duplicateRows / stats.totalRows) * 100) : 0,
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-neutral-200 bg-neutral-50/70 p-3.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-neutral-700">{item.label}</span>
                <span className="text-xs font-mono font-bold text-neutral-900">{item.value}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${Math.max(item.pct, item.pct > 0 ? 3 : 0)}%` }}
                />
              </div>
              <p className="text-[11px] text-neutral-500">{item.sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Resend & Cloudinary Service Status & Usage */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Resend Status & Daily Usage */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-neutral-800" />
              <h3 className="text-sm font-bold text-neutral-900">Resend Email Service</h3>
            </div>
            {stats?.resend?.status === "healthy" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" />
                Healthy · {stats.resend.domainStatus || "verified"}
              </span>
            )}
            {stats?.resend?.status === "limit_reached" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                <AlertTriangle className="h-3 w-3" />
                Daily Limit Reached
              </span>
            )}
            {(!stats?.resend || stats.resend.status === "unconfigured" || stats.resend.status === "restricted" || stats.resend.status === "error") && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                {stats?.resend?.status === "restricted" ? "Sending-Only Key" : stats?.resend ? "Check Config" : "Via /api/db-status"}
              </span>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-neutral-500">Daily Usage (Today · IST)</span>
              <span className="text-sm font-mono font-bold text-neutral-900">
                {stats?.resend
                  ? `${stats.resend.sentToday} / ${stats.resend.dailyLimit} emails`
                  : "— / 100 emails"}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
              <div
                className={`h-full rounded-full transition-all ${
                  (stats?.resend?.sentToday ?? 0) >= 90
                    ? "bg-red-500"
                    : (stats?.resend?.sentToday ?? 0) >= 70
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}
                style={{
                  width: `${
                    stats?.resend
                      ? Math.min(100, Math.max((stats.resend.sentToday / stats.resend.dailyLimit) * 100, stats.resend.sentToday > 0 ? 3 : 0))
                      : 0
                  }%`,
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 text-center">
            <div className="rounded-lg bg-neutral-50 border border-neutral-100 p-2">
              <p className="text-[10px] text-neutral-500">Delivered Today</p>
              <p className="text-xs font-mono font-bold text-emerald-700 mt-0.5">
                {stats?.resend ? stats.resend.deliveredToday : "—"}
              </p>
            </div>
            <div className="rounded-lg bg-neutral-50 border border-neutral-100 p-2">
              <p className="text-[10px] text-neutral-500">Bounced Today</p>
              <p className="text-xs font-mono font-bold text-red-600 mt-0.5">
                {stats?.resend ? stats.resend.bouncedToday : "—"}
              </p>
            </div>
            <div className="rounded-lg bg-neutral-50 border border-neutral-100 p-2">
              <p className="text-[10px] text-neutral-500">Monthly Cap</p>
              <p className="text-xs font-mono font-bold text-neutral-800 mt-0.5">
                {stats?.resend ? `${stats.resend.monthlyLimit.toLocaleString()}/mo` : "3,000/mo"}
              </p>
            </div>
          </div>
          {stats?.resend?.reason && (
            <p className="text-[11px] text-amber-700">{stats.resend.reason}</p>
          )}
        </div>

        {/* Cloudinary Status & Usage */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-neutral-800" />
              <h3 className="text-sm font-bold text-neutral-900">Cloudinary Media CDN</h3>
            </div>
            {stats?.cloudinary?.cdnStatus === "online" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" />
                CDN Online{stats.cloudinary.cdnLatencyMs ? ` · ${stats.cloudinary.cdnLatencyMs}ms` : ""}
              </span>
            ) : stats?.cloudinary?.cdnStatus === "blocked" ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                <AlertTriangle className="h-3 w-3" />
                Delivery Blocked
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 border border-neutral-200 px-2.5 py-0.5 text-[11px] font-semibold text-neutral-600">
                Cloud: {stats?.cloudinary?.cloudName || import.meta.env["VITE_CLOUDINARY_CLOUD_NAME"] || "nf3aubag"}
              </span>
            )}
          </div>

          {stats?.cloudinary?.hasAdminApiKey && stats.cloudinary.creditsLimit ? (
            <div className="space-y-2">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-neutral-500">
                  Monthly Credits ({stats.cloudinary.plan || "Free"})
                </span>
                <span
                  className={`text-sm font-mono font-bold ${
                    (stats.cloudinary.creditsUsed ?? 0) >= stats.cloudinary.creditsLimit
                      ? "text-red-600"
                      : "text-neutral-900"
                  }`}
                >
                  {(stats.cloudinary.creditsUsed ?? 0).toFixed(2)} / {stats.cloudinary.creditsLimit}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    (stats.cloudinary.creditsUsed ?? 0) >= stats.cloudinary.creditsLimit
                      ? "bg-red-500"
                      : "bg-emerald-500"
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      ((stats.cloudinary.creditsUsed ?? 0) / stats.cloudinary.creditsLimit) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs text-neutral-600 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-medium text-neutral-800">Plan Credits</span>
                <span className="font-mono text-[11px] text-neutral-500">Free Cap: 25 credits / mo</span>
              </div>
              <p className="text-[11px] text-neutral-500">
                Add <code className="font-mono">CLOUDINARY_API_KEY</code> &amp;{" "}
                <code className="font-mono">CLOUDINARY_API_SECRET</code> in Vercel env for live credit &amp; bandwidth meters.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between text-[11px] text-neutral-500 pt-1">
            <span>
              Tracked media rows:{" "}
              <strong className="text-neutral-800">
                {stats?.cloudinary?.trackedAssetsCount ?? "—"}
              </strong>
            </span>
            <a
              href="https://console.cloudinary.com/app/settings/billing/plans"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-neutral-800 hover:underline"
            >
              <span>Cloudinary Billing</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      </div>

      {/* More Options & Maintenance Actions */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-neutral-900">More Options &amp; Tools</h3>
            <p className="text-xs text-neutral-500">
              Clean duplicate records, export a full JSON backup, or open Supabase consoles.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleCleanDuplicates}
            disabled={cleaning || !stats || stats.duplicateRows === 0}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5 text-amber-600" />
            {cleaning
              ? "Cleaning..."
              : `Clean Duplicate Rows (${stats?.duplicateRows ?? 0})`}
          </button>

          <button
            type="button"
            onClick={handleExportBackup}
            disabled={exporting}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-[#1951fc]" />
            {exporting ? "Exporting..." : "Download Full JSON Backup"}
          </button>

          <a
            href={`https://supabase.com/dashboard/project/${projectId}/reports/api-overview`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Supabase Usage &amp; Egress
          </a>

          <a
            href={`https://supabase.com/dashboard/project/${projectId}/sql/new`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open SQL Editor
          </a>

          <a
            href={`https://supabase.com/dashboard/project/${projectId}/editor`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 transition-colors"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Table Editor
          </a>
        </div>
      </div>

      {/* Storage Breakdown by Data Type */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-neutral-700" />
            <h3 className="text-sm font-bold text-neutral-900">
              Storage Breakdown by Table Category
            </h3>
          </div>
          <span className="text-xs text-neutral-400">
            {stats?.breakdown.length ?? 0} categories
          </span>
        </div>

        {!stats || stats.breakdown.length === 0 ? (
          <p className="py-6 text-center text-xs text-neutral-400">
            {loading ? "Loading breakdown..." : "No records found."}
          </p>
        ) : (
          <div className="divide-y divide-neutral-100">
            {stats.breakdown.map((row) => {
              const share =
                stats.estimatedBytes > 0
                  ? Math.min(100, (row.bytes / stats.estimatedBytes) * 100)
                  : 0;
              return (
                <div
                  key={row.resourceType}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono font-semibold text-neutral-900 truncate">
                      {row.resourceType}
                    </span>
                    <span className="rounded bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                      {row.count} {row.count === 1 ? "row" : "rows"}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 sm:w-64">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
                      <div
                        className="h-full rounded-full bg-neutral-800"
                        style={{ width: `${Math.max(share, 2)}%` }}
                      />
                    </div>
                    <span className="w-20 text-right font-mono font-semibold text-neutral-700">
                      {formatBytes(row.bytes)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default AdminDatabaseStatusView;
