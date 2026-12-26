import { useStore } from '../../store/useStore';
import { Box, ChevronDown, ChevronUp } from 'lucide-react';
import { ScrubbableInput } from '../ScrubbableInput';

import type { SceneObject } from '../../store/types';
import { Section } from './Section';
import type { PlayerTarget } from './playerTarget';

export function TransformProperties({ selectedObj, isStarterPlayer, targetPlayerObj, targetActions }: { selectedObj: SceneObject; isStarterPlayer: boolean } & PlayerTarget) {
  const updateObject = useStore(s => s.updateObject);
  return (
    <Section title="Transform" defaultExpanded={!isStarterPlayer} icon={Box} colorClass="text-accent">
      <div className="space-y-2.5">
        {['Position', 'Rotation', 'Scale'].map((label) => {
          const prop = label.toLowerCase() as 'position' | 'rotation' | 'scale';
          const vec = selectedObj[prop];
          return (
            <div key={label} className="grid grid-cols-[80px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary">{label}{prop === 'rotation' ? ' (°)' : prop === 'position' ? ' (m)' : ''}</span>
              <div className="flex gap-1.5 w-full">
                {['X', 'Y', 'Z'].map((axis, i) => (
                  <ScrubbableInput
                    key={axis}
                    label={axis}
                    value={prop === 'rotation' ? Math.round(vec[i] * (180 / Math.PI)) : vec[i]}
                    step={prop === 'position' ? 0.1 : prop === 'rotation' ? 1 : 0.1}
                    precision={prop === 'rotation' ? 0 : 2}
                    onChange={(val) => {
                      const newValue = prop === 'rotation' ? val * (Math.PI / 180) : val;
                      const newVec = [...vec] as [number, number, number];
                      newVec[i] = newValue;
                      updateObject(selectedObj.id, { [prop]: newVec });
                    }}
                  />
                ))}
              </div>
            </div>
          );
        })}

        {isStarterPlayer && (
          <div className="pt-2 pb-1 border-t border-border/40 mt-3">
            <div className="grid grid-cols-[80px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary flex items-center" title="Fine-tune character model Y-axis orientation relative to character controller">
                Mesh Y-Offset
              </span>
              <div className="flex gap-2 items-center">
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="1"
                  className="w-full accent-rose-500 cursor-pointer"
                  value={targetActions.orientationOffset ?? 0}
                  onChange={(e) =>
                    updateObject(targetPlayerObj.id, {
                      characterActions: {
                        ...targetActions,
                        orientationOffset: parseInt(e.target.value, 10),
                      },
                    })
                  }
                />
                <div className="relative shrink-0 flex items-center bg-bg-deep rounded border border-border focus-within:border-accent">
                  <input
                    type="number"
                    min="-180"
                    max="180"
                    step="1"
                    className="w-14 font-mono text-[10px] text-text-primary text-right bg-transparent pl-1.5 pr-1 py-1 focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    value={targetActions.orientationOffset ?? 0}
                    onChange={(e) => {
                      let val = parseInt(e.target.value, 10);
                      if (!isNaN(val)) {
                        const clamped = Math.max(-180, Math.min(180, val));
                        updateObject(targetPlayerObj.id, {
                          characterActions: {
                            ...targetActions,
                            orientationOffset: clamped,
                          },
                        });
                      }
                    }}
                    onBlur={(e) => {
                      let val = parseInt(e.target.value, 10);
                      if (isNaN(val)) val = 0;
                      val = Math.max(-180, Math.min(180, val));
                      updateObject(targetPlayerObj.id, {
                        characterActions: {
                          ...targetActions,
                          orientationOffset: val,
                        },
                      });
                    }}
                  />
                  <span className="font-mono text-[10px] text-text-secondary pr-1 select-none">
                    °
                  </span>
                  <div className="flex flex-col border-l border-border/80 shrink-0">
                    <button
                      type="button"
                      className="px-1 py-[1px] hover:bg-white/10 text-zinc-400 hover:text-white transition-colors flex items-center justify-center cursor-pointer"
                      title="Increment 1° (Shift+Click for +15°)"
                      onClick={(e) => {
                        const step = e.shiftKey ? 15 : 1;
                        const current = targetActions.orientationOffset ?? 0;
                        const next = Math.min(180, current + step);
                        updateObject(targetPlayerObj.id, {
                          characterActions: {
                            ...targetActions,
                            orientationOffset: next,
                          },
                        });
                      }}
                    >
                      <ChevronUp size={10} strokeWidth={2.5} />
                    </button>
                    <button
                      type="button"
                      className="px-1 py-[1px] hover:bg-white/10 text-zinc-400 hover:text-white transition-colors flex items-center justify-center cursor-pointer border-t border-border/50"
                      title="Decrement 1° (Shift+Click for -15°)"
                      onClick={(e) => {
                        const step = e.shiftKey ? 15 : 1;
                        const current = targetActions.orientationOffset ?? 0;
                        const next = Math.max(-180, current - step);
                        updateObject(targetPlayerObj.id, {
                          characterActions: {
                            ...targetActions,
                            orientationOffset: next,
                          },
                        });
                      }}
                    >
                      <ChevronDown size={10} strokeWidth={2.5} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}
