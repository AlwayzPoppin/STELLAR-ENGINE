import { useStore } from '../../store/useStore';
import { Settings2, Sliders, Cloud } from 'lucide-react';

import { Section } from './Section';

export function RenderingProperties() {
  const environment = useStore(s => s.environment);
  const updateEnvironment = useStore(s => s.updateEnvironment);
  return (
    <>
      <Section defaultExpanded={false} title="Fog" icon={Cloud} colorClass="text-sky-300">
        <div className="space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-border/40">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
                checked={environment.fogEnabled}
                onChange={(e) => updateEnvironment({ fogEnabled: e.target.checked })}
              />
              <span className="text-xs text-text-primary font-medium">Distance Fog Enabled</span>
            </label>
          </div>

          {environment.fogEnabled && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                <span className="text-[11px] text-text-secondary font-medium">Fog Color</span>
                <div className="relative w-full h-7 rounded border border-border overflow-hidden">
                  <input
                    type="color"
                    className="absolute -top-2 -left-2 w-16 h-16 cursor-pointer"
                    value={environment.fogColor || '#a0c4ff'}
                    onChange={(e) => updateEnvironment({ fogColor: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-[90px_1fr] items-center gap-2">
                <span className="text-[11px] text-text-secondary font-medium">Fog Density</span>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min="0"
                    max="0.1"
                    step="0.001"
                    className="w-full accent-sky-400"
                    value={environment.fogDensity ?? 0.015}
                    onChange={(e) => updateEnvironment({ fogDensity: parseFloat(e.target.value) })}
                  />
                  <span className="w-12 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                    {(environment.fogDensity ?? 0.015).toFixed(3)}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </Section>

      <Section title="Post Processing" icon={Sliders} colorClass="text-teal-400" defaultExpanded={false}>
        {/* Exposure Slider */}
        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary">Exposure</span>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min="0"
              max="3"
              step="0.1"
              className="w-full accent-yellow-500"
              value={environment.exposure ?? 1}
              onChange={(e) => updateEnvironment({ exposure: parseFloat(e.target.value) })}
            />
            <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
              {(environment.exposure ?? 1).toFixed(2)}
            </span>
          </div>
        </div>
      </Section>
      <Section title="Advanced" icon={Settings2} colorClass="text-teal-400" defaultExpanded={false}>
        {/* Space Mode Checkbox */}
        <div className="flex items-center justify-between pt-1 pb-1">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-border text-indigo-400 focus:ring-indigo-400 bg-bg-deep w-3.5 h-3.5"
              checked={environment.spaceEnabled !== false}
              onChange={(e) => updateEnvironment({ spaceEnabled: e.target.checked, spaceMode: e.target.checked })}
            />
            <span className="text-xs text-indigo-300 font-medium">🚀 Space Atmosphere Enabled (Altitude Transition)</span>
          </label>
        </div>
      </Section>
    </>
  );
}
