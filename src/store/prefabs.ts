import type { EngineState, SceneObject } from './types';
import type { Asset } from './useAssetStore';

// Keep the original scene ID as a namespace for legacy events. Duplicated
// scenes may contain identical object IDs, even when their templates differ.
type Library = EngineState['projectPrefabs'];

export function extractVault(objects: SceneObject[], sceneId: string, library: Library) {
  const roots = objects.filter(o => o.parentId === 'asset_vault');
  if (!roots.length) return objects;
  const children = new Map<string, SceneObject[]>();
  for (const o of objects) {
    if (!o.parentId) continue;
    if (!children.has(o.parentId)) children.set(o.parentId, []);
    children.get(o.parentId)!.push(o);
  }
  const moved = new Set<SceneObject>();
  for (const root of roots) {
    const nodes = [root];
    for (const node of nodes) {
      if (moved.has(node)) throw Error('Invalid vault hierarchy.');
      moved.add(node);
      nodes.push(...children.get(node.id) ?? []);
    }
    library.push({ sceneId, objects: nodes });
  }
  return objects.filter(o => !moved.has(o));
}

export function prefabLibrary(state: Pick<EngineState, 'projectPrefabs'>) {
  return state.projectPrefabs.map(({ sceneId, objects: [root] }) => ({
    type: 'template' as const, id: root.id, name: root.name, sceneId, sceneName: 'Project',
  }));
}

export type Template = ReturnType<typeof prefabLibrary>[number];
export type Placeable = Asset | Template;

export function isPrefab(asset: Asset) {
  return asset.type === 'prefab' || asset.type === 'primitive_prefab';
}

export function assetCategory(asset: Asset) {
  if (isPrefab(asset)) return 'Prefabs';
  return asset.category ?? ({ model: 'Models', image: 'Textures', material: 'Materials', scene: 'Scenes',
    audio: 'Audio', script: 'Scripts', prefab: 'Prefabs', primitive_prefab: 'Prefabs' } as const)[asset.type];
}

export function canSavePrefab(o: SceneObject) {
  return !['asset_vault', 'starter_player', 'starter_gui', 'lighting', 'obj_3'].includes(o.id) &&
    ['mesh', 'group', 'gltf', 'obj', 'fbx', 'csg', 'light', 'debris_emitter'].includes(o.type);
}

export function cloneTree(objects: SceneObject[], rootId: string, parentId: string | null) {
  const children = new Map<string, SceneObject[]>();
  for (const o of objects) {
    if (!o.parentId) continue;
    if (!children.has(o.parentId)) children.set(o.parentId, []);
    children.get(o.parentId)!.push(o);
  }
  const root = objects.find(o => o.id === rootId);
  const ids = new Map<string, string>();
  const originals: SceneObject[] = [];
  if (root) originals.push(root);
  for (const o of originals) {
    if (ids.has(o.id)) throw Error('Invalid prefab hierarchy');
    ids.set(o.id, 'obj_' + crypto.randomUUID());
    originals.push(...children.get(o.id) ?? []);
  }
  const link = (id?: string) => id ? ids.get(id) ?? id : id;
  const nodes = originals.map(original => {
    const o = structuredClone(original);
    o.id = ids.get(original.id)!;
    o.parentId = original === root ? parentId : ids.get(original.parentId!)!;
    if (o.motor6dProps) {
      o.motor6dProps.part0Id = link(o.motor6dProps.part0Id);
      o.motor6dProps.part1Id = link(o.motor6dProps.part1Id);
    }
    if (o.eyeRigProps) {
      o.eyeRigProps.leftEyeObjId = link(o.eyeRigProps.leftEyeObjId);
      o.eyeRigProps.rightEyeObjId = link(o.eyeRigProps.rightEyeObjId);
    }
    // Attached scripts reference project assets, not nodes in this hierarchy.
    return o;
  });
  return { nodes, ids };
}

export function assetObject(asset: Asset, parentId: string | null): SceneObject | null {
  const model = asset.type === 'model' || asset.type === 'scene' || isPrefab(asset);
  if (!model && asset.type !== 'material' && !asset.geometry && !asset.primitiveType) return null;
  const url = model && asset.url;
  const name = asset.name.toLowerCase();
  const type = url ? (name.endsWith('.obj') ? 'obj' : name.endsWith('.fbx') ? 'fbx' : 'gltf') : 'mesh';
  return {
    id: 'obj_' + crypto.randomUUID(), parentId, type,
    name: asset.type === 'material' ? 'Box with ' + asset.name : asset.name,
    position: [0, url && parentId !== 'starter_player' ? 0 : 1, 0],
    rotation: [0, 0, 0], scale: asset.scale ? [...asset.scale] : [1, 1, 1],
    ...(url ? { url, assetId: asset.id, fileKey: asset.fileKey } : {
      geometry: asset.geometry || asset.primitiveType || 'box',
      material: { color: '#ffffff', roughness: 0.5, metalness: 0, envMapIntensity: 1, ...asset.material },
    }),
  };
}
