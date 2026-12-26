import { validateProject } from '../projectFile';
import { SerializationManager } from '../../utils/SerializationManager';

const WORKSPACE_DB_NAME = 'stellar-engine-workspace-db';
const WORKSPACE_STORE_NAME = 'workspace_store';

const openWorkspaceDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported'));
    }
    const request = indexedDB.open(WORKSPACE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(WORKSPACE_STORE_NAME)) {
        db.createObjectStore(WORKSPACE_STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const previousKey = 'stellar-engine-previous-project';
const sessionKey = 'stellar-engine-storage';
export const session = { ready: typeof window === 'undefined', lastSavedAt: null as number | null, changingProject: false };

export type Backup = { id: string; name: string; writtenAt: number };
const historyKey = 'stellar-engine-backup-history';

// Keep the old single backup readable until it ages out of the rolling list.
export async function listBackups(): Promise<Backup[]> {
  const index = await idbWorkspaceEngine.getItem(historyKey);
  if (index) return JSON.parse(index);
  const legacy = await idbWorkspaceEngine.getItem(previousKey);
  return legacy ? [{ id: previousKey, name: 'Previous project', writtenAt: 0 }] : [];
}

export async function archiveProject(name: string, value: string) {
  const entry = { id: 'backup-' + crypto.randomUUID(), name, writtenAt: Date.now() };
  const db = await openWorkspaceDB().catch(() => null);
  if (!db) {
    // Do not overwrite a lone legacy copy when the history database is unavailable.
    throw Error('Recovery storage unavailable. Download your project before switching.');
  }
  try {
    let legacy: string | null = null;
    try { legacy = localStorage.getItem(previousKey); } catch {}
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(WORKSPACE_STORE_NAME, 'readwrite');
      const store = tx.objectStore(WORKSPACE_STORE_NAME);
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(Error('Recovery storage full or unavailable. Download your project and free space before switching.'));
      const request = store.get(historyKey);
      request.onsuccess = () => {
        const commit = (previous: Backup[]) => {
          const entries = [entry, ...previous];
          // The list, payload and eviction commit together or all roll back.
          for (const old of entries.slice(3)) if (old.id.startsWith('backup-')) store.delete(old.id);
          store.put({ ...entry, value });
          store.put({ id: historyKey, value: JSON.stringify(entries.slice(0, 3)), writtenAt: entry.writtenAt });
        };
        if (request.result) commit(JSON.parse(request.result.value));
        else {
          const old = store.get(previousKey);
          old.onsuccess = () => commit(old.result || legacy ?
            [{ id: previousKey, name: 'Previous project', writtenAt: 0 }] : []);
        }
      };
    });
  } finally { db.close(); }
}

export async function writeWorkspace(name: string, value: string, writtenAt: number) {
  let mirrored = false;
  try {
    localStorage.setItem(name, value);
    localStorage.setItem(name + ':written-at', String(writtenAt));
    mirrored = true;
  } catch { /* large projects use IndexedDB */ }
  try {
    const db = await openWorkspaceDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(WORKSPACE_STORE_NAME, 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore(WORKSPACE_STORE_NAME).put({ id: name, value, writtenAt });
      db.close?.();
    });
  } catch (error) {
    if (!mirrored) throw Error('Local storage unavailable or full. Download a project copy.');
  }
}

export const idbWorkspaceEngine = {
  getItem: async (name: string): Promise<string | null> => {
    // The synchronous mirror can be newer than an IndexedDB write interrupted
    // by navigation. Unversioned legacy data keeps the existing IDB priority.
    let mirrorValue: string | null = null;
    let mirrorWrittenAt = 0;
    try {
      mirrorValue = localStorage.getItem(name);
      mirrorWrittenAt = Number(localStorage.getItem(`${name}:written-at`)) || 0;
    } catch {}
    try {
      const db = await openWorkspaceDB();
      const record: { value: string; writtenAt?: number } | null = await new Promise((resolve) => {
        const transaction = db.transaction(WORKSPACE_STORE_NAME, 'readonly');
        const store = transaction.objectStore(WORKSPACE_STORE_NAME);
        const request = store.get(name);
        request.onsuccess = () => resolve(request.result ?? null);
        request.onerror = () => resolve(null);
      });
      db.close?.();
      if (name === sessionKey) {
        const candidates = [
          { value: record?.value, time: record?.writtenAt ?? 0 },
          { value: mirrorValue, time: mirrorWrittenAt },
        ].sort((a,b) => b.time - a.time);
        for (const candidate of candidates) {
          if (!candidate.value) continue;
          try {
            const saved = JSON.parse(candidate.value);
            if (saved.version > 0 || saved.state?.formatVersion > 2)
              return Promise.reject(new Error('Session requires a newer Stellar version.'));
            if (!saved.state) throw Error('Missing session');
            if (saved.state.formatVersion != null) validateProject(saved.state);
            else if (!saved.state.scenes && !Array.isArray(saved.state.objects)) throw Error('Missing scene');
            session.lastSavedAt = candidate.time || null;
            lastWorkspaceWriteTime = Math.max(lastWorkspaceWriteTime, candidate.time);
            return candidate.value;
          } catch {
            if (candidate.value === candidates[0].value) {
              try { localStorage.setItem('stellar-engine-damaged-session',candidate.value); } catch {}
            }
          }
        }
        if (record || mirrorValue) return Promise.reject(new Error('No readable session copy.'));
      }
      if (mirrorValue !== null && mirrorWrittenAt > (record?.writtenAt ?? 0)) return mirrorValue;
      if (record !== null) return record.value;
    } catch (e) {}

    if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
      try {
        const legacyValue = localStorage.getItem(name);
        if (legacyValue !== null) {
          try {
            idbWorkspaceEngine.setItem(name, legacyValue);
          } catch (e) {}
        }
        return legacyValue;
      } catch (e) {
        return null;
      }
    }
    return null;
  },

  setItem: (name: string, value: string): void => {
    if (name === sessionKey && !session.ready) return;
    if (lastPersistedValues.get(name) === value) return;
    lastPersistedValues.set(name, value);
    const writtenAt = Math.max(Date.now(), lastWorkspaceWriteTime + 1);
    lastWorkspaceWriteTime = writtenAt;
    if (name === sessionKey) SerializationManager.reportWorkspace('saving');
    void writeWorkspace(name, value, writtenAt).then(() => {
      if (name === sessionKey && lastPersistedValues.get(name) === value) SerializationManager.reportWorkspace('saved');
    }).catch(() => {
      if (lastPersistedValues.get(name) !== value) return;
      lastPersistedValues.delete(name);
      if (name === sessionKey) SerializationManager.reportWorkspace('error');
    });
  },

  removeItem: async (name: string): Promise<void> => {
    lastPersistedValues.delete(name);
    try {
      const db = await openWorkspaceDB();
      await new Promise<void>((resolve) => {
        const transaction = db.transaction(WORKSPACE_STORE_NAME, 'readwrite');
        const store = transaction.objectStore(WORKSPACE_STORE_NAME);
        const request = store.delete(name);
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
      });
    } catch (e) {}

    if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.removeItem === 'function') {
      try {
        localStorage.removeItem(name);
        localStorage.removeItem(`${name}:written-at`);
      } catch (e) {}
    }
  },
};

const lastPersistedValues = new Map<string, string>();
let lastWorkspaceWriteTime = 0;
