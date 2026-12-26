import { deleteAssetFile } from '../../utils/AssetFileManager';
import { revokeLiveBlobUrl } from '../../utils/blobRegistry';
import { extractVault } from '../prefabs';
import { restoreGameplay } from '../../utils/gameplayCamera';
import { assetLinks, linkModels, portableProject, projectFields, rebind, snapshot, unpackProject, validateProject } from '../projectFile';
import { replaceAssets, restoredFiles, useAssetStore, type Asset } from '../useAssetStore';
import { toast } from '../useToastStore';
import { resolveWorldGravity } from '../../physics/worldGravity';
import type { SceneObject, SceneData, EngineState } from '../types';
import { defaultEnvironment } from '../environment/defaults';
import { isAnimationTarget } from '../animation/targets';
import { updateActivePlayerOnHierarchyChange } from '../gameplay/player';
import { rebuildSceneObjects } from '../scene/initial';
import { archiveProject, listBackups, session, idbWorkspaceEngine } from './storage';
import type { SliceContext } from '../context';

export function restoreLinks(data: any, assets: Asset[]) {
  const { urls, byId } = assetLinks(assets, restoredFiles);
  const embeddedFiles: Record<string,string> = {};
  for (const [url,key] of Object.entries<string>(data.embeddedFiles || {})) {
    const live = restoredFiles.get(key) || url;
    urls.set(url,live);
    embeddedFiles[live] = key;
  }
  for (const [key,url] of restoredFiles) if (key.startsWith('blob:')) urls.set(key,url);
  const result = rebind({ ...data, assets }, urls);
  // Earlier Explorer drops stored the model asset ID in the URL field.
  const models = new Map<string, Asset>(result.assets.filter((a: Asset) => a.type === 'model' || a.type === 'scene')
    .map((a: Asset) => [a.id, a]));
  function restoreModels(objects: SceneObject[]) {
    return linkModels(objects.map(o => {
      const model = o.url && models.get(o.url);
      if (!model || !['gltf', 'obj', 'fbx'].includes(o.type)) return o;
      return { ...o, assetId: model.id, fileKey: model.fileKey, url: model.url };
    }), byId);
  }
  result.embeddedFiles = embeddedFiles;
  const library: EngineState['projectPrefabs'] = [...(result.projectPrefabs ?? [])];
  for (const entry of library) entry.objects = restoreModels(entry.objects);
  for (const [id, scene] of Object.entries<SceneData>(result.scenes || {}))
    scene.objects = extractVault(restoreModels(scene.objects), id, library);
  if (result.objects) {
    const objects = restoreModels(result.objects);
    const extra: EngineState['projectPrefabs'] = [];
    result.objects = extractVault(objects, result.activeSceneId || 'project', extra);
    for (const entry of extra) if (!library.some(t => t.sceneId === entry.sceneId &&
      t.objects[0].id === entry.objects[0].id)) library.push(entry);
  }
  result.projectPrefabs = library;
  return result;
}


