import { simulationSession, type SimulationAccess, type SimulationTool } from './simulation';
import { visualSession } from './visual';
import { simulationTools, visualTools } from './protocol';
import { gameplayTools, type GameplayTool } from './gameplayProtocol';
import { editGameplay, inspectGameplay, readScript } from './gameplay';
import { useAssetStore } from '../store/useAssetStore';
import { prefabLibrary } from '../store/prefabs';
import {
  applyMaterial,
  checkPrefabNode,
  inspectAsset,
  materialInfo,
  placeAsset,
  searchAssets,
  summary,
} from './assets';
import { useStore } from '../store/useStore';
import type { SceneObject } from '../store/types';
import { sceneTools as tools, type Tool } from './protocol';

export type Access = 'Read only' | 'Edit scene' | 'Edit and delete';
const protectedIds = new Set([
  'asset_vault',
  'starter_player',
  'lighting',
  'sun-light',
  'moon-light',
  'player_settings',
]);

function describe(o: SceneObject) {
  const { id, name, type, geometry, position, rotation, scale, parentId, visible, locked } = o;
  return {
    id,
    name,
    type,
    geometry,
    position,
    rotation,
    scale,
    parentId: parentId ?? null,
    assetId: o.assetId,
    material: materialInfo(o.material),
    visible: visible !== false,
    locked: !!locked,
  };
}

