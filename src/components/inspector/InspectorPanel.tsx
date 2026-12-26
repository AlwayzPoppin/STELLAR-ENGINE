import { useState } from 'react';
import { useStore } from '../../store/useStore';
import { isSunObject, isMoonObject } from '../../utils/celestialCycle';
import SunInspectorControls from '../SunInspectorControls';
import MoonInspectorControls from '../MoonInspectorControls';
import { SlidersHorizontal, ChevronRight } from 'lucide-react';

import type { SceneObject } from '../../store/types';
import { Section, SectionActions } from './Section';
import { SUN_LENS_FLARES } from './flarePresets';
import { resolvePlayerTarget } from './playerTarget';
import { FoliageProperties } from './FoliageProperties';
import { MultiSelectionProperties } from './MultiSelectionProperties';
import { GameplayProperties } from './GameplayProperties';
import { PhysicsProperties } from './PhysicsProperties';
import { PlayerProperties } from './PlayerProperties';
import { CameraProperties } from './CameraProperties';
import { AssignmentsProperties } from './AssignmentsProperties';
import { FootstepsProperties } from './FootstepsProperties';
import { GeneralProperties } from './GeneralProperties';
import { TransformProperties } from './TransformProperties';
import { ParticleProperties } from './ParticleProperties';
import { MaterialProperties } from './MaterialProperties';
import { LightingProperties } from './LightingProperties';
import { BehaviorProperties } from './BehaviorProperties';
import { AudioProperties } from './AudioProperties';
import { AssetProperties } from './AssetProperties';
import { AdvancedMaterialProperties } from './AdvancedMaterialProperties';
import { MeshPickerProperties } from './MeshPickerProperties';
import { AbilitiesProperties } from './AbilitiesProperties';
import { WorldProperties } from './WorldProperties';

