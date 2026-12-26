/**
 * Session Blob URL Registry
 * Tracks Blob URLs created during the active browser session.
 * 
 * In web browsers, URLs created via `URL.createObjectURL(blob)` are bound strictly
 * to the memory lifecycle of the document that spawned them. When a page is reloaded,
 * closed, or reopened, all previously created Blob URLs are revoked and become invalid.
 * 
 * Attempting to fetch an expired Blob URL causes:
 * "Error: Could not load blob:...: Failed to fetch"
 * 
 * This registry ensures that:
 * 1. Only Blob URLs created in the current page session are queried.
 * 2. Expired / orphaned Blob URLs restored from localStorage / autosaves are detected
 *    and safely sanitized before hitting loaders or render loops.
 */

const liveSessionBlobUrls = new Set<string>();

/**
 * Registers a Blob URL created during this session.
 */
export function registerLiveBlobUrl(url: string): string {
  if (url && typeof url === 'string' && url.startsWith('blob:')) {
    liveSessionBlobUrls.add(url);
  }
  return url;
}

/**
 * Creates and registers a new Blob URL for the given Blob or File.
 */
export function createLiveBlobUrl(blobOrFile: Blob | File): string {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const url = URL.createObjectURL(blobOrFile);
    liveSessionBlobUrls.add(url);
    return url;
  }
  return '';
}

/**
 * Revokes and unregisters a Blob URL.
 */
export function revokeLiveBlobUrl(url: string): void {
  if (url && typeof url === 'string') {
    liveSessionBlobUrls.delete(url);
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revocation errors
      }
    }
  }
}

/**
 * Returns true if the URL is valid to load:
 * - Non-blob URLs (e.g., http, https, relative /models/...) are considered valid.
 * - Blob URLs MUST have been registered in the current page session.
 */
export function isLiveBlobUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  if (!url.startsWith('blob:')) return true;
  return liveSessionBlobUrls.has(url);
}

/**
 * Returns true if the URL is an orphaned/expired Blob URL from a previous session.
 */
export function isOrphanedBlobUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  return url.startsWith('blob:') && !liveSessionBlobUrls.has(url);
}

/**
 * Replaces an orphaned/expired Blob URL with a fallback (or empty string).
 */
export function sanitizeExpiredBlobUrl(url: string | null | undefined, fallback: string = ''): string {
  if (!url || typeof url !== 'string') return fallback;
  if (isOrphanedBlobUrl(url)) {
    return fallback;
  }
  return url;
}

/**
 * Clear registry (useful for unit tests).
 */
export function clearLiveBlobUrlsForTesting(): void {
  liveSessionBlobUrls.clear();
}
