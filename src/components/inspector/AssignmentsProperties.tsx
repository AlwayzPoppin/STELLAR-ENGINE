import { loadedAnimationsRegistry, useStore } from '../../store/useStore';
import { resolveCharacterClip, resolveFallClip } from '../../utils/characterAnimation';
import { Bone } from 'lucide-react';

import { Section } from './Section';
import type { PlayerTarget } from './playerTarget';

export function AssignmentsProperties({ targetPlayerObj }: PlayerTarget) {
  const updateObject = useStore(s => s.updateObject);
  const playerAnimationClips = loadedAnimationsRegistry[targetPlayerObj.id] ?? [];
  const playerAnimationClipNames = playerAnimationClips.map((clip) => clip.name);
  const animationAssignments = [
    { label: 'Idle', role: 'idle', key: 'idle', baseKey: 'idle' },
    { label: 'Walk', role: 'walk', key: 'walk_fwd', baseKey: 'walk' },
    { label: 'Run', role: 'sprint', key: 'run_fwd', baseKey: 'run' },
    { label: 'Jump', role: 'jump', key: 'jump', baseKey: 'jump' },
    { label: 'Fall', role: 'fall', key: 'fall', baseKey: 'fall' },
    { label: 'Landing', role: 'land', key: 'land', baseKey: 'land' },
    { label: 'Crouch Idle', role: 'crouch', key: 'crouch_idle', baseKey: 'crouch_idle' },
    { label: 'Crouch Move', role: 'crouch_walk', key: 'crouch_walk', baseKey: 'crouch_walk' },
    { label: 'Dash / Dodge', role: 'dash', key: 'dash', baseKey: 'dash' },
    { label: 'Climb / Vault', role: 'climb', key: 'climb', baseKey: 'climb' },
  ] as const;

  return (
    <Section title="Animation Assignments" icon={Bone} colorClass="text-violet-400" defaultExpanded={false}>
      <div className="space-y-2">
        <p className="text-[10px] leading-relaxed text-text-secondary">
          Automatic matches use clip names. Missing action clips fall back to the idle or airborne pose; gameplay stays enabled.
        </p>
        {animationAssignments.map(({ label, role, key, baseKey }) => {
          const explicit = targetPlayerObj.animationMap?.[key];
          const inherited = targetPlayerObj.baseLocomotion?.[baseKey];
          const resolvedClip = resolveCharacterClip(targetPlayerObj, role, playerAnimationClips);
          const idleClip = resolveCharacterClip(targetPlayerObj, 'idle', playerAnimationClips);
          const fallClip = role === 'fall' ? resolveFallClip(targetPlayerObj, playerAnimationClips) : null;
          const jumpClip = role === 'fall' ? resolveCharacterClip(targetPlayerObj, 'jump', playerAnimationClips) : null;
          const usesAirborneHold = role === 'fall' && !fallClip && !!jumpClip && jumpClip.name !== idleClip?.name;
          const usesIdleFallback = !usesAirborneHold && role !== 'idle' && resolvedClip && idleClip?.name === resolvedClip.name;
          return (
            <label key={key} className="grid grid-cols-[82px_1fr] items-center gap-2">
              <span className="text-[10px] text-text-secondary">{label}</span>
              <div className="min-w-0">
                <select
                  aria-label={`Animation assignment ${label}`}
                  className="w-full bg-bg-deep border border-border rounded px-2 py-1 text-[10px] text-text-primary focus:border-accent outline-none"
                  value={explicit ?? inherited ?? ''}
                  disabled={!playerAnimationClipNames.length}
                  onChange={(e) => {
                    const animationMap = { ...targetPlayerObj.animationMap };
                    if (e.target.value) animationMap[key] = e.target.value;
                    else delete animationMap[key];
                    updateObject(targetPlayerObj.id, {
                      animationMap: Object.keys(animationMap).length ? animationMap : undefined,
                    });
                  }}
                >
                  <option value="">Automatic</option>
                  {playerAnimationClipNames.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
                <span className={`mt-0.5 block truncate text-[9px] ${usesIdleFallback ? 'text-amber-400/80' : 'text-text-secondary/60'}`}>
                  {usesAirborneHold
                    ? `Airborne hold: ${jumpClip!.name}`
                    : resolvedClip
                    ? `${usesIdleFallback ? 'Fallback' : 'Current'}: ${resolvedClip.name}`
                    : playerAnimationClipNames.length ? 'No matching clip; safe pose fallback' : 'Clip list appears after model load'}
                </span>
              </div>
            </label>
          );
        })}
      </div>
    </Section>
  );
}