export default function InspectorPanel() {
  const [massUnit, setMassUnit] = useState<'kg' | 'lbs'>('kg');
  const [isReplacingMesh, setIsReplacingMesh] = useState(false);
  const [meshSearch, setMeshSearch] = useState('');
  const objects = useStore(s => s.objects);
  const selectedIds = useStore(s => s.selectedIds);
  const activeTool = useStore(s => s.activeTool);
  const activePlayerId = useStore(s => s.activePlayerId);
  const toggleInspector = useStore(s => s.toggleInspector);

  if (activeTool === 'foliage') return <FoliageProperties />;
  if (selectedIds.length > 1) return <MultiSelectionProperties />;

  const selectedId = selectedIds[0] || null;
  const selectedObj: SceneObject | null = objects.find((o) => o.id === selectedId) || (
    selectedId === 'sun-light'
      ? ({
          id: 'sun-light',
          name: 'Sun (Directional Light)',
          type: 'SUN',
          position: [100, 100, 100],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          textureUrl: null,
          parentId: 'lighting',
        } as SceneObject)
      : selectedId === 'moon-light'
      ? ({
          id: 'moon-light',
          name: 'Moon (Directional Light)',
          type: 'MOON',
          position: [-100, -100, -100],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          textureUrl: null,
          parentId: 'lighting',
        } as SceneObject)
      : null
  );

  if (selectedId === 'gameplay_settings') return <GameplayProperties />;
  if (selectedId === 'world_settings' || selectedId === 'lighting_settings') {
    return <WorldProperties selectedId={selectedId} />;
  }

  if (selectedId === 'player_settings') {
    return <div role="region" aria-label="Player Properties Inspector" className="p-4 space-y-3 text-xs bg-[#0d0f12] h-full text-zinc-400">
      <div className="flex justify-between items-center text-zinc-100 font-semibold">
        Player Properties
        <button onClick={toggleInspector} title="Collapse Panel"><ChevronRight size={14} /></button>
      </div>
      <p>Drag a character model onto Starter Player in the Explorer to configure movement and abilities.</p>
    </div>;
  }

  if (!selectedObj) {
    return (
      <div
        role="region"
        aria-label="Object Properties Inspector"
        className="flex flex-col h-full select-none bg-[#0d0f12] border-l border-zinc-800/80"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-3.5 py-2.5 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.9)]" />
            <span className="text-[11px] font-bold tracking-wider uppercase text-zinc-200 font-mono">INSPECTOR</span>
          </div>
          <button
            onClick={toggleInspector}
            className="p-1 hover:bg-zinc-800 rounded-md text-zinc-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
            title="Collapse Panel"
          >
            <ChevronRight size={14} />
          </button>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-xs text-zinc-500">
          <div className="w-12 h-12 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-3 shadow-inner">
            <SlidersHorizontal size={22} className="text-zinc-600" />
          </div>
          <div className="text-zinc-300 font-semibold mb-1">No Object Selected</div>
          <div className="text-zinc-500 max-w-[210px] leading-relaxed text-[11px]">
            Select an object in the 3D viewport or Explorer outliner to view and edit its properties.
          </div>
        </div>
      </div>
    );
  }

  const isParticleEffect = ['tornado', 'smoke', 'water', 'sparks', 'fire'].includes(selectedObj.type) ||
                           ['tornado', 'smoke', 'water', 'sparks', 'fire'].includes(selectedObj.geometry || '');

  const hasAppearance = selectedObj.material && !isParticleEffect &&
    !['gltf', 'fbx', 'obj', 'scene'].includes(selectedObj.type);

  const isStarterPlayer = selectedObj.type !== 'script' && (selectedObj.id === 'starter_player' ||
                          selectedObj.parentId === 'starter_player' ||
                          selectedObj.id === activePlayerId ||
                          !!selectedObj.characterActions);

  const playerTarget = resolvePlayerTarget(selectedObj, objects, activePlayerId);
  const supportsPhysics = !isSunObject(selectedObj) && !isMoonObject(selectedObj) &&
    !['light', 'group', 'script'].includes(selectedObj.type) && !isParticleEffect;
  const physicsSection = supportsPhysics && <PhysicsProperties selectedObj={selectedObj} isStarterPlayer={isStarterPlayer} massUnit={massUnit} setMassUnit={setMassUnit} />;

  return (
    <div
      role="region"
      key={selectedObj.id}
      aria-label="Object Properties Inspector"
      className="flex flex-col h-full overflow-y-auto select-none bg-[#0d0f12] border-l border-zinc-800/80"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between px-3.5 py-2.5 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.9)] shrink-0" />
          <span className="text-[11px] font-bold tracking-wider uppercase text-zinc-200 font-mono shrink-0">{isStarterPlayer ? 'Player Properties' : 'Properties'}</span>
          <span className="text-[10px] font-mono text-zinc-400 bg-zinc-900 border border-zinc-800/80 px-1.5 py-0.5 rounded truncate max-w-[130px]">
            {selectedObj.name}
          </span>
        </div>
        <button
          onClick={toggleInspector}
          className="p-1 hover:bg-zinc-800 rounded-md text-zinc-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center shrink-0 ml-1"
          title="Collapse Panel"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      <div className="p-2.5 space-y-2.5 [&_input]:accent-teal-400 [&_input]:min-w-0 [&_select]:min-w-0">
        <SectionActions />
        {isStarterPlayer && <>
          <PlayerProperties {...playerTarget} />
          <AbilitiesProperties {...playerTarget} />
          <CameraProperties {...playerTarget} />
          <AssignmentsProperties {...playerTarget} />
          {physicsSection}
          <FootstepsProperties {...playerTarget} />
        </>}
        {isSunObject(selectedObj) && <SunInspectorControls object={selectedObj} Section={Section} presets={SUN_LENS_FLARES} />}
        {isMoonObject(selectedObj) && <MoonInspectorControls object={selectedObj} Section={Section} />}
        <GeneralProperties selectedObj={selectedObj} isStarterPlayer={isStarterPlayer} />
        {!isSunObject(selectedObj) && !isMoonObject(selectedObj) && <TransformProperties selectedObj={selectedObj} isStarterPlayer={isStarterPlayer} {...playerTarget} />}
        {isParticleEffect && <ParticleProperties selectedObj={selectedObj} />}
        {hasAppearance && <MaterialProperties selectedObj={selectedObj} isStarterPlayer={isStarterPlayer} />}
        {!isSunObject(selectedObj) && !isMoonObject(selectedObj) && selectedObj.type === 'light' && selectedObj.lightProps && <LightingProperties selectedObj={selectedObj} />}
        {!isStarterPlayer && physicsSection}
        {supportsPhysics && <BehaviorProperties selectedObj={selectedObj} />}
        {(!isSunObject(selectedObj) && !isMoonObject(selectedObj) || selectedObj.audioProps) && <AudioProperties selectedObj={selectedObj} />}
        {(selectedObj.type === 'mesh' || selectedObj.type === 'gltf' || (selectedObj.type as string) === 'fbx') && <AssetProperties selectedObj={selectedObj} setIsReplacingMesh={setIsReplacingMesh} />}
        {hasAppearance && <AdvancedMaterialProperties selectedObj={selectedObj} />}
      </div>
      {isReplacingMesh && <MeshPickerProperties selectedObj={selectedObj} setIsReplacingMesh={setIsReplacingMesh} meshSearch={meshSearch} setMeshSearch={setMeshSearch} />}
    </div>
  );
}
