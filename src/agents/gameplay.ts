import type { EngineState, Quest, SceneObject } from '../store/types';
import { useAssetStore } from '../store/useAssetStore';
import { preparePlayer } from '../store/gameplay/player';
import { gameplayTools, type GameplayTool } from './gameplayProtocol';
import { gameplayObject, saveEvent } from './gameplayEvents';

const players = (s: EngineState) =>
  s.objects.filter((o) => o.parentId === 'starter_player' && o.type !== 'script');
function playerInfo(o: SceneObject) {
  const { walkSpeed, runSpeed, jumpHeight, characterActions } = preparePlayer(o);
  const {
    sprintEnabled,
    crouchEnabled,
    dashEnabled,
    doubleJump,
    autoJump,
    autoClimb,
    dashDistance,
    dashCooldown,
  } = characterActions!;
  return {
    playerId: o.id,
    name: o.name,
    walkSpeed,
    runSpeed,
    jumpPower: jumpHeight,
    abilities: {
      sprintEnabled,
      crouchEnabled,
      dashEnabled,
      doubleJump,
      autoJump,
      autoClimb,
      dashDistance,
      dashCooldown,
    },
  };
}
function scripts(s: EngineState) {
  return [
    ...s.objects
      .filter((o) => o.type === 'script' && o.parentId !== 'asset_vault')
      .map((o) => ({ id: o.id, name: o.name, origin: 'scene', language: o.scriptLanguage })),
    ...useAssetStore
      .getState()
      .assets.filter((a) => a.type === 'script')
      .map((a) => ({ id: a.id, name: a.name, origin: 'asset', language: a.scriptLanguage })),
  ];
}
export function inspectGameplay(s: EngineState) {
  return {
    settings: s.gameplaySettings,
    activePlayerId: s.activePlayerId,
    players: players(s).map(playerInfo),
    variables: s.gameVariables,
    quests: s.quests,
    events: s.scriptedEvents.map((e) => ({
      ...e,
      actions: e.actions.map((a) => {
        if (a.type !== 'play_sound') return a;
        const audio = useAssetStore
          .getState()
          .assets.find((asset) => asset.type === 'audio' && asset.url === a.params.audioUrl);
        return { id: a.id, type: a.type, params: { assetId: a.params.assetId ?? audio?.id } };
      }),
    })),
    scripts: scripts(s),
  };
}
export function readScript(s: EngineState, input: unknown, allow: boolean) {
  if (!allow) throw Error('Pair with script access enabled.');
  const { id } = gameplayTools.read_script.schema.parse(input);
  const matches = scripts(s).filter((o) => o.id === id);
  if (matches.length !== 1) throw Error('Unknown or ambiguous script.');
  const source =
    matches[0].origin === 'scene'
      ? s.objects.find((o) => o.id === id)?.scriptCode
      : useAssetStore.getState().assets.find((a) => a.id === id)?.content;
  if ((source?.length ?? 0) > 64000) throw Error('Script exceeds 64000 characters.');
  return { script: matches[0], source: source ?? '' };
}

function saveQuest(s: EngineState, input: unknown) {
  const a = gameplayTools.save_quest.schema.parse(input);
  const old = s.quests.find((q) => q.id === a.id);
  if (a.id && !old) throw Error('Unknown quest.');
  const title = a.title ?? old?.title;
  if (!title) throw Error('Supply a title for a new quest.');
  const objectives = [...(old?.objectives ?? [])];
  const seen = new Set<string>();
  for (const update of a.objectives ?? []) {
    if (!update.id) {
      objectives.push({ ...update, id: 'obj_' + crypto.randomUUID(), completed: false, currentCount: 0 });
    } else {
      const index = objectives.findIndex((o) => o.id === update.id);
      if (index < 0 || seen.has(update.id)) throw Error('Unknown or duplicate objective.');
      seen.add(update.id);
      const prev = objectives[index];
      if (
        update.targetCount < prev.currentCount ||
        (prev.completed && update.targetCount !== prev.targetCount)
      )
        throw Error('Objective count conflicts with existing progress.');
      objectives[index] = { ...prev, ...update };
    }
  }
  const quest: Quest = {
    ...old,
    id: old?.id ?? 'quest_' + crypto.randomUUID(),
    title,
    objectives,
    description: a.description ?? old?.description ?? '',
    status: a.status ?? old?.status ?? 'not_started',
    rewardXp: a.rewardXp ?? old?.rewardXp ?? 100,
    rewardGold: a.rewardGold ?? old?.rewardGold ?? 0,
  };
  if (old) s.updateQuest(quest.id, quest);
  else s.addQuest(quest);
  return { quest };
}

