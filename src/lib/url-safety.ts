/**
 * Sanitizes user-supplied external URLs to block javascript:, data:, vbscript:,
 * and file: protocol XSS vectors before rendering in <a href>.
 */
export function sanitizeExternalUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F\s]+/g, " ").trim();
  if (!cleaned) return undefined;

  const compact = cleaned.replace(/\s+/g, "").toLowerCase();
  if (
    compact.startsWith("javascript:") ||
    compact.startsWith("vbscript:") ||
    compact.startsWith("data:") ||
    compact.startsWith("file:")
  ) {
    return undefined;
  }

  if (
    compact.startsWith("https://") ||
    compact.startsWith("http://") ||
    compact.startsWith("mailto:")
  ) {
    return cleaned;
  }

  // Reject any other explicit unknown scheme (e.g., custom:foo)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(compact)) {
    return undefined;
  }

  // Bare domain like "github.com/username"
  return `https://${cleaned}`;
}
