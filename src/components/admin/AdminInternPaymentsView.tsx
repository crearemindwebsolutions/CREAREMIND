import React, { useState } from "react";
import {
  Copy,
  ExternalLink,
  Eye,
  QrCode,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  fetchApplicationsFromCloud,
  type InternshipApplication,
} from "@/lib/intern-applications";

interface AdminInternPaymentsViewProps {
  applications: InternshipApplication[];
  onApplicationsChange: (next: InternshipApplication[]) => void;
  onOpenApplications?: () => void;
}

export function AdminInternPaymentsView({
  applications,
  onApplicationsChange,
  onOpenApplications,
}: AdminInternPaymentsViewProps) {
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [previewProof, setPreviewProof] = useState<InternshipApplication | null>(null);

  const paymentApps = applications.filter(
    (app) => Boolean(app.paymentReferenceId?.trim() || app.paymentScreenshotUrl?.trim())
  );

  const filtered = paymentApps.filter((app) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      app.fullName.toLowerCase().includes(q) ||
      app.email.toLowerCase().includes(q) ||
      app.id.toLowerCase().includes(q) ||
      (app.paymentReferenceId || "").toLowerCase().includes(q) ||
      app.domain.toLowerCase().includes(q)
    );
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      const live = await fetchApplicationsFromCloud();
      onApplicationsChange(live);
      toast.success("Synced intern payment records");
    } catch {
      toast.error("Failed to sync intern payments");
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider text-emerald-700">
            <QrCode className="h-3 w-3" />
            UPI Payment Verification
          </span>
          <h2 className="mt-1.5 text-xl font-bold tracking-tight text-neutral-900">
            Intern Payments ({paymentApps.length})
          </h2>
          <p className="text-xs text-neutral-500">
            Review UTR / Reference IDs and payment screenshots uploaded by internship applicants.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Sync
          </button>
          {onOpenApplications && (
            <button
              type="button"
              onClick={onOpenApplications}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B122B] hover:bg-[#730E23] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Open Applications
            </button>
          )}
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-neutral-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by intern name, email, domain, or UTR ID..."
          className="w-full rounded-xl border border-neutral-200 bg-white pl-10 pr-4 py-2.5 text-xs text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:border-neutral-900"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-12 text-center">
          <QrCode className="h-8 w-8 text-neutral-300 mx-auto mb-2.5" />
          <p className="text-sm font-semibold text-neutral-800">No intern payment submissions found</p>
          <p className="text-xs text-neutral-500 mt-1">
            Payment screenshots and UTR reference IDs submitted on /internship-apply will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((app) => (
            <div
              key={app.id}
              className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-2xs flex flex-col sm:flex-row gap-4 justify-between"
            >
              <div className="space-y-2 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-bold text-neutral-400">{app.id}</span>
                  <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-[10px] font-semibold text-neutral-700">
                    {app.domain}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      app.status === "Approved as Intern"
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-amber-50 text-amber-700 border border-amber-200"
                    }`}
                  >
                    {app.status}
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-neutral-900 truncate">{app.fullName}</h4>
                  <p className="text-xs text-neutral-500 truncate">{app.email} · {app.contactNumber}</p>
                  <p className="text-[11px] text-neutral-400 mt-0.5">{app.createdAt}</p>
                </div>

                {app.paymentReferenceId && (
                  <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1">
                    <span className="font-mono text-xs font-bold text-emerald-900">
                      UTR: {app.paymentReferenceId}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(app.paymentReferenceId || "");
                        toast.success("Copied UTR Reference ID");
                      }}
                      className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                      title="Copy UTR Reference ID"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {app.paymentScreenshotUrl && (
                <div className="shrink-0 flex sm:flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewProof(app)}
                    className="group relative h-24 w-24 rounded-xl overflow-hidden border border-neutral-200 bg-neutral-50 cursor-pointer"
                  >
                    <img
                      src={app.paymentScreenshotUrl}
                      alt={`Payment screenshot by ${app.fullName}`}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                    />
                    <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity grid place-items-center text-white">
                      <Eye className="h-4 w-4" />
                    </span>
                  </button>
                  <a
                    href={app.paymentScreenshotUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-600 hover:text-neutral-900"
                  >
                    <span>Open</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {previewProof && previewProof.paymentScreenshotUrl && (
        <div
          className="fixed inset-0 z-50 bg-neutral-900/60 backdrop-blur-xs grid place-items-center p-4"
          onClick={() => setPreviewProof(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white border border-neutral-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">
                  Payment Screenshot — {previewProof.fullName}
                </h3>
                <p className="text-xs text-neutral-500 font-mono">
                  UTR: {previewProof.paymentReferenceId || "N/A"} · {previewProof.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden border border-neutral-200 bg-neutral-50">
              <img
                src={previewProof.paymentScreenshotUrl}
                alt={`Payment screenshot by ${previewProof.fullName}`}
                className="max-h-[68vh] w-full object-contain mx-auto"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
