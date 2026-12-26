import { useStore } from '../../store/useStore';
import { Gamepad2 } from 'lucide-react';

import { Section } from './Section';
import type { PlayerTarget } from './playerTarget';

export function AbilitiesProperties({ targetPlayerObj, targetActions }: PlayerTarget) {
  const updateObject = useStore(s => s.updateObject);
  return (
    <Section title="Abilities" icon={Gamepad2} colorClass="text-violet-400">
      <div className="grid grid-cols-2 gap-2">
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
            checked={targetActions.sprintEnabled === true}
            onChange={(e) =>
              updateObject(targetPlayerObj.id, {
                characterActions: { ...targetActions, sprintEnabled: e.target.checked },
              })
            }
          />
          <span className="text-[11px] text-text-primary">Sprint <span className="text-text-secondary/70">(Shift)</span></span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
            checked={targetActions.crouchEnabled === true}
            onChange={(e) =>
              updateObject(targetPlayerObj.id, {
                characterActions: { ...targetActions, crouchEnabled: e.target.checked },
              })
            }
          />
          <span className="text-[11px] text-text-primary">Crouch <span className="text-text-secondary/70">(hold C)</span></span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
            checked={targetActions.dashEnabled === true}
            onChange={(e) =>
              updateObject(targetPlayerObj.id, {
                characterActions: { ...targetActions, dashEnabled: e.target.checked },
              })
            }
          />
          <span className="text-[11px] text-text-primary">Dash / Dodge <span className="text-text-secondary/70">(Q)</span></span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
            checked={targetActions.doubleJump === true}
            onChange={(e) =>
              updateObject(targetPlayerObj.id, {
                characterActions: { ...targetActions, doubleJump: e.target.checked },
              })
            }
          />
          <span className="text-[11px] text-text-primary">Double Jump <span className="text-text-secondary/70">(Space twice)</span></span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
            checked={targetActions.autoJump === true}
            onChange={(e) =>
              updateObject(targetPlayerObj.id, {
                characterActions: { ...targetActions, autoJump: e.target.checked },
              })
            }
          />
          <span className="text-[11px] text-text-primary">Auto Jump <span className="text-text-secondary/70">(automatic)</span></span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
            checked={targetActions.autoClimb === true}
            onChange={(e) =>
              updateObject(targetPlayerObj.id, {
                characterActions: { ...targetActions, autoClimb: e.target.checked },
              })
            }
          />
          <span className="text-[11px] text-text-primary">Auto-Climb <span className="text-text-secondary/70">(automatic)</span></span>
        </label>
      </div>

      {targetActions.dashEnabled && (
        <div className="space-y-2 pt-2.5">
          <div className="grid grid-cols-[80px_1fr] items-center gap-2">
            <span className="text-[11px] text-text-secondary">Dash Dist</span>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="1"
                max="20"
                step="0.5"
                className="w-full accent-rose-500 cursor-pointer"
                value={targetActions.dashDistance ?? 5.0}
                onChange={(e) =>
                  updateObject(targetPlayerObj.id, {
                    characterActions: {
                      ...targetActions,
                      dashDistance: parseFloat(e.target.value),
                    },
                  })
                }
              />
              <span className="w-10 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                {(targetActions.dashDistance ?? 5.0).toFixed(1)}m
              </span>
            </div>
          </div>

          <div className="grid grid-cols-[80px_1fr] items-center gap-2">
            <span className="text-[11px] text-text-secondary">Cooldown</span>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="0.1"
                max="5"
                step="0.1"
                className="w-full accent-rose-500 cursor-pointer"
                value={targetActions.dashCooldown ?? 1.0}
                onChange={(e) =>
                  updateObject(targetPlayerObj.id, {
                    characterActions: {
                      ...targetActions,
                      dashCooldown: parseFloat(e.target.value),
                    },
                  })
                }
              />
              <span className="w-10 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                {(targetActions.dashCooldown ?? 1.0).toFixed(1)}s
              </span>
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}
