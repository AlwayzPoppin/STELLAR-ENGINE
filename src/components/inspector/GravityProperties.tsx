import { useStore } from '../../store/useStore';
import { DEFAULT_WORLD_GRAVITY, resolveWorldGravity } from '../../physics/worldGravity';
import { Magnet } from 'lucide-react';

import { Section } from './Section';

export function GravityProperties() {
  const environment = useStore(s => s.environment);
  const updateEnvironment = useStore(s => s.updateEnvironment);
  return (
    <Section title="World Physics" icon={Magnet} colorClass="text-orange-400">
      <div className="space-y-2">
        <label htmlFor="world-gravity" className="text-[11px] text-text-secondary">Gravity Y (m/s²)</label>
        <div className="flex items-center gap-2">
          <input
            id="world-gravity"
            type="number"
            step="0.5"
            value={resolveWorldGravity(environment.gravity)}
            onChange={(event) => {
              const gravity = event.currentTarget.valueAsNumber;
              if (Number.isFinite(gravity)) updateEnvironment({ gravity });
            }}
            className="w-full bg-bg-deep border border-border rounded px-2 py-1 text-[11px] font-mono text-text-primary"
          />
          <button type="button" aria-label="Reset world gravity to default" onClick={() => updateEnvironment({ gravity: DEFAULT_WORLD_GRAVITY })}
            className="text-[10px] text-text-secondary hover:text-text-primary cursor-pointer">Reset</button>
        </div>
        <p className="text-[10px] text-text-secondary/70">Negative pulls down. Zero disables gravity. Applies to all scenes in this project.</p>
      </div>
    </Section>
  );
}
