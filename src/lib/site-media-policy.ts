export const SITE_MEDIA_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
} as const;

export const SITE_MEDIA_PREFIX = "site-media/uploads/";

export type SiteMediaContentType = keyof typeof SITE_MEDIA_TYPES;

export function isSiteMediaContentType(value: unknown): value is SiteMediaContentType {
  return typeof value === "string" && Object.hasOwn(SITE_MEDIA_TYPES, value);
}

export function allowedSiteMediaSize(contentType: SiteMediaContentType, size: unknown): size is number {
  const limit = (contentType.startsWith("video/") ? 100 : 25) * 1024 * 1024;
  return typeof size === "number" && Number.isSafeInteger(size) && size > 0 && size <= limit;
}

export function canonicalSiteMediaType(file: Pick<File, "name" | "type" | "size">): SiteMediaContentType {
  const ext = file.name.split(".").pop()?.toLowerCase();
  const contentType = file.type || Object.entries(SITE_MEDIA_TYPES).find(([, extension]) =>
    extension === ext || (extension === "jpg" && ext === "jpeg")
  )?.[0];
  if (!isSiteMediaContentType(contentType)) throw new Error("Choose a JPG, PNG, WebP, GIF, AVIF, MP4, WebM, or MOV file.");
  const expected = SITE_MEDIA_TYPES[contentType];
  if (ext !== expected && !(expected === "jpg" && ext === "jpeg")) {
    throw new Error("The file extension does not match the selected media type.");
  }
  if (!allowedSiteMediaSize(contentType, file.size)) {
    throw new Error(`Choose a nonempty file under ${contentType.startsWith("video/") ? "100 MB" : "25 MB"}.`);
  }
  return contentType;
}

// Browsers reject no-cors requests unless redirects use their default follow mode.
export function siteMediaMultipartRequest(url: string, body: FormData, signal?: AbortSignal): Request {
  return new Request(url, { method: "POST", mode: "no-cors", credentials: "omit", body, signal: signal ?? null });
}
