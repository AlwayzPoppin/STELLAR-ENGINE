import { useStore } from '../../store/useStore';
import { useAssetStore } from '../../store/useAssetStore';
import { Volume2, VolumeX } from 'lucide-react';

import type { SceneObject } from '../../store/types';
import { Section } from './Section';

export function AudioProperties({ selectedObj }: { selectedObj: SceneObject }) {
  const updateObject = useStore(s => s.updateObject);
  const isPickingAsset = useStore(s => s.isPickingAsset);
  const setIsPickingAsset = useStore(s => s.setIsPickingAsset);
  const activePickerTarget = useStore(s => s.activePickerTarget);
  const setActivePickerTarget = useStore(s => s.setActivePickerTarget);
  const assets = useAssetStore(s => s.assets);
  return (
    <Section title="Spatial Audio" defaultExpanded={false} icon={Volume2} colorClass="text-emerald-400">
      <div className="space-y-3">
        {/* Enable / Track Audio */}
        <div className="flex items-center justify-between pb-2 border-b border-border/40">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-border text-emerald-400 focus:ring-emerald-400 bg-bg-deep w-3.5 h-3.5"
              checked={!!selectedObj.audioProps?.url}
              onChange={(e) => {
                if (!e.target.checked) {
                  updateObject(selectedObj.id, {
                    audioProps: undefined,
                  });
                } else {
                  updateObject(selectedObj.id, {
                    audioProps: {
                      volume: 1,
                      loop: true,
                      refDistance: 1,
                      maxDistance: 50,
                      rolloffFactor: 1,
                      distanceModel: 'inverse',
                      autoplay: true,
                      sourceType: 'point',
                      url: selectedObj.audioProps?.url || '',
                    },
                  });
                }
              }}
            />
            <span className="text-xs text-text-primary font-medium">Audio Source Active</span>
          </label>

          {selectedObj.audioProps?.url && (
            <button
              type="button"
              onClick={() => {
                const isMuted = selectedObj.audioProps?.autoplay === false;
                updateObject(selectedObj.id, {
                  audioProps: {
                    ...selectedObj.audioProps,
                    autoplay: isMuted,
                  },
                });
              }}
              className="p-1 hover:bg-bg-deep rounded text-text-secondary hover:text-text-primary transition-colors cursor-pointer"
              title={selectedObj.audioProps?.autoplay === false ? 'Unmute Audio' : 'Mute Audio'}
            >
              {selectedObj.audioProps?.autoplay === false ? <VolumeX size={14} className="text-red-400" /> : <Volume2 size={14} className="text-emerald-400" />}
            </button>
          )}
        </div>

        {selectedObj.audioProps && (
          <div className="space-y-3 pt-1">
            {/* Audio Asset / URL Picker */}
            <div className="space-y-1.5">
              <span className="text-[11px] text-text-secondary">Audio Clip Asset</span>
              <div className="flex gap-1.5 items-center w-full">
                {(() => {
                  const audioUrl = selectedObj.audioProps.url || '';
                  const audioAsset = assets.find((a) => a.id === audioUrl || a.url === audioUrl);
                  const audioName = audioAsset ? audioAsset.name : (audioUrl ? audioUrl.split(/[/\\]/).pop() || 'Custom URL' : 'None Selected');
                  const isPickingAudio = isPickingAsset && activePickerTarget === `audioUrl_${selectedObj.id}`;

                  return (
                    <>
                      <div
                        className="flex-1 bg-bg-deep/50 border border-border/40 text-text-secondary px-2.5 py-1.5 rounded-[4px] text-[11px] font-mono truncate select-all cursor-default min-w-0"
                        title={audioUrl || 'No audio file linked'}
                      >
                        {audioName}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (isPickingAudio) {
                            setIsPickingAsset(false);
                            setActivePickerTarget(null);
                          } else {
                            setIsPickingAsset(true);
                            setActivePickerTarget(`audioUrl_${selectedObj.id}`);
                          }
                        }}
                        className={`px-2.5 py-1 text-xs rounded border transition-all shrink-0 cursor-pointer ${
                          isPickingAudio
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300 animate-pulse font-medium'
                            : 'bg-bg-surface border-border text-text-primary hover:border-accent hover:text-accent'
                        }`}
                      >
                        {isPickingAudio ? 'Cancel' : audioUrl ? 'Change' : 'Pick'}
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>

            {/* Source Type & Falloff Model */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <span className="text-[10px] text-text-secondary uppercase tracking-wider font-semibold">Source Type</span>
                <select
                  className="w-full bg-bg-deep border border-border rounded px-2 py-1 text-xs text-text-primary outline-none cursor-pointer"
                  value={selectedObj.audioProps.sourceType || 'point'}
                  onChange={(e) =>
                    updateObject(selectedObj.id, {
                      audioProps: {
                        ...selectedObj.audioProps,
                        sourceType: e.target.value as any,
                      },
                    })
                  }
                >
                  <option value="point">Point (3D Positional)</option>
                  <option value="ambient">Ambient (Global)</option>
                  <option value="surface">Surface</option>
                </select>
              </div>

              <div className="space-y-1">
                <span className="text-[10px] text-text-secondary uppercase tracking-wider font-semibold">Falloff Curve</span>
                <select
                  className="w-full bg-bg-deep border border-border rounded px-2 py-1 text-xs text-text-primary outline-none cursor-pointer"
                  value={selectedObj.audioProps.distanceModel || 'inverse'}
                  onChange={(e) =>
                    updateObject(selectedObj.id, {
                      audioProps: {
                        ...selectedObj.audioProps,
                        distanceModel: e.target.value as any,
                      },
                    })
                  }
                >
                  <option value="inverse">Inverse (Realistic)</option>
                  <option value="linear">Linear (Constant)</option>
                  <option value="exponential">Exponential (Sharp)</option>
                </select>
              </div>
            </div>

            {/* Volume Slider */}
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <span className="text-[11px] text-text-secondary">Master Volume</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  className="w-full accent-emerald-400"
                  value={selectedObj.audioProps.volume ?? 1}
                  onChange={(e) =>
                    updateObject(selectedObj.id, {
                      audioProps: {
                        ...selectedObj.audioProps,
                        volume: parseFloat(e.target.value),
                      },
                    })
                  }
                />
                <span className="w-9 font-mono text-[9px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {Math.round((selectedObj.audioProps.volume ?? 1) * 100)}%
                </span>
              </div>
            </div>

            {/* Reference Distance (refDistance) */}
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <div className="flex flex-col">
                <span className="text-[11px] text-text-secondary">Ref Distance</span>
                <span className="text-[9px] text-text-secondary/50 font-mono">100% Vol Range</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0.5"
                  max="20"
                  step="0.5"
                  className="w-full accent-emerald-400"
                  value={selectedObj.audioProps.refDistance ?? 1}
                  onChange={(e) =>
                    updateObject(selectedObj.id, {
                      audioProps: {
                        ...selectedObj.audioProps,
                        refDistance: parseFloat(e.target.value),
                      },
                    })
                  }
                />
                <span className="w-9 font-mono text-[9px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {(selectedObj.audioProps.refDistance ?? 1).toFixed(1)}m
                </span>
              </div>
            </div>

            {/* Max Distance (maxDistance) */}
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <div className="flex flex-col">
                <span className="text-[11px] text-text-secondary">Max Distance</span>
                <span className="text-[9px] text-text-secondary/50 font-mono">Audible Limit</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="5"
                  max="200"
                  step="5"
                  className="w-full accent-emerald-400"
                  value={selectedObj.audioProps.maxDistance ?? selectedObj.audioProps.distance ?? 50}
                  onChange={(e) =>
                    updateObject(selectedObj.id, {
                      audioProps: {
                        ...selectedObj.audioProps,
                        maxDistance: parseFloat(e.target.value),
                        distance: parseFloat(e.target.value),
                      },
                    })
                  }
                />
                <span className="w-9 font-mono text-[9px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {Math.round(selectedObj.audioProps.maxDistance ?? selectedObj.audioProps.distance ?? 50)}m
                </span>
              </div>
            </div>

            {/* Rolloff Factor (rolloffFactor) */}
            <div className="grid grid-cols-[90px_1fr] items-center gap-2">
              <div className="flex flex-col">
                <span className="text-[11px] text-text-secondary">Rolloff Factor</span>
                <span className="text-[9px] text-text-secondary/50 font-mono">Curve Slope</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0"
                  max="5"
                  step="0.1"
                  className="w-full accent-emerald-400"
                  value={selectedObj.audioProps.rolloffFactor ?? 1}
                  onChange={(e) =>
                    updateObject(selectedObj.id, {
                      audioProps: {
                        ...selectedObj.audioProps,
                        rolloffFactor: parseFloat(e.target.value),
                      },
                    })
                  }
                />
                <span className="w-9 font-mono text-[9px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {(selectedObj.audioProps.rolloffFactor ?? 1).toFixed(1)}x
                </span>
              </div>
            </div>

            {/* Playback Settings Checkboxes */}
            <div className="flex items-center gap-4 pt-1 border-t border-border/40 text-xs">
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="rounded border-border text-emerald-400 focus:ring-emerald-400 bg-bg-deep w-3.5 h-3.5"
                  checked={selectedObj.audioProps.loop !== false}
                  onChange={(e) =>
                    updateObject(selectedObj.id, {
                      audioProps: {
                        ...selectedObj.audioProps,
                        loop: e.target.checked,
                      },
                    })
                  }
                />
                <span className="text-text-primary">Looping</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  className="rounded border-border text-emerald-400 focus:ring-emerald-400 bg-bg-deep w-3.5 h-3.5"
                  checked={selectedObj.audioProps.autoplay !== false}
                  onChange={(e) =>
                    updateObject(selectedObj.id, {
                      audioProps: {
                        ...selectedObj.audioProps,
                        autoplay: e.target.checked,
                      },
                    })
                  }
                />
                <span className="text-text-primary">Autoplay</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}
