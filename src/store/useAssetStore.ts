import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isOrphanedBlobUrl } from '../utils/blobRegistry';
import { saveAssetFile, deleteAssetFile, restoreAllAssetFiles } from '../utils/AssetFileManager';

export type Asset = {
  id: string;
  name: string;
  type: 'material' | 'model' | 'scene' | 'script' | 'image' | 'audio' | 'prefab' | 'primitive_prefab';
  url?: string;
  scriptLanguage?: string;
  content?: string; // For script assets — the raw JS source
  category?: 'Models' | 'Textures' | 'Materials' | 'Scripts' | 'Audio' | 'Prefabs' | 'Scenes';
  thumbnailUrl?: string;
  source?: 'system' | 'user';
  geometry?: string;
  primitiveType?: string;
  material?: any;
  scale?: [number, number, number];
  fileKey?: string;
  fileSize?: number;
  mimeType?: string;
};

export function processImportedFile(file: File): Promise<Asset> {
  return new Promise((resolve, reject) => {
    let type: 'material' | 'model' | 'scene' | 'image' | 'script' | 'audio' | 'prefab' = 'model';
    let category: 'Models' | 'Textures' | 'Materials' | 'Scripts' | 'Audio' | 'Prefabs' | 'Scenes' = 'Models';

    const lowerName = file.name.toLowerCase();
    if (
      lowerName.endsWith('.png') ||
      lowerName.endsWith('.jpg') ||
      lowerName.endsWith('.jpeg') ||
      lowerName.endsWith('.webp') ||
      lowerName.endsWith('.ktx2') ||
      lowerName.endsWith('.basis') ||
      file.type.startsWith('image/')
    ) {
      type = 'image';
      category = 'Textures';
    } else if (
      lowerName.endsWith('.js') ||
      lowerName.endsWith('.ts') ||
      file.type === 'text/javascript' ||
      file.type === 'application/javascript'
    ) {
      type = 'script';
      category = 'Scripts';
    } else if (
      lowerName.endsWith('.mp3') ||
      lowerName.endsWith('.wav') ||
      lowerName.endsWith('.ogg') ||
      file.type.startsWith('audio/')
    ) {
      type = 'audio';
      category = 'Audio';
    }

    if (type === 'script') {
      if (typeof file.text === 'function') {
        file
          .text()
          .then((content) => {
            const asset: Asset = {
              id: crypto.randomUUID(),
              name: file.name,
              type,
              category,
              content,
              source: 'user',
            };
            useAssetStore.getState().addAsset(asset);
            resolve(asset);
          })
          .catch(reject);
      } else {
        const reader = new FileReader();
        reader.onload = (event) => {
          const content = event.target?.result as string;
          const asset: Asset = {
            id: crypto.randomUUID(),
            name: file.name,
            type,
            category,
            content,
            source: 'user',
          };
          useAssetStore.getState().addAsset(asset);
          resolve(asset);
        };
        reader.onerror = reject;
        reader.readAsText(file);
      }
    } else {
      const assetId = crypto.randomUUID();
      const fileKey = `file_${assetId}`;

      // Publish the asset only once its bytes have committed.
      saveAssetFile(fileKey, file).then(({liveUrl: url}) => {
        const asset: Asset = {
          id: assetId,
          fileKey,
          name: file.name,
          type,
          category,
          url,
          thumbnailUrl: type === 'image' ? url : undefined,
          source: 'user',
          fileSize: file.size,
        };

        useAssetStore.getState().addAsset(asset);
        resolve(asset);
      }).catch(reject);
    }
  });
}

export const buildAssetMap = (assets: Asset[]): Record<string, Asset> => {
  const map: Record<string, Asset> = {};
  // Compatibility lookup only: legacy IDs/URLs never populate the browser.
  // Project assets override a legacy entry when they reuse its ID or URL.
  for (const a of [...LEGACY_STARTER_ASSETS, ...assets]) {
    map[a.id] = a;
    if (a.url) {
      map[a.url] = a;
    }
  }
  return map;
};

