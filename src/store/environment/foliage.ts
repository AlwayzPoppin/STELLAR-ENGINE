import type { EngineState } from '../types';
import type { SliceContext } from '../context';

type FoliageSlice = Pick<EngineState,
  | 'foliageBrushAssetId' | 'setFoliageBrushAssetId' | 'foliageInstances' | 'addFoliageInstance'
  | 'addFoliageInstances' | 'clearFoliage' | 'eraseFoliageInRadius' | 'foliageBrushRadius'
  | 'setFoliageBrushRadius' | 'foliageBrushDensity' | 'setFoliageBrushDensity'
>;

export function createFoliageSlice({ set }: SliceContext): FoliageSlice {
  return {
    foliageBrushAssetId: null,
    setFoliageBrushAssetId: (id) => set({ foliageBrushAssetId: id }),
    foliageInstances: [],
    addFoliageInstance: (instance) => set((state) => ({ foliageInstances: [...state.foliageInstances, instance] })),
    addFoliageInstances: (instances) => set((state) => ({ foliageInstances: [...state.foliageInstances, ...instances] })),
    clearFoliage: (assetUrl) => set((state) => ({
      foliageInstances: assetUrl ? state.foliageInstances.filter(i => i.assetUrl !== assetUrl) : []
    })),
    eraseFoliageInRadius: (point, radius, assetUrl) => set((state) => ({
      foliageInstances: state.foliageInstances.filter((inst) => {
        if (assetUrl && inst.assetUrl !== assetUrl) return true;
        const dx = inst.position[0] - point[0];
        const dy = inst.position[1] - point[1];
        const dz = inst.position[2] - point[2];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        return dist > radius;
      })
    })),
    foliageBrushRadius: 2.0,
    setFoliageBrushRadius: (r) => set({ foliageBrushRadius: r }),
    foliageBrushDensity: 10,
    setFoliageBrushDensity: (d) => set({ foliageBrushDensity: d }),
  };
}
