import type { EngineState, SceneData } from './types';
import type { Asset } from './useAssetStore';
import { getAssetFile, saveAssetBuffer } from '../utils/AssetFileManager';
import { isLiveBlobUrl } from '../utils/blobRegistry';
import { sanitizeObjectsSync } from '../utils/sceneSerialization';

export function projectFields(s: EngineState) {
  const { projectName, projectPrefabs, activePlayerId, gameplaySettings, quests, scriptedEvents, gameVariables,
    foliageInstances, tracks, timelineDrafts, animationTargetId, maxFrames, loopMode, alternatingIdles, defaultRestPoses } = s;
  return { projectName, projectPrefabs, activePlayerId, gameplaySettings, quests, scriptedEvents, gameVariables,
    foliageInstances, tracks, timelineDrafts, animationTargetId, maxFrames, loopMode, alternatingIdles, defaultRestPoses };
}

export function snapshot(s: EngineState, assets: Asset[]) {
  if (s.simulationRun?.preview) s = { ...s, ...s.simulationRun.preview };
  const scenes = Object.fromEntries(Object.entries(s.scenes).map(([id, scene]) => [
    id, { ...scene, objects: sanitizeObjectsSync(id === s.activeSceneId ? s.objects : scene.objects) },
  ]));
  return { formatVersion: 2, ...projectFields(s), animationTargetId: s.animationTargetId ?? s.timelineOwner, scenes, activeSceneId: s.activeSceneId,
    projectPrefabs: s.projectPrefabs.map(t => ({ ...t, objects: sanitizeObjectsSync(t.objects) })),
    environment: s.environment, assets, embeddedFiles: s.embeddedFiles };
}

