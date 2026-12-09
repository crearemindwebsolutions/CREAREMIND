import React, { useEffect, useMemo, useState } from "react";
import {
  Layers,
  Plus,
  Search,
  RefreshCw,
  Edit3,
  Trash2,
  X,
  Lock,
  Unlock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Star,
} from "lucide-react";
import { toast } from "sonner";
import { FernlyRiseTitle } from "@/components/admin/corbel-theme";
import {
  type ManagedInternDomain,
  buildDefaultManagedDomains,
  countApplicationsByDomain,
  fetchManagedDomainsFromCloud,
  saveManagedDomainsToCloud,
  getStoredApplicationPortalOpen,
  fetchApplicationPortalOpenFromCloud,
  saveApplicationPortalOpenToCloud,
  APPLICATION_PORTAL_EVENT,
} from "@/lib/intern-domains";
import { normalizeDomain, type InternshipApplication } from "@/lib/intern-applications";
import { recordAdminLog } from "@/lib/admin-logs";

interface AdminManageDomainsViewProps {
  domains: ManagedInternDomain[];
  applications: InternshipApplication[];
  onDomainsChange: (next: ManagedInternDomain[]) => void;
  adminEmail: string;
}

export function AdminManageDomainsView({
  domains,
  applications,
  onDomainsChange,
  adminEmail,
}: AdminManageDomainsViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "OPEN" | "FULL" | "PAUSED">("ALL");
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [portalOpen, setPortalOpen] = useState<boolean>(() => getStoredApplicationPortalOpen());
  const [togglingPortal, setTogglingPortal] = useState(false);

  useEffect(() => {
    let active = true;
    fetchApplicationPortalOpenFromCloud()
      .then((open) => {
        if (active) setPortalOpen(open);
      })
      .catch(() => {});
    const onPortalEvent = (e: Event) => {
      if (e instanceof CustomEvent && typeof e.detail === "boolean") {
        setPortalOpen(e.detail);
      }
    };
    window.addEventListener(APPLICATION_PORTAL_EVENT, onPortalEvent);
    return () => {
      active = false;
      window.removeEventListener(APPLICATION_PORTAL_EVENT, onPortalEvent);
    };
  }, []);

  // Add / Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDomain, setEditingDomain] = useState<ManagedInternDomain | null>(null);
  const [formName, setFormName] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formMaxApps, setFormMaxApps] = useState<string>("");
  const [formIsOpen, setFormIsOpen] = useState(true);
  const [formFeatured, setFormFeatured] = useState(false);
  const [formBadge, setFormBadge] = useState("");

  const appCounts = useMemo(() => countApplicationsByDomain(applications), [applications]);

  const enriched = useMemo(() => {
    return domains.map((d) => {
      const count = appCounts.get(normalizeDomain(d.name)) || 0;
      const maxCap = d.maxApplications !== null && d.maxApplications > 0 ? d.maxApplications : null;
      const isFull = maxCap !== null && count >= maxCap;
      const status: "PAUSED" | "FULL" | "OPEN" = !d.isOpen ? "PAUSED" : isFull ? "FULL" : "OPEN";
      const pct = maxCap !== null ? Math.min(100, Math.round((count / maxCap) * 100)) : 0;
      return { domain: d, count, maxCap, isFull, status, pct };
    });
  }, [domains, appCounts]);

  const openCount = enriched.filter((e) => e.status === "OPEN").length;
  const fullCount = enriched.filter((e) => e.status === "FULL").length;
  const pausedCount = enriched.filter((e) => e.status === "PAUSED").length;

  const filtered = enriched.filter((e) => {
    if (statusFilter !== "ALL" && e.status !== statusFilter) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      e.domain.name.toLowerCase().includes(q) ||
      (e.domain.description || "").toLowerCase().includes(q) ||
      (e.domain.badge || "").toLowerCase().includes(q)
    );
  });

  const persistDomains = async (next: ManagedInternDomain[], logAction: string, logDetail: string) => {
    onDomainsChange(next);
    setSaving(true);
    const ok = await saveManagedDomainsToCloud(next);
    setSaving(false);
    recordAdminLog(adminEmail, logAction, "Users", logDetail);
    if (!ok) {
      toast.warning("Saved locally, but cloud sync failed.");
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const [live, livePortalOpen] = await Promise.all([
        fetchManagedDomainsFromCloud(),
        fetchApplicationPortalOpenFromCloud(),
      ]);
      onDomainsChange(live);
      setPortalOpen(livePortalOpen);
      toast.success(`Synced ${live.length} domain(s)`);
    } catch {
      toast.error("Failed to sync domains");
    } finally {
      setRefreshing(false);
    }
  };

  const handleTogglePortal = async () => {
    const nextOpen = !portalOpen;
    setPortalOpen(nextOpen);
    setTogglingPortal(true);
    const ok = await saveApplicationPortalOpenToCloud(nextOpen);
    setTogglingPortal(false);
    recordAdminLog(
      adminEmail,
      nextOpen ? "Enabled Application Form" : "Disabled Application Form",
      "Users",
      nextOpen
        ? "Re-opened internship applications on Careers & Application pages"
        : "Closed all internship applications on Careers & Application pages"
    );
    if (!ok) {
      toast.warning("Saved locally, but cloud sync failed.");
      return;
    }
    toast.success(
      nextOpen
        ? "Application form enabled on Careers & Application pages."
        : "Application form disabled — all applications now show Application Closed."
    );
  };

  const openAddModal = () => {
    setEditingDomain(null);
    setFormName("");
    setFormDescription("");
    setFormMaxApps("");
    setFormIsOpen(true);
    setFormFeatured(false);
    setFormBadge("");
    setModalOpen(true);
  };

  const openEditModal = (d: ManagedInternDomain) => {
    setEditingDomain(d);
    setFormName(d.name);
    setFormDescription(d.description || "");
    setFormMaxApps(d.maxApplications && d.maxApplications > 0 ? String(d.maxApplications) : "");
    setFormIsOpen(d.isOpen);
    setFormFeatured(Boolean(d.featured));
    setFormBadge(d.badge || "");
    setModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName) {
      toast.error("Domain name is required.");
      return;
    }

    const duplicate = domains.some(
      (d) => normalizeDomain(d.name) === normalizeDomain(cleanName) && d.id !== editingDomain?.id
    );
    if (duplicate) {
      toast.error(`Domain "${cleanName}" already exists.`);
      return;
    }

    const parsedCap = Number(formMaxApps.trim());
    const maxApplications =
      formMaxApps.trim() !== "" && Number.isFinite(parsedCap) && parsedCap > 0
        ? Math.floor(parsedCap)
        : null;

    if (editingDomain) {
      const next = domains.map((d) =>
        d.id === editingDomain.id
          ? {
              ...d,
              name: cleanName,
              description: formDescription.trim(),
              maxApplications,
              isOpen: formIsOpen,
              featured: formFeatured,
              badge: formBadge.trim(),
              updatedAt: Date.now(),
            }
          : d
      );
      await persistDomains(
        next,
        "Updated Internship Domain",
        `Updated domain "${cleanName}" (max: ${maxApplications ?? "Unlimited"}, open: ${formIsOpen})`
      );
      toast.success(`Updated "${cleanName}"`);
    } else {
      const newDom: ManagedInternDomain = {
        id: `dom-${Date.now()}-${cleanName.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
        name: cleanName,
        description: formDescription.trim(),
        maxApplications,
        isOpen: formIsOpen,
        featured: formFeatured,
        badge: formBadge.trim(),
        updatedAt: Date.now(),
      };
      const next = [newDom, ...domains];
      await persistDomains(
        next,
        "Added Internship Domain",
        `Added domain "${cleanName}" (max: ${maxApplications ?? "Unlimited"})`
      );
      toast.success(`Added "${cleanName}"`);
    }

    setModalOpen(false);
  };

  const handleQuickMaxChange = async (d: ManagedInternDomain, rawVal: string) => {
    const trimmed = rawVal.trim();
    const num = Number(trimmed);
    const maxApplications =
      trimmed !== "" && Number.isFinite(num) && num > 0 ? Math.floor(num) : null;
    const next = domains.map((item) =>
      item.id === d.id ? { ...item, maxApplications, updatedAt: Date.now() } : item
    );
    await persistDomains(
      next,
      "Updated Domain Slot Cap",
      `Set max applications for ${d.name} to ${maxApplications ?? "Unlimited"}`
    );
  };

  const handleBoostSlots = async (d: ManagedInternDomain, delta: number) => {
    const currentCount = appCounts.get(normalizeDomain(d.name)) || 0;
    const base = d.maxApplications && d.maxApplications > 0 ? d.maxApplications : currentCount;
    const nextCap = Math.max(1, base + delta);
    const next = domains.map((item) =>
      item.id === d.id ? { ...item, maxApplications: nextCap, updatedAt: Date.now() } : item
    );
    await persistDomains(
      next,
      "Increased Domain Slots",
      `Updated ${d.name} max applications to ${nextCap}`
    );
    toast.success(`${d.name} max cap set to ${nextCap}`);
  };

  const handleToggleOpen = async (d: ManagedInternDomain) => {
    const nextOpen = !d.isOpen;
    const next = domains.map((item) =>
      item.id === d.id ? { ...item, isOpen: nextOpen, updatedAt: Date.now() } : item
    );
    await persistDomains(
      next,
      nextOpen ? "Opened Domain" : "Paused Domain",
      `${nextOpen ? "Opened" : "Paused"} applications for ${d.name}`
    );
    toast.success(`${d.name} ${nextOpen ? "opened" : "paused"}`);
  };

  const handleToggleFeatured = async (d: ManagedInternDomain) => {
    const nextFeatured = !d.featured;
    const next = domains.map((item) =>
      item.id === d.id ? { ...item, featured: nextFeatured, updatedAt: Date.now() } : item
    );
    await persistDomains(
      next,
      "Toggled Featured Domain",
      `${nextFeatured ? "Featured" : "Unfeatured"} ${d.name}`
    );
  };

  const handleDelete = async (d: ManagedInternDomain) => {
    if (!confirm(`Remove domain "${d.name}" from the internship application page?`)) return;
    const next = domains.filter((item) => item.id !== d.id);
    await persistDomains(next, "Removed Internship Domain", `Removed domain "${d.name}"`);
    toast.success(`Removed "${d.name}"`);
  };

  const handleBulkToggleAll = async (open: boolean) => {
    const next = domains.map((d) => ({ ...d, isOpen: open, updatedAt: Date.now() }));
    await persistDomains(
      next,
      open ? "Opened All Domains" : "Paused All Domains",
      `Set all ${domains.length} domains to ${open ? "Open" : "Paused"}`
    );
    toast.success(open ? "All domains opened" : "All domains paused");
  };

  const handleResetDefaults = async () => {
    if (!confirm("Reset domains to the default list? Custom caps and domains will be replaced.")) return;
    const defaults = buildDefaultManagedDomains();
    await persistDomains(defaults, "Reset Default Domains", "Reset internship domains to defaults");
    toast.success("Restored default domains");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fy-soft)] border border-[var(--fy-400)]/35 px-2.5 py-0.5 text-[10px] font-semibold text-[var(--fy-text)] mb-1.5">
            <Layers className="h-3 w-3" />
            APPLICATION CONTROLS · MANAGE DOMAIN
          </div>
          <div className="mt-1">
            <FernlyRiseTitle text="Manage Internship Domains" />
          </div>
          <p className="text-xs text-neutral-500 mt-0.5">
            Add, edit, remove, pause, or set max application caps per domain. Full domains automatically show "Slots Filled" and disable on /internship-apply.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing || saving ? "animate-spin" : ""}`} />
            Sync
          </button>
          <button
            type="button"
            onClick={() => handleBulkToggleAll(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <Unlock className="h-3.5 w-3.5" />
            Open All
          </button>
          <button
            type="button"
            onClick={() => handleBulkToggleAll(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-100 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" />
            Pause All
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-50 cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={handleTogglePortal}
            disabled={togglingPortal}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-60 ${
              portalOpen
                ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                : "border-emerald-200 bg-emerald-600 text-white hover:bg-emerald-700"
            }`}
          >
            {portalOpen ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            {portalOpen ? "Disable Application Form" : "Enable Application Form"}
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-neutral-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Domain
          </button>
        </div>
      </div>

      {!portalOpen && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-rose-800">
            <Lock className="h-4 w-4 text-rose-600 shrink-0" />
            <span>
              <strong>Application Closed Mode Active:</strong> The internship application form and all Career page applications are currently closed and displaying <strong>&ldquo;Application Closed&rdquo;</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={handleTogglePortal}
            disabled={togglingPortal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 cursor-pointer shrink-0"
          >
            <Unlock className="h-3.5 w-3.5" />
            Enable Applications
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-400">Total Domains</p>
          <p className="text-2xl font-bold text-neutral-900 mt-1">{domains.length}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-emerald-700">Open for Intake</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1">{openCount}</p>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-red-700">Slots Filled</p>
          <p className="text-2xl font-bold text-red-700 mt-1">{fullCount}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
          <p className="text-[11px] font-mono uppercase tracking-wider text-amber-700">Paused</p>
          <p className="text-2xl font-bold text-amber-700 mt-1">{pausedCount}</p>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-neutral-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search domains by name, description, or badge..."
            className="w-full rounded-lg border border-neutral-200 bg-white py-2 pl-8.5 pr-3 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
          />
        </div>
        {(["ALL", "OPEN", "FULL", "PAUSED"] as const).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
              statusFilter === st
                ? "border-neutral-900 bg-neutral-900 text-white"
                : "border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50"
            }`}
          >
            {st === "ALL"
              ? `All (${domains.length})`
              : st === "OPEN"
              ? `Open (${openCount})`
              : st === "FULL"
              ? `Slots Filled (${fullCount})`
              : `Paused (${pausedCount})`}
          </button>
        ))}
      </div>

      {/* Domain List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-12 text-center">
          <Layers className="h-9 w-9 text-neutral-300 mx-auto mb-2.5" />
          <p className="text-sm font-semibold text-neutral-800">No domains match your filter</p>
          <p className="text-xs text-neutral-500 mt-1">
            Click "Add Domain" above to create a new internship domain.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {filtered.map(({ domain: d, count, maxCap, status, pct }) => (
            <div
              key={d.id}
              className={`rounded-xl border bg-white p-4 space-y-3 transition-colors ${
                status === "FULL"
                  ? "border-red-200 bg-red-50/10"
                  : status === "PAUSED"
                  ? "border-amber-200 bg-amber-50/10"
                  : "border-neutral-200"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-neutral-900 truncate">{d.name}</h4>
                    {d.badge && (
                      <span className="rounded-full bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                        {d.badge}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                        status === "OPEN"
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : status === "FULL"
                          ? "bg-red-50 text-red-700 border-red-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                      }`}
                    >
                      {status === "OPEN" ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : status === "FULL" ? (
                        <AlertTriangle className="h-3 w-3" />
                      ) : (
                        <Lock className="h-3 w-3" />
                      )}
                      {status === "OPEN" ? "Open" : status === "FULL" ? "Slots Filled" : "Paused"}
                    </span>
                  </div>
                  {d.description && (
                    <p className="text-xs text-neutral-500 mt-1 line-clamp-2">{d.description}</p>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleFeatured(d)}
                    title={d.featured ? "Remove featured star" : "Mark as featured"}
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      d.featured
                        ? "border-amber-200 bg-amber-50 text-amber-600"
                        : "border-neutral-200 text-neutral-400 hover:text-neutral-700"
                    }`}
                  >
                    <Star className={`h-3.5 w-3.5 ${d.featured ? "fill-amber-500" : ""}`} />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(d)}
                    title="Edit Domain"
                    className="p-1.5 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(d)}
                    title="Remove Domain"
                    className="p-1.5 rounded-lg border border-neutral-200 text-neutral-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Applications Progress */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-500">Applications Received</span>
                  <span className="font-mono font-semibold text-neutral-900">
                    {count} / {maxCap !== null ? maxCap : "Unlimited"}
                  </span>
                </div>
                {maxCap !== null && (
                  <div className="h-1.5 w-full rounded-full bg-neutral-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        status === "FULL"
                          ? "bg-red-500"
                          : pct >= 80
                          ? "bg-amber-500"
                          : "bg-emerald-500"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>

              {/* Quick Slot & Status Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-neutral-100">
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] font-medium text-neutral-500">Max Cap:</label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Unlimited"
                    defaultValue={maxCap ?? ""}
                    key={`${d.id}-${maxCap ?? "inf"}`}
                    onBlur={(e) => {
                      const val = e.target.value;
                      const currentStr = maxCap !== null ? String(maxCap) : "";
                      if (val !== currentStr) {
                        handleQuickMaxChange(d, val);
                      }
                    }}
                    className="w-24 rounded-md border border-neutral-200 px-2 py-1 text-xs font-mono text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
                  />
                  <button
                    type="button"
                    onClick={() => handleBoostSlots(d, 5)}
                    className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-1 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
                    title="Increase max cap by +5"
                  >
                    +5
                  </button>
                  {maxCap !== null && (
                    <button
                      type="button"
                      onClick={() => handleQuickMaxChange(d, "")}
                      className="rounded-md border border-neutral-200 bg-white px-2 py-1 text-[11px] text-neutral-500 hover:text-neutral-900 cursor-pointer"
                      title="Remove cap (Unlimited)"
                    >
                      ∞
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleToggleOpen(d)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold border cursor-pointer transition-colors ${
                    d.isOpen
                      ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                      : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  }`}
                >
                  {d.isOpen ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                  {d.isOpen ? "Pause Domain" : "Reopen Domain"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Domain Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-xs grid place-items-center p-4">
          <form
            onSubmit={handleSaveModal}
            className="w-full max-w-md rounded-2xl bg-white border border-neutral-200 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-neutral-900">
                {editingDomain ? `Edit Domain: ${editingDomain.name}` : "Add New Internship Domain"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-neutral-700">Domain Name *</label>
                <input
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="e.g. Cloud & DevOps"
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="font-semibold text-neutral-700">Max Applications Cap</label>
                <input
                  type="number"
                  min={1}
                  value={formMaxApps}
                  onChange={(e) => setFormMaxApps(e.target.value)}
                  placeholder="Leave blank for Unlimited"
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
                />
                <p className="text-[11px] text-neutral-400 mt-1">
                  Once applications reach this number, the domain is disabled and marked "Slots Filled" on /internship-apply.
                </p>
              </div>

              <div>
                <label className="font-semibold text-neutral-700">Badge (Optional)</label>
                <input
                  value={formBadge}
                  onChange={(e) => setFormBadge(e.target.value)}
                  placeholder="e.g. Popular, New, Fast-Track"
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="font-semibold text-neutral-700">Short Description (Optional)</label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Brief focus areas or stack details..."
                  className="mt-1 w-full rounded-lg border border-neutral-200 px-3 py-2 text-xs text-neutral-900 focus:border-neutral-900 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsOpen}
                    onChange={(e) => setFormIsOpen(e.target.checked)}
                    className="rounded border-neutral-300"
                  />
                  <span className="font-medium text-neutral-800">Open for Applications</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formFeatured}
                    onChange={(e) => setFormFeatured(e.target.checked)}
                    className="rounded border-neutral-300"
                  />
                  <span className="font-medium text-neutral-800">Featured</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-neutral-200 px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 cursor-pointer"
              >
                {editingDomain ? "Save Changes" : "Add Domain"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
