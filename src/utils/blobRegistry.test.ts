import { describe, it, expect, beforeEach } from 'vitest';
import {
  registerLiveBlobUrl,
  isLiveBlobUrl,
  isOrphanedBlobUrl,
  sanitizeExpiredBlobUrl,
  clearLiveBlobUrlsForTesting,
} from './blobRegistry';

describe('blobRegistry', () => {
  beforeEach(() => {
    clearLiveBlobUrlsForTesting();
  });

  it('recognizes regular URLs as live', () => {
    expect(isLiveBlobUrl('/models/hero.glb')).toBe(true);
    expect(isLiveBlobUrl('https://example.com/asset.glb')).toBe(true);
    expect(isOrphanedBlobUrl('/models/hero.glb')).toBe(false);
  });

  it('marks unregistered blob URLs as orphaned and not live', () => {
    const expiredUrl = 'blob:https://ais-dev-zdw7u2w6uwjoxezplddaxy-19045021743.us-east1.run.app/ba5db018-93fd-488a-ad27-0a3ab3f45c42';
    expect(isLiveBlobUrl(expiredUrl)).toBe(false);
    expect(isOrphanedBlobUrl(expiredUrl)).toBe(true);
    expect(sanitizeExpiredBlobUrl(expiredUrl, '')).toBe('');
  });

  it('recognizes registered blob URLs as live', () => {
    const validUrl = 'blob:http://localhost/active-session-uuid';
    registerLiveBlobUrl(validUrl);
    expect(isLiveBlobUrl(validUrl)).toBe(true);
    expect(isOrphanedBlobUrl(validUrl)).toBe(false);
    expect(sanitizeExpiredBlobUrl(validUrl, '')).toBe(validUrl);
  });
});
