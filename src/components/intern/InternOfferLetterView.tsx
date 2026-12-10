import React, { useEffect, useRef, useState } from "react";
import { Award, CheckCircle2, Download, FileCheck2, Image as ImageIcon, Loader2, Lock, Printer } from "lucide-react";
import { toast } from "sonner";
import {
  computeProfileCompletion,
  buildAcceptedInternSnapshot,
  type InternProfile,
} from "@/lib/intern-data";
import {
  fetchOfferLettersForIntern,
  acceptOfferLetterByIntern,
  type OfferLetterRecord,
} from "@/lib/offer-letters";
import { supabasePublic } from "@/lib/supabase-public";
import { OfferLetterPreview } from "@/components/admin/OfferLetterPreview";
import { exportOfferLetterPdf, exportOfferLetterPng } from "@/lib/offer-letter.export";
import { FernlyRiseTitle } from "./fernly-theme";

interface InternOfferLetterViewProps {
  profile: InternProfile;
  preferredOfferId?: string;
  onOfferAccepted?: (offer: OfferLetterRecord) => void;
}

/** Intern-only view displaying their own issued Offer Letters with A4 preview, PDF & PNG export. */
export function InternOfferLetterView({ profile, preferredOfferId, onOfferAccepted }: InternOfferLetterViewProps) {
  const [offers, setOffers] = useState<OfferLetterRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<"pdf" | "png" | null>(null);
  const [accepting, setAccepting] = useState(false);
  const docRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      const safetyTimer = window.setTimeout(() => {
        if (active) setLoading(false);
      }, 4000);
      fetchOfferLettersForIntern(profile.email, profile.id)
        .then((list) => {
          if (!active) return;
          setOffers(list);
          const preferred =
            (preferredOfferId && list.find((o) => o.id === preferredOfferId)) ||
            list.find((o) => o.domain?.toLowerCase() === profile.department?.toLowerCase()) ||
            list[0];
          if (preferred) setSelectedId((prev) => (prev && list.some((o) => o.id === prev) ? prev : preferred.id));
        })
        .catch(() => {})
        .finally(() => {
          window.clearTimeout(safetyTimer);
          if (active) setLoading(false);
        });
    };

    setLoading(true);
    load();

    const cleanEmail = (profile.email || "").trim().toLowerCase();
    const channel = supabasePublic
      .channel(`intern_offer_sync_${(profile.email || "guest").replace(/[^a-z0-9]/g, "_")}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "media" },
        (payload) => {
          const rec = payload.new as { resource_type?: string; original_filename?: string } | undefined;
          if (
            rec?.resource_type === "intern_offer_letter" &&
            (!cleanEmail || !rec.original_filename || rec.original_filename.trim().toLowerCase() === cleanEmail)
          ) {
            load();
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabasePublic.removeChannel(channel);
    };
  }, [profile.email, profile.id]);

  const activeOffer = offers.find((o) => o.id === selectedId) || offers[0] || null;

  const handleExportPdf = async () => {
    if (!activeOffer || !docRef.current) return;
    setExporting("pdf");
    try {
      await exportOfferLetterPdf(docRef.current, activeOffer.candidateName);
      toast.success("Downloaded Offer Letter PDF!");
    } catch {
      toast.error("Failed to download PDF.");
    } finally {
      setExporting(null);
    }
  };

  const handleExportPng = async () => {
    if (!activeOffer || !docRef.current) return;
    setExporting("png");
    try {
      await exportOfferLetterPng(docRef.current, activeOffer.candidateName);
      toast.success("Downloaded Offer Letter PNG!");
    } catch {
      toast.error("Failed to download PNG.");
    } finally {
      setExporting(null);
    }
  };

  const { completionPct, missingLabels, hasAvatar } = computeProfileCompletion(profile);
  const canAcceptOffer = completionPct === 100 && hasAvatar;

  const handleAcceptOffer = async () => {
    if (!activeOffer || accepting || activeOffer.acceptedByIntern) return;
    if (!canAcceptOffer) {
      toast.error(
        `Complete 100% Profile Strength & set your Profile Image in Profile tab first (${missingLabels.slice(0, 3).join(", ")}).`
      );
      return;
    }
    setAccepting(true);
    try {
      const updated = await acceptOfferLetterByIntern(
        activeOffer.id,
        buildAcceptedInternSnapshot(profile),
        activeOffer
      );
      if (updated) {
        setOffers((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
        onOfferAccepted?.(updated);
        toast.success("Offer letter accepted! Saved to Approved Interns in Admin Panel.");
      }
    } catch {
      toast.error("Failed to accept offer letter.");
    } finally {
      setAccepting(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center space-y-3">
        <Loader2 className="h-6 w-6 animate-spin mx-auto text-neutral-500" />
        <p className="text-xs text-neutral-500">Loading your official offer letter...</p>
      </div>
    );
  }

  if (!activeOffer) {
    return (
      <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-12 text-center space-y-2">
        <FileCheck2 className="h-9 w-9 text-neutral-300 mx-auto" />
        <h3 className="text-sm font-bold text-neutral-900">No Issued Offer Letter Yet</h3>
        <p className="text-xs text-neutral-500 max-w-md mx-auto">
          Once an administrator publishes your official Internship Offer Letter for{" "}
          <span className="font-mono font-semibold">{profile.email}</span>, it will appear here
          for preview and download.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 w-full">
      <div className="mb-1 print:hidden">
        <FernlyRiseTitle text="Offer Letter" />
        <p className="mt-1.5 text-sm text-[var(--muted-foreground)]">
          Preview and download your official Creare Mind Internship Offer Letter.
        </p>
      </div>
      {/* Header Summary Card */}
      <div className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] text-neutral-500">
              {activeOffer.id}
            </span>
            {activeOffer.acceptedByIntern ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" />
                Accepted
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                Pending Acceptance
              </span>
            )}
          </div>
          <h2 className="text-base sm:text-lg font-bold text-neutral-900 truncate">
            {activeOffer.roleTitle}
          </h2>
          <p className="text-xs text-neutral-500">
            {[
              activeOffer.workMode,
              activeOffer.startDate &&
              activeOffer.endDate &&
              activeOffer.startDate !== "—" &&
              activeOffer.endDate !== "—"
                ? `${activeOffer.startDate} – ${activeOffer.endDate}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {offers.length > 1 && (
            <select
              value={activeOffer.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-800"
            >
              {offers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.id} ({o.roleTitle})
                </option>
              ))}
            </select>
          )}
          {!activeOffer.acceptedByIntern && (
            <button
              type="button"
              disabled={accepting || !canAcceptOffer}
              onClick={handleAcceptOffer}
              title={
                canAcceptOffer
                  ? "Accept Offer Letter"
                  : `Complete 100% Profile Strength & Profile Image in Profile tab first (${completionPct}%)`
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white ${
                canAcceptOffer
                  ? "bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  : "bg-neutral-400 cursor-not-allowed opacity-80"
              }`}
            >
              {accepting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : !canAcceptOffer ? (
                <Lock className="h-3.5 w-3.5" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              {accepting
                ? "Accepting..."
                : canAcceptOffer
                ? "Accept Offer Letter"
                : `Complete Profile (${completionPct}%)`}
            </button>
          )}
          <button
            type="button"
            disabled={exporting !== null}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting === "pdf" ? "Exporting..." : "Download PDF"}
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={handleExportPng}
            title="Download PNG"
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 disabled:opacity-60 cursor-pointer"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            {exporting === "png" ? "..." : "PNG"}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            title="Print Offer Letter"
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            Print
          </button>
        </div>
      </div>

      {/* Responsive Fixed-Canvas A4 Preview */}
      <OfferLetterPreview record={activeOffer} documentRef={docRef} />
    </div>
  );
}