interface AssetStore {
  assets: Asset[];
  customAssets: Asset[];
  assetMap: Record<string, Asset>;
  error: string | null;
  hasHydrated: boolean;
  setHasHydrated: (val: boolean) => void;
  addAsset: (asset: Asset) => void;
  deleteAsset: (id: string) => void;
  updateAsset: (id: string, updates: Partial<Asset>) => void;
}

const LEGACY_STARTER_ASSETS: Asset[] = [
  { id: 'fire_pit', name: 'Fire Pit', type: 'model', url: '/Meshy_AI_fire_pit.glb', category: 'Models', source: 'system' },
  { id: 'long_grass', name: 'Long Grass', type: 'model', url: '/Meshy_AI_long_grass_0519031509_texture.glb', category: 'Models', source: 'system' },
  { id: 'short_grass', name: 'Short Grass', type: 'model', url: '/Meshy_AI_short_grass_0519031623_texture.glb', category: 'Models', source: 'system' },
  { id: 'rocky_mountain', name: 'Rocky Mountain', type: 'model', url: '/rocky+mountain+3d+model.glb', category: 'Models', source: 'system' },
  { id: 'stylized_tree', name: 'Stylized Tree', type: 'model', url: '/stylized+tree+3d+model.glb', category: 'Models', source: 'system' },
  { id: 'dirt_ground', name: 'Dirt Ground', type: 'model', url: '/Meshy_AI_dirt_ground_0519042354_texture.glb', category: 'Models', source: 'system' },
  { id: 'dirt_ground_2', name: 'Dirt Ground 2', type: 'model', url: '/Meshy_AI_dirt_ground_2_0519045015_texture.glb', category: 'Models', source: 'system' },
  { id: 'brick_wall', name: 'Brick Wall', type: 'model', url: '/brick+wall+3d+model.glb', category: 'Models', source: 'system' },
  { id: 'door', name: 'Door', type: 'model', url: '/door+3d+model.glb', category: 'Models', source: 'system' },
  { id: 'pine_tree', name: 'Pine Tree', type: 'model', url: '/pine+tree+3d+model.glb', category: 'Models', source: 'system' },
  { id: 'stone_block_wall', name: 'Stone Block Wall', type: 'model', url: '/stone+block+wall+3d+model.glb', category: 'Models', source: 'system' },
  { id: 'stone_wall', name: 'Stone Wall', type: 'model', url: '/stone+wall+3d+model.glb', category: 'Models', source: 'system' },
  { id: 'wood_log', name: 'Wood Log', type: 'model', url: '/wood+log+3d+model.glb', category: 'Models', source: 'system' },
  { id: 'wood_log_2', name: 'Wood Log 2', type: 'model', url: '/wood+log+2.glb', category: 'Models', source: 'system' },
  { id: 'wooden_block', name: 'Wooden Block', type: 'model', url: '/wooden+block+3d+model.glb', category: 'Models', source: 'system' },
  { id: 'wooden_wall_1', name: 'Wooden Wall 1', type: 'model', url: '/wooden+wall+1.glb', category: 'Models', source: 'system' },
];

const lastPersistedValues = new Map<string, string>();
const lastQuotaWarnTimes = new Map<string, number>();

