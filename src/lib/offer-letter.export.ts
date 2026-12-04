import React from "react";
import { createRoot } from "react-dom/client";
import { toJpeg, toPng } from "html-to-image";
import { jsPDF } from "jspdf";
import type { OfferLetterRecord } from "./offer-letters";
import { sanitizeOfferFilename } from "./offer-letter.utils";

export const OFFER_CANVAS_WIDTH = 864;
export const OFFER_CANVAS_HEIGHT = 1226;
export const OFFER_EXPORT_PNG_WIDTH = 2480;
export const OFFER_EXPORT_PNG_HEIGHT = 3508;

/** Waits for web fonts and all images inside the target document node to finish decoding. */
export async function waitForDocumentAssets(container: HTMLElement): Promise<void> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const images = Array.from(container.querySelectorAll("img"));
  await Promise.all(
    images.map(async (img) => {
      if (!img.complete) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 3000);
          const done = () => {
            clearTimeout(timer);
            resolve();
          };
          img.addEventListener("load", done, { once: true });
          img.addEventListener("error", done, { once: true });
        });
      }
      if (typeof img.decode === "function") {
        await img.decode().catch(() => {});
      }
    })
  );
}

/** Renders the fixed 864x1226 offer letter node into a crisp 2480x3508 PNG data URL. */
export async function renderOfferLetterPngDataUrl(element: HTMLElement): Promise<string> {
  await waitForDocumentAssets(element);
  await inlineDocumentImages(element);
  return toPng(element, {
    width: OFFER_CANVAS_WIDTH,
    height: OFFER_CANVAS_HEIGHT,
    canvasWidth: OFFER_EXPORT_PNG_WIDTH,
    canvasHeight: OFFER_EXPORT_PNG_HEIGHT,
    backgroundColor: "#ffffff",
    pixelRatio: 1,
    cacheBust: false,
    style: {
      transform: "none",
      margin: "0",
      boxShadow: "none",
      border: "none",
    },
  });
}

function triggerDownload(dataUrl: string, filename: string): void {
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/** Downloads a high-resolution 2480x3508 PNG of the offer letter. */
export async function exportOfferLetterPng(
  element: HTMLElement,
  internName: string
): Promise<string> {
  const dataUrl = await renderOfferLetterPngDataUrl(element);
  triggerDownload(dataUrl, sanitizeOfferFilename(internName, "png"));
  return dataUrl;
}

/** Downloads an A4 (210x297 mm) portrait PDF of the offer letter. */
export async function exportOfferLetterPdf(
  element: HTMLElement,
  internName: string
): Promise<void> {
  const dataUrl = await renderOfferLetterPngDataUrl(element);
  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });
  pdf.addImage(dataUrl, "PNG", 0, 0, 210, 297, undefined, "FAST");
  pdf.save(sanitizeOfferFilename(internName, "pdf"));
}

/** Converts relative/http <img> sources inside an element into inlined data URLs so html-to-image never drops images. */
async function inlineDocumentImages(container: HTMLElement): Promise<void> {
  const images = Array.from(container.querySelectorAll("img"));
  await Promise.all(
    images.map(async (img) => {
      const src = img.getAttribute("src") || "";
      if (!src || src.startsWith("data:") || src.startsWith("blob:")) return;
      try {
        const res = await fetch(src, { cache: "force-cache" });
        if (!res.ok) return;
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject());
          reader.onerror = () => reject();
          reader.readAsDataURL(blob);
        });
        img.src = dataUrl;
        if (typeof img.decode === "function") {
          await img.decode().catch(() => {});
        }
      } catch {
        // Keep original src if fetch fails
      }
    })
  );
}

/** Renders an offscreen OfferLetterDocument into a base64-encoded A4 PDF for email attachment. */
export async function generateOfferLetterPdfBase64ForRecord(
  record: OfferLetterRecord
): Promise<{ base64: string; filename: string } | null> {
  if (typeof document === "undefined") return null;
  if (typeof process !== "undefined" && process.env?.["VITEST"]) return null;

  const { OfferLetterDocument } = await import("@/components/admin/OfferLetterDocument");
  const host = document.createElement("div");
  host.style.position = "fixed";
  host.style.left = "-99999px";
  host.style.top = "0";
  host.style.width = `${OFFER_CANVAS_WIDTH}px`;
  host.style.height = `${OFFER_CANVAS_HEIGHT}px`;
  host.style.pointerEvents = "none";
  host.style.opacity = "1";
  document.body.appendChild(host);

  const root = createRoot(host);
  try {
    root.render(React.createElement(OfferLetterDocument, { record }));
    await new Promise<void>((resolve) => setTimeout(resolve, 100));
    const docEl = host.firstElementChild as HTMLElement | null;
    if (!docEl) return null;

    await waitForDocumentAssets(docEl);
    await inlineDocumentImages(docEl);
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const dataUrl = await toJpeg(docEl, {
      width: OFFER_CANVAS_WIDTH,
      height: OFFER_CANVAS_HEIGHT,
      canvasWidth: 1654,
      canvasHeight: 2339,
      backgroundColor: "#ffffff",
      quality: 0.92,
      pixelRatio: 1,
      cacheBust: false,
      style: {
        transform: "none",
        margin: "0",
        boxShadow: "none",
        border: "none",
      },
    });
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });
    pdf.addImage(dataUrl, "JPEG", 0, 0, 210, 297, undefined, "FAST");
    const pdfDataUri = pdf.output("datauristring");
    const base64 = pdfDataUri.split(",")[1];
    if (!base64) return null;
    return {
      base64,
      filename: sanitizeOfferFilename(record.candidateName, "pdf"),
    };
  } catch {
    return null;
  } finally {
    root.unmount();
    if (host.parentNode) host.parentNode.removeChild(host);
  }
}