export function createProjectLifecycle({ get, initial, history, set }: SliceContext) {
  function prepareProject(data: any, fileName?: string): Partial<EngineState> {
    validateProject(data);
    const defaults = initial();
    const activeSceneId = data.activeSceneId && data.scenes ? data.activeSceneId : 'scene_' + crypto.randomUUID();
    const raw = data.scenes ?? { [activeSceneId]: { id: activeSceneId, name: 'Scene 1', objects: data.objects } };
    const scenes = Object.fromEntries(Object.entries<SceneData>(raw).map(([id, scene]) =>
      [id, { ...scene, id, objects: rebuildSceneObjects(scene.objects) }]));
    const objects = scenes[activeSceneId].objects;
    const { cameraMode, ...environment } = data.environment;
    const gameplaySettings = restoreGameplay(defaults.gameplaySettings, data.gameplaySettings, cameraMode);
    const fields = projectFields(defaults);
    for (const key of Object.keys(fields)) if (data[key] != null) Object.assign(fields, { [key]: data[key] });
    if (!objects.some(o => o.id === fields.animationTargetId && isAnimationTarget(o, objects))) fields.animationTargetId = null;
    return { ...fields, scenes, objects, activeSceneId, gameplaySettings,
      projectName: data.projectName || fileName || 'Untitled Project',
      embeddedFiles: data.embeddedFiles || {},
      environment: { ...defaultEnvironment, ...environment, gravity: resolveWorldGravity(data.environment.gravity) },
      activePlayerId: objects.some(o => o.id === data.activePlayerId) ? data.activePlayerId :
        updateActivePlayerOnHierarchyChange(objects, null),
      aiGenerationTasks: [], selectedIds: [], sceneId: crypto.randomUUID(), sceneHistories: {}, openScripts: [], gameplayTab: "scripts", activeScriptId: null,
      hierarchyAnimationPreview: null, isPlayingAnimation: false, isPlaying: false, isPaused: false,
      animationMode: 'animate', timelineOwner: fields.animationTargetId, activeTool: 'select',
      facialWizardState: defaults.facialWizardState, facialFocusMode: false, isSkeletonUnbound: false,
      workspaceMode: 'level', currentFrame: 0, selectedBoneId: null, activeClonedScene: null, activeSkeleton: [],
      showRecoveryModal: false, recoverySessionData: null };
  }

  async function downloadProject(name: string) {
    try {
      const state = get();
      const file = await portableProject({ ...snapshot(state, useAssetStore.getState().assets), projectName: name });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = name.replace(/[^a-zA-Z0-9_ -]/g, '_') + '.stellar';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      if (state.sceneId === get().sceneId) state.setProjectName(name);
    } catch (error) {
      toast.error('Project could not be saved', String(error));
    }
  }

  // Stage the incoming project first. Keep the previous project independently
  // recoverable, including its binary files, even if the new project reuses IDs.
  async function switchProject(text?: string, fileName?: string, recover: boolean | string = false) {
    if (session.changingProject) return;
    if (get().simulationRun?.preview) get().stopPlay();
    session.changingProject = true;
    const staged = new Map<string,string>();
    const state = get();
    const assets = useAssetStore.getState().assets;
    const checkUnchanged = () => {
      const now = get();
      if (now.objects !== state.objects || now.scenes !== state.scenes || now.environment !== state.environment ||
          assets !== useAssetStore.getState().assets || JSON.stringify(projectFields(now)) !== JSON.stringify(projectFields(state)))
        throw Error('The project changed during backup. Please retry.');
    };
    try {
      if (recover) {
        const backups = await listBackups();
        const selected = recover === true ? backups[0] : backups.find(b => b.id === recover);
        text = selected && (await idbWorkspaceEngine.getItem(selected.id) ?? undefined);
        if (!text) throw Error('No previous project backup is available in this browser.');
      }
      let incoming;
      if (text !== undefined) {
        incoming = JSON.parse(text);
        validateProject(incoming);
        if (incoming.formatVersion === 2) {
          if (!incoming.files) throw Error('Missing project file table.');
          incoming = await unpackProject(incoming, staged);
        }
      }
      const linked = incoming && restoreLinks(incoming, incoming.assets ?? assets);
      const prepared = linked ? prepareProject(linked, fileName) : null;
      const before = snapshot(state, assets);
      const backup = await portableProject(before);
      const payload = await backup.text();
      checkUnchanged();
      await archiveProject(state.projectName, payload);
      checkUnchanged();
      staged.clear();
      if (prepared) {
        if (incoming.assets) replaceAssets(linked.assets);
        set(prepared);
        history().getState().clear();
      } else {
        replaceAssets([]);
        state.startNewScene();
      }
      toast.success('Previous project backed up', 'Use File → Restore Previous Project to return to it.');
    } catch (error) {
      // Only the fresh, uncommitted keys from this import are safe to remove.
      for (const [key, url] of staged) {
        revokeLiveBlobUrl(url);
        await deleteAssetFile(key);
      }
      toast.error('Project was not replaced', String(error), 8000);
    } finally {
      session.changingProject = false;
    }
  }

  return { switchProject, prepareProject, downloadProject };
}