// Custom IndexedDB storage engine with localStorage fallback for non-browser/test environments
const getStorageEngine = (): any => {
  if (typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined') {
    const DB_NAME = 'stellar-engine-assets';
    const STORE_NAME = 'assets';

    const openDB = (): Promise<IDBDatabase> => {
      return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    };

    let saveTimeout: any = null;
    const pendingWrites = new Map<string, any>();

    const flushWrite = async (name: string): Promise<void> => {
      const value = pendingWrites.get(name);
      if (value === undefined) return;
      pendingWrites.delete(name);

      try {
        const db = await openDB();
        return new Promise((resolve, reject) => {
          const transaction = db.transaction(STORE_NAME, 'readwrite');
          const store = transaction.objectStore(STORE_NAME);
          const request = store.put({ id: name, value });
          request.onsuccess = () => resolve();
          request.onerror = () => reject(request.error);
        });
      } catch (e) {
        console.error(e);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        pendingWrites.forEach((_, name) => {
          flushWrite(name);
        });
      });
    }

    return {
      getItem: async (name: string): Promise<any> => {
        if (pendingWrites.has(name)) {
          return pendingWrites.get(name);
        }
        try {
          const db = await openDB();
          return new Promise((resolve) => {
            const transaction = db.transaction(STORE_NAME, 'readonly');
            const store = transaction.objectStore(STORE_NAME);
            const request = store.get(name);
            request.onsuccess = () => {
              resolve(request.result ? request.result.value : null);
            };
            request.onerror = () => resolve(null);
          });
        } catch (e) {
          console.error(e);
          return null;
        }
      },
      setItem: async (name: string, value: any): Promise<void> => {
        pendingWrites.set(name, value);
        if (saveTimeout) {
          clearTimeout(saveTimeout);
        }
        return new Promise((resolve) => {
          saveTimeout = setTimeout(async () => {
            saveTimeout = null;
            await flushWrite(name);
            resolve();
          }, 1000); // Debounce IndexedDB writes by 1 second
        });
      },
      removeItem: async (name: string): Promise<void> => {
        pendingWrites.delete(name);
        if (saveTimeout) {
          clearTimeout(saveTimeout);
        }
        try {
          const db = await openDB();
          return new Promise((resolve, reject) => {
            const transaction = db.transaction(STORE_NAME, 'readwrite');
            const store = transaction.objectStore(STORE_NAME);
            const request = store.delete(name);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
          });
        } catch (e) {
          console.error(e);
        }
      }
    };
  }

  // Fallback storage
  return {
    getItem: (name: string) => {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const val = window.localStorage.getItem(name);
          return val ? JSON.parse(val) : null;
        } catch (e) {
          return null;
        }
      }
      return null;
    },
    setItem: (name: string, value: any) => {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const serialized = JSON.stringify(value);
          if (lastPersistedValues.get(name) === serialized) {
            return;
          }
          lastPersistedValues.set(name, serialized);
          window.localStorage.setItem(name, serialized);
        } catch (e) {
          const now = Date.now();
          const lastWarn = lastQuotaWarnTimes.get(name) || 0;
          if (now - lastWarn > 5000) {
            console.warn('Storage quota exceeded, unable to persist assets locally.');
            lastQuotaWarnTimes.set(name, now);
          }
        }
      }
    },
    removeItem: (name: string) => {
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.removeItem(name);
        } catch (e) {}
      }
    }
  };
};

let isReferenced: (asset: Asset) => boolean = () => false;
export function protectAssetReferences(check: typeof isReferenced) {
  isReferenced = check;
}

export const restoredFiles = new Map<string,string>();
export function replaceAssets(assets: Asset[]) {
  useAssetStore.setState({ assets, customAssets: assets, assetMap: buildAssetMap(assets) });
}

