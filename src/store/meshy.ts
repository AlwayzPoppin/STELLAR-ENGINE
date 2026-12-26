import type { EngineState } from './types';
import { useAssetStore } from './useAssetStore';
import { toast } from './useToastStore';

type Task = EngineState['aiGenerationTasks'][number];

export function meshyKey(value: string | null) {
  const key = value?.trim() || '';
  return /^(empty$|msy_dummy_)/i.test(key) ? '' : key;
}

// The UI follows a stable local ID through preview and refinement.
export function runMeshy(
  get: () => EngineState,
  set: (update: (state: EngineState) => Partial<EngineState>) => void,
  prompt: string, artStyle: Task['artStyle'], target?: { id: string; url: string }
) {
  const { sceneId, meshyApiKey } = get();
  const key = meshyKey(meshyApiKey);
  if (!key) {
    toast.error('Meshy unavailable', 'Add a Meshy API key in AI Generator to continue.');
    return '';
  }
  const id = crypto.randomUUID();
  const task: Task = { id, prompt, artStyle, status: 'PENDING', progress: 0, url: null,
    stage: target ? 'rigging' : 'preview', targetObjectId: target?.id };
  set(s => ({ aiGenerationTasks: [task, ...s.aiGenerationTasks] }));
  function update(patch: Partial<Task>) {
    set(s => ({ aiGenerationTasks: s.aiGenerationTasks.map(t => t.id === id ? { ...t, ...patch } : t) }));
  }
  function checkContext() {
    const state = get();
    if (state.sceneId !== sceneId || state.meshyApiKey !== key || !state.aiGenerationTasks.some(t => t.id === id))
      throw Error('Scene or API configuration changed. Local tracking stopped.');
    if (target && !state.objects.some(o => o.id === target.id && o.url === target.url))
      throw Error('Rigging target changed. No model was replaced.');
  }
  const endpoint = 'https://api.meshy.ai/openapi/' + (target ? 'v1/rigging' : 'v2/text-to-3d');
  async function request(path: string, body?: object) {
    checkContext();
    const response = await fetch(endpoint + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(60000)
    });
    if (!response.ok) throw Error('Meshy request failed (HTTP ' + response.status + ').');
    const data = await response.json();
    checkContext();
    return data;
  }
  async function stage(body: object) {
    const { result } = await request('', body);
    if (typeof result !== 'string' || !result.trim()) throw Error('Meshy returned no task ID.');
    for (;;) {
      await new Promise(resolve => setTimeout(resolve, 5000));
      const data = await request('/' + encodeURIComponent(result));
      if (data.status === 'SUCCEEDED') return { data, result };
      if (!['PENDING', 'IN_PROGRESS'].includes(data.status))
        throw Error(data.task_error?.message || 'Meshy did not complete the task.');
      update({ status: data.status, progress: data.progress ?? 0 });
    }
  }
  async function processTask() {
    let { data, result } = await stage(target ? { model_url: target.url } : { mode: 'preview', prompt: prompt + ', ' + artStyle });
    if (!target) {
      checkContext();
      update({ stage: 'refine', status: 'IN_PROGRESS', progress: 0 });
      ({ data } = await stage({ mode: 'refine', preview_task_id: result }));
    }
    checkContext();
    const url = target
      ? data.result?.rigged_character_glb_url || data.result?.model_url || data.result?.model_urls?.glb || data.model_url
      : data.model_urls?.glb || data.result?.model_urls?.glb;
    if (typeof url !== 'string' || new URL(url).protocol !== 'https:' || url === target?.url)
      throw Error('Meshy returned no usable model URL.');
    const name = target ? prompt.replace('Rigging: ', 'Rigged - ') : prompt;
    const thumbnailUrl = data.thumbnail_url || data.preview_url || data.result?.thumbnail_url || data.result?.preview_url;
    const assetId = 'ai_' + id;
    useAssetStore.getState().addAsset({ id: assetId, name, type: 'model', url, category: 'Models', thumbnailUrl });
    if (target) {
      // Keep the source asset and any other instances intact.
      get().updateObject(target.id, { url, assetId, fileKey: undefined });
      set(s => ({ sceneVersion: s.sceneVersion + 1 }));
    } else {
      const objectId = 'obj_ai_' + id;
      get().addObject({ id: objectId, name, type: 'gltf', url, assetId,
        position: [0, 0.5, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
      get().selectObject(objectId);
    }
    update({ status: 'SUCCEEDED', progress: 100, url, thumbnailUrl });
  }
  void processTask().catch(error => {
    if (get().aiGenerationTasks.some(t => t.id === id))
      update({ status: 'FAILED', errorMsg: error.message || 'Meshy request failed.' });
  });
  return id;
}
