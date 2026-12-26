import { isOrphanedBlobUrl } from '../../utils/blobRegistry';
import { isSunObject, isMoonObject, isObsoleteCelestialModel } from '../../utils/celestialCycle';
import type { SceneObject, SceneData } from '../types';
import { createDefaultObjects } from './defaults';

export const INITIAL_SCENE_ID = 'scene_1';
const initialDefaultObjects = createDefaultObjects();

const sanitizeMaterialForAutosave = (material: any) => {
  if (!material) return material;
  const matCopy = { ...material };

  if (matCopy.presetMap === undefined) {
    if (typeof matCopy.map === 'string' && ['grid', 'brick', 'wood', 'metal', 'water'].includes(matCopy.map)) {
      matCopy.presetMap = matCopy.map;
    } else {
      matCopy.presetMap = 'none';
    }
  }

  if (matCopy.customMap === undefined) {
    if (typeof matCopy.map === 'string' && !['grid', 'brick', 'wood', 'metal', 'water'].includes(matCopy.map)) {
      matCopy.customMap = matCopy.map;
    } else {
      matCopy.customMap = null;
    }
  }

  for (const key of ['map','normalMap']) {
    const value = matCopy[key];
    if (value && typeof value !== 'string') matCopy[key] = value.image?.src ?? matCopy.texturePath ?? null;
    if (isOrphanedBlobUrl(matCopy[key])) delete matCopy[key];
  }
  return matCopy;
};

export const rebuildSceneObjects = (objs: any[]): SceneObject[] => {
  return objs.map((rawObj) => {
    if (!rawObj) return rawObj;

    let obj = { ...rawObj };

    // Sanitize expired/orphaned blob URLs from prior browser sessions
    if (obj.url && isOrphanedBlobUrl(obj.url)) {
      console.warn(`[Store] Sanitized object "${obj.name || obj.id}" with expired Blob URL: ${obj.url}`);
      obj.originalModelType = obj.originalModelType || obj.type;
      obj.url = undefined;
      obj.type = 'mesh';
      obj.geometry = obj.geometry || 'box';
      obj.material = obj.material || { color: '#eab308', wireframe: true, roughness: 0.5, metalness: 0 };
    }

    if (obj.material) {
      const copyMat = { ...obj.material };
      if (copyMat.customMap && isOrphanedBlobUrl(copyMat.customMap)) {
        copyMat.customMap = null;
      }
      if (copyMat.normalMap && isOrphanedBlobUrl(copyMat.normalMap)) {
        copyMat.normalMap = null;
      }
      obj.material = copyMat;
    }

    if (obj.audioProps?.url && isOrphanedBlobUrl(obj.audioProps.url)) {
      obj.audioProps = {
        ...obj.audioProps,
        url: undefined,
      };
    }

    if (obj && (obj.geometry || obj.type === 'mesh')) {
      const mat = obj.material ? sanitizeMaterialForAutosave(obj.material) : { color: '#ffffff', roughness: 0.5, metalness: 0, envMapIntensity: 1, presetMap: 'none', customMap: null };
      return {
        ...obj,
        id: obj.id,
        name: obj.name,
        type: obj.type || 'mesh',
        geometry: obj.geometry || 'box',
        position: obj.position || [0, 0, 0],
        rotation: obj.rotation || [0, 0, 0],
        scale: obj.scale || [1, 1, 1],
        textString: obj.textString ?? 'TEXT',
        textSize: obj.textSize ?? 1.0,
        textDepth: obj.textDepth ?? 0.2,
        textFont: obj.textFont ?? 'helvetiker',
        bevelRadius: obj.bevelRadius,
        bevelSegments: obj.bevelSegments,
        parentId: obj.parentId || null,
        locked: obj.locked || false,
        material: mat,
      };
    }
    return obj;
  });
};

const filterCelestialObjects = (objs: any[]): any[] => {
  if (!Array.isArray(objs)) return [];
  return objs.filter((o) => o && !isObsoleteCelestialModel(o));
};

const ensureServiceObjects = (objs: any[]): any[] => {
  if (!Array.isArray(objs)) return [];
  const list = [...objs];

  if (!list.some((o) => o && o.id === 'starter_player')) {
    list.push({
      id: 'starter_player',
      name: 'Starter Player',
      type: 'group',
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      health: 100,
      lastHitType: 'none',
    });
  }

  if (!list.some((o) => o && o.id === 'asset_vault')) {
    list.push({
      id: 'asset_vault',
      name: 'Asset Vault',
      type: 'group',
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      locked: true,
    });
  }

  if (!list.some((o) => o && isSunObject(o))) {
    list.push({
      id: 'sun-light',
      name: 'Sun (Directional Light)',
      type: 'SUN',
      position: [100, 100, 100],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      textureUrl: null,
      parentId: 'lighting',
    });
  }

  if (!list.some((o) => o && isMoonObject(o))) {
    list.push({
      id: 'moon-light',
      name: 'Moon (Directional Light)',
      type: 'MOON',
      position: [-100, -100, -100],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      textureUrl: null,
      parentId: 'lighting',
      celestialProps: {
        colorTemperature: 6500,
        diskScale: 1.0,
        volumetricIntensity: 0.85,
        atmosphericContribution: 0.35,
      },
      glowIntensity: 0.9,
      glowExponent: 2.4,
      coreDiskRadius: 220,
      textureOpacity: 0.85,
    });
  }

  return list;
};

export const getInitialObjects = (): SceneObject[] => {
  let loaded: any[] = [];
  if (typeof window !== 'undefined' && (window as any).__STELLAR_HMR_STATE__?.objects?.length > 0) {
    loaded = (window as any).__STELLAR_HMR_STATE__.objects;
  } else {
    try {
      if (typeof sessionStorage !== 'undefined' && sessionStorage) {
        const sessionSaved = sessionStorage.getItem('stellar-engine-session-backup');
        if (sessionSaved) {
          const parsed = JSON.parse(sessionSaved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            loaded = parsed;
          }
        }
      }
      if (loaded.length === 0 && typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
        const saved = localStorage.getItem('stellar-engine-autosave');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            loaded = parsed;
          }
        }
      }
    } catch (e) {
      console.error("Failed to parse autosave data", e);
    }
  }

  if (!loaded || loaded.length === 0) {
    loaded = initialDefaultObjects;
  }

  return ensureServiceObjects(filterCelestialObjects(rebuildSceneObjects(loaded)));
};

export const initialScenes: Record<string, SceneData> = {
  [INITIAL_SCENE_ID]: {
    id: INITIAL_SCENE_ID,
    name: 'Scene 1',
    objects: getInitialObjects(),
  },
};
