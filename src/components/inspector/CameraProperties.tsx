import { cameraModes, modeIds, readMode, zoomRange } from '../../utils/gameplayCamera';
import { useStore } from '../../store/useStore';
import { Camera } from 'lucide-react';

import { Section } from './Section';
import type { PlayerTarget } from './playerTarget';

export function CameraModeControl() {
  const mode = useStore(s => s.gameplaySettings.cameraMode);
  const update = useStore(s => s.updateGameplaySettings);
  return <label className="flex items-center justify-between gap-2 text-xs text-zinc-400">
    Camera Mode
    <select aria-label="Camera Mode" value={mode}
      className="min-w-0 rounded-md bg-zinc-900 border border-zinc-700 text-zinc-100 p-1.5"
      onChange={e => update({cameraMode: readMode(e.target.value)})}>
      {modeIds.map(id => <option key={id} value={id}>{cameraModes[id][0]}</option>)}
    </select>
  </label>;
}

export function CameraProperties({ targetPlayerObj, targetActions }: PlayerTarget) {
  const updateObject = useStore(s => s.updateObject);
  const gameplaySettings = useStore(s => s.gameplaySettings);
  const zoom = zoomRange(targetActions);
  return (
    <Section title="Camera" icon={Camera} colorClass="text-sky-400" defaultExpanded={false}>
      <div className="space-y-2">
        <CameraModeControl />
        <p className="text-[11px] text-zinc-400">Mode applies to the project. Set field of view and fixed angles in Gameplay Settings.</p>
        {gameplaySettings.cameraFixed || !['third_person','shift_lock'].includes(gameplaySettings.cameraMode) ?
          <p className="text-xs text-zinc-400">Wheel zoom is available in Third Person and Shift Lock with a free camera.</p> : <>
        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] text-text-secondary">Mouse Wheel Zoom</span>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
              aria-label="Mouse Wheel Zoom" checked={targetActions.cameraZoomEnabled !== false}
              onChange={(e) =>
                updateObject(targetPlayerObj.id, {
                  characterActions: { ...targetActions, cameraZoomEnabled: e.target.checked },
                })
              }
            />
          </label>
        </div>

        {targetActions.cameraZoomEnabled !== false && (
          <div className="space-y-1.5 pt-1">
            <div className="flex justify-between items-center text-[10px] text-text-secondary">
              <span>Zoom Distance Range</span>
              <span className="font-mono text-text-primary">
                {(zoom.min).toFixed(1)}m - {(zoom.max).toFixed(1)}m
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div title="Min Zoom (closest distance)">
                <input
                  type="range"
                  min="0.5"
                  max="10"
                  step="0.5"
                  className="w-full accent-rose-500 cursor-pointer"
                  aria-label="Minimum zoom distance" value={zoom.min}
                  onChange={(e) =>
                    updateObject(targetPlayerObj.id, {
                      characterActions: {
                        ...targetActions,
                        minCameraDistance: Math.min(zoom.max, e.target.valueAsNumber),
                      },
                    })
                  }
                />
              </div>
              <div title="Max Zoom (furthest distance)">
                <input
                  type="range"
                  min="5"
                  max="50"
                  step="1"
                  className="w-full accent-rose-500 cursor-pointer"
                  aria-label="Maximum zoom distance" value={zoom.max}
                  onChange={(e) =>
                    updateObject(targetPlayerObj.id, {
                      characterActions: {
                        ...targetActions,
                        maxCameraDistance: Math.max(zoom.min, e.target.valueAsNumber),
                      },
                    })
                  }
                />
              </div>
            </div>
          </div>
        )}
        </>}
      </div>
    </Section>
  );
}
