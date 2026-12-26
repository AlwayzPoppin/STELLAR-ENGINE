import { useStore } from '../../store/useStore';
import { Magnet } from 'lucide-react';

import type { SceneObject } from '../../store/types';
import { Section } from './Section';

export function PhysicsProperties({ selectedObj, isStarterPlayer, massUnit, setMassUnit }: { selectedObj: SceneObject; isStarterPlayer: boolean; massUnit: 'kg' | 'lbs'; setMassUnit: (unit: 'kg' | 'lbs') => void }) {
  const updateObject = useStore(s => s.updateObject);
  const isPlaying = useStore(s => s.isPlaying);
  return (
    <Section title={isStarterPlayer ? 'Collision' : 'Physics'} defaultExpanded={false} icon={Magnet} colorClass="text-orange-400">
      <div className="space-y-3">
        <div className="grid grid-cols-[80px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary">Body Type</span>
          <select aria-label="Body Type"
            className="bg-bg-deep border border-border text-text-primary px-2 py-1.5 rounded-md w-full font-mono text-[11px] focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none transition-all disabled:opacity-50"
            value={selectedObj.physics || 'none'}
            disabled={isPlaying}
            onChange={(e) => updateObject(selectedObj.id, { physics: e.target.value as any })}
          >
            <option value="none">None (No Colli.)</option>
            <option value="dynamic">Dynamic (Gravity)</option>
            <option value="fixed">Fixed (Static)</option>
          </select>
        </div>

        {selectedObj.physics && selectedObj.physics !== 'none' && (
          <>
            <div className="grid grid-cols-[80px_1fr] items-center gap-2 mb-1">
              <span className="text-[11px] text-text-secondary">Collisions</span>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
                  checked={selectedObj.physicsCollisions !== false}
                  disabled={isPlaying}
                  onChange={(e) => updateObject(selectedObj.id, { physicsCollisions: e.target.checked })}
                />
                <span className="text-xs text-text-primary">Enabled</span>
              </label>
            </div>

            <div className="grid grid-cols-[80px_1fr] items-center gap-2 mb-1">
              <span className="text-[11px] text-text-secondary">Anchored</span>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
                  checked={selectedObj.anchored === true}
                  disabled={isPlaying}
                  onChange={(e) => updateObject(selectedObj.id, { anchored: e.target.checked })}
                />
                <span className="text-xs text-text-primary">Enabled</span>
              </label>
            </div>

            <div className="grid grid-cols-[80px_1fr] items-center gap-2 mb-1">
              <span className="text-[11px] text-text-secondary">Is Solid</span>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
                  checked={selectedObj.isSolid === true}
                  disabled={isPlaying}
                  onChange={(e) => updateObject(selectedObj.id, { isSolid: e.target.checked })}
                />
                <span className="text-xs text-text-primary">Enabled</span>
              </label>
            </div>

            {selectedObj.physicsCollisions !== false && (
              <div className="grid grid-cols-[80px_1fr] items-center gap-2 mb-2">
                <span className="text-[11px] text-text-secondary">Collider Shape</span>
                <select
                  className="w-full bg-bg-deep border border-border rounded px-2 py-1 text-xs text-text-primary focus:border-accent outline-none"
                  value={selectedObj.physicsColliderType || 'auto'}
                  disabled={isPlaying}
                  onChange={(e) => updateObject(selectedObj.id, { physicsColliderType: e.target.value as any })}
                >
                  <option value="auto">Auto (Hull)</option>
                  <option value="cuboid">Cuboid / Box</option>
                  <option value="ball">Ball / Sphere</option>
                  <option value="hull">Convex Hull</option>
                  <option value="trimesh">Trimesh (Complex)</option>
                </select>
              </div>
            )}

            <div className="h-px bg-border my-2" />
            <div
              className="grid grid-cols-[80px_1fr] items-start gap-2 cursor-help"
              title="Weight of object (in kg or lbs). Controls gravity force, inertia, and fluid displacement depth."
            >
              <div className="flex flex-col gap-1.5 pt-1 w-full">
                <span className="text-[11px] text-text-secondary border-b border-dotted border-text-secondary/40 w-max hover:border-accent hover:text-text-primary transition-colors">Mass</span>
                <div className="flex items-center bg-bg-deep border border-border/80 rounded p-0.5 select-none w-max">
                  <button
                    type="button"
                    onClick={() => setMassUnit('kg')}
                    className={`px-1 py-0.5 text-[9px] font-bold rounded transition-colors cursor-pointer border-none ${
                      massUnit === 'kg'
                        ? 'bg-accent text-white shadow-xs'
                        : 'text-text-secondary hover:text-text-primary bg-transparent'
                    }`}
                    title="Switch to Kilograms (kg)"
                  >
                    kg
                  </button>
                  <button
                    type="button"
                    onClick={() => setMassUnit('lbs')}
                    className={`px-1 py-0.5 text-[9px] font-bold rounded transition-colors cursor-pointer border-none ${
                      massUnit === 'lbs'
                        ? 'bg-accent text-white shadow-xs'
                        : 'text-text-secondary hover:text-text-primary bg-transparent'
                    }`}
                    title="Switch to Pounds (lbs)"
                  >
                    lbs
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <input
                  type="number"
                  step={massUnit === 'kg' ? '0.1' : '0.2'}
                  min="0.1"
                  className="w-full bg-bg-deep border border-border text-text-primary px-2 py-1 rounded-[4px] font-mono text-[11px] focus:border-accent focus:outline-none disabled:opacity-50"
                  value={
                    massUnit === 'kg'
                      ? (selectedObj.physicsMass ?? 1)
                      : parseFloat(((selectedObj.physicsMass ?? 1) * 2.20462).toFixed(2))
                  }
                  disabled={selectedObj.physics === 'fixed' || isPlaying}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (isNaN(val)) return;
                    const massKg = massUnit === 'kg' ? Math.max(0.1, val) : Math.max(0.05, val / 2.20462);
                    updateObject(selectedObj.id, { physicsMass: parseFloat(massKg.toFixed(3)) });
                  }}
                />
                <span className="text-[10px] font-mono text-text-tertiary select-none w-6 text-right">
                  {massUnit}
                </span>
              </div>
            </div>

            <div
              className="grid grid-cols-[80px_1fr] items-center gap-2 cursor-help"
              title="Restitution coefficient (0.0 to 2.0). Higher values retain kinetic energy and cause springy bounces on impact."
            >
              <span className="text-[11px] text-text-secondary border-b border-dotted border-text-secondary/40 w-max hover:border-accent hover:text-text-primary transition-colors">Bounciness</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.1"
                  className="w-full accent-orange-400 disabled:opacity-50"
                  value={selectedObj.physicsRestitution ?? 0}
                  disabled={isPlaying}
                  onChange={(e) => updateObject(selectedObj.id, { physicsRestitution: parseFloat(e.target.value) })}
                />
                <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {(selectedObj.physicsRestitution ?? 0).toFixed(1)}
                </span>
              </div>
            </div>

            <div
              className="grid grid-cols-[80px_1fr] items-center gap-2 cursor-help"
              title="Surface resistance (0.0 to 2.0). Higher values prevent sliding against other objects or terrain."
            >
              <span className="text-[11px] text-text-secondary border-b border-dotted border-text-secondary/40 w-max hover:border-accent hover:text-text-primary transition-colors">Friction</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0"
                  max="2"
                  step="0.1"
                  className="w-full accent-orange-400 disabled:opacity-50"
                  value={selectedObj.physicsFriction ?? 0.5}
                  disabled={isPlaying}
                  onChange={(e) => updateObject(selectedObj.id, { physicsFriction: parseFloat(e.target.value) })}
                />
                <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {(selectedObj.physicsFriction ?? 0.5).toFixed(1)}
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </Section>
  );
}
