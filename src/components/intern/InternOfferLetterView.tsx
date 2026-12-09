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
}

/** Intern-only view displaying their own issued Offer Letters with A4 preview, PDF & PNG export. */
export function InternOfferLetterView({ profile, preferredOfferId }: InternOfferLetterViewProps) {
  const [offers, setOffers] = useState<OfferLetterRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<"pdf" | "png" | null>(null);
  const [accepting, setAccepting] = useState(false);
  const docRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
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
        .finally(() => {
          if (active) setLoading(false);
        });
    };

    setLoading(true);
    load();

    const channel = supabasePublic
      .channel(`intern_offer_sync_${(profile.email || "guest").replace(/[^a-z0-9]/g, "_")}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "media" },
        (payload) => {
          const rec = payload.new as { resource_type?: string } | undefined;
          if (rec?.resource_type === "intern_offer_letter") {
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
      <div className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-700">
              <CheckCircle2 className="h-3 w-3" />
              {activeOffer.status || "issued"}
            </span>
            <span className="font-mono text-[11px] font-semibold text-neutral-600">
              Offer ID: {activeOffer.id}
            </span>
            <span className="text-[11px] text-neutral-400">
              Issue Date: {activeOffer.issuedDate}
            </span>
            {activeOffer.acceptedByIntern && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                <CheckCircle2 className="h-3 w-3" />
                Offer Accepted
              </span>
            )}
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-neutral-900 flex items-center gap-2">
            <Award className="h-5 w-5 text-[#8B122B]" />
            Internship Offer Letter — {activeOffer.roleTitle}
          </h2>
          <p className="text-xs text-neutral-500">
            {activeOffer.duration} ({activeOffer.startDate} – {activeOffer.endDate}) ·{" "}
            {activeOffer.workMode}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            onClick={handleExportPng}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-60 cursor-pointer"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            {exporting === "png" ? "Exporting..." : "Download PNG"}
          </button>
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
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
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
