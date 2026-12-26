import React, { useEffect, useState } from 'react';
import { Sun, Folder, Trash2, Plus } from 'lucide-react';
import { useStore, SceneObject, LensFlareLayer } from '../store/useStore';
import { kelvinToColor } from '../utils/celestialColor';

export function NumericControl({ label, value, min, max, step = 0.1, unit = '', help, onChange }: {
  label: string; value: number; min: number; max: number; step?: number;
  unit?: string; help: string; onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(Number(value.toFixed(3))));
  const [dirty, setDirty] = useState(false);
  useEffect(() => {setDraft(String(Number(value.toFixed(3))));setDirty(false);}, [value]);
  const commit = () => {
    if (!dirty) return;
    const n = draft.trim() ? Number(draft) : NaN;
    const next = Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : value;
    setDraft(String(Number(next.toFixed(3))));
    setDirty(false);
    if (next !== value) onChange(next);
  };
  return <label className="block space-y-1" title={help}>
    <span className="text-[11px] text-text-secondary">{label}</span>
    <div className="flex items-center gap-2">
      <input aria-label={`${label} slider`} type="range" min={min} max={max} step={step} value={value}
        className="min-w-0 flex-1 accent-amber-400" onChange={e => onChange(Number(e.target.value))} />
      <input aria-label={label} type="number" min={min} max={max} step={step} value={draft}
        className="w-20 bg-bg-deep border border-border rounded px-1 text-xs text-text-primary"
        onChange={e => {setDraft(e.target.value);setDirty(true);}} onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') {setDraft(String(Number(value.toFixed(3))));setDirty(false);} }} />
      {unit && <span className="text-[10px] text-text-secondary">{unit}</span>}
    </div>
  </label>;
}

