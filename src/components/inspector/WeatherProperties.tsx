import { useStore } from '../../store/useStore';
import { Folder, CloudRain } from 'lucide-react';

import { Section } from './Section';

export function WeatherProperties() {
  const environment = useStore(s => s.environment);
  const updateEnvironment = useStore(s => s.updateEnvironment);
  const isPickingAsset = useStore(s => s.isPickingAsset);
  const setIsPickingAsset = useStore(s => s.setIsPickingAsset);
  const activePickerTarget = useStore(s => s.activePickerTarget);
  const setActivePickerTarget = useStore(s => s.setActivePickerTarget);
  return (
    <Section defaultExpanded={false} title="Weather Particles" icon={CloudRain} colorClass="text-blue-400">
      <div className="space-y-3">
        {/* Rain */}
        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary font-medium">Rain Particles</span>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
              checked={environment.rainEnabled || false}
              onChange={(e) => updateEnvironment({ rainEnabled: e.target.checked })}
            />
            <span className="text-xs text-text-primary">Enabled</span>
          </label>
        </div>

        {environment.rainEnabled && (
          <div className="space-y-2 pl-2 border-l border-border/40 ml-1">
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary">Density</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0.1"
                  max="1.0"
                  step="0.05"
                  className="w-full accent-blue-500"
                  value={environment.rainIntensity || 0.5}
                  onChange={(e) => updateEnvironment({ rainIntensity: parseFloat(e.target.value) })}
                />
                <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {Math.round((environment.rainIntensity || 0.5) * 100)}%
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 mt-1">
              <label className="text-[11px] text-text-secondary font-medium">Particle Texture</label>
              {environment.rainTextureUrl ? (
                <div className="flex items-center gap-2 bg-bg-deep p-2 rounded-lg border border-border">
                  <img src={environment.rainTextureUrl} className="w-8 h-8 rounded object-cover border border-border shrink-0" alt="Rain Texture" />
                  <span className="text-xs text-text-primary truncate flex-1 font-mono">
                    Custom Rain Texture
                  </span>
                  <button
                    type="button"
                    onClick={() => updateEnvironment({ rainTextureUrl: null })}
                    className="text-xs text-rose-400 hover:text-rose-300 transition-colors px-2 py-1 bg-rose-500/10 hover:bg-rose-500/20 rounded border border-rose-500/30 cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="text-xs text-text-secondary/60 italic mb-1">Using default procedural rain particle</div>
              )}

              {(() => {
                const isPickingThis = isPickingAsset && activePickerTarget === 'rainTexture';
                return (
                  <button
                    type="button"
                    onClick={() => {
                      if (isPickingThis) {
                        setIsPickingAsset(false);
                        setActivePickerTarget(null);
                      } else {
                        setIsPickingAsset(true);
                        setActivePickerTarget('rainTexture');
                      }
                    }}
                    className={`w-full py-1.5 px-3 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      isPickingThis
                        ? 'bg-blue-500/20 border border-blue-500/50 text-blue-300 animate-pulse'
                        : 'bg-accent hover:bg-accent/90 text-white shadow-md'
                    }`}
                  >
                    <Folder size={14} />
                    <span>{isPickingThis ? 'Select Texture in Content Browser...' : environment.rainTextureUrl ? 'Change Rain Texture' : 'Assign Rain Texture from Assets'}</span>
                  </button>
                );
              })()}
            </div>
          </div>
        )}

        <div className="h-px bg-border my-2" />

        {/* Snow */}
        <div className="grid grid-cols-[90px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary font-medium">Snow Particles</span>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
              checked={environment.snowEnabled || false}
              onChange={(e) => updateEnvironment({ snowEnabled: e.target.checked })}
            />
            <span className="text-xs text-text-primary">Enabled</span>
          </label>
        </div>

        {environment.snowEnabled && (
          <div className="space-y-2 pl-2 border-l border-border/40 ml-1">
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary">Density</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0.1"
                  max="1.0"
                  step="0.05"
                  className="w-full accent-blue-500"
                  value={environment.snowIntensity || 0.5}
                  onChange={(e) => updateEnvironment({ snowIntensity: parseFloat(e.target.value) })}
                />
                <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {Math.round((environment.snowIntensity || 0.5) * 100)}%
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2 mt-1">
              <label className="text-[11px] text-text-secondary font-medium">Particle Texture</label>
              {environment.snowTextureUrl ? (
                <div className="flex items-center gap-2 bg-bg-deep p-2 rounded-lg border border-border">
                  <img src={environment.snowTextureUrl} className="w-8 h-8 rounded object-cover border border-border shrink-0" alt="Snow Texture" />
                  <span className="text-xs text-text-primary truncate flex-1 font-mono">
                    Custom Snow Texture
                  </span>
                  <button
                    type="button"
                    onClick={() => updateEnvironment({ snowTextureUrl: null })}
                    className="text-xs text-rose-400 hover:text-rose-300 transition-colors px-2 py-1 bg-rose-500/10 hover:bg-rose-500/20 rounded border border-rose-500/30 cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <div className="text-xs text-text-secondary/60 italic mb-1">Using default procedural snow particle</div>
              )}

              {(() => {
                const isPickingThis = isPickingAsset && activePickerTarget === 'snowTexture';
                return (
                  <button
                    type="button"
                    onClick={() => {
                      if (isPickingThis) {
                        setIsPickingAsset(false);
                        setActivePickerTarget(null);
                      } else {
                        setIsPickingAsset(true);
                        setActivePickerTarget('snowTexture');
                      }
                    }}
                    className={`w-full py-1.5 px-3 text-xs font-medium rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      isPickingThis
                        ? 'bg-blue-500/20 border border-blue-500/50 text-blue-300 animate-pulse'
                        : 'bg-accent hover:bg-accent/90 text-white shadow-md'
                    }`}
                  >
                    <Folder size={14} />
                    <span>{isPickingThis ? 'Select Texture in Content Browser...' : environment.snowTextureUrl ? 'Change Snow Texture' : 'Assign Snow Texture from Assets'}</span>
                  </button>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}
