import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Printer, ArrowLeft, Loader2, Download, Image as ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { fetchOfferLetterById, type OfferLetterRecord } from "@/lib/offer-letters";
import { OfferLetterPreview } from "@/components/admin/OfferLetterPreview";
import { exportOfferLetterPdf, exportOfferLetterPng } from "@/lib/offer-letter.export";

export const Route = createFileRoute("/offer-letter")({
  head: () => ({
    meta: [
      { title: "Official Internship Offer Letter — Creare Mind" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PublicOfferLetterPage,
});

function PublicOfferLetterPage() {
  const [record, setRecord] = useState<OfferLetterRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState<"pdf" | "png" | null>(null);
  const docRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id") || "";
    if (!id) {
      setLoading(false);
      return;
    }
    fetchOfferLetterById(id)
      .then((res) => setRecord(res))
      .finally(() => setLoading(false));
  }, []);

  const handleExportPdf = async () => {
    if (!record || !docRef.current) return;
    setExporting("pdf");
    try {
      await exportOfferLetterPdf(docRef.current, record.candidateName);
      toast.success("Downloaded A4 PDF!");
    } catch {
      toast.error("Failed to export PDF.");
    } finally {
      setExporting(null);
    }
  };

  const handleExportPng = async () => {
    if (!record || !docRef.current) return;
    setExporting("png");
    try {
      await exportOfferLetterPng(docRef.current, record.candidateName);
      toast.success("Downloaded high-resolution PNG (2480×3508)!");
    } catch {
      toast.error("Failed to export PNG.");
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] pt-28 pb-20 px-4 sm:px-6 print:bg-white print:pt-0 print:pb-0">
      <div className="mx-auto max-w-[864px] mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to="/careers"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Careers
        </Link>

        {record && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={handleExportPng}
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-60 cursor-pointer"
            >
              <ImageIcon className="h-3.5 w-3.5" />
              {exporting === "png" ? "Exporting..." : "Download PNG"}
            </button>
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
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="mx-auto max-w-md rounded-2xl border border-neutral-200 bg-white p-10 text-center space-y-3">
          <Loader2 className="h-6 w-6 animate-spin mx-auto text-neutral-500" />
          <p className="text-xs text-neutral-500">Verifying official offer letter...</p>
        </div>
      ) : record ? (
        <OfferLetterPreview record={record} documentRef={docRef} />
      ) : (
        <div className="mx-auto max-w-md rounded-2xl border border-neutral-200 bg-white p-8 text-center space-y-3">
          <h2 className="text-base font-bold text-neutral-900">Offer Letter Not Found</h2>
          <p className="text-xs text-neutral-500">
            Please verify the Offer Letter Reference ID in the URL or contact Creare Mind Studio.
          </p>
        </div>
      )}
    </div>
  );
}
