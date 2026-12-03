import React, { useEffect, useRef, useState } from "react";
import type { OfferLetterRecord } from "@/lib/offer-letters";
import { OFFER_CANVAS_HEIGHT, OFFER_CANVAS_WIDTH } from "@/lib/offer-letter.export";
import { OfferLetterDocument } from "./OfferLetterDocument";

interface OfferLetterPreviewProps {
  record: OfferLetterRecord;
  documentRef?: React.RefObject<HTMLDivElement | null>;
}

/**
 * Responsive scaled wrapper around the fixed 864x1226 OfferLetterDocument canvas.
 * Prevents mobile reflow while fitting cleanly inside any preview container.
 */
export function OfferLetterPreview({ record, documentRef }: OfferLetterPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateScale = () => {
      const available = el.clientWidth;
      if (available > 0) {
        setScale(Math.min(1, available / OFFER_CANVAS_WIDTH));
      }
    };

    updateScale();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateScale);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", updateScale);
    return () => window.removeEventListener("resize", updateScale);
  }, []);

  return (
    <div ref={containerRef} className="w-full flex justify-center print:block">
      <div
        className="relative overflow-hidden shadow-md border border-neutral-200 bg-white print:border-0 print:shadow-none print:!w-auto print:!h-auto"
        style={{
          width: `${Math.round(OFFER_CANVAS_WIDTH * scale)}px`,
          height: `${Math.round(OFFER_CANVAS_HEIGHT * scale)}px`,
        }}
      >
        <div
          className="origin-top-left print:!transform-none"
          style={{
            width: `${OFFER_CANVAS_WIDTH}px`,
            height: `${OFFER_CANVAS_HEIGHT}px`,
            transform: `scale(${scale})`,
          }}
        >
          <OfferLetterDocument ref={documentRef} record={record} />
        </div>
      </div>
    </div>
  );
}
