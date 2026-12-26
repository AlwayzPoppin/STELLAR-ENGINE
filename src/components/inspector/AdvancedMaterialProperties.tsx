import { useStore } from '../../store/useStore';
import { useAssetStore } from '../../store/useAssetStore';
import { Sliders, Folder } from 'lucide-react';

import type { SceneObject } from '../../store/types';
import { Section } from './Section';
import { useMaterialChange } from './useMaterialChange';

export function AdvancedMaterialProperties({ selectedObj }: { selectedObj: SceneObject }) {
  const isPickingAsset = useStore(s => s.isPickingAsset);
  const setIsPickingAsset = useStore(s => s.setIsPickingAsset);
  const activePickerTarget = useStore(s => s.activePickerTarget);
  const setActivePickerTarget = useStore(s => s.setActivePickerTarget);
  const assets = useAssetStore(s => s.assets);
  const handleMaterialChange = useMaterialChange(selectedObj);
  return (
    <Section title="Advanced Material" icon={Sliders} defaultExpanded={false}>
      {/* Custom Normal Map Picker */}
      <div className="grid grid-cols-[80px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Normal Map</span>
        <div className="flex gap-1.5 items-center w-full">
          {(() => {
            const normalPath = selectedObj.material.normalMap || '';
            const normalAsset = assets.find((a) => a.id === normalPath || a.url === normalPath);
            const normalFileName = normalAsset
              ? normalAsset.name
              : normalPath
                ? normalPath.split(/[/\\]/).pop() || 'None'
                : 'None';
            const isPickingThis = isPickingAsset && activePickerTarget === 'materialNormalMap';
            return (
              <>
                <div
                  className="flex-1 bg-bg-deep/50 border border-border/40 text-text-secondary px-2.5 py-1.5 rounded-[4px] text-[11px] font-mono truncate select-all cursor-default min-w-0"
                  title={normalPath || 'No normal map linked'}
                >
                  {normalFileName}
                </div>
                {normalPath && (
                  <button
                    type="button"
                    onClick={() => handleMaterialChange('normalMap', '')}
                    className="px-2 py-1.5 rounded-[4px] border border-border bg-bg-deep text-red-400 hover:text-red-350 hover:border-red-500/50 transition-all cursor-pointer flex items-center justify-center shrink-0 text-xs font-semibold"
                    title="Remove normal map"
                  >
                    ×
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (isPickingThis) {
                      setIsPickingAsset(false);
                      setActivePickerTarget(null);
                    } else {
                      setIsPickingAsset(true);
                      setActivePickerTarget('materialNormalMap');
                    }
                  }}
                  className={`px-2 py-1.5 rounded-[4px] border transition-all flex items-center justify-center gap-1 shrink-0 cursor-pointer text-[10px] font-medium ${
                    isPickingThis
                      ? 'bg-accent text-white border-accent shadow-[0_0_12px_rgba(56,189,248,0.5)] animate-pulse'
                      : 'bg-bg-deep border-border text-text-secondary hover:text-text-primary hover:border-text-secondary'
                  }`}
                  title={isPickingThis ? 'Click to cancel picking' : 'Assign from Content Browser'}
                >
                  <Folder size={11} />
                  <span>{isPickingThis ? 'Picking...' : 'Assign'}</span>
                </button>
              </>
            );
          })()}
        </div>
      </div>

      {(selectedObj.material.map || selectedObj.material.normalMap) && (
        <>
          <div className="grid grid-cols-[80px_1fr] items-center gap-2 animate-in fade-in duration-200">
            <span className="text-[11px] text-text-secondary">Tiling Repeat X</span>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="0.1"
                max="20"
                step="0.1"
                className="w-full accent-accent"
                value={selectedObj.material.repeatX ?? 2}
                onChange={(e) => handleMaterialChange('repeatX', parseFloat(e.target.value))}
              />
              <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                {(selectedObj.material.repeatX ?? 2).toFixed(1)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-[80px_1fr] items-center gap-2 animate-in fade-in duration-200">
            <span className="text-[11px] text-text-secondary">Tiling Repeat Y</span>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="0.1"
                max="20"
                step="0.1"
                className="w-full accent-accent"
                value={selectedObj.material.repeatY ?? 2}
                onChange={(e) => handleMaterialChange('repeatY', parseFloat(e.target.value))}
              />
              <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                {(selectedObj.material.repeatY ?? 2).toFixed(1)}
              </span>
            </div>
          </div>
        </>
      )}

      <div className="grid grid-cols-[80px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Roughness</span>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            className="w-full accent-accent"
            value={selectedObj.material.roughness ?? 0.5}
            onChange={(e) => handleMaterialChange('roughness', parseFloat(e.target.value))}
          />
          <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
            {(selectedObj.material.roughness ?? 0.5).toFixed(2)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[80px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Metallic</span>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            className="w-full accent-accent"
            value={selectedObj.material.metalness ?? 0.0}
            onChange={(e) => handleMaterialChange('metalness', parseFloat(e.target.value))}
          />
          <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
            {(selectedObj.material.metalness ?? 0.0).toFixed(2)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[80px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Emission</span>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min="0"
            max="2"
            step="0.01"
            className="w-full accent-accent"
            value={selectedObj.material.envMapIntensity ?? 1.0}
            onChange={(e) => handleMaterialChange('envMapIntensity', parseFloat(e.target.value))}
          />
          <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
            {(selectedObj.material.envMapIntensity ?? 1.0).toFixed(2)}
          </span>
        </div>
      </div>

      {(() => {
        const isWater =
          selectedObj.material.map === 'water' ||
          selectedObj.material.normalMap === 'water' ||
          (selectedObj.material.map && selectedObj.material.map.includes('waternormals.jpg')) ||
          (selectedObj.material.normalMap && selectedObj.material.normalMap.includes('waternormals.jpg'));
        if (!isWater) return null;
        return (
          <>
            <div className="grid grid-cols-[80px_1fr] items-center gap-2 animate-fade-in">
              <span className="text-[11px] text-text-secondary">Wave Height</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0"
                  max="0.5"
                  step="0.01"
                  className="w-full accent-accent"
                  value={selectedObj.material.waveHeight ?? 0.08}
                  onChange={(e) => handleMaterialChange('waveHeight', parseFloat(e.target.value))}
                />
                <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {(selectedObj.material.waveHeight ?? 0.08).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-[80px_1fr] items-center gap-2 animate-fade-in">
              <span className="text-[11px] text-text-secondary">Wave Speed</span>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min="0"
                  max="3.0"
                  step="0.1"
                  className="w-full accent-accent"
                  value={selectedObj.material.waveSpeed ?? 1.0}
                  onChange={(e) => handleMaterialChange('waveSpeed', parseFloat(e.target.value))}
                />
                <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
                  {(selectedObj.material.waveSpeed ?? 1.0).toFixed(1)}
                </span>
              </div>
            </div>
          </>
        );
      })()}
    </Section>
  );
}
