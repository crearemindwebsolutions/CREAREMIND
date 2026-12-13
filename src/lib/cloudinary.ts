import { supabase } from "@/integrations/supabase/client";
import { supabasePublic as publicSupabase } from "@/lib/supabase-public";
import { SITE_MEDIA_PREFIX, SITE_MEDIA_TYPES, canonicalSiteMediaType } from "@/lib/site-media-policy";

export interface MediaRecord {
  id: string;
  user_id: string | null;
  url: string;
  public_id: string;
  resource_type: string;
  format: string | null;
  bytes: number | null;
  original_filename: string | null;
  created_at: string;
}

const LOCAL_STORAGE_MEDIA_KEY = "creare_uploaded_media_v1";
const LOCAL_STORAGE_DELETED_KEY = "creare_deleted_media_ids_v1";

export const LEGACY_AI_BLACKLISTED_IDS = [
  "gm33q3bquos8hs0fwrzo",
  "kwkab3etojeikeclxnx5",
  "jum4pj3cdzvninwtdvfp",
  "kwfqzovj8xfkvvph1z1y",
  "ow7c0uatyd1bx6hl7skg",
  "qhs7uxfjnmhclfsvl92g",
  "vlln111ls8isi7ydnxpe",
  "frzn8lxk1eefwk2yplhp",
  "hero-v1",
  "hero-v2",
  "hero-v3",
  "hero-1",
  "hero-2",
  "hero-3",
  "hero-library",
];

export const isLegacyBlacklisted = (idOrUrl?: string | null): boolean => {
  if (!idOrUrl || typeof idOrUrl !== "string") return false;
  return LEGACY_AI_BLACKLISTED_IDS.some((bad) => idOrUrl.includes(bad));
};

export function getDeletedMediaKeys(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_DELETED_KEY);
    const arr: string[] = raw ? JSON.parse(raw) : [];
    return new Set(arr);
  } catch {
    return new Set();
  }
}

export function saveDeletedMediaKey(key: string): void {
  if (typeof window === "undefined" || !key) return;
  try {
    const current = getDeletedMediaKeys();
    current.add(key);
    localStorage.setItem(LOCAL_STORAGE_DELETED_KEY, JSON.stringify(Array.from(current)));
  } catch (err) {
    console.warn("Could not save to deleted media cache:", err);
  }
}

export function saveDeletedMediaKeysBatch(keys: string[]): void {
  if (typeof window === "undefined" || !keys.length) return;
  try {
    const current = getDeletedMediaKeys();
    for (const k of keys) {
      if (k) current.add(k);
    }
    localStorage.setItem(LOCAL_STORAGE_DELETED_KEY, JSON.stringify(Array.from(current)));
  } catch (err) {
    console.warn("Could not save batch to deleted media cache:", err);
  }
}

export function getLocalMedia(): MediaRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_MEDIA_KEY);
    const list: MediaRecord[] = raw ? JSON.parse(raw) : [];
    const deleted = getDeletedMediaKeys();
    return list.filter(
      (m) =>
        (m.resource_type === "image" || m.resource_type === "video") &&
        m.url &&
        m.url.startsWith("http") &&
        !m.public_id?.startsWith("CREARE_") &&
        !m.public_id?.startsWith("GLOBAL_") &&
        !deleted.has(m.id) &&
        !deleted.has(m.url) &&
        !deleted.has(m.public_id) &&
        !isLegacyBlacklisted(m.id) &&
        !isLegacyBlacklisted(m.url) &&
        !isLegacyBlacklisted(m.public_id) &&
        m.resource_type !== "deleted" &&
        !m.public_id?.startsWith("DELETED:")
    );
  } catch {
    return [];
  }
}

export function saveLocalMedia(record: MediaRecord): void {
  if (typeof window === "undefined") return;
  try {
    const deleted = getDeletedMediaKeys();
    if (
      deleted.has(record.id) ||
      deleted.has(record.url) ||
      deleted.has(record.public_id) ||
      record.resource_type === "deleted" ||
      record.public_id?.startsWith("DELETED:")
    ) {
      return;
    }
    const current = getLocalMedia();
    const updated = [record, ...current.filter((m) => m.url !== record.url && m.public_id !== record.public_id)];
    localStorage.setItem(LOCAL_STORAGE_MEDIA_KEY, JSON.stringify(updated.slice(0, 200)));
  } catch (err) {
    console.warn("Could not save to local media cache:", err);
  }
}

