import { assetCategory, isPrefab, prefabLibrary, type Placeable } from '../store/prefabs';
import { useAssetStore, type Asset } from '../store/useAssetStore';
import type { EngineState, SceneObject } from '../store/types';
import { isOrphanedBlobUrl } from '../utils/blobRegistry';

type Reference = { assetId: string; prefabSceneId?: string };
const pageSize = 50;

export function projectLibrary(s: EngineState): Placeable[] {
  const { assets, hasHydrated } = useAssetStore.getState();
  if (!hasHydrated) throw Error('Project assets are still loading.');
  // assetMap includes legacy fallbacks and URL aliases. Only expose the Content Browser collection.
  return [...assets, ...prefabLibrary(s)];
}

export function resolveAsset(s: EngineState, ref: Reference) {
  const matches = projectLibrary(s).filter(
    (a) => a.id === ref.assetId && (a.type === 'template' ? a.sceneId : undefined) === ref.prefabSceneId,
  );
  if (matches.length !== 1)
    throw Error('Missing or ambiguous project asset. Search again and include prefabSceneId for templates.');
  return matches[0];
}

export function summary(a: Placeable) {
  if (a.type === 'template')
    return { assetId: a.id, prefabSceneId: a.sceneId, name: a.name, type: a.type, category: 'Prefabs' };
  return { assetId: a.id, name: a.name, type: a.type, category: assetCategory(a), bytes: a.fileSize };
}

export function searchAssets(s: EngineState, args: { query?: string; category?: string; offset?: number }) {
  const query = args.query?.trim().toLowerCase() ?? '';
  const offset = args.offset ?? 0;
  const matches = projectLibrary(s)
    .map(summary)
    .filter(
      (a) =>
        (!args.category || args.category === a.category) &&
        (a.name.toLowerCase().includes(query) || a.assetId.toLowerCase().includes(query)),
    );
  return {
    total: matches.length,
    assets: matches.slice(offset, offset + pageSize),
    next: offset + pageSize < matches.length ? offset + pageSize : null,
  };
}

function nodesFor(s: EngineState, a: Extract<Placeable, { type: 'template' }>) {
  const entry = s.projectPrefabs.find((p) => p.sceneId === a.sceneId && p.objects[0].id === a.id);
  if (!entry) throw Error('Prefab unavailable.');
  return entry.objects;
}

export function materialInfo(material?: SceneObject['material']) {
  if (!material) return undefined;
  const { color, roughness, metalness, envMapIntensity, opacity, map, customMap, normalMap } = material;
  const image = (url?: string) =>
    url
      ? useAssetStore.getState().assets.find((a) => a.type === 'image' && (a.id === url || a.url === url))?.id
      : undefined;
  return {
    color,
    roughness,
    metalness,
    envMapIntensity,
    opacity,
    baseAssetId: image(customMap || map),
    normalAssetId: image(normalMap),
  };
}

export function inspectAsset(s: EngineState, ref: Reference & { offset?: number }) {
  const a = resolveAsset(s, ref);
  if (a.type !== 'template')
    return {
      asset: summary(a),
      geometry: a.geometry ?? a.primitiveType,
      material: materialInfo(a.material),
      scale: a.scale,
    };
  const nodes = nodesFor(s, a);
  const start = ref.offset ?? 0;
  return {
    asset: summary(a),
    total: nodes.length,
    next: start + pageSize < nodes.length ? start + pageSize : null,
    nodes: nodes
      .slice(start, start + pageSize)
      .map((o) => ({
        id: o.id,
        name: o.name,
        type: o.type,
        parentId: o.id === a.id ? null : o.parentId,
        position: o.position,
        rotation: o.rotation,
        scale: o.scale,
        geometry: o.geometry,
        assetId: o.assetId,
        material: materialInfo(o.material),
      })),
  };
}

function liveFile(a: Asset) {
  if (!a.url || isOrphanedBlobUrl(a.url))
    throw Error('Asset file unavailable. Restore the project file before placement.');
  return a.url;
}

export function checkPrefabNode(o: SceneObject) {
  if (o.type === 'script' || o.scriptCode || o.scripts?.length)
    throw Error('Script-bearing hierarchies cannot be copied by agents.');
  if (['gltf', 'obj', 'fbx'].includes(o.type) && (!o.url || isOrphanedBlobUrl(o.url)))
    throw Error('A prefab model is missing its file.');
}

export function placeAsset(
  s: EngineState,
  ref: Reference,
  parent: string | null,
  position?: SceneObject['position'],
) {
  const a = resolveAsset(s, ref);
  if (position?.some((v) => Math.abs(v) > 1000000)) throw Error('Position outside supported range.');
  if (a.type === 'template') {
    const nodes = nodesFor(s, a);
    if (nodes.length > 500) throw Error('Prefab exceeds 500 objects.');
    nodes.forEach(checkPrefabNode);
  } else if (a.type === 'model' || isPrefab(a)) {
    if (a.url || !(a.geometry || a.primitiveType)) liveFile(a);
  } else
    throw Error(
      'Only project models and prefabs can be placed. Use apply_material for textures and materials.',
    );
  s.placeAsset(a, parent, position);
}

export function applyMaterial(s: EngineState, o: SceneObject, ref: Reference & { slot?: 'base' | 'normal' }) {
  const a = resolveAsset(s, ref);
  if (o.type !== 'mesh') throw Error('Select a mesh with an editable surface.');
  const material = o.material ?? { color: '#ffffff', roughness: 0.5, metalness: 0, envMapIntensity: 1 };
  if (a.type === 'image') {
    const url = liveFile(a);
    const patch = ref.slot === 'normal' ? { normalMap: url } : { map: url, customMap: url };
    s.updateObject(o.id, { material: { ...material, ...patch } });
  } else if (a.type === 'material' && a.material && !ref.slot) {
    s.updateObject(o.id, { material: { ...material, ...structuredClone(a.material) } });
  } else throw Error('Choose a material without a slot or an image for a texture slot.');
}
