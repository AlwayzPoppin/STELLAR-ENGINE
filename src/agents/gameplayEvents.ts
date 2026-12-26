import type { EngineState, SceneObject, ScriptedEvent, ScriptedEventAction } from '../store/types';
import { isPrefab } from '../store/prefabs';
import { isOrphanedBlobUrl } from '../utils/blobRegistry';
import { checkPrefabNode, resolveAsset } from './assets';
import { gameplayTools, type ActionInput } from './gameplayProtocol';

export function gameplayObject(s: EngineState, id: string) {
  const nodes = new Map(s.objects.map((o) => [o.id, o]));
  const target = nodes.get(id);
  if (!target || nodes.size !== s.objects.length) throw Error('Unknown or ambiguous scene target.');
  const seen = new Set<string>();
  let node: SceneObject | undefined = target;
  while (node) {
    if (
      seen.has(node.id) ||
      node.locked ||
      ['asset_vault', 'lighting', 'sun-light', 'moon-light', 'starter_gui'].includes(node.id) ||
      node.type === 'script' ||
      (node.id === 'starter_player' && node === target)
    )
      throw Error('Locked or protected gameplay target.');
    seen.add(node.id);
    if (!node.parentId) break;
    node = nodes.get(node.parentId);
    if (!node) throw Error('Missing parent.');
  }
  return target;
}

function build(s: EngineState, input: ActionInput): ScriptedEventAction {
  const { type, ...fields } = input;
  let params: Record<string, unknown> = fields;
  if ('targetId' in input) gameplayObject(s, input.targetId);
  switch (type) {
    case 'set_variable':
      if (
        !Object.hasOwn(s.gameVariables, input.key) ||
        typeof s.gameVariables[input.key] !== typeof input.value
      )
        throw Error('Create a matching typed variable first.');
      break;
    case 'complete_objective':
      if (!s.quests.find((q) => q.id === input.questId)?.objectives.some((o) => o.id === input.objectiveId))
        throw Error('Unknown quest objective.');
      break;
    case 'dialogue':
      if (input.speakerId) gameplayObject(s, input.speakerId);
      break;
    case 'transform_character':
      gameplayObject(s, input.characterId);
      params = { ...fields, changeColor: !!input.color, playVFX: !!input.vfxType };
      break;
    case 'play_sound': {
      const audio = resolveAsset(s, input);
      if (audio.type !== 'audio' || !audio.url || isOrphanedBlobUrl(audio.url))
        throw Error('Choose an available project audio asset.');
      params = { audioUrl: audio.url, assetId: audio.id };
      break;
    }
    case 'spawn_prefab': {
      const a = resolveAsset(s, input);
      if (a.type === 'template') {
        const nodes = s.projectPrefabs.find(
          (p) => p.sceneId === a.sceneId && p.objects[0].id === a.id,
        )!.objects;
        if (nodes.length > 500) throw Error('Prefab exceeds 500 objects.');
        nodes.forEach(checkPrefabNode);
      } else if (!isPrefab(a)) throw Error('Choose a project prefab.');
      params = {
        prefabName: a.name,
        prefabId: a.id,
        prefabSceneId: input.prefabSceneId,
        position: input.position,
      };
      break;
    }
  }
  return { id: 'act_' + crypto.randomUUID(), type, params };
}

// The runtime dispatches variable notifications even when the value is unchanged.
// Follow its ID/name aliases and wildcard targets as well as ordinary triggers.
function rejectFeedback(events: ScriptedEvent[], root: ScriptedEvent) {
  const path = new Set<string>(),
    done = new Set<string>();
  function visit(e: ScriptedEvent) {
    if (path.has(e.id)) throw Error('Recursive variable event chain.');
    if (done.has(e.id)) return;
    path.add(e.id);
    for (const a of e.actions)
      if (a.type === 'set_variable') {
        for (const next of events) {
          if (![next.triggerType, next.name, next.id].includes('on_variable_changed')) continue;
          if (!next.triggerTargetId || [next.triggerTargetId, next.id, next.name].includes(a.params.key))
            visit(next);
        }
      }
    path.delete(e.id);
    done.add(e.id);
  }
  visit(root);
}

export function saveEvent(s: EngineState, input: unknown) {
  const a = gameplayTools.save_event.schema.parse(input);
  const previous = s.scriptedEvents.find((e) => e.id === a.id);
  if (a.id && !previous) throw Error('Unknown event.');
  const name = a.name ?? previous?.name;
  const triggerType = a.triggerType ?? previous?.triggerType;
  const actions = a.actions?.map((action) => build(s, action)) ?? previous?.actions;
  if (!name || !triggerType || !actions) throw Error('Supply event name, triggerType and actions.');
  const target =
    a.triggerTargetId ?? (previous?.triggerType === triggerType ? previous.triggerTargetId : undefined);
  if (triggerType === 'on_level_start' && target) throw Error('Level start has no target.');
  if (triggerType === 'on_variable_changed' && (!target || !Object.hasOwn(s.gameVariables, target)))
    throw Error('Supply a variable key as triggerTargetId.');
  if (triggerType === 'on_quest_complete' && !s.quests.some((q) => q.id === target))
    throw Error('Supply a quest ID as triggerTargetId.');
  if (triggerType === 'on_enter_trigger' || triggerType === 'on_enemy_defeated')
    gameplayObject(s, target ?? '');
  const event: ScriptedEvent = {
    ...previous,
    id: previous?.id ?? 'event_' + crypto.randomUUID(),
    name,
    triggerType,
    triggerTargetId: target,
    actions,
    requiresUltimate: a.requiresUltimate ?? previous?.requiresUltimate ?? false,
  };
  rejectFeedback([...s.scriptedEvents.filter((e) => e.id !== event.id), event], event);
  if (previous) s.updateScriptedEvent(event.id, event);
  else s.addScriptedEvent(event);
  return { eventId: event.id, actionIds: event.actions.map((a) => a.id) };
}
