import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Printer, ArrowLeft, ShieldCheck, Loader2 } from "lucide-react";
import { fetchOfferLetterById, type OfferLetterRecord } from "@/lib/offer-letters";
import { OfferLetterDocument } from "@/components/admin/OfferLetterDocument";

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

  return (
    <div className="min-h-screen bg-[#FAF8F5] pt-28 pb-20 px-4 sm:px-6 print:bg-white print:pt-0 print:pb-0">
      <div className="mx-auto max-w-3xl mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to="/careers"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Careers
        </Link>

        {record && (
          <div className="flex items-center gap-2">
            <Link
              to="/auth"
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
              Login to Intern Workspace
            </Link>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-neutral-900 px-4 py-2 text-xs font-semibold text-white hover:bg-neutral-800 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Download / Print PDF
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
        <OfferLetterDocument record={record} />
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
