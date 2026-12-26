import { useStore } from '../../store/useStore';
import { useAssetStore } from '../../store/useAssetStore';
import { Volume2 } from 'lucide-react';

import { Section } from './Section';
import type { PlayerTarget } from './playerTarget';

export function FootstepsProperties({ targetPlayerObj, targetActions }: PlayerTarget) {
  const updateObject = useStore(s => s.updateObject);
  const isPickingAsset = useStore(s => s.isPickingAsset);
  const setIsPickingAsset = useStore(s => s.setIsPickingAsset);
  const activePickerTarget = useStore(s => s.activePickerTarget);
  const setActivePickerTarget = useStore(s => s.setActivePickerTarget);
  const assets = useAssetStore(s => s.assets);
  return (
    <Section title="Footsteps" icon={Volume2} colorClass="text-teal-400" defaultExpanded={false}>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-text-primary">Footstep Audio</span>
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              className="rounded border-border text-accent focus:ring-accent bg-bg-deep w-3.5 h-3.5"
              checked={targetActions.footstepAudioEnabled === true}
              onChange={(e) =>
                updateObject(targetPlayerObj.id, {
                  characterActions: {
                    ...targetActions,
                    footstepAudioEnabled: e.target.checked,
                  },
                })
              }
            />
          </label>
        </div>

        {targetActions.footstepAudioEnabled && (
          <div className="grid grid-cols-[80px_1fr] items-center gap-2 pt-1">
            <span className="text-[11px] text-text-secondary">Sample Path</span>
            <div className="flex gap-1.5 items-center w-full">
              {(() => {
                const footstepPath = targetActions.footstepAudioUrl || targetActions.footstepAudioPath || '';
                const footstepAsset = assets.find((a) => a.id === footstepPath || a.url === footstepPath);
                const footstepFileName = footstepAsset ? footstepAsset.name : (footstepPath ? footstepPath.split(/[/\\]/).pop() || 'None' : 'None');
                const isPickingThis = isPickingAsset && activePickerTarget === 'footstepAudioPath';
                return (
                  <>
                    <div
                      className="flex-1 bg-bg-deep/50 border border-border/40 text-text-secondary px-2.5 py-1.5 rounded-[4px] text-[11px] font-mono truncate select-all cursor-default min-w-0"
                      title={footstepPath || 'No sound linked'}
                    >
                      {footstepFileName}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (isPickingThis) {
                          setIsPickingAsset(false);
                          setActivePickerTarget(null);
                        } else {
                          setIsPickingAsset(true);
                          setActivePickerTarget('footstepAudioPath');
                        }
                      }}
                      className={`px-2.5 py-1 text-xs rounded border transition-all shrink-0 cursor-pointer ${
                        isPickingThis
                          ? 'bg-amber-500/20 border-amber-500/50 text-amber-300 animate-pulse font-medium'
                          : 'bg-bg-surface border-border text-text-primary hover:border-accent hover:text-accent'
                      }`}
                    >
                      {isPickingThis ? 'Cancel' : footstepPath ? 'Change' : 'Pick'}
                    </button>
                  </>
                );
              })()}
            </div>
          </div>
        )}
      </div>
    </Section>
  );
}
