import { useStore } from '../../store/useStore';
import { isSunObject, isMoonObject } from '../../utils/celestialCycle';
import SunInspectorControls from '../SunInspectorControls';
import MoonInspectorControls from '../MoonInspectorControls';
import { Sun, ChevronRight } from 'lucide-react';

import { CollapsedSection, SectionActions } from './Section';
import { SUN_LENS_FLARES } from './flarePresets';
import { EnvironmentProperties } from './EnvironmentProperties';
import { SkyProperties } from './SkyProperties';
import { SkyLayersProperties } from './SkyLayersProperties';
import { SeasonsProperties } from './SeasonsProperties';
import { WeatherProperties } from './WeatherProperties';
import { RenderingProperties } from './RenderingProperties';
import { DebugProperties } from './DebugProperties';
import { GravityProperties } from './GravityProperties';

export function WorldProperties({ selectedId }: { selectedId: 'world_settings' | 'lighting_settings' }) {
  const objects = useStore(s => s.objects);
  const toggleInspector = useStore(s => s.toggleInspector);
  const lighting = selectedId === 'lighting_settings';
  const sun = objects.find(isSunObject);
  const moon = objects.find(isMoonObject);
  return (
    <div
      role="region"
      key={selectedId}
      aria-label={lighting ? 'Lighting Inspector' : 'World Settings Inspector'}
      className="flex flex-col h-full overflow-y-auto select-none bg-[#0d0f12] border-l border-zinc-800/80"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between px-3.5 py-2.5 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.9)]" />
          <Sun size={14} className="text-amber-400" />
          <span className="text-[11px] font-bold tracking-wider uppercase text-zinc-200 font-mono">{lighting ? 'Lighting' : 'World Settings'}</span>
        </div>
        <button
          onClick={toggleInspector}
          className="p-1 hover:bg-zinc-800 rounded-md text-zinc-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
          title="Collapse Panel"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="p-2.5 space-y-2.5 [&_input]:accent-teal-400 [&_input]:min-w-0 [&_select]:min-w-0">
        <SectionActions />
        {!lighting && <GravityProperties />}
        <EnvironmentProperties />
        {lighting && <>
          {sun && <SunInspectorControls object={sun} Section={CollapsedSection} presets={SUN_LENS_FLARES} />}
          {moon && <MoonInspectorControls object={moon} Section={CollapsedSection} />}
        </>}
        <SkyProperties />
        <SkyLayersProperties />
        <SeasonsProperties />
        <WeatherProperties />
        <RenderingProperties />
        {!lighting && <DebugProperties />}
      </div>
    </div>
  );
}