export default function SunInspectorControls({ object, Section, presets }: {
  object: SceneObject; Section: React.ComponentType<any>; presets: {name: string; url: string}[];
}) {
  const { environment, updateObject, updateEnvironment, isPickingAsset, activePickerTarget,
    setIsPickingAsset, setActivePickerTarget } = useStore();
  // An explicit empty array means no layers. Legacy single-layer settings are
  // used only when the layer array is absent, exactly as in the active renderer.
  const layers: LensFlareLayer[] = environment.lensFlareLayers ?? [{
    id: 'legacy-flare', enabled: true, textureUrl: environment.lensFlareTextureUrl || presets[0].url,
    offsetX: environment.lensFlareOffsetX ?? -0.06, offsetY: environment.lensFlareOffsetY ?? 0.05,
    scale: environment.lensFlareScale ?? 3600, opacity: 1, targetCelestial: 'sun',
  }];
  const editLayer = (id: string, patch: Partial<LensFlareLayer>) => {
    updateEnvironment({lensFlareLayers: layers.map(layer => layer.id === id ? {...layer, ...patch} : layer)});
  };
  const pick = (key: string) => {
    const stop = isPickingAsset && activePickerTarget === key;
    setActivePickerTarget(stop ? null : key); setIsPickingAsset(!stop);
  };
  const diskFactor = object.celestialProps?.diskScale ?? 1;
  const diameter = 32 * Math.max(0.2, diskFactor * (object.coreDiskRadius ? object.coreDiskRadius / 280 : 1));
  const surfacePicker = `celestialTexture_${object.id}`;
  return <>
    <Section title="Sun & Atmospheric Controls" icon={Sun} colorClass="text-amber-400">
      <NumericControl label="Scene Time" value={environment.timeOfDay} min={0} max={24} unit="h"
        help="Scene time drives the Sun/Moon cycle, sky, stars, clouds and atmospheric lighting. Test Mode advances from this saved hour."
        onChange={timeOfDay => updateEnvironment({timeOfDay})} />
      <NumericControl label="Sun Light Intensity" value={object.lightProps?.intensity ?? environment.directionalIntensity ?? 1.5}
        min={0} max={10} help="Direct sunlight strength, faded by the solar horizon. The existing Sun disc radiance also follows this value; flare scale is independent."
        onChange={intensity => updateObject(object.id, {lightProps: {...object.lightProps, intensity}})} />
      <label className="flex items-center justify-between text-xs text-text-secondary" title="Directional sunlight tint; the existing atmosphere warms it near the horizon.">
        Sun Light Tint <input type="color" aria-label="Sun Light Tint" value={object.lightProps?.color || `#${kelvinToColor(object.celestialProps?.colorTemperature ?? 5600).getHexString()}`}
          onChange={e => updateObject(object.id, {lightProps: {...object.lightProps, color: e.target.value}})} />
      </label>
      <NumericControl label="Sun Disc Size" value={diameter} min={6.4} max={Math.max(6.4,32 * diskFactor * 1000 / 280)}
        step={0.1} unit="wu" help="World-unit diameter of the rendered Sun disc, not pixels. Existing calibration is 32 × diskScale × coreDiskRadius / 280, with a 6.4-unit minimum."
        onChange={value => { if (diskFactor > 0) updateObject(object.id, {coreDiskRadius: value * 280 / (32 * diskFactor)}); }} />
      <p className="text-[10px] text-text-secondary">Position and orientation follow Scene Time; generic transforms do not control this managed Sun.</p>
      <div className="space-y-2 pt-2 border-t border-border">
        <label className="block text-xs text-text-secondary">Sun Surface Texture
          <input aria-label="Sun Surface Texture" value={object.textureUrl || ''} placeholder="Procedural default"
            className="mt-1 w-full bg-bg-deep border border-border rounded px-2 py-1 text-xs"
            onChange={e => updateObject(object.id, {textureUrl: e.target.value || null, textureName: null})} />
        </label>
        <button type="button" className="w-full text-xs text-amber-300 flex items-center gap-1" onClick={() => pick(surfacePicker)}>
          <Folder size={12}/>{isPickingAsset && activePickerTarget === surfacePicker ? 'Cancel Surface Texture Assignment' : 'Assign Sun Surface Texture from Assets'}
        </button>
        <button type="button" className="text-xs text-text-secondary" disabled={!object.textureUrl}
          onClick={() => updateObject(object.id, {textureUrl: null, textureName: null})}>Restore Procedural Surface</button>
      </div>
    </Section>
    <Section defaultExpanded={false} title="Lens Flares Manager" icon={Sun} colorClass="text-amber-400">
      <label className="flex gap-2 text-xs"><input type="checkbox" aria-label="Lens Flares Enabled"
        checked={environment.lensFlareEnabled !== false} onChange={e => updateEnvironment({lensFlareEnabled:e.target.checked})}/>Sun Lens Flares Enabled</label>
      <button type="button" className="text-xs text-amber-300 flex gap-1" onClick={() => updateEnvironment({lensFlareLayers:[...layers,{
        id:crypto.randomUUID(), name:'Sun Flare', enabled:true, textureUrl:presets[0].url, sunTextureUrl:presets[0].url,
        offsetX:0, offsetY:0, scale:3600, opacity:0.8, targetCelestial:'sun', autoSwitch:false,
      }]})}><Plus size={12}/>Add Layer</button>
      {!layers.length && <p className="text-xs text-text-secondary">No flare layers. Add a layer to create a Sun flare.</p>}
      {layers.map((layer,index) => <div key={layer.id} className="p-2 space-y-2 rounded border border-border bg-bg-deep">
        <div className="flex justify-between items-center">
          <label className="flex gap-2 text-xs"><input type="checkbox" aria-label={`Flare layer ${index+1} enabled`} checked={layer.enabled !== false}
            onChange={e => editLayer(layer.id,{enabled:e.target.checked})}/>Layer {index+1}: {layer.name || 'Sun Flare'}</label>
          <button type="button" aria-label={`Remove flare layer ${index+1}`} title="Remove this layer only" onClick={() => {
            if (activePickerTarget === `lensFlareLayer_${layer.id}`) {setIsPickingAsset(false);setActivePickerTarget(null);}
            updateEnvironment({lensFlareLayers:layers.filter(item => item.id !== layer.id)});
          }}><Trash2 size={13}/></button>
        </div>
        <label className="block text-xs">Preset / Texture
          <select aria-label={`Flare layer ${index+1} texture`} className="w-full bg-bg-surface rounded border border-border text-xs"
            value={layer.sunTextureUrl || layer.textureUrl} onChange={e => editLayer(layer.id,{sunTextureUrl:e.target.value,textureUrl:e.target.value})}>
            {!presets.some(p => p.url === (layer.sunTextureUrl || layer.textureUrl)) && <option value={layer.sunTextureUrl || layer.textureUrl}>Custom Texture</option>}
            {presets.map(p => <option key={p.url} value={p.url}>{p.name}</option>)}
          </select>
        </label>
        <button type="button" className="text-xs text-amber-300" onClick={() => pick(`lensFlareLayer_${layer.id}`)}>
          {isPickingAsset && activePickerTarget === `lensFlareLayer_${layer.id}` ? 'Cancel Flare Texture Assignment' : 'Assign Custom Flare Texture'}
        </button>
        <NumericControl label={`Flare layer ${index+1} scale`} value={layer.scale ?? 3600} min={100} max={10000} step={100}
          help="Proportional screen-space scale. 3600 occupies 43.29% of viewport height; this is independent of Sun disc size and time-of-day fading."
          onChange={scale => editLayer(layer.id,{scale})}/>
        <NumericControl label={`Flare layer ${index+1} opacity`} value={layer.opacity ?? 1} min={0} max={1} step={0.05}
          help="Overall optical layer brightness. Horizon fade, alignment and occlusion still apply; geometry stays unchanged."
          onChange={opacity => editLayer(layer.id,{opacity})}/>
        {(['X','Y'] as const).map(axis => <NumericControl key={axis} label={`Flare layer ${index+1} placement ${axis}`}
          value={axis === 'X' ? layer.offsetX ?? -0.06 : layer.offsetY ?? 0.05} min={-1} max={1} step={0.01}
          help="Screen-space displacement from the Sun as a fraction of viewport width/height. This does not edit texture UV coordinates."
          onChange={value => editLayer(layer.id,axis === 'X' ? {offsetX:value} : {offsetY:value})}/>)}
        <button type="button" className="text-xs text-text-secondary" onClick={() => editLayer(layer.id,{offsetX:-0.06,offsetY:0.05})}>Reset Layer Placement</button>
        <button type="button" className="ml-2 text-xs text-text-secondary" onClick={() => editLayer(layer.id,{scale:3600,opacity:1})}>Reset Layer Size & Opacity</button>
        <details className="text-xs border-t border-border pt-2">
          <summary className="cursor-pointer text-text-secondary">Texture Mapping</summary>
          <p className="text-[10px] text-text-secondary my-2">UV mapping changes the image within this layer, not its screen-space placement. Keep defaults for the calibrated Classic atlas.</p>
          {([
            ['UV Offset X','uvOffsetX',0,-1,1,.01], ['UV Offset Y','uvOffsetY',0,-1,1,.01],
            ['Tiling X','uvRepeatX',1,.1,10,.1], ['Tiling Y','uvRepeatY',1,.1,10,.1],
            ['Texture Rotation','uvRotation',0,-180,180,1], ['Texture Opacity','textureOpacity',1,0,1,.05],
          ] as const).map(([label,field,fallback,min,max,step]) => <NumericControl key={field}
            label={`Flare layer ${index+1} ${label}`} value={layer[field] ?? fallback} min={min} max={max} step={step}
            unit={field === 'uvRotation' ? '°' : ''}
            help="This layer's texture UV offset, tiling, rotation or alpha multiplier; does not change other layers or the Sun surface."
            onChange={value => editLayer(layer.id,{[field]:value})}/>) }
          <button type="button" className="text-xs text-text-secondary" onClick={() => editLayer(layer.id,{
            uvOffsetX:0,uvOffsetY:0,uvRepeatX:1,uvRepeatY:1,uvRotation:0,textureOpacity:1,
          })}>Reset Layer Texture Mapping</button>
        </details>
      </div>)}
    </Section>
  </>;
}
