import type { EngineState } from '../types';
import type { SliceContext } from '../context';

type ToolsSlice = Pick<EngineState,
  | 'activeTool' | 'setActiveTool' | 'brushSettings' | 'setBrushSettings'
  | 'transformMode' | 'setTransformMode' | 'pivotMode' | 'setPivotMode'
  | 'activeFaceTab' | 'setActiveFaceTab' | 'gizmoFocused' | 'setGizmoFocused'
  | 'snapGrid' | 'toggleSnapGrid' | 'snapValue' | 'setSnapValue'
  | 'rotationSnapAngle' | 'setRotationSnapAngle' | 'showGrid' | 'toggleGrid'
  | 'showOverlays' | 'toggleOverlays' | 'showPhysicsDebug' | 'togglePhysicsDebug'
  | 'spatialPartitioningEnabled' | 'toggleSpatialPartitioning' | 'spatialStructureType' | 'setSpatialStructureType'
  | 'frustumCullingEnabled' | 'toggleFrustumCulling' | 'showSpatialDebug' | 'toggleSpatialDebug'
  | 'spatialStats' | 'setSpatialStats' | 'showEmitters' | 'toggleEmitters'
  | 'wireframeMode' | 'toggleWireframeMode'
>;

export function createToolsSlice({ set }: SliceContext): ToolsSlice {
  return {
    activeTool: 'select' as const,
    setActiveTool: (tool: 'select' | 'foliage' | 'TerrainBrush' | 'weightPaint') =>
      set((state) => {
        const updates: any = { activeTool: tool };
        if (tool !== 'select' && state.transformMode !== 'select') {
          updates.transformMode = 'select';
        }
        return updates;
      }),
    brushSettings: {
      size: 15,
      strength: 2.0,
      mode: 'raise' as const,
      textureTiling: 1.0,
      textureOffsetX: 0.0,
      textureOffsetY: 0.0,
    },
    setBrushSettings: (settings) =>
      set((state) => ({
        brushSettings: { ...state.brushSettings, ...settings },
      })),
    transformMode: 'translate',
    setTransformMode: (mode) =>
      set((state) => {
        const updates: any = { transformMode: mode };
        if (state.activeTool !== 'select') {
          updates.activeTool = 'select';
        }
        return updates;
      }),
    pivotMode: 'center',
    setPivotMode: (mode) => set({ pivotMode: mode }),
    activeFaceTab: 'all',
    setActiveFaceTab: (tab) => set({ activeFaceTab: tab }),
    gizmoFocused: false,
    setGizmoFocused: (focused) => set({ gizmoFocused: focused }),
    snapGrid: false,
    toggleSnapGrid: () => set((state) => ({ snapGrid: !state.snapGrid })),
    snapValue: 1.0,
    setSnapValue: (val) => set({ snapValue: val }),
    rotationSnapAngle: 15,
    setRotationSnapAngle: (val) => set({ rotationSnapAngle: val }),
    showGrid: true,
    toggleGrid: () => set((state) => ({ showGrid: !state.showGrid })),
    showOverlays: true,
    toggleOverlays: () => set((state) => ({ showOverlays: !state.showOverlays })),
    showPhysicsDebug: false,
    togglePhysicsDebug: () => set((state) => ({ showPhysicsDebug: !state.showPhysicsDebug })),
    spatialPartitioningEnabled: true,
    toggleSpatialPartitioning: () => set((state) => ({ spatialPartitioningEnabled: !state.spatialPartitioningEnabled })),
    spatialStructureType: 'octree',
    setSpatialStructureType: (type: 'octree' | 'bvh') => set({ spatialStructureType: type }),
    frustumCullingEnabled: true,
    toggleFrustumCulling: () => set((state) => ({ frustumCullingEnabled: !state.frustumCullingEnabled })),
    showSpatialDebug: false,
    toggleSpatialDebug: () => set((state) => ({ showSpatialDebug: !state.showSpatialDebug })),
    spatialStats: { total: 0, visible: 0, culled: 0, queryTimeMs: 0 },
    setSpatialStats: (stats) => set({ spatialStats: stats }),
    showEmitters: true,
    toggleEmitters: () => set((state) => ({ showEmitters: !state.showEmitters })),
    wireframeMode: false,
    toggleWireframeMode: () => set((state) => ({ wireframeMode: !state.wireframeMode })),
  };
}
