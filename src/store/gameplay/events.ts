import * as THREE from 'three';
import { prefabLibrary } from '../prefabs';
import { useAssetStore } from '../useAssetStore';
import { toast } from '../useToastStore';
import type { EngineState } from '../types';
import type { SliceContext } from '../context';

type EventsSlice = Pick<EngineState,
  | 'quests' | 'scriptedEvents' | 'gameVariables' | 'activeDialogue'
  | 'setActiveDialogue' | 'ultimateCharge' | 'setUltimateCharge' | 'ultimateActive'
  | 'setUltimateActive' | 'ultimateCharacterId' | 'ultimateDuration' | 'setUltimateDuration'
  | 'addQuest' | 'updateQuest' | 'deleteQuest' | 'addScriptedEvent'
  | 'updateScriptedEvent' | 'deleteScriptedEvent' | 'setGameVariable' | 'deleteGameVariable'
  | 'triggerScriptedEvents' | 'executeScriptedEvent'
>;

export function createEventsSlice({ set, get }: SliceContext): EventsSlice {
  return {
    quests: [],
    scriptedEvents: [],
    gameVariables: {},
    activeDialogue: null,
    setActiveDialogue: (dialogue) => set({ activeDialogue: dialogue }),
    ultimateCharge: 0,
    setUltimateCharge: (v) => set({ ultimateCharge: THREE.MathUtils.clamp(v, 0, 100) }),
    ultimateActive: false,
    setUltimateActive: (v) => set({ ultimateActive: v }),
    ultimateCharacterId: null,
    ultimateDuration: 20.0,
    setUltimateDuration: (v) => set({ ultimateDuration: v }),
    addQuest: (quest) =>
      set((state) => ({ quests: [...state.quests, quest] })),
    updateQuest: (id, updates) =>
      set((state) => ({
        quests: state.quests.map((q) => (q.id === id ? { ...q, ...updates } : q)),
      })),
    deleteQuest: (id) =>
      set((state) => ({
        quests: state.quests.filter((q) => q.id !== id),
      })),
    addScriptedEvent: (event) =>
      set((state) => ({ scriptedEvents: [...state.scriptedEvents, event] })),
    updateScriptedEvent: (id, updates) =>
      set((state) => ({
        scriptedEvents: state.scriptedEvents.map((e) => (e.id === id ? { ...e, ...updates } : e)),
      })),
    deleteScriptedEvent: (id) =>
      set((state) => ({
        scriptedEvents: state.scriptedEvents.filter((e) => e.id !== id),
      })),
    setGameVariable: (key, value) =>
      set((state) => ({
        gameVariables: { ...state.gameVariables, [key]: value },
      })),
    deleteGameVariable: (key) =>
      set((state) => {
        const newVars = { ...state.gameVariables };
        delete newVars[key];
        return { gameVariables: newVars };
      }),
    triggerScriptedEvents: (triggerType, triggerTargetId) => {
      const state = get();
      const events = state.scriptedEvents.filter((e) => {
        if (e.triggerType !== triggerType && e.name !== triggerType && e.id !== triggerType) return false;
        if (e.triggerTargetId && triggerTargetId && e.triggerTargetId !== triggerTargetId && e.id !== triggerTargetId && e.name !== triggerTargetId) {
          return false;
        }
        return true;
      });

      for (const event of events) {
        state.executeScriptedEvent(event);
      }
    },
    executeScriptedEvent: async (event) => {
      const state = get();
      if (event.requiresUltimate) {
        if (state.ultimateCharge < 100) {
          toast.error('Ultimate Not Ready', `Requires 100% Charge (Current: ${Math.round(state.ultimateCharge)}%)`);
          return;
        }
        state.setUltimateCharge(0);
      }
      const wasPlaying = state.isPlaying;
      const run = wasPlaying ? state.simulationRun : null;
      const wait = (ms: number) => run ? run.clock.wait(ms) : new Promise<boolean>(resolve => setTimeout(() => resolve(true), ms));
      const expire = (id: string, ms: number) => {
        void wait(ms).then(ok => {
          if (ok && (!run || get().simulationRun === run))
            set(s => ({ objects: s.objects.filter(o => o.id !== id) }));
        });
      };
      for (const action of event.actions) {
        if (wasPlaying && (!get().isPlaying || (run && get().simulationRun !== run))) break;

        const params = action.params || {};

        switch (action.type) {
          case 'dialogue': {
            const dur = Number(params.duration) || 4.0;
            get().setActiveDialogue({
              id: action.id,
              speakerId: params.speakerId || undefined,
              speakerName: params.speakerName || 'NPC',
              text: params.text || 'Hello!',
              position: params.position || 'bottom',
              duration: dur
            });
            toast.info(`${params.speakerName || 'NPC'}: ${params.text || 'Hello!'}`);
            if (!await wait(dur * 1000)) return;
            if (get().activeDialogue?.id === action.id) {
              get().setActiveDialogue(null);
            }
            break;
          }

          case 'wait_delay': {
            const duration = Number(params.duration) || 1.0;
            if (!await wait(duration * 1000)) return;
            break;
          }

          case 'toggle_visibility':
            if (params.targetId) {
              get().updateObject(params.targetId, { visible: params.visible === true });
            }
            break;

          case 'set_variable':
            if (params.key) {
              get().setGameVariable(params.key, params.value);
              get().triggerScriptedEvents('on_variable_changed', params.key);
            }
            break;

          case 'play_sound':
            try {
              const audio = new Audio(params.audioUrl || '/sounds/click.mp3');
              audio.play().catch(() => {});
            } catch (e) {
              console.error('Audio play failed', e);
            }
            break;

          case 'spawn_prefab': {
            const name = params.prefabName || 'box';
            let pos: [number, number, number] = [0, 1, 0];
            if (Array.isArray(params.position)) {
              pos = params.position as [number, number, number];
            } else if (typeof params.position === 'string') {
              try {
                pos = JSON.parse(params.position);
              } catch {}
            }
            if (!Array.isArray(pos) || pos.length !== 3 || !pos.every(Number.isFinite)) pos = [0, 1, 0];
            if (params.prefabId) {
              const source = params.prefabSceneId
                ? prefabLibrary(get()).find(t => t.id === params.prefabId && t.sceneId === params.prefabSceneId)
                : useAssetStore.getState().assets.find(a => a.id === params.prefabId);
              if (source) get().placeAsset(source, null, pos);
              else toast.error('Missing prefab', name);
              break;
            }
            get().addPrimitive(name as any);
            const updatedObjects = get().objects;
            const lastObj = updatedObjects[updatedObjects.length - 1];
            if (lastObj) {
              get().updateObject(lastObj.id, { position: pos });
            }
            break;
          }

          case 'teleport': {
            const targetId = params.targetId;
            if (!targetId) break;
            let pos: [number, number, number] = [0, 0, 0];
            if (Array.isArray(params.position)) {
              pos = params.position as [number, number, number];
            } else if (typeof params.position === 'string') {
              try {
                pos = JSON.parse(params.position);
              } catch {
                const parts = params.position.split(',').map((n: string) => parseFloat(n.trim()));
                if (parts.length === 3 && parts.every((n: number) => !isNaN(n))) {
                  pos = parts as [number, number, number];
                }
              }
            } else if (params.x !== undefined || params.y !== undefined || params.z !== undefined) {
              pos = [Number(params.x) || 0, Number(params.y) || 0, Number(params.z) || 0];
            }
            get().updateObject(targetId, { position: pos });
            toast.info(`Teleported ${targetId} to [${pos.join(', ')}]`);
            break;
          }

          case 'trigger_animation': {
            const targetId = params.targetId;
            const animName = params.animationName || params.clipName;
            if (targetId && animName) {
              get().updateObject(targetId, { activeAnimation: animName });
            }
            break;
          }

          case 'give_item': {
            const itemName = params.itemName || 'Item';
            const amount = Number(params.amount) || 1;
            const varKey = `item_${itemName.toLowerCase().replace(/\s+/g, '_')}`;
            const currentAmount = (get().gameVariables[varKey] as number) || 0;
            get().setGameVariable(varKey, currentAmount + amount);
            toast.success(`Received ${amount}x ${itemName}!`);
            break;
          }

          case 'complete_objective': {
            const questId = params.questId;
            const objIndex = params.objectiveIndex !== undefined ? Number(params.objectiveIndex) : undefined;
            const objId = params.objectiveId;
            if (questId) {
              const q = get().quests.find((quest) => quest.id === questId);
              if (q) {
                const newObjs = [...q.objectives];
                if (objIndex !== undefined && newObjs[objIndex]) {
                  newObjs[objIndex] = {
                    ...newObjs[objIndex],
                    currentCount: newObjs[objIndex].targetCount,
                    completed: true,
                  };
                } else if (objId) {
                  const idx = newObjs.findIndex((o) => o.id === objId);
                  if (idx >= 0) {
                    newObjs[idx] = {
                      ...newObjs[idx],
                      currentCount: newObjs[idx].targetCount,
                      completed: true,
                    };
                  }
                } else if (newObjs.length > 0) {
                  const idx = newObjs.findIndex((o) => !o.completed);
                  if (idx >= 0) {
                    newObjs[idx] = {
                      ...newObjs[idx],
                      currentCount: newObjs[idx].targetCount,
                      completed: true,
                    };
                  }
                }
                const allDone = newObjs.every((o) => o.completed || o.currentCount >= o.targetCount);
                get().updateQuest(questId, {
                  objectives: newObjs,
                  status: allDone ? 'completed' : q.status,
                });
                if (allDone && q.status !== 'completed') {
                  get().triggerScriptedEvents('on_quest_complete', questId);
                  toast.success('Quest Completed!', `${q.title} has been completed.`);
                }
              }
            }
            break;
          }

          case 'transform_character': {
            const charId = params.characterId;
            if (!charId) break;

            const targetForm = params.targetForm || 'ultimate';
            const characterObj = get().objects.find(o => o.id === charId);
            const pos = characterObj ? characterObj.position : [0, 1, 0];

            if (targetForm === 'ultimate') {
              get().setUltimateActive(true);
              const duration = Number(params.ultimateDuration) || 20.0;
              set({ ultimateCharacterId: charId, ultimateDuration: duration });
              let targetScale: [number, number, number] = [1.2, 1.2, 1.2];
              if (params.changeScale) {
                if (Array.isArray(params.scale)) {
                  targetScale = params.scale as [number, number, number];
                } else if (typeof params.scale === 'string') {
                  try { targetScale = JSON.parse(params.scale); } catch {}
                } else if (params.scaleX !== undefined && params.scaleY !== undefined && params.scaleZ !== undefined) {
                  targetScale = [Number(params.scaleX), Number(params.scaleY), Number(params.scaleZ)];
                }
              }

              let targetMorphWeights: Record<string, number> = { 'veins': 1.0, 'bulk': 1.2 };
              if (params.morphTargets) {
                if (typeof params.morphTargets === 'string') {
                  try { targetMorphWeights = JSON.parse(params.morphTargets); } catch {}
                } else if (typeof params.morphTargets === 'object') {
                  targetMorphWeights = params.morphTargets;
                }
              }

              get().updateObject(charId, {
                scale: targetScale,
                material: {
                  color: params.changeColor ? (params.color || '#555555') : '#555555',
                  roughness: 0.8,
                  metalness: 0.1,
                  envMapIntensity: 1.0
                },
                paintEffectType: params.applyPostEffect ? (params.postEffectType || 'electrical') : 'electrical',
                morphWeights: targetMorphWeights
              });

              if (params.playVFX && params.vfxType && params.vfxType !== 'none') {
                const vfxId = `obj_vfx_${crypto.randomUUID()}`;

                let vfxPos: [number, number, number] = [pos[0], pos[1] + 1, pos[2]];
                const attach = params.vfxAttachPoint || 'center';
                if (characterObj && characterObj.customBounds) {
                  const bounds = characterObj.customBounds;
                  if (attach === 'center') {
                    vfxPos[1] = pos[1] + (bounds.maxY - bounds.minY) / 2;
                  } else if (attach === 'head') {
                    vfxPos[1] = pos[1] + bounds.maxY;
                  } else if (attach === 'pivot') {
                    vfxPos[1] = pos[1];
                  }
                }
                if (attach === 'custom') {
                  vfxPos[0] += Number(params.vfxOffsetX) || 0;
                  vfxPos[1] += Number(params.vfxOffsetY) || 0;
                  vfxPos[2] += Number(params.vfxOffsetZ) || 0;
                }

                get().addObject({
                  id: vfxId,
                  name: `Transform ${params.vfxType}`,
                  type: 'mesh',
                  geometry: params.vfxType,
                  position: vfxPos,
                  rotation: [0, 0, 0],
                  scale: [1.5, 1.5, 1.5],
                  physics: 'none',
                  isSolid: false,
                  particleProps: {
                    count: 1000,
                    size: 0.4,
                    opacity: 0.8,
                    color: params.vfxColor || '#ff0055',
                    speed: 3.0,
                    shape: 'realistic',
                    lifetime: 2.0
                  }
                });

                const vfxDuration = Number(params.vfxDuration) || 2.0;
                expire(vfxId, vfxDuration * 1000);
              }
            } else {
              get().setUltimateActive(false);
              set({ ultimateCharacterId: null });
              get().updateObject(charId, {
                scale: [1, 1, 1],
                material: {
                  color: '#38bdf8',
                  roughness: 0.5,
                  metalness: 0.0,
                  envMapIntensity: 1.0
                },
                paintEffectType: 'none',
                morphWeights: {}
              });

              if (params.playVFX && params.vfxType && params.vfxType !== 'none') {
                const vfxId = `obj_vfx_${crypto.randomUUID()}`;

                let vfxPos: [number, number, number] = [pos[0], pos[1] + 1, pos[2]];
                const attach = params.vfxAttachPoint || 'center';
                if (characterObj && characterObj.customBounds) {
                  const bounds = characterObj.customBounds;
                  if (attach === 'center') {
                    vfxPos[1] = pos[1] + (bounds.maxY - bounds.minY) / 2;
                  } else if (attach === 'head') {
                    vfxPos[1] = pos[1] + bounds.maxY;
                  } else if (attach === 'pivot') {
                    vfxPos[1] = pos[1];
                  }
                }
                if (attach === 'custom') {
                  vfxPos[0] += Number(params.vfxOffsetX) || 0;
                  vfxPos[1] += Number(params.vfxOffsetY) || 0;
                  vfxPos[2] += Number(params.vfxOffsetZ) || 0;
                }

                get().addObject({
                  id: vfxId,
                  name: `Restore ${params.vfxType}`,
                  type: 'mesh',
                  geometry: params.vfxType,
                  position: vfxPos,
                  rotation: [0, 0, 0],
                  scale: [1.2, 1.2, 1.2],
                  physics: 'none',
                  isSolid: false,
                  particleProps: {
                    count: 800,
                    size: 0.3,
                    opacity: 0.7,
                    color: params.vfxColor || '#38bdf8',
                    speed: 2.0,
                    shape: 'circle',
                    lifetime: 1.5
                  }
                });

                expire(vfxId, 1500);
              }
            }
            break;
          }

          case 'spawn_effect': {
            const targetId = params.targetId;
            const effectType = params.effectType || 'fire';

            let pos: [number, number, number] = [0, 1, 0];
            let targetObj = null;
            if (targetId) {
              targetObj = get().objects.find(o => o.id === targetId);
              if (targetObj) pos = targetObj.position;
            }

            let vfxPos: [number, number, number] = [pos[0], pos[1], pos[2]];
            const attach = params.vfxAttachPoint || 'pivot';
            if (targetObj && targetObj.customBounds) {
              const bounds = targetObj.customBounds;
              if (attach === 'center') {
                vfxPos[1] = pos[1] + (bounds.maxY - bounds.minY) / 2;
              } else if (attach === 'head') {
                vfxPos[1] = pos[1] + bounds.maxY;
              }
            }
            if (attach === 'custom') {
              vfxPos[0] += Number(params.vfxOffsetX) || 0;
              vfxPos[1] += Number(params.vfxOffsetY) || 0;
              vfxPos[2] += Number(params.vfxOffsetZ) || 0;
            }

            const vfxId = `obj_spawned_vfx_${crypto.randomUUID()}`;
            get().addObject({
              id: vfxId,
              name: `Effect_${effectType}`,
              type: 'mesh',
              geometry: effectType,
              position: vfxPos,
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
              physics: 'none',
              isSolid: false,
              particleProps: {
                count: Number(params.count) || 800,
                size: Number(params.size) || 0.35,
                opacity: Number(params.opacity) || 0.7,
                color: params.color || '#ffffff',
                speed: Number(params.speed) || 1.5,
                shape: params.shape || 'circle',
                lifetime: Number(params.lifetime) || 3.0
              }
            });

            const lifetime = Number(params.lifetime) || 3.0;
            expire(vfxId, lifetime * 1000);
            break;
          }

          case 'apply_material_effect': {
            const targetId = params.targetId;
            if (targetId) {
              get().updateObject(targetId, {
                paintEffectType: (params.effectType || 'none') as any
              });
            }
            break;
          }

          case 'adjust_ultimate': {
            const amount = params.amount !== undefined ? Number(params.amount) : 25;
            const current = get().ultimateCharge;
            get().setUltimateCharge(current + amount);
            break;
          }
        }
      }
    },
  };
}
