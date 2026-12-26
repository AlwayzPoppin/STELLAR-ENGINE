import React from 'react';
import { Moon, Folder } from 'lucide-react';
import { useStore, SceneObject } from '../store/useStore';
import { kelvinToColor } from '../utils/celestialColor';
import { NumericControl } from './SunInspectorControls';

export default function MoonInspectorControls({ object, Section }: { object: SceneObject; Section: React.ComponentType<any> }) {
  const { environment, updateEnvironment, updateObject, isPickingAsset, activePickerTarget, setIsPickingAsset, setActivePickerTarget } = useStore();
  const diskFactor = object.celestialProps ? object.celestialProps.diskScale ?? 1 : 0.8;
  const diameter = 30 * Math.max(0.25, diskFactor * (object.coreDiskRadius ? object.coreDiskRadius / 220 : 1));
  const temperature = object.celestialProps?.colorTemperature;
  const tint = object.lightProps?.color || (temperature && temperature !== 4000 ? `#${kelvinToColor(temperature).getHexString()}` : '#dce6f2');
  const picker = `celestialTexture_${object.id}`;
  return <Section title="Moon & Lunar Controls" icon={Moon} colorClass="text-blue-300">
    <NumericControl label="Scene Time" value={environment.timeOfDay} min={0} max={24} unit="h"
      help="Shared scene time drives the Sun/Moon cycle and atmosphere; this is not a separate Moon clock."
      onChange={timeOfDay => updateEnvironment({timeOfDay})}/>
    <NumericControl label="Moon Light Intensity" value={object.lightProps?.intensity ?? 0.45} min={0} max={10}
      help="Direct moonlight illumination, faded by the lunar horizon. It does not set the separate lunar halo brightness."
      onChange={intensity => updateObject(object.id,{lightProps:{...object.lightProps,intensity}})}/>
    <label className="flex items-center justify-between text-xs text-text-secondary" title="Tint of moonlight and the procedural lunar surface; the halo retains its cool atmospheric color.">
      Moon Light Tint <input type="color" aria-label="Moon Light Tint" value={tint}
        onChange={e => updateObject(object.id,{lightProps:{...object.lightProps,color:e.target.value}})}/>
    </label>
    <NumericControl label="Moon Disc Size" value={diameter} min={7.5} max={Math.max(7.5,30*diskFactor*1000/220)} step={0.1} unit="wu"
      help="Rendered diameter in world units: 30 × diskScale × coreDiskRadius / 220, minimum 7.5. Existing saved calibration is preserved."
      onChange={value => {if(diskFactor>0)updateObject(object.id,{coreDiskRadius:value*220/(30*diskFactor)});}}/>
    <p className="text-[10px] text-text-secondary">Position and orientation follow Scene Time. Sun flare layers are managed only in Sun properties.</p>
    <div className="space-y-2 pt-2 border-t border-border">
      <label className="block text-xs text-text-secondary">Moon Surface Texture
        <input aria-label="Moon Surface Texture" value={object.textureUrl || ''} placeholder="Procedural lunar surface"
          className="mt-1 w-full bg-bg-deep border border-border rounded px-2 py-1 text-xs"
          onChange={e=>updateObject(object.id,{textureUrl:e.target.value || null,textureName:null})}/>
      </label>
      <button type="button" className="text-xs text-blue-300 flex items-center gap-1" onClick={()=>{
        const cancel=isPickingAsset&&activePickerTarget===picker;setIsPickingAsset(!cancel);setActivePickerTarget(cancel?null:picker);
      }}><Folder size={12}/>{isPickingAsset&&activePickerTarget===picker?'Cancel Moon Surface Assignment':'Assign Moon Surface Texture from Assets'}</button>
      <button type="button" className="text-xs text-text-secondary" disabled={!object.textureUrl}
        onClick={()=>updateObject(object.id,{textureUrl:null,textureName:null})}>Restore Procedural Lunar Surface</button>
      <details className="text-xs border-t border-border pt-2">
        <summary className="cursor-pointer text-text-secondary">Texture Mapping</summary>
        <p className="text-[10px] text-text-secondary my-2">The lunar shader uses the image's native UVs. Blend controls its contribution to the procedural surface; legacy offset, tiling and rotation values remain saved.</p>
        <NumericControl label="Moon Surface Texture Blend" value={object.textureOpacity ?? 0.85} min={0} max={1} step={0.05}
          help="Blend the assigned texture with the procedural Moon surface. This is not disc opacity or moonlight strength."
          onChange={textureOpacity=>updateObject(object.id,{textureOpacity})}/>
        <button type="button" className="text-xs text-text-secondary" onClick={()=>updateObject(object.id,{textureOpacity:0.85})}>Reset Moon Texture Blend</button>
      </details>
    </div>
    <details className="text-xs border-t border-border pt-2">
      <summary className="cursor-pointer text-text-secondary">Lunar Halo Appearance</summary>
      <NumericControl label="Moon Halo Brightness" value={object.glowIntensity ?? 0.85} min={0} max={4} step={0.05}
        help="Moon's own atmospheric halo, multiplied by its existing volumetric setting and horizon fade. Separate from direct illumination and Sun flares."
        onChange={glowIntensity=>updateObject(object.id,{glowIntensity})}/>
      <NumericControl label="Moon Halo Softness" value={object.glowExponent ?? 2.4} min={1} max={5} step={0.1}
        help="Existing halo falloff exponent and extent; larger values concentrate the glow."
        onChange={glowExponent=>updateObject(object.id,{glowExponent})}/>
    </details>
  </Section>;
}
