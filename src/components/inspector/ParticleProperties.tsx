import { useStore } from '../../store/useStore';
import { SlidersHorizontal } from 'lucide-react';

import type { SceneObject } from '../../store/types';
import { Section } from './Section';

export function ParticleProperties({ selectedObj }: { selectedObj: SceneObject }) {
  const updateObject = useStore(s => s.updateObject);
  return (
    <Section title="Particle Emitter" icon={SlidersHorizontal} colorClass="text-cyan-400">
      {/* Particle Emitter Type Choice */}
      <div className="grid grid-cols-[90px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Effect Type</span>
        <select
          className="w-full bg-bg-deep border border-border text-text-primary px-2 py-1 rounded-[4px] text-[11px] focus:border-accent focus:outline-none transition-all"
          value={selectedObj.geometry || selectedObj.type}
          onChange={(e) => {
            const newType = e.target.value;
            let color = '#ffffff';
            let size = 0.25;
            let opacity = 0.6;
            if (newType === 'fire') { color = '#f97316'; size = 0.35; opacity = 0.7; }
            else if (newType === 'tornado') { color = '#a3a3a3'; size = 0.55; opacity = 0.7; }
            else if (newType === 'smoke') { color = '#a3a3a3'; size = 0.55; opacity = 0.25; }
            else if (newType === 'water') { color = '#38bdf8'; size = 0.25; opacity = 0.6; }
            else if (newType === 'sparks') { color = '#eab308'; size = 0.15; opacity = 0.9; }

            updateObject(selectedObj.id, {
              geometry: newType as any,
              particleProps: {
                ...(selectedObj.particleProps || {}),
                color,
                size,
                opacity,
              }
            });
          }}
        >
          <option value="fire">Fire</option>
          <option value="tornado">Tornado</option>
          <option value="smoke">Smoke & Steam</option>
          <option value="water">Water Splash</option>
          <option value="sparks">Glowing Sparks</option>
        </select>
      </div>

      {/* Particle Shape Select */}
      <div className="grid grid-cols-[90px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Particle Shape</span>
        <select
          className="w-full bg-bg-deep border border-border text-text-primary px-2 py-1 rounded-[4px] text-[11px] focus:border-accent focus:outline-none transition-all"
          value={selectedObj.particleProps?.shape ?? 'circle'}
          onChange={(e) => {
            updateObject(selectedObj.id, {
              particleProps: {
                ...(selectedObj.particleProps || {}),
                shape: e.target.value as any
              }
            });
          }}
        >
          <option value="realistic">Realistic Puff (Wispy)</option>
          <option value="circle">Soft Circle (Fluffy)</option>
          <option value="spark">Glow Spark (Sharp)</option>
          <option value="square">Digital Square</option>
        </select>
      </div>

      {/* Particle Count */}
      <div className="grid grid-cols-[90px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Particle Count</span>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min="10"
            max="5000"
            step="50"
            className="w-full accent-cyan-400"
            value={selectedObj.particleProps?.count ?? 150}
            onChange={(e) => {
              updateObject(selectedObj.id, {
                particleProps: {
                  ...(selectedObj.particleProps || {}),
                  count: parseInt(e.target.value)
                }
              });
            }}
          />
          <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
            {selectedObj.particleProps?.count ?? 150}
          </span>
        </div>
      </div>

      {/* Particle Size */}
      <div className="grid grid-cols-[90px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Particle Size</span>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min="0.05"
            max="2.0"
            step="0.05"
            className="w-full accent-cyan-400"
            value={selectedObj.particleProps?.size ?? 0.25}
            onChange={(e) => {
              updateObject(selectedObj.id, {
                particleProps: {
                  ...(selectedObj.particleProps || {}),
                  size: parseFloat(e.target.value)
                }
              });
            }}
          />
          <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
            {(selectedObj.particleProps?.size ?? 0.25).toFixed(2)}
          </span>
        </div>
      </div>

      {/* Particle Spread */}
      <div className="grid grid-cols-[90px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Spread</span>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min="0.1"
            max="10.0"
            step="0.1"
            className="w-full accent-cyan-400"
            value={selectedObj.particleProps?.spread ?? 1.0}
            onChange={(e) => {
              updateObject(selectedObj.id, {
                particleProps: {
                  ...(selectedObj.particleProps || {}),
                  spread: parseFloat(e.target.value)
                }
              });
            }}
          />
          <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
            {(selectedObj.particleProps?.spread ?? 1.0).toFixed(1)}
          </span>
        </div>
      </div>

      {/* Particle Opacity */}
      <div className="grid grid-cols-[90px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Opacity</span>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min="0.0"
            max="1.0"
            step="0.05"
            className="w-full accent-cyan-400"
            value={selectedObj.particleProps?.opacity ?? 0.6}
            onChange={(e) => {
              updateObject(selectedObj.id, {
                particleProps: {
                  ...(selectedObj.particleProps || {}),
                  opacity: parseFloat(e.target.value)
                }
              });
            }}
          />
          <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
            {(selectedObj.particleProps?.opacity ?? 0.6).toFixed(2)}
          </span>
        </div>
      </div>

      {/* Particle Color */}
      <div className="grid grid-cols-[90px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Tint Color</span>
        <div className="flex items-center gap-2">
          <div className="relative w-full h-7 rounded border border-border overflow-hidden">
            <input
              type="color"
              className="absolute -inset-2 w-12 h-12 cursor-pointer appearance-none bg-transparent"
              value={selectedObj.particleProps?.color ?? '#ffffff'}
              onChange={(e) => {
                updateObject(selectedObj.id, {
                  particleProps: {
                    ...(selectedObj.particleProps || {}),
                    color: e.target.value
                  }
                });
              }}
            />
          </div>
          <span className="font-mono text-[10px] text-text-primary bg-bg-deep px-1.5 py-1 rounded border border-border uppercase">
            {selectedObj.particleProps?.color ?? '#ffffff'}
          </span>
        </div>
      </div>

      {/* Particle Speed */}
      <div className="grid grid-cols-[90px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Rise Velocity</span>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min="0.1"
            max="5.0"
            step="0.1"
            className="w-full accent-cyan-400"
            value={selectedObj.particleProps?.speed ?? 1.5}
            onChange={(e) => {
              updateObject(selectedObj.id, {
                particleProps: {
                  ...(selectedObj.particleProps || {}),
                  speed: parseFloat(e.target.value)
                }
              });
            }}
          />
          <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
            {(selectedObj.particleProps?.speed ?? 1.5).toFixed(1)}x
          </span>
        </div>
      </div>

      {/* Particle Lifetime */}
      <div className="grid grid-cols-[90px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Lifetime / Height</span>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min="0.5"
            max="10.0"
            step="0.1"
            className="w-full accent-cyan-400"
            value={selectedObj.particleProps?.lifetime ?? 4.0}
            onChange={(e) => {
              updateObject(selectedObj.id, {
                particleProps: {
                  ...(selectedObj.particleProps || {}),
                  lifetime: parseFloat(e.target.value)
                }
              });
            }}
          />
          <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
            {(selectedObj.particleProps?.lifetime ?? 4.0).toFixed(1)}s
          </span>
        </div>
      </div>

      {/* Apply Physics (Wind) */}
      <div className="flex flex-col gap-2 mt-2 pt-2 border-t border-border/40">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-emerald-400">Apply Physics (Wind)</span>
          <input
            type="checkbox"
            className="w-3.5 h-3.5 accent-emerald-500 rounded border-border"
            checked={selectedObj.particleProps?.applyPhysics ?? true}
            onChange={(e) => {
              updateObject(selectedObj.id, {
                particleProps: {
                  ...(selectedObj.particleProps || {}),
                  applyPhysics: e.target.checked
                }
              });
            }}
          />
        </div>
        <span className="text-[10px] text-text-secondary leading-normal">
          Enables particles to bend and swirl based on global weather and wind velocity settings.
        </span>
      </div>

      {/* Emit Sparks Layer */}
      {selectedObj.geometry === 'fire' && (
        <div className="flex flex-col gap-2 mt-2 pt-2 border-t border-border/40">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-orange-400">Emit Sparks Layer</span>
            <input
              type="checkbox"
              className="w-3.5 h-3.5 accent-orange-500 rounded border-border"
              checked={selectedObj.particleProps?.emitSparks ?? true}
              onChange={(e) => {
                updateObject(selectedObj.id, {
                  particleProps: {
                    ...(selectedObj.particleProps || {}),
                    emitSparks: e.target.checked
                  }
                });
              }}
            />
          </div>

          {(selectedObj.particleProps?.emitSparks ?? true) && (
            <div className="pl-3 border-l-2 border-orange-500/30 flex flex-col gap-2.5 mt-1">
              {/* Blend Mode */}
              <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                <span className="text-[10px] text-text-secondary">Blend Mode</span>
                <div className="flex gap-1.5">
                  <button
                    className={`flex-1 py-1 rounded text-[10px] font-medium transition-all ${
                      (selectedObj.particleProps?.sparksBlendMode ?? 'additive') === 'additive'
                        ? 'bg-purple-600/90 text-white shadow-sm border border-purple-500/30'
                        : 'bg-bg-deep text-text-secondary hover:text-text-primary border border-border/50'
                    }`}
                    onClick={() => {
                      updateObject(selectedObj.id, {
                        particleProps: {
                          ...(selectedObj.particleProps || {}),
                          sparksBlendMode: 'additive'
                        }
                      });
                    }}
                  >
                    Additive
                  </button>
                  <button
                    className={`flex-1 py-1 rounded text-[10px] font-medium transition-all ${
                      (selectedObj.particleProps?.sparksBlendMode ?? 'additive') === 'normal'
                        ? 'bg-purple-600/90 text-white shadow-sm border border-purple-500/30'
                        : 'bg-bg-deep text-text-secondary hover:text-text-primary border border-border/50'
                    }`}
                    onClick={() => {
                      updateObject(selectedObj.id, {
                        particleProps: {
                          ...(selectedObj.particleProps || {}),
                          sparksBlendMode: 'normal'
                        }
                      });
                    }}
                  >
                    Normal
                  </button>
                </div>
              </div>

              {/* Emission Rate */}
              <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                <span className="text-[10px] text-text-secondary">Emission Rate (p/s)</span>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="10"
                    max="500"
                    step="10"
                    className="w-full accent-orange-500"
                    value={selectedObj.particleProps?.sparksEmissionRate ?? 200}
                    onChange={(e) => {
                      updateObject(selectedObj.id, {
                        particleProps: {
                          ...(selectedObj.particleProps || {}),
                          sparksEmissionRate: parseInt(e.target.value)
                        }
                      });
                    }}
                  />
                  <span className="w-8 font-mono text-[9px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                    {selectedObj.particleProps?.sparksEmissionRate ?? 200}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Section>
  );
}
