import { useStore } from '../../store/useStore';
import { Calendar } from 'lucide-react';

import { Section } from './Section';

export function SeasonsProperties() {
  const environment = useStore(s => s.environment);
  const updateEnvironment = useStore(s => s.updateEnvironment);
  const seasonSettings = environment.seasonSettings || {
    enabled: false,
    activeSeason: 'spring',
    seasonCycleSpeed: 120,
    currentWeather: 'clear',
    weatherTransitionSpeed: 1.0,
    autoWeatherChange: true,
  };

  return (
    <Section defaultExpanded={false} title="Seasons & Weather" icon={Calendar} colorClass="text-sky-400">
      <div className="space-y-3">
        <div className="grid grid-cols-[130px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary font-medium">Dynamic Seasons</span>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
              checked={seasonSettings.enabled || false}
              onChange={(e) =>
                updateEnvironment({
                  seasonSettings: { ...seasonSettings, enabled: e.target.checked },
                })
              }
            />
            <span className="text-xs text-text-primary font-medium">
              {seasonSettings.enabled ? 'Enabled' : 'Disabled'}
            </span>
          </label>
        </div>

        {seasonSettings.enabled && (
          <>
            <div className="grid grid-cols-[130px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary">Active Season</span>
              <select
                className="bg-bg-deep border border-border text-text-primary px-2 py-1 rounded-md w-full font-mono text-[11px] focus:border-accent outline-none"
                value={seasonSettings.activeSeason || 'spring'}
                onChange={(e) =>
                  updateEnvironment({
                    seasonSettings: { ...seasonSettings, activeSeason: e.target.value as any },
                  })
                }
              >
                <option value="spring">🌸 Spring</option>
                <option value="summer">☀️ Summer</option>
                <option value="autumn">🍂 Autumn</option>
                <option value="winter">❄️ Winter</option>
              </select>
            </div>

            <div className="grid grid-cols-[130px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary">Cycle Speed</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="10"
                  max="600"
                  step="10"
                  className="w-full accent-sky-400"
                  value={seasonSettings.seasonCycleSpeed || 120}
                  onChange={(e) =>
                    updateEnvironment({
                      seasonSettings: { ...seasonSettings, seasonCycleSpeed: parseInt(e.target.value) },
                    })
                  }
                />
                <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {seasonSettings.seasonCycleSpeed || 120}s
                </span>
              </div>
            </div>
          </>
        )}
      </div>
    </Section>
  );
}