export function saveLocalMediaBatch(records: MediaRecord[]): void {
  if (typeof window === "undefined" || !records.length) return;
  try {
    const deleted = getDeletedMediaKeys();
    const current = getLocalMedia().filter(
      (m) => !deleted.has(m.id) && !deleted.has(m.url) && !deleted.has(m.public_id)
    );
    const map = new Map<string, MediaRecord>();
    for (const r of current) map.set(r.url, r);
    for (const r of records) {
      if (
        !deleted.has(r.id) &&
        !deleted.has(r.url) &&
        !deleted.has(r.public_id) &&
        r.resource_type !== "deleted" &&
        !r.public_id?.startsWith("DELETED:")
      ) {
        map.set(r.url, r);
      }
    }
    const merged = Array.from(map.values()).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
    localStorage.setItem(LOCAL_STORAGE_MEDIA_KEY, JSON.stringify(merged.slice(0, 200)));
  } catch (err) {
    console.warn("Could not save batch to local media cache:", err);
  }
}

export function removeLocalMedia(idOrUrl: string): void {
  if (typeof window === "undefined") return;
  try {
    saveDeletedMediaKey(idOrUrl);
    const current = getLocalMedia();
    const updated = current.filter((m) => m.id !== idOrUrl && m.url !== idOrUrl && m.public_id !== idOrUrl);
    localStorage.setItem(LOCAL_STORAGE_MEDIA_KEY, JSON.stringify(updated));
  } catch (err) {
    console.warn("Could not remove from local media cache:", err);
  }
}

const ALLOWED_UPLOAD_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

const BLOCKED_UPLOAD_EXTENSIONS = new Set([
  "svg",
  "html",
  "htm",
  "js",
  "mjs",
  "cjs",
  "ts",
  "tsx",
  "jsx",
  "exe",
  "bat",
  "cmd",
  "ps1",
  "sh",
  "php",
  "py",
]);

const MAX_IMAGE_OR_PDF_BYTES = 25 * 1024 * 1024; // 25 MB
const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB

/** Validates file extension, MIME type, and size before uploading site media. */
export function validateMediaUploadFile(file: File): void {
  if (!file || typeof file.name !== "string") {
    throw new Error("Invalid file provided.");
  }
  const ext = file.name.split(".").pop()?.toLowerCase() || "";
  if (BLOCKED_UPLOAD_EXTENSIONS.has(ext) || file.type === "image/svg+xml") {
    throw new Error(`Unsupported or unsafe file type (.${ext || "unknown"}).`);
  }
  if (file.type && !ALLOWED_UPLOAD_MIME_TYPES.has(file.type)) {
    throw new Error(`Unsupported MIME type (${file.type}). Allowed: JPG, PNG, WebP, GIF, AVIF, MP4, WebM, MOV, PDF.`);
  }
  const isVideo = file.type.startsWith("video/");
  const maxBytes = isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_OR_PDF_BYTES;
  if (file.size <= 0 || file.size > maxBytes) {
    throw new Error(`File size must be between 1 byte and ${isVideo ? "100 MB" : "25 MB"}.`);
  }
}

async function requestSiteMedia<T>(token: string, body: object): Promise<T> {
  const response = await fetch("/api/site-media-upload", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || "Google Cloud upload could not be confirmed.");
  return result as T;
}

export async function uploadAndSaveMedia(file: File, _userId?: string | null): Promise<MediaRecord> {
  validateMediaUploadFile(file);
  const contentType = canonicalSiteMediaType(file);
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Sign in to the admin console again before uploading media.");

  const grant = await requestSiteMedia<{ action: string; fields: Record<string, string>; receipt: string }>(token, {
    action: "create", contentType, size: file.size,
  });
  const target = new URL(grant.action);
  if (target.origin !== "https://storage.googleapis.com" || !/^\/[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$/.test(target.pathname)) {
    throw new Error("Unexpected Google Cloud upload destination.");
  }
  const form = new FormData();
  for (const [key, value] of Object.entries(grant.fields)) form.append(key, value);
  form.append("file", file, file.name);
  // A browser can send an ordinary multipart POST to the bucket without enabling broader
  // cross-origin reads. Since the response is opaque, check the actual stored object before saving.
  await fetch(target.href, {
    method: "POST",
    mode: "no-cors",
    credentials: "omit",
    redirect: "error",
    body: form,
    signal: AbortSignal.timeout(240000),
  });
  const verified = await requestSiteMedia<{ publicUrl: string; objectKey: string }>(token, {
    action: "verify", receipt: grant.receipt,
  });
  if (!verified.objectKey.startsWith(SITE_MEDIA_PREFIX) || verified.publicUrl !== `${target.href}/${verified.objectKey}`) {
    throw new Error("Google Cloud returned an unexpected file location.");
  }
  const metadata = {
    public_id: verified.objectKey,
    resource_type: contentType.startsWith("video/") ? "video" : "image",
    url: verified.publicUrl,
    original_filename: file.name,
  };
  const { data: row, error } = await publicSupabase.from("media").insert(metadata).select().single();
  if (error || !row?.id) throw new Error("The file reached Google Cloud but could not be saved in the media catalog.");
  const record: MediaRecord = {
    ...metadata,
    id: row.id,
    created_at: row.created_at,
    user_id: null,
    format: SITE_MEDIA_TYPES[contentType],
    bytes: file.size,
  };
  saveLocalMedia(record);
  return record;
}

/**
 * Upload multiple files in batch with progress reporting and isolated error handling.
 * Allows uploading dozens of images/videos seamlessly without failing the entire batch.
 */
export async function uploadMultipleMedia(
  files: File[],
  userId?: string | null,
  onProgress?: (completed: number, total: number, currentFileName: string) => void
): Promise<{ successes: MediaRecord[]; failures: { fileName: string; error: string }[] }> {
  const successes: MediaRecord[] = [];
  const failures: { fileName: string; error: string }[] = [];

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    if (onProgress) {
      onProgress(i, files.length, file.name);
    }

    try {
      const record = await uploadAndSaveMedia(file, userId);
      successes.push(record);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Upload error";
      failures.push({ fileName: file.name, error: msg });
    }
  }

  if (onProgress) {
    onProgress(files.length, files.length, "");
  }

  if (successes.length > 0) {
    saveLocalMediaBatch(successes);
  }

  return { successes, failures };
}