export const useAssetStore = create<AssetStore>()(
  persist(
    (set) => ({
      assets: [],
      customAssets: [],
      assetMap: buildAssetMap([]),
      error: null,
      hasHydrated: false,
      setHasHydrated: (val) => set({ hasHydrated: val }),
      addAsset: (asset) =>
        set((state) => {
          const assetWithSource = { ...asset, source: 'user' as const };
          const updatedCustom = [...state.customAssets, assetWithSource];
          return {
            customAssets: updatedCustom,
            assets: updatedCustom,
            assetMap: buildAssetMap(updatedCustom),
          };
        }),
      deleteAsset: (id) =>
        set((state) => {
          const target = state.customAssets.find((a) => a.id === id);
          if (!target) {
            console.warn(`Asset with ID ${id} not found.`);
            return { error: `Asset with ID ${id} not found.` };
          }
          if (isReferenced(target)) return { error: 'Asset in use' };
          const keyToDelete = target.fileKey || target.id;
          deleteAssetFile(keyToDelete).catch(() => {});

          const updatedCustom = state.customAssets.filter((a) => a.id !== id);
          return {
            customAssets: updatedCustom,
            assets: updatedCustom,
            assetMap: buildAssetMap(updatedCustom),
            error: null,
          };
        }),
      updateAsset: (id, updates) =>
        set((state) => {
          const isCustom = state.customAssets.some((a) => a.id === id);
          const updatedAssets = state.assets.map((a) =>
            a.id === id ? { ...a, ...updates } : a
          );
          if (isCustom) {
            return {
              customAssets: state.customAssets.map((a) =>
                a.id === id ? { ...a, ...updates } : a
              ),
              assets: updatedAssets,
              assetMap: buildAssetMap(updatedAssets),
            };
          }
          return {
            assets: updatedAssets,
            assetMap: buildAssetMap(updatedAssets),
          };
        }),
    }),
    {
      name: 'stellar-engine-assets-store',
      storage: getStorageEngine(),
      partialize: (state) => ({ customAssets: state.customAssets } as any),
      onRehydrateStorage: () => (state, error) => {
        if (error) {
          queueMicrotask(() => useAssetStore.setState({ hasHydrated: true, error: 'Asset recovery failed' }));
          return;
        }
        if (state) {
          const runHydration = async () => {
            // Restore fresh live Blob URLs from persistent IndexedDB file cache
            let restoredUrlMap = new Map<string, string>();
            try {
              restoredUrlMap = await restoreAllAssetFiles();
            } catch (err) {
              console.warn('[AssetFileManager] Error during restoreAllAssetFiles:', err);
            }

            for (const [key,url] of restoredUrlMap) restoredFiles.set(key,url);
            const rawCustom = state.customAssets || [];
            const validCustomAssets: Asset[] = [];

            for (const a of rawCustom) {
              const fileKey = a.fileKey || a.id;
              const restoredUrl = restoredUrlMap.get(fileKey) || restoredUrlMap.get(a.id);
              if (restoredUrl) {
                if (a.url?.startsWith('blob:')) restoredFiles.set(a.url, restoredUrl);
                restoredFiles.set(a.id, restoredUrl);
                validCustomAssets.push({
                  ...a,
                  fileKey,
                  url: restoredUrl,
                  thumbnailUrl: a.type === 'image' ? restoredUrl : a.thumbnailUrl,
                });
              } else if (a.url && !isOrphanedBlobUrl(a.url)) {
                // Valid static or active session URL
                validCustomAssets.push(a);
              } else if (a.type === 'script' && typeof a.content === 'string') {
                // Script asset with inline code
                validCustomAssets.push(a);
              } else if (
                (a.type === 'material' && a.material) ||
                ((a.type === 'prefab' || a.type === 'primitive_prefab') && (a.geometry || a.primitiveType || a.material))
              ) {
                // Keep data-backed project assets that do not need a file URL.
                validCustomAssets.push(a);
              }
              else if (a.fileKey || a.url) {
                // Keep the identity of unavailable files for relinking.
                validCustomAssets.push({ ...a, url: undefined, thumbnailUrl: undefined });
              }
            }

            const map = buildAssetMap(validCustomAssets);
            
            if (typeof useAssetStore !== 'undefined') {
              useAssetStore.setState({ assets: validCustomAssets, assetMap: map, customAssets: validCustomAssets, hasHydrated: true });
            } else {
              Object.assign(state, { assets: validCustomAssets, assetMap: map, customAssets: validCustomAssets, hasHydrated: true });
            }

          };

          runHydration();
        }
      },
    }
  )
);

if (typeof window !== 'undefined') {
  (window as any).useAssetStore = useAssetStore;
}
