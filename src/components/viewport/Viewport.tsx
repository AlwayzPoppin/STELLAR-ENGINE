import React, { Suspense, useRef, useState, useMemo, useEffect } from 'react';
import { Canvas, events } from '@react-three/fiber';
import EditorAnimationPreview from '../EditorAnimationPreview';
import { OrbitControls, Grid, ContactShadows } from '@react-three/drei';
import { OrientationGizmo } from './OrientationGizmo';
import { useStore, isDescendantOf } from '../../store/useStore';
import CelestialLensFlares from '../CelestialLensFlares';
import AnimationWorkspaceView from '../AnimationWorkspaceView';
import { processImportedFile } from '../../store/useAssetStore';
import * as THREE from 'three';
import { toast } from '../../store/useToastStore';
import { TextureManager } from '../../utils/TextureManager';
import { AssetStagingManager } from '../../utils/AssetStagingManager';
import { MarqueeSelectionController } from '../MarqueeSelectionController';
import { FacialWizard3D, FacialWizardHUD } from '../FacialRigWizardOverlay';
import { PerformanceMonitorHUD } from '../PerformanceMonitorHUD';
import { SpatialPartitioningController } from '../SpatialPartitioningController';
import { detectHardwareProfile, getEffectiveScaleFactor } from '../../utils/hardwareTierDetector';
import { isObjFormat, isFbxFormat } from './ModelLoader';
import { filterGizmoOccludedIntersections, MultiSelectionGizmo } from './SelectionTools';
import { DayNightCycle } from './LightingSystem';
import { PostProcessing } from './PostProcessing';
import { VisualBridge } from '../../agents/visual';
import { CameraController, FixedCameraManager } from './EditorCamera';
import { ExportHelper } from './ExportHelper';
import { BoneVisualizer } from './BoneVisualizer';
import { AssetStagingIndicator, ViewportOverlays } from './DebugOverlays';
import { SpatialAudioSceneController } from './SpatialAudio';
import { FoliageRenderer } from './FoliageRenderer';
import { FoliagePainterController } from './FoliagePainter';
import { VertexWeightPainterController } from './VertexWeightPainter';
import { SceneRenderer } from './SceneRenderer';

import './pointerLock';