function remove(s: EngineState, input: unknown) {
  const { kind, id } = gameplayTools.delete_gameplay.schema.parse(input);
  if (kind === 'event') {
    if (!s.scriptedEvents.some((e) => e.id === id)) throw Error('Unknown event.');
    s.deleteScriptedEvent(id);
  } else {
    const referenced = s.scriptedEvents.some(
      (e) =>
        (e.triggerTargetId === id &&
          (kind === 'variable'
            ? e.triggerType === 'on_variable_changed'
            : ['on_quest_start', 'on_quest_complete'].includes(e.triggerType))) ||
        e.actions.some((a) =>
          kind === 'variable' ? a.type === 'set_variable' && a.params.key === id : a.params.questId === id,
        ),
    );
    if (referenced) throw Error('Referenced by a scripted event.');
    if (kind === 'quest') {
      if (!s.quests.some((q) => q.id === id)) throw Error('Unknown quest.');
      s.deleteQuest(id);
    } else {
      if (!Object.hasOwn(s.gameVariables, id)) throw Error('Unknown variable.');
      s.deleteGameVariable(id);
    }
  }
  return { removed: { kind, id } };
}

export function editGameplay(
  s: EngineState,
  tool: GameplayTool,
  input: unknown,
  allowScripts: boolean,
  allowDelete: boolean,
) {
  switch (tool) {
    case 'configure_gameplay': {
      const { settings } = gameplayTools.configure_gameplay.schema.parse(input);
      if (!Object.keys(settings).length) throw Error('Supply gameplay settings.');
      s.updateGameplaySettings(settings);
      return { updated: Object.keys(settings) };
    }
    case 'configure_player': {
      const a = gameplayTools.configure_player.schema.parse(input);
      const o = gameplayObject(s, a.playerId);
      if (!players(s).includes(o)) throw Error('Select an existing Starter Player child.');
      const patch: Partial<SceneObject> = {};
      if (a.walkSpeed !== undefined) patch.walkSpeed = a.walkSpeed;
      if (a.runSpeed !== undefined) patch.runSpeed = a.runSpeed;
      if (a.jumpPower !== undefined) patch.jumpHeight = a.jumpPower;
      if (a.abilities && Object.keys(a.abilities).length)
        patch.characterActions = { ...preparePlayer(o).characterActions!, ...a.abilities };
      if (!Object.keys(patch).length) throw Error('Supply movement or ability settings.');
      s.updateObject(o.id, patch);
      return { player: playerInfo({ ...o, ...patch }) };
    }
    case 'set_variable': {
      const { key, value } = gameplayTools.set_variable.schema.parse(input);
      if (Object.hasOwn(s.gameVariables, key) && typeof s.gameVariables[key] !== typeof value)
        throw Error('Variable type mismatch.');
      s.setGameVariable(key, value);
      return { key, value };
    }
    case 'save_quest':
      return saveQuest(s, input);
    case 'save_event':
      return saveEvent(s, input);
    case 'delete_gameplay':
      if (!allowDelete) throw Error('Deletion permission required.');
      return remove(s, input);
    case 'save_script': {
      if (!allowScripts) throw Error('Pair with script access enabled.');
      const a = gameplayTools.save_script.schema.parse(input);
      if (a.id) {
        const o = s.objects.find((o) => o.id === a.id);
        if (!o || o.type !== 'script' || o.locked || o.parentId || a.name)
          throw Error('Only unlocked workspace root script source can be updated by ID.');
        if (s.openScripts.includes(o.id)) throw Error('Close the script editor before changing source.');
        s.updateObject(o.id, { scriptCode: a.source });
        return { scriptId: o.id };
      }
      if (!a.name || scripts(s).some((o) => o.name === a.name))
        throw Error('Supply a unique .lua or .js filename.');
      const id = 'obj_' + crypto.randomUUID();
      s.addObject({
        id,
        name: a.name,
        type: 'script',
        scriptCode: a.source,
        scriptLanguage: a.name.toLowerCase().endsWith('.lua') ? 'lua' : 'javascript',
        parentId: null,
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
      });
      return { scriptId: id };
    }
    default:
      throw Error('Unsupported gameplay edit.');
  }
}
