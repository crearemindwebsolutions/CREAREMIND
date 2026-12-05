/**
 * Shared helpers for reliable soft/hard deletion across Supabase `media` table and localStorage.
 * Tracks deleted IDs locally so stale localStorage entries never resurrect deleted items,
 * and writes unique-keyed cloud tombstones after attempting hard delete.
 */

export function getLocalDeletedIds(storageKey: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export function addLocalDeletedId(storageKey: string, id: string): void {
  if (typeof window === "undefined") return;
  const clean = id.trim();
  if (!clean) return;
  try {
    const next = Array.from(new Set([clean, ...getLocalDeletedIds(storageKey)])).slice(0, 500);
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {}
}

export async function deleteCloudMediaRecord(
  client: { from: (table: string) => any },
  params: {
    publicId: string;
    resourceType: string;
    payload: Record<string, unknown>;
    deletedFilename: string;
  }
): Promise<boolean> {
  try {
    await client.from("media").delete().eq("public_id", params.publicId);
    const { error } = await client.from("media").insert({
      public_id: `${params.publicId}__DEL_${Date.now()}`,
      resource_type: params.resourceType,
      url: JSON.stringify(params.payload),
      original_filename: params.deletedFilename,
    });
    return !error;
  } catch {
    return false;
  }
}
