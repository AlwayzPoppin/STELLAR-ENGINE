import { useStore } from '../../store/useStore';
import { ChevronRight, Eye, Gamepad2, Crosshair, Camera, Video, Lock } from 'lucide-react';
import { toast } from '../../store/useToastStore';

import { Section } from './Section';
import { CameraModeControl } from './CameraProperties';

export function GameplayProperties() {
  const toggleInspector = useStore(s => s.toggleInspector);
  const gameplaySettings = useStore(s => s.gameplaySettings);
  const updateGameplaySettings = useStore(s => s.updateGameplaySettings);
  const gs = gameplaySettings;
  const updateGS = updateGameplaySettings;

  return (
    <div role="region" aria-label="Gameplay Settings Inspector" className="flex flex-col h-full select-none bg-[#0d0f12] border-l border-zinc-800/80">
      <div className="sticky top-0 z-10 flex items-center justify-between px-3.5 py-2.5 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.9)]" />
          <Gamepad2 size={14} className="text-emerald-400" />
          <span className="text-[11px] font-bold tracking-wider uppercase text-zinc-200 font-mono">GAMEPLAY SETTINGS</span>
        </div>
        <button
          onClick={toggleInspector}
          className="p-1 hover:bg-zinc-800 rounded-md text-zinc-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
          title="Collapse Panel"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        {/* HUD & UI Settings */}
        <Section title="HUD & Reticle UI" icon={Crosshair} colorClass="text-cyan-400">
          <div className="space-y-3 p-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-300">Show Crosshair HUD</span>
              <input
                type="checkbox"
                checked={gs.showCrosshair}
                onChange={(e) => updateGS({ showCrosshair: e.target.checked })}
                className="rounded border-neutral-800 bg-neutral-900 text-emerald-500 focus:ring-0 cursor-pointer"
              />
            </div>

            {gs.showCrosshair && (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-400">Crosshair Style</span>
                  <select
                    value={gs.crosshairStyle}
                    onChange={(e) => updateGS({ crosshairStyle: e.target.value as any })}
                    className="bg-neutral-900 border border-neutral-800 rounded text-xs text-white px-2 py-1"
                  >
                    <option value="classic">Classic Cross</option>
                    <option value="dot">Target Dot</option>
                    <option value="circle">Ring Circle</option>
                    <option value="dynamic">Dynamic Reticle</option>
                  </select>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-neutral-400">Crosshair Color</span>
                  <input
                    type="color"
                    value={gs.crosshairColor}
                    onChange={(e) => updateGS({ crosshairColor: e.target.value })}
                    className="w-7 h-7 rounded border border-white/20 bg-transparent p-0 cursor-pointer"
                  />
                </div>
              </>
            )}
          </div>
        </Section>

        {/* Camera & World Rules */}
        <Section defaultExpanded={false} title="Camera & Rules" icon={Camera} colorClass="text-indigo-400">
          <div className="space-y-3 p-1">
            <div className="space-y-1.5">
              <CameraModeControl />
              <div className="text-[10px] text-zinc-400/80 bg-zinc-900/60 border border-zinc-800/60 rounded px-2 py-1 leading-snug">
                {gs.cameraMode === 'side_scroll' && '🎮 2.5D lateral perspective with smooth horizontal tracking & platformer jump (A/D move, W/Space jump).'}
                {gs.cameraMode === 'top_down' && '🎯 Direct overhead bird\'s-eye view with 360° tactical WASD orientation.'}
                {gs.cameraMode === 'isometric_brawl' && '⚡ Dynamic 55° angled brawler perspective with velocity lead and fluid tracking (Brawl Stars style).'}
                {gs.cameraMode === 'first_person' && '👁️ Immersive first-person eye-level camera with mouse look.'}
                {gs.cameraMode === 'shift_lock' && '🔒 Locked over-the-right-shoulder offset with synchronized player facing.'}
                {(!gs.cameraMode || gs.cameraMode === 'third_person') && '🎥 Standard free-orbit over-the-shoulder follow camera.'}
              </div>
            </div>

            {/* Fixed Camera State & Angle Rigging */}
            <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-xl p-2.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <div className="flex flex-col pr-2">
                  <span className="text-neutral-200 font-medium flex items-center gap-1.5">
                    <Lock size={13} className={gs.cameraFixed ? 'text-amber-400' : 'text-zinc-500'} />
                    Fixed Camera State
                  </span>
                  <span className="text-[10px] text-zinc-400 leading-tight mt-0.5">
                    Lock the view during simulation. Editor navigation stays free.
                  </span>
                </div>
                <input
                  type="checkbox"
                  aria-label="Fixed Camera" checked={!!gs.cameraFixed}
                  onChange={e => {
                    if (e.target.checked && !gs.fixedCameraPosition) window.dispatchEvent(new Event('capture_fixed_camera'));
                    else updateGS({ cameraFixed: e.target.checked });
                  }}
                  className="rounded border-neutral-700 bg-neutral-900 text-amber-500 focus:ring-0 cursor-pointer w-4 h-4 shrink-0"
                />
              </div>

              {/* Capture Current View Action */}
              <div className="pt-1 border-t border-zinc-800/70 space-y-2">
                <button
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('capture_fixed_camera'));
                  }}
                  className="w-full py-1.5 px-2.5 rounded-lg bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 hover:border-indigo-400/60 text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-[0.98] cursor-pointer"
                  title="Position your camera in the viewport and click to lock this exact vantage point"
                >
                  <Video size={13} className="text-indigo-400" />
                  <span>Capture Current View as Fixed Angle</span>
                </button>

                {gs.fixedCameraPosition && (
                  <div className="bg-zinc-950/70 rounded-lg p-2 border border-zinc-800/80 space-y-1.5 text-[10.5px] font-mono">
                    <div className="flex items-center justify-between text-zinc-400">
                      <span className="text-zinc-500 uppercase tracking-wider text-[9px] font-bold">Rigged Angle Telemetry</span>
                      <span className="text-emerald-400 text-[9.5px] font-bold bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.2 rounded-full">
                        Captured
                      </span>
                    </div>
                    <div className="flex justify-between text-zinc-300">
                      <span className="text-zinc-500">POS:</span>
                      <span>
                        [{gs.fixedCameraPosition.map((v) => (typeof v === 'number' ? v.toFixed(1) : '0.0')).join(', ')}]
                      </span>
                    </div>
                    {gs.fixedCameraRotation && (
                      <div className="flex justify-between text-zinc-300">
                        <span className="text-zinc-500">ROT:</span>
                        <span>
                          [{gs.fixedCameraRotation.map((r) => `${Math.round((r * 180) / Math.PI)}°`).join(', ')}]
                        </span>
                      </div>
                    )}

                    <div className="flex items-center gap-1.5 pt-1">
                      <button
                        onClick={() => {
                          window.dispatchEvent(new CustomEvent('snap_fixed_camera'));
                        }}
                        className="flex-1 py-1 px-2 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-sans font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <Eye size={11} className="text-cyan-400" />
                        Snap to View
                      </button>
                      <button
                        onClick={() => {
                          updateGS({
                            cameraFixed: false,
                            fixedCameraPosition: undefined,
                            fixedCameraRotation: undefined,
                          });
                          toast.info('Fixed Angle Cleared', 'Camera angle unlocked and restored to free-roam');
                        }}
                        className="py-1 px-2 rounded bg-zinc-800/80 hover:bg-rose-950/40 text-zinc-400 hover:text-rose-300 border border-transparent hover:border-rose-800/40 text-[10px] font-sans font-medium transition-colors cursor-pointer"
                        title="Clear saved fixed angle and unlock camera"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-neutral-400">Field of View (FOV)</span>
                <span className="font-mono text-indigo-400">{gs.fov}°</span>
              </div>
              <input
                type="range"
                min={40}
                max={110}
                aria-label="Field of View" value={gs.fov}
                onChange={(e) => updateGS({ fov: parseInt(e.target.value, 10) })}
                className="w-full accent-indigo-500 bg-neutral-900 rounded"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-300">PVP Combat Damage</span>
              <input
                type="checkbox"
                checked={gs.pvpDamage}
                onChange={(e) => updateGS({ pvpDamage: e.target.checked })}
                className="rounded border-neutral-800 bg-neutral-900 text-indigo-500 focus:ring-0 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-neutral-300">Fall Damage</span>
              <input
                type="checkbox"
                checked={gs.fallDamage}
                onChange={(e) => updateGS({ fallDamage: e.target.checked })}
                className="rounded border-neutral-800 bg-neutral-900 text-indigo-500 focus:ring-0 cursor-pointer"
              />
            </div>
          </div>
        </Section>
      </div>
    </div>
  );
}