/**
 * Fetch all media items from Supabase database.
 * Uses publicSupabase to bypass authenticated RLS filtering so all uploaded demo & user media
 * are always returned to the admin console. Seamlessly merges with local fallback cache and
 * strictly excludes any deleted media or tombstones.
 */
export async function fetchUserMedia(userId?: string | null): Promise<MediaRecord[]> {
  const localItems = getLocalMedia();
  const deletedSet = getDeletedMediaKeys();

  try {
    // 1. Fetch strictly images and videos from publicSupabase (all media is visible)
    const { data, error } = await publicSupabase
      .from("media")
      .select("id, public_id, resource_type, url, original_filename, created_at")
      .in("resource_type", ["image", "video", "deleted"])
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      console.warn("Supabase query returned error, serving local cached media:", error.message);
      return localItems.filter(
        (m) =>
          (m.resource_type === "image" || m.resource_type === "video") &&
          m.url &&
          m.url.startsWith("http") &&
          !m.public_id?.startsWith("CREARE_") &&
          !m.public_id?.startsWith("GLOBAL_") &&
          !deletedSet.has(m.id) &&
          !deletedSet.has(m.url) &&
          !deletedSet.has(m.public_id) &&
          m.resource_type !== "deleted" &&
          !m.public_id?.startsWith("DELETED:")
      );
    }

    const rawItems: MediaRecord[] = data || [];

    // 2. Extract all tombstones from database
    const newlyDiscoveredDeleted: string[] = [];
    for (const item of rawItems) {
      const isTombstone =
        item.resource_type === "deleted" ||
        item.public_id?.startsWith("DELETED:") ||
        item.url?.startsWith("https://deleted.crearemind.com/");

      if (isTombstone) {
        if (item.original_filename) {
          deletedSet.add(item.original_filename);
          newlyDiscoveredDeleted.push(item.original_filename);
        }
        if (item.public_id?.startsWith("DELETED:")) {
          const targetId = item.public_id.replace(/^DELETED:/, "");
          deletedSet.add(targetId);
          newlyDiscoveredDeleted.push(targetId);
        }
        if (item.url && !item.url.startsWith("https://deleted.crearemind.com/")) {
          deletedSet.add(item.url);
          newlyDiscoveredDeleted.push(item.url);
        }
      }
    }

    if (newlyDiscoveredDeleted.length > 0) {
      saveDeletedMediaKeysBatch(newlyDiscoveredDeleted);
    }

    // 3. Filter DB items to strictly include valid images/videos and exclude non-media/tombstones
    const isCleanItem = (m: MediaRecord) =>
      (m.resource_type === "image" || m.resource_type === "video") &&
      m.url &&
      m.url.startsWith("http") &&
      !m.public_id?.startsWith("CREARE_") &&
      !m.public_id?.startsWith("GLOBAL_") &&
      !deletedSet.has(m.id) &&
      !deletedSet.has(m.url) &&
      !deletedSet.has(m.public_id) &&
      !isLegacyBlacklisted(m.id) &&
      !isLegacyBlacklisted(m.url) &&
      !isLegacyBlacklisted(m.public_id) &&
      m.resource_type !== "deleted" &&
      m.resource_type !== "site_config" &&
      !m.public_id?.startsWith("DELETED:") &&
      !m.url?.startsWith("https://deleted.crearemind.com/");

    const cleanDbItems = rawItems.filter(isCleanItem);
    const cleanLocalItems = localItems.filter(isCleanItem);

    // 4. Merge items cleanly without deleted media
    const combined = [...cleanDbItems];
    const existingUrls = new Set(combined.map((m) => m.url));

    for (const item of cleanLocalItems) {
      if (!existingUrls.has(item.url)) {
        combined.push(item);
        existingUrls.add(item.url);
      }
    }

    const sorted = combined.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    // 5. Save only clean items to localStorage cache
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(LOCAL_STORAGE_MEDIA_KEY, JSON.stringify(sorted.slice(0, 200)));
      } catch (err) {
        console.warn("Could not save clean media cache:", err);
      }
    }

    return sorted;
  } catch (err) {
    console.warn("Exception fetching media from Supabase, serving local cached media:", err);
    return localItems.filter(
      (m) =>
        !deletedSet.has(m.id) &&
        !deletedSet.has(m.url) &&
        !deletedSet.has(m.public_id) &&
        m.resource_type !== "deleted" &&
        !m.public_id?.startsWith("DELETED:")
    );
  }
}

