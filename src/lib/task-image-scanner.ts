export const TASK_CODE_REGEX = /\b(GAI|UX|WEB|FE|BE|FS|FL|MOB|AUTO|CM|TSK)[-_ ]?(\d{2,4})\b/i;

export function extractTaskCodeFromText(text: string): string {
  if (!text) return "";
  const match = text.match(TASK_CODE_REGEX);
  if (!match) return "";
  return `${match[1].toUpperCase()}-${match[2]}`;
}

const BOILERPLATE_LINE_RE =
  /^(creare\s*mind|assessment|individual\s*assignment|technical\s*assessment|mandatory\s*requirements|three[- ]day|acceptance\s*checks|suggested\s*tools|difficulty|objective|deliverables|task\s*id|domain)/i;

const DOMAIN_HEADING_RE =
  /^(generative\s*ai|ui\s*\/?\s*ux(\s*design)?|web\s*development|frontend(\s*development)?|backend(\s*development)?|fullstack(\s*development)?|flutter(\s*development)?|mobile\s*app(\s*development)?|ai\s*automations?)$/i;

export function extractTaskTitleFromOcr(text: string, taskCode: string): string {
  if (!text) return "";
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/[|_~]+/g, " ").replace(/\s+/g, " ").trim())
    .filter((line) => line.length >= 3);

  const isUsefulTitleLine = (line: string) => {
    if (!line || line.length < 3 || line.length > 90) return false;
    if (BOILERPLATE_LINE_RE.test(line)) return false;
    if (/^assessment\b.*\bindividual\s*assignment\b/i.test(line)) return false;
    // Skip full paragraph sentences
    if (line.endsWith(".") && line.split(" ").length > 9) return false;
    return true;
  };

  let startIdx = 0;
  if (taskCode) {
    const codeLineIdx = lines.findIndex((line) =>
      line.toUpperCase().replace(/[_ ]+/g, "-").includes(taskCode)
    );
    if (codeLineIdx >= 0) {
      const sameLineRest = lines[codeLineIdx]
        .replace(TASK_CODE_REGEX, "")
        .replace(/\b(assessment|individual\s*assignment)\b/gi, "")
        .replace(/^[:\-\s·•|]+|[:\-\s·•|]+$/g, "")
        .trim();
      if (isUsefulTitleLine(sameLineRest) && !DOMAIN_HEADING_RE.test(sameLineRest)) {
        return sameLineRest.slice(0, 80);
      }
      startIdx = codeLineIdx + 1;
    }
  }

  let domainFallback = "";
  for (let i = startIdx; i < Math.min(lines.length, startIdx + 5); i++) {
    const candidate = lines[i];
    if (!isUsefulTitleLine(candidate)) continue;
    if (DOMAIN_HEADING_RE.test(candidate)) {
      if (!domainFallback) domainFallback = candidate;
      continue;
    }
    return candidate.slice(0, 80);
  }
  return domainFallback.slice(0, 80);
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
  maxWidth = 1080,
  quality = 0.78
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

  // Compact top 22% header crop capped at 900px wide for fast, non-laggy OCR
  const headerCanvas = document.createElement("canvas");
  const cropH = Math.max(1, Math.round(img.height * 0.22));
  const ocrScale = img.width > 900 ? 900 / img.width : img.width < 750 ? 750 / img.width : 1;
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
  indexOffset = 0,
  sharedWorker?: { recognize: (img: HTMLCanvasElement) => Promise<{ data?: { text?: string } }> }
): Promise<ScannedTaskImageResult> {
  const fromFilename = extractTaskCodeFromText(file.name.replace(/\.[^.]+$/, ""));
  const { dataUrl, headerCanvas } = await compressTaskImageFile(file);

  let taskCode = fromFilename;
  let suggestedTitle = "";
  let scanSource: "filename" | "ocr" | "manual" = fromFilename ? "filename" : "manual";

  if (headerCanvas && typeof window !== "undefined") {
    try {
      let ocrText = "";
      if (sharedWorker) {
        const result = await sharedWorker.recognize(headerCanvas);
        ocrText = result?.data?.text || "";
      } else {
        const tesseract = await import("tesseract.js");
        const result = await tesseract.recognize(headerCanvas, "eng");
        ocrText = result?.data?.text || "";
      }

      const ocrCode = extractTaskCodeFromText(ocrText);
      if (!taskCode && ocrCode) {
        taskCode = ocrCode;
        scanSource = "ocr";
      }
      const ocrTitle = extractTaskTitleFromOcr(ocrText, taskCode || ocrCode);
      if (ocrTitle) {
        suggestedTitle = ocrTitle;
      }
    } catch (err) {
      console.warn("[task-image-scanner] OCR failed:", err);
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

export async function scanTaskImageBatch(
  files: File[],
  indexStart = 0,
  onProgress?: (done: number, total: number) => void
): Promise<ScannedTaskImageResult[]> {
  let worker: Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>> | null = null;
  if (typeof window !== "undefined" && files.length > 0) {
    try {
      const { createWorker } = await import("tesseract.js");
      worker = await createWorker("eng");
    } catch (err) {
      console.warn("[task-image-scanner] Worker init failed:", err);
      worker = null;
    }
  }

  const results: ScannedTaskImageResult[] = [];
  try {
    for (let i = 0; i < files.length; i++) {
      const res = await scanAndCompressTaskImage(
        files[i],
        indexStart + i,
        worker ?? undefined
      );
      results.push(res);
      onProgress?.(i + 1, files.length);
      // Yield to browser paint loop so the UI never freezes on large batches
      if (typeof window !== "undefined") {
        await new Promise((r) => window.setTimeout(r, 0));
      }
    }
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }
  return results;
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
