import { createLiveBlobUrl } from './blobRegistry';

/**
 * Stored Asset File representation in IndexedDB.
 * Holds the raw binary ArrayBuffer of user-imported files (models, textures, audio).
 */
export interface StoredAssetFile {
  id: string; // Unique file key / asset ID
  name: string;
  mimeType: string;
  buffer: ArrayBuffer;
  size: number;
  updatedAt: number;
}

const DB_NAME = 'stellar-engine-asset-files';
const STORE_NAME = 'asset_files';
const DB_VERSION = 1;

// In-memory fallback for environments without IndexedDB (e.g. unit tests, headless SSR)
const memoryFileStore = new Map<string, StoredAssetFile>();

/**
 * Opens or upgrades the IndexedDB database for persistent asset file storage.
 */
function openAssetDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
      return reject(new Error('IndexedDB is not available in this environment'));
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Helper to safely extract an ArrayBuffer from a File or Blob.
 */
export async function readBlobAsArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') {
    return blob.arrayBuffer();
  }
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

/**
 * Determines a fallback MIME type based on file name extension.
 */
export function getMimeTypeForFilename(name: string): string {
  const lower = name.toLowerCase();
  if (lower.endsWith('.glb')) return 'model/gltf-binary';
  if (lower.endsWith('.gltf')) return 'model/gltf+json';
  if (lower.endsWith('.obj')) return 'text/plain';
  if (lower.endsWith('.fbx')) return 'application/octet-stream';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  return 'application/octet-stream';
}

/**
 * Stores a raw ArrayBuffer in IndexedDB `asset_files` table.
 */
export async function saveAssetBuffer(
  id: string,
  buffer: ArrayBuffer,
  name: string,
  mimeType?: string,
  source?: Blob
): Promise<{ fileKey: string; liveUrl: string }> {
  const finalMime = mimeType || getMimeTypeForFilename(name);
  const record: StoredAssetFile = {
    id,
    name,
    mimeType: finalMime,
    buffer,
    size: buffer.byteLength,
    updatedAt: Date.now(),
  };

  try {
    const db = await openAssetDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      req.onerror = () => reject(req.error);
    });
  } catch (error) {
    if (typeof window !== 'undefined' && !import.meta.env.TEST) throw error;
    // Fall back to in-memory store
    memoryFileStore.set(id, record);
  }

  // Create fresh live Blob URL and register with session registry
  const blob = source ?? new Blob([buffer], { type: finalMime });
  const liveUrl = createLiveBlobUrl(blob);

  return { fileKey: id, liveUrl };
}

/**
 * Reads a File or Blob, stores its raw ArrayBuffer in IndexedDB, and returns the fileKey + active Blob URL.
 */
export async function saveAssetFile(
  id: string,
  fileOrBlob: File | Blob,
  fileName?: string
): Promise<{ fileKey: string; liveUrl: string; size: number; mimeType: string }> {
  const name = fileName || (fileOrBlob instanceof File ? fileOrBlob.name : 'asset');
  const mimeType = fileOrBlob.type || getMimeTypeForFilename(name);
  const buffer = await readBlobAsArrayBuffer(fileOrBlob);

  const { fileKey, liveUrl } = await saveAssetBuffer(id, buffer, name, mimeType, fileOrBlob);

  return {
    fileKey,
    liveUrl,
    size: buffer.byteLength,
    mimeType,
  };
}

/**
 * Retrieves a stored asset file record by its fileKey/ID.
 */
export async function getAssetFile(id: string): Promise<StoredAssetFile | null> {
  try {
    const db = await openAssetDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(memoryFileStore.get(id) || null);
    });
  } catch {
    return memoryFileStore.get(id) || null;
  }
}

/**
 * Deletes a stored asset file record by its fileKey/ID.
 */
export async function deleteAssetFile(id: string): Promise<void> {
  memoryFileStore.delete(id);
  try {
    const db = await openAssetDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore in non-IDB environments
  }
}

/**
 * Retrieves all stored asset file records from IndexedDB.
 */
export async function getAllAssetFiles(): Promise<StoredAssetFile[]> {
  try {
    const db = await openAssetDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve(Array.from(memoryFileStore.values()));
    });
  } catch {
    return Array.from(memoryFileStore.values());
  }
}

/**
 * Restores all cached asset files into fresh session Blob URLs.
 * Returns a Map mapping `fileKey -> liveBlobUrl`.
 */
export async function restoreAllAssetFiles(): Promise<Map<string, string>> {
  const files = await getAllAssetFiles();
  const urlMap = new Map<string, string>();

  for (const file of files) {
    if (file.buffer && file.buffer.byteLength > 0) {
      try {
        const blob = new Blob([file.buffer], { type: file.mimeType || 'application/octet-stream' });
        const liveUrl = createLiveBlobUrl(blob);
        urlMap.set(file.id, liveUrl);
      } catch (err) {
        console.warn(`[AssetFileManager] Failed to restore Blob for "${file.name}":`, err);
      }
    }
  }

  return urlMap;
}

/**
 * Clear file store (useful for tests).
 */
export async function clearAssetFilesForTesting(): Promise<void> {
  memoryFileStore.clear();
  try {
    const db = await openAssetDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore
  }
}
