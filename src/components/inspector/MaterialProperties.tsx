import { useStore } from '../../store/useStore';
import { useAssetStore } from '../../store/useAssetStore';
import { Layers, Folder } from 'lucide-react';

import type { SceneObject } from '../../store/types';
import { Section } from './Section';
import { useMaterialChange } from './useMaterialChange';

export function MaterialProperties({ selectedObj, isStarterPlayer }: { selectedObj: SceneObject; isStarterPlayer: boolean }) {
  const updateObject = useStore(s => s.updateObject);
  const isPickingAsset = useStore(s => s.isPickingAsset);
  const setIsPickingAsset = useStore(s => s.setIsPickingAsset);
  const activePickerTarget = useStore(s => s.activePickerTarget);
  const setActivePickerTarget = useStore(s => s.setActivePickerTarget);
  const assets = useAssetStore(s => s.assets);
  const handleMaterialChange = useMaterialChange(selectedObj);
  return (
    <Section title="Appearance" defaultExpanded={!isStarterPlayer} icon={Layers} colorClass="text-orange-400">
      <div className="grid grid-cols-[80px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Preset</span>
        <select
          className="w-full bg-bg-deep border border-border text-text-primary px-2 py-1 rounded-[4px] text-[11px] focus:border-accent focus:outline-none transition-all"
          onChange={(e) => {
            const preset = e.target.value;
            let updates: any = {
              roughness: selectedObj.material?.roughness ?? 0.5,
              metalness: selectedObj.material?.metalness ?? 0.0,
              envMapIntensity: selectedObj.material?.envMapIntensity ?? 1.0,
            };

            if (preset !== 'water_lake' && preset !== 'water_sea' && preset !== 'water_tropical') {
              if (selectedObj.material?.map === 'water') updates.map = undefined;
              if (selectedObj.material?.normalMap === 'water') updates.normalMap = undefined;
              updates.waveHeight = undefined;
              updates.waveSpeed = undefined;
            }

            if (preset === 'plastic') {
              updates = { ...updates, roughness: 0.2, metalness: 0, envMapIntensity: 1 };
            }
            if (preset === 'neon') {
              updates = { ...updates, roughness: 1, metalness: 0, envMapIntensity: 5 };
            }
            if (preset === 'metal') {
              updates = { ...updates, roughness: 0.1, metalness: 0.9, envMapIntensity: 1 };
            }
            if (preset === 'glass') {
              updates = { ...updates, roughness: 0, metalness: 0.1, envMapIntensity: 1 };
            }
            if (preset === 'water' || preset === 'water_lake') {
              updates = {
                color: '#0f5e9c',
                roughness: 0.05,
                metalness: 0.1,
                envMapIntensity: 1,
                map: 'water',
                normalMap: 'water',
                repeatX: 4,
                repeatY: 4,
                waveHeight: 0.08,
                waveSpeed: 1.0,
              };
            }
            if (preset === 'water_sea') {
              updates = {
                color: '#021447',
                roughness: 0.05,
                metalness: 0.1,
                envMapIntensity: 1.2,
                map: 'water',
                normalMap: 'water',
                repeatX: 6,
                repeatY: 6,
                waveHeight: 0.18,
                waveSpeed: 1.3,
              };
            }
            if (preset === 'water_tropical') {
              updates = {
                color: '#058596',
                roughness: 0.05,
                metalness: 0.1,
                envMapIntensity: 1.0,
                map: 'water',
                normalMap: 'water',
                repeatX: 3,
                repeatY: 3,
                waveHeight: 0.05,
                waveSpeed: 0.8,
              };
            }

            const isWaterPreset = preset === 'water' || preset === 'water_lake' || preset === 'water_sea' || preset === 'water_tropical';
            updateObject(selectedObj.id, {
              material: { ...selectedObj.material!, ...updates },
              isSolid: !isWaterPreset,
              physicsCollisions: !isWaterPreset,
            });
          }}
          value={
            selectedObj.material.map === 'water' && selectedObj.material.normalMap === 'water'
              ? selectedObj.material.color === '#021447'
                ? 'water_sea'
                : selectedObj.material.color === '#058596'
                  ? 'water_tropical'
                  : 'water_lake'
              : (selectedObj.material.envMapIntensity ?? 1) > 2
                ? 'neon'
                : (selectedObj.material.metalness ?? 0) > 0.8
                  ? 'metal'
                  : (selectedObj.material.roughness ?? 0.5) < 0.1
                    ? 'glass'
                    : (selectedObj.material.roughness ?? 0.5) === 0.2 && (selectedObj.material.metalness ?? 0) === 0
                      ? 'plastic'
                      : 'custom'
          }
        >
          <option value="custom">Custom</option>
          <option value="plastic">Smooth Plastic</option>
          <option value="neon">Neon</option>
          <option value="metal">Metal</option>
          <option value="glass">Ice/Glass</option>
          <option value="water_lake">Moving Water (Lake)</option>
          <option value="water_sea">Moving Water (Deep Sea)</option>
          <option value="water_tropical">Moving Water (Tropical)</option>
        </select>
      </div>

      <div className="grid grid-cols-[80px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Base Color</span>
        <div className="flex items-center gap-2">
          <div className="relative w-full h-7 rounded border border-border overflow-hidden">
            <input aria-label="Base Color"
              type="color"
              className="absolute -inset-2 w-12 h-12 cursor-pointer appearance-none"
              value={selectedObj.material.color}
              onChange={(e) => handleMaterialChange('color', e.target.value)}
            />
          </div>
          <span className="font-mono text-[10px] text-text-primary bg-bg-deep px-1.5 py-1 rounded border border-border">
            {selectedObj.material.color}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[80px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Preset Map</span>
        <select
          className="w-full bg-bg-deep border border-border text-text-primary px-2 py-1 rounded-[4px] text-[11px] focus:border-accent focus:outline-none transition-all animate-fade-in"
          onChange={(e) => handleMaterialChange('map', e.target.value)}
          value={
            ['grid', 'brick', 'wood', 'metal', 'water'].includes(selectedObj.material.map || '')
              ? selectedObj.material.map
              : selectedObj.material.map ? 'custom' : ''
          }
        >
          <option value="">None (Color Only)</option>
          <option value="grid">Grid Pattern</option>
          <option value="brick">Brick Wall</option>
          <option value="wood">Hardwood</option>
          <option value="metal">Metal Plate</option>
          <option value="water">Moving Water</option>
          {selectedObj.material.map && !['grid', 'brick', 'wood', 'metal', 'water'].includes(selectedObj.material.map) && (
            <option value="custom">Custom Texture</option>
          )}
        </select>
      </div>

      {/* Custom Color/Base Map Picker */}
      <div className="grid grid-cols-[80px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Custom Map</span>
        <div className="flex gap-1.5 items-center w-full">
          {(() => {
            const mapPath = selectedObj.material.map || '';
            const isPreset = ['grid', 'brick', 'wood', 'metal', 'water'].includes(mapPath);
            const mapDisplayPath = isPreset ? `Preset: ${mapPath}` : mapPath;
            const mapAsset = assets.find((a) => a.id === mapPath || a.url === mapPath);
            const mapFileName = mapAsset
              ? mapAsset.name
              : mapPath
                ? isPreset
                  ? `${mapPath.charAt(0).toUpperCase() + mapPath.slice(1)} Preset`
                  : mapPath.split(/[/\\]/).pop() || 'None'
                : 'None';
            const isPickingThis = isPickingAsset && activePickerTarget === 'materialMap';
            return (
              <>
                <div
                  className="flex-1 bg-bg-deep/50 border border-border/40 text-text-secondary px-2.5 py-1.5 rounded-[4px] text-[11px] font-mono truncate select-all cursor-default min-w-0"
                  title={mapDisplayPath || 'No texture linked'}
                >
                  {mapFileName}
                </div>
                {mapPath && (
                  <button
                    type="button"
                    onClick={() => handleMaterialChange('map', '')}
                    className="px-2 py-1.5 rounded-[4px] border border-border bg-bg-deep text-red-400 hover:text-red-350 hover:border-red-500/50 transition-all cursor-pointer flex items-center justify-center shrink-0 text-xs font-semibold"
                    title="Remove custom texture"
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
                      setActivePickerTarget('materialMap');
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

      <div className="grid grid-cols-[80px_1fr] items-center gap-2 animate-fade-in">
        <span className="text-[11px] text-text-secondary">Opacity</span>
        <div className="flex items-center gap-2">
          <input aria-label="Opacity"
            type="range"
            min="0"
            max="1"
            step="0.01"
            className="w-full accent-accent"
            value={selectedObj.material.opacity ?? 1.0}
            onChange={(e) => handleMaterialChange('opacity', parseFloat(e.target.value))}
          />
          <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
            {(selectedObj.material.opacity ?? 1.0).toFixed(2)}
          </span>
        </div>
      </div>

    </Section>
  );
}
