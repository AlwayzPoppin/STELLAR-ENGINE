import { useStore } from '../../store/useStore';
import { Cloud } from 'lucide-react';

import { Section } from './Section';

export function SkyProperties() {
  const environment = useStore(s => s.environment);
  const updateEnvironment = useStore(s => s.updateEnvironment);
  return (
    <Section defaultExpanded={false} title="Sky & Clouds" icon={Cloud} colorClass="text-sky-400">
      <div className="space-y-3">
        {/* Enable Clouds Checkbox */}
        <div className="flex items-center justify-between pb-2 border-b border-border/40">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
              checked={environment.cloudsEnabled !== false}
              onChange={(e) => updateEnvironment({ cloudsEnabled: e.target.checked })}
            />
            <span className="text-xs text-text-primary font-medium">Volumetric Clouds Enabled</span>
          </label>
        </div>

        {environment.cloudsEnabled !== false && (
          <div className="space-y-2.5">
            {/* Cloud Preset / Model Type */}
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary font-medium">Cloud Type</span>
              <select
                className="bg-bg-deep border border-border text-text-primary px-2 py-1 rounded-md w-full font-mono text-[11px] focus:border-accent outline-none cursor-pointer"
                value={environment.cloudsType || 'volumetric'}
                onChange={(e) => updateEnvironment({ cloudsType: e.target.value as any })}
              >
                <option value="volumetric">☁️ Volumetric Cumulus</option>
                <option value="flat">🌤️ Flat Stratus Layer</option>
                <option value="cirrus">🌫️ Wispy Cirrus</option>
                <option value="nimbus">🌧️ Storm Nimbus</option>
                <option value="blizzard">🌨️ Blizzard</option>
              </select>
            </div>

            {/* Cloud Density Slider */}
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary font-medium">Density</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0.0"
                  max="1.0"
                  step="0.05"
                  className="w-full accent-sky-400"
                  value={environment.cloudsDensity ?? 0.5}
                  onChange={(e) => updateEnvironment({ cloudsDensity: parseFloat(e.target.value) })}
                />
                <span className="w-10 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {((environment.cloudsDensity ?? 0.5) * 100).toFixed(0)}%
                </span>
              </div>
            </div>

            {/* Cloud Speed Slider */}
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary font-medium">Drift Speed</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0.0"
                  max="5.0"
                  step="0.1"
                  className="w-full accent-sky-400"
                  value={environment.cloudsSpeed ?? 1.0}
                  onChange={(e) => updateEnvironment({ cloudsSpeed: parseFloat(e.target.value) })}
                />
                <span className="w-10 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {(environment.cloudsSpeed ?? 1.0).toFixed(1)}x
                </span>
              </div>
            </div>

            {/* Cloud Altitude / Height Slider */}
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary font-medium">Altitude</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="100"
                  max="2500"
                  step="10"
                  className="w-full accent-sky-400"
                  value={environment.cloudsAltitude ?? 350}
                  onChange={(e) => updateEnvironment({ cloudsAltitude: parseInt(e.target.value) })}
                />
                <span className="w-10 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {environment.cloudsAltitude ?? 350}m
                </span>
              </div>
            </div>

            {/* Cloud Size / Scale Slider */}
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary font-medium">Cloud Size</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0.2"
                  max="8.0"
                  step="0.1"
                  className="w-full accent-sky-400"
                  value={environment.cloudsSize ?? 1.0}
                  onChange={(e) => updateEnvironment({ cloudsSize: parseFloat(e.target.value) })}
                />
                <span className="w-10 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {(environment.cloudsSize ?? 1.0).toFixed(1)}x
                </span>
              </div>
            </div>

            {/* Wind Integration */}
            <div className="pt-2 border-t border-border/30 space-y-2">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="rounded border-border text-sky-400 focus:ring-sky-400 bg-bg-deep w-3.5 h-3.5"
                  checked={environment.windEnabled !== false}
                  onChange={(e) => updateEnvironment({ windEnabled: e.target.checked })}
                />
                <span className="text-[11px] text-sky-300 font-medium">Wind Simulation & Drift</span>
              </label>

              {environment.windEnabled !== false && (
                <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                  <span className="text-[11px] text-text-secondary font-medium">Wind Strength</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="range"
                      min="0.5"
                      max="10.0"
                      step="0.5"
                      className="w-full accent-sky-400"
                      value={environment.windStrength ?? 2.0}
                      onChange={(e) => updateEnvironment({ windStrength: parseFloat(e.target.value) })}
                    />
                    <span className="w-10 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                      {(environment.windStrength ?? 2.0).toFixed(1)}m/s
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}
