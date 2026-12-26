import { assetObject, canSavePrefab, cloneTree, prefabLibrary } from '../prefabs';
import { toast } from '../useToastStore';
import { meshyKey, runMeshy } from '../meshy';
import type { SceneObject, EngineState } from '../types';
import { loadedAnimationsRegistry } from '../animation/registry';
import { syncSceneObjects } from '../scene/sync';
import { isDescendantOf } from '../scene/geometry';
import { preparePlayer } from '../gameplay/player';
import type { SliceContext } from '../context';

type LibrarySlice = Pick<EngineState,
  | 'activePreviewAsset' | 'previewRect' | 'setActivePreviewAsset' | 'meshyApiKey'
  | 'setMeshyApiKey' | 'aiGenerationTasks' | 'restoreAssetUrls' | 'savePrefab'
  | 'projectPrefabs' | 'deletePrefab' | 'placeAsset' | 'clonePrefab' | 'isPickingAsset' | 'setIsPickingAsset'
  | 'activePickerTarget' | 'setActivePickerTarget' | 'generateAiAsset' | 'rigModelAsset'
>;

export function createLibrarySlice({ set, get }: SliceContext): LibrarySlice {
  return {
    activePreviewAsset: null,
    previewRect: null,
    setActivePreviewAsset: (asset, rect) => set({ activePreviewAsset: asset, previewRect: rect }),
    meshyApiKey: meshyKey(typeof window !== 'undefined' ? localStorage.getItem('meshy_api_key') : null),
    setMeshyApiKey: (input) => {
      const key = meshyKey(input);
      if (typeof window !== 'undefined') {
        localStorage.setItem('meshy_api_key', key);
      }
      set({ meshyApiKey: key });
    },
    aiGenerationTasks: [],
    restoreAssetUrls: (urlMap) =>
      set((state) => {
        const map = urlMap instanceof Map ? urlMap : new Map(Object.entries(urlMap));
        if (map.size === 0) return state;

        let hasChanges = false;
        const updatedObjects = state.objects.map((obj) => {
          const key = obj.fileKey || obj.assetId;
          const newUrl = key ? map.get(key) : (obj.url ? map.get(obj.url) : null);
          if (newUrl) {
            hasChanges = true;
            let targetType: SceneObject['type'] = (obj.originalModelType as SceneObject['type']) || obj.type;
            if (targetType === 'mesh') {
              const lower = (obj.name || newUrl).toLowerCase();
              targetType = (lower.endsWith('.obj') ? 'obj' : lower.endsWith('.fbx') ? 'fbx' : 'gltf') as SceneObject['type'];
            }
            return {
              ...obj,
              type: targetType,
              url: newUrl,
            } as SceneObject;
          }
          return obj;
        });

        if (!hasChanges) return state;
        return syncSceneObjects(state, updatedObjects);
      }),
    projectPrefabs: [],
    deletePrefab: (sceneId, id) => {
      const state = get();
      if (state.isPlaying) return;
      if (state.scriptedEvents.some(event => event.actions?.some(a =>
        a.type === 'spawn_prefab' && a.params?.prefabId === id && a.params.prefabSceneId === sceneId))) {
        toast.error('Prefab in use', 'Remove its Gameplay event reference before deleting it.');
        return;
      }
      set({ projectPrefabs: state.projectPrefabs.filter(t => t.sceneId !== sceneId || t.objects[0].id !== id) });
    },
    savePrefab: id => {
      const state = get();
      const obj = state.objects.find(o => o.id === id);
      if (!obj || state.isPlaying || !canSavePrefab(obj) || isDescendantOf(id, 'asset_vault', state.objects)) {
        toast.error('Select a scene model, mesh or group to save as a prefab.');
        return false;
      }
      try {
        state.clonePrefab(id, 'asset_vault');
      } catch {
        toast.error('Could not save prefab', 'Check the object hierarchy.');
        return false;
      }
      toast.success('Prefab saved', obj.name);
      return true;
    },
    placeAsset: (asset, parent, position) => {
      const state = get();
      const selected = state.objects.find(o => o.id === state.selectedIds[0]);
      const container = selected?.type === 'group' ? selected.id : selected?.parentId;
      const parentId = parent !== undefined ? parent : asset.type === 'template' ? null :
        container && container !== 'starter_player' && !isDescendantOf(container, 'asset_vault', state.objects) ? container : null;
      if (asset.type === 'template') {
        const template = prefabLibrary(state).find(t => t.sceneId === asset.sceneId && t.id === asset.id);
        if (!template) return toast.error('Prefab unavailable', 'Check the project library.');
        try {
          state.clonePrefab(template.id, parentId, template.sceneId, position);
        } catch {
          toast.error('Could not place prefab', 'Check the source hierarchy.');
        }
        return;
      }
      const obj = assetObject(asset, parentId);
      if (!obj) return;
      if (position) obj.position = [...position];
      state.addObject(obj);
      if (parentId === 'starter_player') {
        state.setActivePlayerId(obj.id);
        state.selectObject(obj.id);
      }
    },
    clonePrefab: (sourceNodeId, targetParentId, sceneId, position) =>
      set(state => {
        const source = sceneId
          ? state.projectPrefabs.find(t => t.sceneId === sceneId && t.objects[0].id === sourceNodeId)?.objects
            ?? state.scenes[sceneId]?.objects
          : state.objects;
        if (!source) return state;
        const parent = targetParentId === 'workspace' ? null : targetParentId;
        const { nodes, ids } = cloneTree(source, sourceNodeId, parent);
        const root = nodes[0];
        if (!root) return state;
        if (position) root.position = [...position];
        if (parent === 'starter_player') nodes[0] = preparePlayer(root);
        if (parent === 'asset_vault') {
          const names = new Set(state.projectPrefabs.map(t => t.objects[0].name));
          const base = root.name;
          for (let n = 2; names.has(root.name); n++) root.name = base + ' ' + n;
          return { projectPrefabs: [...state.projectPrefabs, { sceneId: 'project', objects: nodes }] };
        }
        const modelAnimations = { ...state.modelAnimations };
        if (source === state.objects) ids.forEach((newId, oldId) => {
          if (state.modelAnimations[oldId]) modelAnimations[newId] = [...state.modelAnimations[oldId]];
          if (loadedAnimationsRegistry[oldId]) loadedAnimationsRegistry[newId] = loadedAnimationsRegistry[oldId].map(clip => clip.clone());
        });
        const objects = [...state.objects, ...nodes];
        return {
          ...syncSceneObjects(state, objects), modelAnimations,
          ...(parent === 'starter_player' ? { activePlayerId: root.id } : {}),
          ...(!position && !state.isPlaying ? { selectedIds: [root.id] } : {}),
        };
      }),
    isPickingAsset: false,
    setIsPickingAsset: (isPicking) => set({ isPickingAsset: isPicking }),
    activePickerTarget: null,
    setActivePickerTarget: (target) => set({ activePickerTarget: target }),
    generateAiAsset: async (prompt, artStyle) => {
      if (!prompt.trim()) return '';
      return runMeshy(get, set, prompt.trim(), artStyle);
    },

    rigModelAsset: async (objectId) => {
      const obj = get().objects.find(o => o.id === objectId);
      if (!obj?.url || !/^https:\/\//i.test(obj.url)) {
        toast.error('Rigging unavailable', 'Meshy needs a publicly accessible HTTPS model URL.');
        return;
      }
      runMeshy(get, set, 'Rigging: ' + obj.name, 'stylized', { id: objectId, url: obj.url });
    },
  };
}