export default function Viewport() {
  const { objects, selectObject, environment, isPlaying, showGrid } = useStore();
  const enginePreferences = useStore((state) => state.enginePreferences);
  const showFpsCounter = enginePreferences?.showFpsCounter;
  const isPickingAsset = useStore((state) => state.isPickingAsset);
  const activePickerTarget = useStore((state) => state.activePickerTarget);

  const hardwareProfile = useMemo(() => detectHardwareProfile(), []);
  const effectiveDpr = useMemo(() => {
    const baseDpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const userScale = enginePreferences?.renderScale ?? 1.0;
    if (enginePreferences?.aiUpscalingEnabled) {
      const scaleFactor = getEffectiveScaleFactor(
        enginePreferences?.aiUpscalingMode || 'auto',
        hardwareProfile
      );
      return Math.max(0.5, Math.min(2.5, baseDpr * userScale * scaleFactor));
    }
    return Math.max(0.5, Math.min(2.5, baseDpr * userScale));
  }, [enginePreferences?.renderScale, enginePreferences?.aiUpscalingEnabled, enginePreferences?.aiUpscalingMode, hardwareProfile]);

  // Background asset pre-staging for any 3D models in current scene
  useEffect(() => {
    objects.forEach((obj) => {
      if (obj.url && !isDescendantOf(obj.id, 'asset_vault', objects) && (obj.type === 'gltf' || obj.type === 'fbx' || obj.type === 'obj' || isObjFormat(obj) || isFbxFormat(obj))) {
        AssetStagingManager.stageAsset(obj.url, (obj.type as any) || 'gltf').catch(() => {});
      }
    });
  }, [objects]);

  const [orbitEnabled, setOrbitEnabled] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [marqueeBox, setMarqueeBox] = useState<{ startX: number; startY: number; endX: number; endY: number } | null>(null);
  const orbitRef = useRef<any>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const animationWorkspace = useStore(s => s.workspaceMode === 'animation') && !isPlaying;

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    // Handle files dropped from desktop
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      const lowerName = file.name.toLowerCase();
      if (lowerName.endsWith('.glb') || lowerName.endsWith('.gltf') || lowerName.endsWith('.obj') || lowerName.endsWith('.fbx')) {
        processImportedFile(file).then(asset => useStore.getState().placeAsset(asset, null))
          .catch(() => toast.error('Could not import model.'));
      }
      return;
    }

    // Handle assets dropped from BottomPanel
    const assetData = e.dataTransfer.getData('application/json');
    if (assetData) {
      try {
        useStore.getState().placeAsset(JSON.parse(assetData));
      } catch (error) {
        console.error('Failed to parse asset data:', error);
      }
    }
  };

  return (
    <div
      ref={containerRef}
      data-stellar-viewport=""
      className="w-full h-full relative"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <AssetStagingIndicator />
      <FacialWizardHUD />
      {showFpsCounter && <PerformanceMonitorHUD />}
      {isPickingAsset && (
        <div className="absolute inset-0 bg-neutral-950/45 backdrop-blur-[1px] z-[45] flex flex-col items-center justify-center pointer-events-none select-none">
          <div className="bg-bg-panel/95 backdrop-blur-md border border-accent/40 px-5 py-3.5 rounded-2xl shadow-2xl flex flex-col items-center gap-2 max-w-sm text-center animate-in fade-in zoom-in-95 duration-200">
            <span className="text-xl animate-bounce">📂</span>
            <span className="text-white text-xs font-bold tracking-wide">Asset Picker Active</span>
            <span className="text-[10px] text-text-secondary leading-normal">
              {activePickerTarget === 'materialMap'
                ? 'Select an image/texture asset from the Content Browser below to apply it as the Color/Base Map.'
                : activePickerTarget === 'materialNormalMap'
                ? 'Select an image/texture asset from the Content Browser below to apply it as the Normal Map.'
                : 'Select an asset from the Content Browser below to link it to the properties.'}
            </span>
          </div>
        </div>
      )}
      {isDragging && (
        <div className="absolute inset-0 bg-accent/20 border-2 border-accent border-dashed z-50 flex items-center justify-center pointer-events-none">
          <div className="bg-bg-panel px-6 py-4 rounded-lg shadow-xl flex flex-col items-center gap-3">
            <span className="text-4xl">📥</span>
            <span className="text-white font-bold tracking-wider">Drop .GLB / .GLTF Here</span>
          </div>
        </div>
      )}
      <Canvas
        dpr={effectiveDpr}
        shadows={{ type: THREE.PCFShadowMap }}
        camera={{ position: [5, 5, 5], fov: 50 }}
        gl={{
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0,
        }}
        events={(state) => ({
          ...events(state),
          // Refined Gizmo occlusion filter: Drops raycast intersections ONLY if they are
          // at or behind the actual distance of the gizmo axis/handle from the camera.
          // Allows foreground meshes in front of the active gizmo to receive pointer interactions.
          filter: (items: THREE.Intersection[], s: any) => {
            const store = useStore.getState();
            const selectedObjs = store.objects.filter((o) => store.selectedIds.includes(o.id));
            return filterGizmoOccludedIntersections(
              items,
              store.gizmoFocused,
              s?.camera || (state as any)?.camera,
              selectedObjs
            );
          },
        })}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = useStore.getState().environment.exposure ?? 1.0;

          // Patch WebGLRenderer's getContextAttributes
          const originalRendererGetContextAttributes = gl.getContextAttributes.bind(gl);
          gl.getContextAttributes = () => {
            return originalRendererGetContextAttributes() || {
              alpha: false,
              depth: true,
              stencil: false,
              antialias: false,
              premultipliedAlpha: true,
              preserveDrawingBuffer: false,
              failIfMajorPerformanceCaveat: false,
              powerPreference: 'default',
            };
          };

          // Patch WebGLRenderingContext's getContextAttributes to prevent postprocessing composer crashes on context loss
          const ctx = gl.getContext();
          if (ctx) {
            const originalCtxGetContextAttributes = ctx.getContextAttributes.bind(ctx);
            ctx.getContextAttributes = () => {
              return originalCtxGetContextAttributes() || {
                alpha: false,
                depth: true,
                stencil: false,
                antialias: false,
                premultipliedAlpha: true,
                preserveDrawingBuffer: false,
                failIfMajorPerformanceCaveat: false,
                powerPreference: 'default',
              };
            };
          }

          // Register active WebGLRenderer instance for automatic GPU texture purging
          TextureManager.setRenderer(gl);
        }}
        onPointerMissed={() => {
          // Don't deselect if gizmo is being interacted with
          if (useStore.getState().gizmoFocused || animationWorkspace) return;
          selectObject(null);
        }}
        onPointerDown={(e) => {
          if (e.button === 2) {
            // Right click
            dragStartRef.current = { x: e.clientX, y: e.clientY };
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();

          if (dragStartRef.current) {
            const deltaX = Math.abs(e.clientX - dragStartRef.current.x);
            const deltaY = Math.abs(e.clientY - dragStartRef.current.y);
            const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
            dragStartRef.current = null;
            if (distance > 5) {
              return; // It was a drag!
            }
          }

          useStore.getState().openContextMenu(e.nativeEvent.clientX, e.nativeEvent.clientY, 'viewport', null);
        }}
      >
        {!animationWorkspace && environment.fogEnabled && (
          <fogExp2 attach="fog" color={environment.fogColor} density={environment.fogDensity} />
        )}

        <>
          <Suspense fallback={null}>
            {!animationWorkspace && <DayNightCycle />}
            <BoneVisualizer />
            <EditorAnimationPreview />
            <FacialWizard3D />
            <FixedCameraManager orbitRef={orbitRef} />
            {import.meta.env.DEV && <VisualBridge orbitRef={orbitRef} />}

            <SceneRenderer setOrbitEnabled={setOrbitEnabled} />

            {!animationWorkspace && showGrid && (!isPlaying || objects.length === 0) && (
              <Grid
                infiniteGrid
                fadeDistance={50}
                cellColor="#444"
                sectionColor="#666"
                sectionSize={1}
                cellSize={0.2}
              />
            )}

            {!animationWorkspace && <ContactShadows position={[0, -0.01, 0]} opacity={0.4} scale={50} blur={2} far={10} />}

            <PostProcessing animationWorkspace={animationWorkspace} />
          </Suspense>
        </>
        {!animationWorkspace && <CelestialLensFlares />}
        <ExportHelper />
        {!animationWorkspace && <FoliageRenderer />}
        {!animationWorkspace && <FoliagePainterController />}
        <VertexWeightPainterController setOrbitEnabled={setOrbitEnabled} />
        <SpatialAudioSceneController />
        <SpatialPartitioningController />
        {!isPlaying && !animationWorkspace && <MultiSelectionGizmo setOrbitEnabled={setOrbitEnabled} />}
        {!isPlaying && (
          <MarqueeSelectionController
            setMarqueeBox={setMarqueeBox}
            setOrbitEnabled={setOrbitEnabled}
          />
        )}

        {!isPlaying && <CameraController orbitRef={orbitRef} />}
        <AnimationWorkspaceView orbitRef={orbitRef} />

        {!isPlaying && (
          <OrbitControls
            ref={orbitRef}
            enabled={orbitEnabled}
            makeDefault
            enableDamping={false}
            mouseButtons={{
              LEFT: THREE.MOUSE.ROTATE,
              MIDDLE: THREE.MOUSE.PAN,
              RIGHT: THREE.MOUSE.ROTATE,
            }}
          />
        )}

        <OrientationGizmo visible={!isPlaying} />
      </Canvas>

      <ViewportOverlays marqueeBox={marqueeBox} />
    </div>
  );
}
