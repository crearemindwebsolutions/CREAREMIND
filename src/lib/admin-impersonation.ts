import type { ManagedUser } from "@/lib/admin-users";

const PREVIEW_STORAGE_KEY = "cm_admin_preview_target_v1";
export const ADMIN_PREVIEW_EVENT = "cm-admin-preview-changed";

export interface AdminPreviewTarget {
  targetEmail: string;
  targetName: string;
  targetId: string;
  targetRole: string;
  targetPhone?: string;
  targetJoinedDate?: string;
  targetProvider?: string;
  adminEmail: string;
  startedAt: number;
}

export function getAdminPreviewUser(): AdminPreviewTarget | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PREVIEW_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminPreviewTarget;
    if (!parsed?.targetEmail) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function startAdminPreviewUser(target: ManagedUser, adminEmail: string): void {
  if (typeof window === "undefined") return;
  const payload: AdminPreviewTarget = {
    targetEmail: target.email.trim().toLowerCase(),
    targetName: target.name || target.email,
    targetId: target.id,
    targetRole: target.role,
    targetPhone: target.phone && target.phone !== "—" ? target.phone : undefined,
    targetJoinedDate: target.joinedDate,
    targetProvider: target.provider,
    adminEmail: adminEmail.trim().toLowerCase(),
    startedAt: Date.now(),
  };
  window.sessionStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(payload));
  window.dispatchEvent(new CustomEvent(ADMIN_PREVIEW_EVENT));
}

export function stopAdminPreviewUser(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(PREVIEW_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent(ADMIN_PREVIEW_EVENT));
}

export function isAdminReadOnlyPreview(): boolean {
  return getAdminPreviewUser() !== null;
}
