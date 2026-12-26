import { useStore } from '../../store/useStore';
import { DEFAULT_PLAYER_JUMP_POWER, DEFAULT_PLAYER_RUN_SPEED, DEFAULT_PLAYER_WALK_SPEED } from '../../utils/playerMovement';
import { Activity } from 'lucide-react';

import { Section } from './Section';
import type { PlayerTarget } from './playerTarget';

export function PlayerProperties({ targetPlayerObj }: PlayerTarget) {
  const updateObject = useStore(s => s.updateObject);
  return (
    <Section title="Movement" icon={Activity} colorClass="text-teal-400">
      <div className="grid grid-cols-2 gap-2">
        <div title="Base walking movement speed in meters per second. Set to 0 to disable horizontal movement.">
          <label className="text-[10px] text-text-secondary block mb-1">Walk Speed (m/s)</label>
          <input aria-label="Walk Speed"
            type="number"
            step="0.5"
            min="0"
            max="50"
            className="w-full bg-bg-deep border border-border text-text-primary px-2 py-1 rounded-[4px] font-mono text-[11px] focus:border-accent focus:outline-none"
            value={targetPlayerObj.walkSpeed ?? DEFAULT_PLAYER_WALK_SPEED}
            onChange={(e) => { const value = e.currentTarget.valueAsNumber; if (Number.isFinite(value)) updateObject(targetPlayerObj.id, { walkSpeed: Math.min(50, Math.max(0, value)) }); }}
          />
        </div>
        <div title="Sprint movement speed when holding Shift (m/s).">
          <label className="text-[10px] text-text-secondary block mb-1">Run Speed (m/s)</label>
          <input aria-label="Run Speed"
            type="number"
            step="0.5"
            min="0"
            max="100"
            className="w-full bg-bg-deep border border-border text-text-primary px-2 py-1 rounded-[4px] font-mono text-[11px] focus:border-accent focus:outline-none"
            value={targetPlayerObj.runSpeed ?? DEFAULT_PLAYER_RUN_SPEED}
            onChange={(e) => { const value = e.currentTarget.valueAsNumber; if (Number.isFinite(value)) updateObject(targetPlayerObj.id, { runSpeed: Math.min(100, Math.max(0, value)) }); }}
          />
        </div>
        <div className="col-span-2" title="Legacy Jump Power units. 15 preserves the original 7 m/s takeoff; lower values scale proportionally. 0 disables jumping.">
          <label className="text-[10px] text-text-secondary block mb-1">Jump Power <span className="text-text-secondary/70 normal-case">(15 = 7 m/s)</span></label>
          <input aria-label="Jump Power"
            type="number"
            step="0.5"
            min="0"
            max="100"
            className="w-full bg-bg-deep border border-border text-text-primary px-2 py-1 rounded-[4px] font-mono text-[11px] focus:border-accent focus:outline-none"
            value={targetPlayerObj.jumpHeight ?? DEFAULT_PLAYER_JUMP_POWER}
            onChange={(e) => { const value = e.currentTarget.valueAsNumber; if (Number.isFinite(value)) updateObject(targetPlayerObj.id, { jumpHeight: Math.min(100, Math.max(0, value)) }); }}
          />
        </div>
      </div>
    </Section>
  );
}