export function openEditor(
  access: Access,
  revoke: () => void,
  allowScripts = false,
  permissions: SimulationAccess = { control: false, diagnostics: false },
  sharing = { images: false, camera: false },
) {
  const initial = useStore.getState();
  const sceneId = initial.sceneId;
  if (!initial.hasHydrated || initial.showRecoveryModal) throw Error('Finish opening your project first.');
  const visual = visualSession(sharing);
  const simulation = simulationSession(permissions);
  const info = {
    viewportImages: sharing.images,
    cameraControl: sharing.camera,
    simulationControl: permissions.control,
    runtimeDiagnostics: permissions.diagnostics,
    access,
    scriptAccess: allowScripts,
    project: initial.projectName,
    scene: initial.activeSceneId,
    sceneName: initial.scenes[initial.activeSceneId]?.name,
  };
  let revision = 0;
  let active = true;
  const unsubscribeAssets = useAssetStore.subscribe((s, previous) => {
    if (s.assets !== previous.assets) revision++;
  });
  const unsubscribe = useStore.subscribe((s, previous) => {
    if (
      s.sceneId !== sceneId ||
      s.activeSceneId !== info.scene ||
      s.projectName !== info.project ||
      !s.hasHydrated ||
      s.showRecoveryModal
    ) {
      active = false;
      revoke();
    } else if (
      s.objects !== previous.objects ||
      s.projectPrefabs !== previous.projectPrefabs ||
      s.gameplaySettings !== previous.gameplaySettings ||
      s.activePlayerId !== previous.activePlayerId ||
      s.quests !== previous.quests ||
      s.scriptedEvents !== previous.scriptedEvents ||
      s.gameVariables !== previous.gameVariables ||
      s.isPaused !== previous.isPaused ||
      s.isPlaying !== previous.isPlaying
    ) {
      revision++;
    }
  });

  function run(session: string, tool: Tool, input: unknown) {
    if (Object.hasOwn(visualTools, tool)) {
      const args = visualTools[tool as keyof typeof visualTools].schema.parse(input);
      checkTarget(session, args);
      return visual
        .execute(args, tool, () => {
          checkTarget(session, args);
          if ('revision' in args) checkEdit(Number(args.revision));
        })
        .then((data) => {
          checkTarget(session, args);
          if ('revision' in args) revision++;
          return { revision, ...data };
        });
    }
    if (Object.hasOwn(simulationTools, tool)) {
      const key = tool as SimulationTool;
      checkTarget(session, simulationTools[key].schema.parse(input));
      const result = simulation.execute(key, input, checkEdit);
      return { revision, ...result };
    }
    if (Object.hasOwn(gameplayTools, tool)) {
      const gameplayTool = tool as GameplayTool;
      const args = gameplayTools[gameplayTool].schema.parse(input);
      checkTarget(session, args);
      const s = useStore.getState();
      if (tool === 'inspect_gameplay') return { revision, ...inspectGameplay(s) };
      if (tool === 'read_script') return { revision, ...readScript(s, args, allowScripts) };
      if (!('revision' in args) || typeof args.revision !== 'number') throw Error('Missing revision.');
      checkEdit(args.revision);
      const result = editGameplay(s, gameplayTool, args, allowScripts, access === 'Edit and delete');
      return { revision, ...result };
    }
    return runScene(session, tool as keyof typeof tools, input);
  }
  function checkTarget(session: string, a: { session: string; scene: string }) {
    if (!active || !session || a.session !== session || a.scene !== info.scene)
      throw Error('Wrong session or scene.');
  }
  function checkEdit(expected: number) {
    const s = useStore.getState();
    if (access === 'Read only') throw Error('Read-only session.');
    if (revision !== expected) throw Error('Stale revision. Inspect the scene again.');
    if (
      s.isPlaying ||
      s.isPaused ||
      s.isPlayingAnimation ||
      s.hierarchyAnimationPreview ||
      s.workspaceMode !== 'level' ||
      !useStore.temporal.getState().isTracking
    )
      throw Error('Stop playback and return to Build before editing.');
  }
  function runScene(session: string, tool: keyof typeof tools, input: unknown) {
    const a = tools[tool].schema.parse(input);
    checkTarget(session, a);
    const s = useStore.getState();
    if (tool === 'search_assets')
      return { revision, ...searchAssets(s, tools.search_assets.schema.parse(input)) };
    if (tool === 'inspect_asset')
      return { revision, ...inspectAsset(s, tools.inspect_asset.schema.parse(input)) };
    const objects = new Map(s.objects.map((o) => [o.id, o]));
    const find = (id: string) => {
      const o = objects.get(id);
      if (!o) throw Error('Unknown object: ' + id);
      return o;
    };
    if (!('revision' in a)) {
      if (tool !== 'inspect_scene') throw Error('Invalid inspection.');
      const { offset = 0, id } = tools.inspect_scene.schema.parse(input);
      const page = id ? [find(id)] : s.objects.slice(offset, offset + 100);
      return {
        ...info,
        revision,
        playing: s.isPlaying,
        selected: s.selectedIds,
        total: s.objects.length,
        next: !id && offset + page.length < s.objects.length ? offset + page.length : null,
        objects: page.map(describe),
      };
    }

    checkEdit(a.revision);
    if (objects.size !== s.objects.length) throw Error('Ambiguous object IDs.');

    function editable(id: string) {
      const seen = new Set<string>();
      let current: string | null = id;
      while (current !== null) {
        if (seen.has(current) || seen.size >= 128) throw Error('Invalid or excessively deep hierarchy.');
        seen.add(current);
        const o = find(current);
        if (
          protectedIds.has(current) ||
          o.locked ||
          !['mesh', 'group', 'light', 'gltf', 'obj', 'fbx', 'csg'].includes(o.type)
        )
          throw Error('Locked, protected or unsupported object: ' + current);
        current = o.parentId ?? null;
      }
      return seen;
    }

    let changed: string;
    if (!('id' in a) && !('kind' in a)) {
      if (tool !== 'place_asset') throw Error('Unsupported edit.');
      const ref = tools.place_asset.schema.parse(input);
      if (ref.parentId != null) editable(ref.parentId);
      placeAsset(s, ref, ref.parentId ?? null, ref.position as SceneObject['position'] | undefined);
      const root = useStore.getState().objects[s.objects.length];
      if (!root) throw Error('Placement failed. Check the source hierarchy.');
      changed = root.id;
    } else if ('kind' in a) {
      s.addPrimitive(a.kind);
      changed = useStore.getState().objects[s.objects.length].id;
    } else {
      changed = a.id;
      editable(a.id);
      if (tool === 'apply_material') {
        applyMaterial(s, find(a.id), tools.apply_material.schema.parse(input));
      } else if (tool === 'parent_object') {
        const { parentId } = tools.parent_object.schema.parse(input);
        if (parentId !== null && editable(parentId).has(a.id)) throw Error('Parent cycle.');
        if ((find(a.id).parentId ?? null) === parentId) throw Error('Already at that parent.');
        s.setParent(a.id, parentId);
      } else if (tool === 'update_object') {
        const patch: Partial<SceneObject> = {};
        const values = tools.update_object.schema.parse(input);
        if (values.name) patch.name = values.name;
        for (const key of ['position', 'rotation', 'scale'] as const) {
          const value = values[key] as SceneObject['position'] | undefined;
          if (!value) continue;
          if (value.some((n) => Math.abs(n) > 1000000 || (key === 'scale' && Math.abs(n) < 0.0001)))
            throw Error('Transform outside supported range.');
          patch[key] = value;
        }
        if (!Object.keys(patch).length) throw Error('Supply a name or transform.');
        s.updateObject(a.id, patch);
      } else {
        const children = new Map<string, string[]>();
        for (const o of s.objects) {
          if (!o.parentId) continue;
          if (!children.has(o.parentId)) children.set(o.parentId, []);
          children.get(o.parentId)!.push(o.id);
        }
        const subtree = [a.id];
        for (const id of subtree) {
          editable(id);
          if (subtree.length > 500) throw Error('Subtree exceeds 500 objects.');
          subtree.push(...(children.get(id) ?? []));
        }
        if (tool === 'save_prefab') {
          for (const id of subtree) checkPrefabNode(find(id));
          if (!s.savePrefab(a.id)) throw Error('This hierarchy cannot be saved as a prefab.');
          const saved = prefabLibrary(useStore.getState())[s.projectPrefabs.length];
          if (!saved) throw Error('Prefab was not saved.');
          return { revision, prefab: summary(saved), count: subtree.length };
        }
        if ('count' in a) {
          if (access !== 'Edit and delete') throw Error('Deletion permission required.');
          if (a.count !== subtree.length) throw Error('Subtree size mismatch. Inspect before deleting.');
          s.deleteObject(a.id);
          return { revision, deleted: subtree };
        }
        if (tool !== 'duplicate_object') throw Error('Unsupported edit.');
        s.duplicateObject(a.id);
        changed = useStore.getState().selectedIds[0];
      }
    }
    const object = useStore.getState().objects.find((o) => o.id === changed);
    if (!object || objects.get(changed) === object) throw Error('Editor did not apply the change.');
    return { revision, object: describe(object) };
  }
  return {
    info,
    run,
    close() {
      active = false;
      unsubscribeAssets();
      unsubscribe();
      simulation.close();
    },
  };
}
