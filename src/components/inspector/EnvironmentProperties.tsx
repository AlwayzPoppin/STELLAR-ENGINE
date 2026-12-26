import { useStore } from '../../store/useStore';
import { Sun } from 'lucide-react';
import { toast } from '../../store/useToastStore';

import { Section } from './Section';

export function EnvironmentProperties() {
  const environment = useStore(s => s.environment);
  const updateEnvironment = useStore(s => s.updateEnvironment);
  const SKY_PRESETS = [
    { label: 'Dawn (5:00 AM)', time: 5.0 },
    { label: 'Morning (9:00 AM)', time: 9.0 },
    { label: 'Noon (12:00 PM)', time: 12.0 },
    { label: 'Afternoon (3:00 PM)', time: 15.0 },
    { label: 'Sunset / Golden Hour (6:30 PM)', time: 18.5 },
    { label: 'Dusk (8:00 PM)', time: 20.0 },
    { label: 'Night (10:00 PM)', time: 22.0 },
    { label: 'Midnight (12:00 AM)', time: 0.0 },
    { label: 'Custom', time: null },
  ];

  const matchedSkyPreset = SKY_PRESETS.find(
    (p) => p.time !== null && Math.abs(environment.timeOfDay - p.time) < 0.2
  );
  const currentSkyPresetLabel = matchedSkyPreset ? matchedSkyPreset.label : 'Custom';

  return (
    <Section title="Environment" icon={Sun} colorClass="text-emerald-500">
      <div className="space-y-3">
        {/* Sky Presets Dropdown */}
        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary font-medium">Sky Preset</span>
          <select
            className="bg-bg-deep border border-border text-text-primary px-2 py-1.5 rounded-md w-full font-mono text-[11px] focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none transition-all cursor-pointer"
            value={currentSkyPresetLabel}
            onChange={(e) => {
              const found = SKY_PRESETS.find((p) => p.label === e.target.value);
              if (found && found.time !== null) {
                updateEnvironment({ timeOfDay: found.time, skyPreset: found.label });
                toast.success('Sky Preset Loaded', `Loaded preset: ${found.label}`);
              }
            }}
          >
            {SKY_PRESETS.map((p) => (
              <option key={p.label} value={p.label}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {/* Time of Day Slider */}
        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary font-medium">Time of Day</span>
          <div className="flex items-center gap-2">
            <input aria-label="Time of Day"
              type="range"
              min="0"
              max="24"
              step="0.1"
              className="w-full accent-amber-500"
              value={environment.timeOfDay ?? 12}
              onChange={(e) => updateEnvironment({ timeOfDay: parseFloat(e.target.value) })}
            />
            <span className="w-10 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
              {(environment.timeOfDay ?? 12).toFixed(1)}h
            </span>
          </div>
        </div>

        {/* Ambient Light Slider */}
        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary font-medium">Ambient Light</span>
          <div className="flex items-center gap-2">
            <input aria-label="Ambient Light"
              type="range"
              min="0"
              max="2"
              step="0.01"
              className="w-full accent-emerald-500"
              value={environment.ambientIntensity ?? 1}
              onChange={(e) => updateEnvironment({ ambientIntensity: parseFloat(e.target.value) })}
            />
            <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
              {(environment.ambientIntensity ?? 1).toFixed(2)}
            </span>
          </div>
        </div>

      </div>
    </Section>
  );
}