/**
 * Delete a media item record from Supabase and local cache.
 * Records a durable tombstone so that even upon hard browser refreshes or
 * visits across devices, the item is guaranteed to never resurrect.
 */
export async function deleteMediaRecord(
  mediaId: string,
  mediaUrl?: string | null,
  publicId?: string | null
): Promise<void> {
  // 1. Instantly register in local deleted blacklist
  saveDeletedMediaKey(mediaId);
  if (mediaUrl) saveDeletedMediaKey(mediaUrl);
  if (publicId) saveDeletedMediaKey(publicId);

  // 2. Remove from local storage array
  removeLocalMedia(mediaId);
  if (mediaUrl) removeLocalMedia(mediaUrl);
  if (publicId) removeLocalMedia(publicId);

  // 3. Persist tombstone into Supabase database (anon insert is allowed by RLS)
  try {
    await publicSupabase.from("media").insert({
      url: mediaUrl || `https://deleted.crearemind.com/${mediaId}`,
      public_id: `DELETED:${mediaId}`,
      resource_type: "deleted",
      original_filename: mediaId,
    });
  } catch (err) {
    console.warn("Could not record media tombstone in Supabase:", err);
  }

  // 4. Also attempt direct delete on Supabase in case table permissions allow it
  try {
    await publicSupabase.from("media").delete().eq("id", mediaId);
  } catch (err) {
    console.warn("Could not delete from Supabase media table:", err);
  }
}

/**
 * Persist site content globally to Supabase cloud database so edits in /admin
 * are immediately visible to all visitors and live on production domains.
 */
let cachedSiteContent: any | null = null;
let cachedSiteContentAt = 0;
let inFlightSiteContent: Promise<any | null> | null = null;
const SITE_CONTENT_TTL_MS = 5 * 60 * 1000;

export async function syncSiteContentToCloud(content: any): Promise<boolean> {
  try {
    const serialized = JSON.stringify(content);
    // Delete previous config rows
    await publicSupabase.from("media").delete().eq("public_id", "GLOBAL_SITE_CONTENT_CONFIG_V1");
    // Insert new global config row
    const { error } = await publicSupabase.from("media").insert({
      public_id: "GLOBAL_SITE_CONTENT_CONFIG_V1",
      resource_type: "site_config",
      url: serialized,
      original_filename: `config_${Date.now()}`,
    });
    if (error) {
      console.warn("Supabase site content sync error:", error.message);
      return false;
    }
    cachedSiteContent = content;
    cachedSiteContentAt = Date.now();
    return true;
  } catch (err) {
    console.warn("Failed to sync site content to Supabase cloud:", err);
    return false;
  }
}

/**
 * Fetch the latest globally published site content from Supabase database.
 * Deduplicates concurrent calls and caches for 5 minutes to minimize egress & log ingestion.
 */
export async function fetchSiteContentFromCloud(): Promise<any | null> {
  const now = Date.now();
  if (cachedSiteContent && now - cachedSiteContentAt < SITE_CONTENT_TTL_MS) {
    return cachedSiteContent;
  }
  if (inFlightSiteContent) {
    return inFlightSiteContent;
  }

  inFlightSiteContent = (async () => {
    try {
      const { data, error } = await publicSupabase
        .from("media")
        .select("url, created_at")
        .eq("public_id", "GLOBAL_SITE_CONTENT_CONFIG_V1")
        .order("created_at", { ascending: false })
        .limit(1);

      if (!error && data && data.length > 0 && data[0]?.url) {
        const parsed = JSON.parse(data[0].url);
        cachedSiteContent = parsed;
        cachedSiteContentAt = Date.now();
        return parsed;
      }
    } catch (err) {
      console.warn("Could not fetch global site content from Supabase cloud:", err);
    } finally {
      inFlightSiteContent = null;
    }
    return null;
  })();

  return inFlightSiteContent;
}

