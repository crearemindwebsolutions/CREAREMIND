export const TASK_CODE_REGEX = /\b(GAI|UX|WEB|FE|BE|FS|FL|MOB|AUTO|CM|TSK)[-_ ]?(\d{2,4})\b/i;

export function extractTaskCodeFromText(text: string): string {
  if (!text) return "";
  const match = text.match(TASK_CODE_REGEX);
  if (!match) return "";
  return `${match[1].toUpperCase()}-${match[2]}`;
}

export function extractTaskTitleFromOcr(text: string, taskCode: string): string {
  if (!text) return "";
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/[|_~]+/g, " ").replace(/\s+/g, " ").trim())
    .filter((line) => line.length >= 4);

  if (taskCode) {
    const codeLineIdx = lines.findIndex((line) =>
      line.toUpperCase().replace(/[_ ]+/g, "-").includes(taskCode)
    );
    if (codeLineIdx >= 0) {
      const sameLineRest = lines[codeLineIdx]
        .replace(TASK_CODE_REGEX, "")
        .replace(/^[:\-\s·•]+/, "")
        .trim();
      if (sameLineRest.length >= 4 && !/^(creare\s*mind|task|id|difficulty|domain)/i.test(sameLineRest)) {
        return sameLineRest.slice(0, 80);
      }
      const nextLine = lines[codeLineIdx + 1];
      if (nextLine && nextLine.length >= 4 && !/^(creare\s*mind|difficulty|objective|deliverables)/i.test(nextLine)) {
        return nextLine.slice(0, 80);
      }
    }
  }
  return "";
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Failed to load image ${file.name}`));
    };
    img.src = url;
  });
}

export async function compressTaskImageFile(
  file: File,
  maxWidth = 1280,
  quality = 0.82
): Promise<{ dataUrl: string; width: number; height: number; headerCanvas?: HTMLCanvasElement }> {
  if (typeof document === "undefined") {
    throw new Error("Image compression requires a browser environment");
  }
  const img = await loadImageElement(file);
  const scale = img.width > maxWidth ? maxWidth / img.width : 1;
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context unavailable");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let dataUrl = canvas.toDataURL("image/webp", quality);
  if (!dataUrl.startsWith("data:image/webp")) {
    dataUrl = canvas.toDataURL("image/jpeg", quality);
  }

  // Prepare an upscaled high-contrast header crop (top 45%) for fast & accurate OCR of Task ID
  const headerCanvas = document.createElement("canvas");
  const cropH = Math.max(1, Math.round(img.height * 0.45));
  const ocrScale = img.width < 1200 ? 1200 / img.width : 1;
  headerCanvas.width = Math.max(1, Math.round(img.width * ocrScale));
  headerCanvas.height = Math.max(1, Math.round(cropH * ocrScale));
  const hCtx = headerCanvas.getContext("2d");
  if (hCtx) {
    hCtx.fillStyle = "#ffffff";
    hCtx.fillRect(0, 0, headerCanvas.width, headerCanvas.height);
    hCtx.drawImage(img, 0, 0, img.width, cropH, 0, 0, headerCanvas.width, headerCanvas.height);
  }

  return { dataUrl, width, height, headerCanvas };
}

export interface ScannedTaskImageResult {
  imageId: string;
  fileName: string;
  dataUrl: string;
  taskCode: string;
  suggestedTitle: string;
  scanSource: "filename" | "ocr" | "manual";
}

export async function scanAndCompressTaskImage(
  file: File,
  indexOffset = 0
): Promise<ScannedTaskImageResult> {
  const fromFilename = extractTaskCodeFromText(file.name.replace(/\.[^.]+$/, ""));
  const { dataUrl, headerCanvas } = await compressTaskImageFile(file);

  let taskCode = fromFilename;
  let suggestedTitle = "";
  let scanSource: "filename" | "ocr" | "manual" = fromFilename ? "filename" : "manual";

  if (!taskCode && headerCanvas && typeof window !== "undefined") {
    try {
      const tesseract = await import("tesseract.js");
      const result = await tesseract.recognize(headerCanvas, "eng");
      const ocrText = result?.data?.text || "";
      const ocrCode = extractTaskCodeFromText(ocrText);
      if (ocrCode) {
        taskCode = ocrCode;
        suggestedTitle = extractTaskTitleFromOcr(ocrText, ocrCode);
        scanSource = "ocr";
      }
    } catch {
      // OCR unavailable or failed — admin can still fill Task ID manually
    }
  }

  const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "_");
  if (!suggestedTitle) {
    suggestedTitle = taskCode ? `Task ${taskCode}` : baseName.replace(/_/g, " ").trim() || "Assigned Task";
  }

  const imageId = `${(taskCode || baseName || "TASK").replace(/[^a-zA-Z0-9_-]/g, "")}_${Date.now().toString(36)}_${indexOffset}`;

  return {
    imageId,
    fileName: file.name,
    dataUrl,
    taskCode,
    suggestedTitle,
    scanSource,
  };
}

const ZIP_IMAGE_EXT_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
};

export async function extractTaskImagesFromZip(zipFile: File): Promise<File[]> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(zipFile);

  const imageEntries = Object.values(zip.files)
    .filter((entry) => {
      if (entry.dir) return false;
      const cleanPath = entry.name.replace(/\\/g, "/");
      if (cleanPath.startsWith("__MACOSX/") || cleanPath.includes("/__MACOSX/")) return false;
      const base = cleanPath.split("/").pop() || "";
      if (!base || base.startsWith("._") || base.startsWith(".")) return false;
      const ext = base.split(".").pop()?.toLowerCase() || "";
      return Boolean(ZIP_IMAGE_EXT_MIME[ext]);
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  const extracted: File[] = [];
  for (const entry of imageEntries) {
    const base = entry.name.replace(/\\/g, "/").split("/").pop() || "task-image.png";
    const ext = base.split(".").pop()?.toLowerCase() || "png";
    const mime = ZIP_IMAGE_EXT_MIME[ext] || "image/png";
    const blob = await entry.async("blob");
    extracted.push(new File([blob], base, { type: mime }));
  }

  return extracted;
}