function record(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function validateProject(p: any) {
  if (!record(p) || !record(p.environment)) throw Error('Missing project environment.');
  if (p.formatVersion !== undefined && ![1, 2].includes(p.formatVersion))
    throw Error('Unsupported Stellar project version.');
  if (p.formatVersion === 2 && (!record(p.scenes) || !Array.isArray(p.assets)))
    throw Error('Incomplete project file.');
  if (p.scenes !== undefined && (!record(p.scenes) || typeof p.activeSceneId !== 'string' ||
      !Object.hasOwn(p.scenes, p.activeSceneId))) throw Error('Missing active scene.');
  const scenes: SceneData[] = p.scenes ? Object.values(p.scenes) : [p as SceneData];
  if (p.projectPrefabs !== undefined) {
    if (!Array.isArray(p.projectPrefabs) || p.projectPrefabs.some((t: any) =>
      !record(t) || typeof t.sceneId !== 'string' || !t.sceneId || !Array.isArray(t.objects) ||
      t.objects[0]?.parentId !== 'asset_vault')) throw Error('Invalid project prefab.');
    scenes.push(...p.projectPrefabs);
  }
  for (const scene of scenes) {
    if (!Array.isArray(scene?.objects) || scene.objects.some(o => !o || typeof o.id !== 'string' ||
        !o.id || typeof o.type !== 'string')) throw Error('Invalid scene objects.');
  }
  for (const key of ['assets','quests','scriptedEvents','tracks','foliageInstances']) {
    if (key in p && (!Array.isArray(p[key]) || !p[key].every(record))) throw Error('Invalid ' + key);
  }
  if ('timelineDrafts' in p && (!record(p.timelineDrafts) || Object.values(p.timelineDrafts).some(
    (draft: any) => !record(draft) || !Array.isArray(draft.tracks) || !draft.tracks.every(record) ||
      !Number.isFinite(draft.maxFrames)))) throw Error('Invalid animation drafts.');
  for (const key of ['gameplaySettings','gameVariables','defaultRestPoses','files']) {
    if (key in p && !record(p[key])) throw Error('Invalid ' + key);
  }
  if (p.foliageInstances?.some((f: any) => typeof f.assetUrl !== 'string' || !f.assetUrl))
    throw Error('Missing foliage asset reference.');
  if (p.assets?.some((a: Asset) => !a.id || typeof a.id !== 'string' || typeof a.name !== 'string' ||
      typeof a.type !== 'string' || (a.url != null && typeof a.url !== 'string')) ||
      (p.projectName !== undefined && typeof p.projectName !== 'string')) throw Error('Invalid project metadata.');
}

// Exact URL substitutions cover material, audio, foliage and environment references too.
export function rebind<T>(data: T, urls: Map<string, string>): T {
  if (!urls.size) return data;
  return JSON.parse(JSON.stringify(data), (_, value) => typeof value === 'string' ? urls.get(value) ?? value : value);
}

export function assetLinks(assets: Asset[], files: Map<string, string>) {
  const urls = new Map<string, string>();
  const byId = new Map<string, string>();
  for (const a of assets) {
    const live = a.url && isLiveBlobUrl(a.url) ? a.url : files.get(a.fileKey || a.id) ?? files.get(a.id);
    if (!live || !isLiveBlobUrl(live)) continue;
    if (a.url?.startsWith('blob:')) urls.set(a.url, live);
    byId.set(a.id, live);
    if (a.fileKey) byId.set(a.fileKey, live);
  }
  return { urls, byId };
}

export function linkModels(objects: SceneData['objects'], byId: Map<string,string>) {
  return objects.map(o => {
    const url = byId.get(o.fileKey || '') ?? byId.get(o.assetId || '');
    if (!url || (o.url && !o.url.startsWith('blob:'))) return o;
    return { ...o, url, type: o.originalModelType || o.type } as typeof o;
  });
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function portableProject(project: ReturnType<typeof snapshot>) {
  const missing = project.assets.find(a => a.fileKey && !a.url);
  if (missing) throw Error('Missing local file: ' + missing.name);
  const refs = new Set<string>();
  const json = JSON.stringify({ ...project, embeddedFiles: undefined }, (_, value) => {
    if (typeof value === 'string' && /^blob:(https?:|null\/)/.test(value)) refs.add(value);
    return value;
  });
  const files: Record<string,string> = {};
  for (const url of refs) {
    const asset = project.assets.find(a => a.url === url);
    let blob: Blob | undefined;
    try {
      const response = await fetch(url);
      if (response.ok) blob = await response.blob();
    } catch { /* Older projects may only have the cached file. */ }
    if (!blob && asset) {
      const cached = await getAssetFile(asset.fileKey || asset.id);
      if (cached) blob = new Blob([cached.buffer], { type: cached.mimeType });
    }
    if (!blob) throw Error('Missing local file. Relink ' + (asset?.name || url) + ' before saving.');
    files[url] = await dataUrl(blob);
  }
  return new Blob([json.slice(0,-1), ',"files":', JSON.stringify(files), '}'], { type: 'application/json' });
}

// Never overwrite another project's cached bytes, even when asset IDs match.
export async function unpackProject(p: any, staged = new Map<string,string>()) {
  const urls = new Map<string,string>();
  const keys = new Map<string,string>();
  const { files, ...project } = p;
  JSON.stringify(project, (_, value) => {
    if (typeof value === 'string' && /^blob:(https?:|null\/)/.test(value) && !Object.hasOwn(files,value))
      throw Error('Missing embedded file.');
    return value;
  });
  for (const [url, data] of Object.entries(files)) {
    if (!url.startsWith('blob:') || typeof data !== 'string' || !/^data:[^,]*;base64,/.test(data))
      throw Error('Invalid embedded file.');
    const raw = atob(data.slice(data.indexOf(',') + 1));
    const bytes = new Uint8Array(raw.length);
    for (let i=0; i<raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const asset = project.assets.find((a: Asset) => a.url === url);
    const key = 'file_' + crypto.randomUUID();
    const saved = await saveAssetBuffer(key, bytes.buffer, asset?.name || 'embedded', data.slice(5,data.indexOf(';')));
    staged.set(key, saved.liveUrl);
    keys.set(url, key);
    urls.set(url, saved.liveUrl);
  }
  const remap = new Map<string,string>();
  for (const a of project.assets) {
    if (a.url?.startsWith('blob:') && !keys.has(a.url)) throw Error('Missing embedded file for ' + a.name);
    if (keys.has(a.url)) {
      if (a.fileKey) remap.set(a.fileKey, keys.get(a.url)!);
      a.fileKey = keys.get(a.url);
    }
  }
  for (const scene of [...Object.values<SceneData>(project.scenes), ...(project.projectPrefabs ?? [])]) {
    for (const o of scene.objects) if (o.fileKey && remap.has(o.fileKey)) o.fileKey = remap.get(o.fileKey);
  }
  // References without a browser card still need stable file keys on reload.
  project.embeddedFiles = Object.fromEntries([...keys].map(([url,key]) => [urls.get(url)!, key]));
  return rebind(project, urls);
}
