import { useStore } from '../../store/useStore';

import type { SceneObject } from '../../store/types';

export function useMaterialChange(selectedObj: SceneObject) {
  const updateObject = useStore(s => s.updateObject);
  const handleMaterialChange = (prop: string, value: any) => {
    if (!selectedObj.material) return;
    updateObject(selectedObj.id, {
      material: { ...selectedObj.material, [prop]: value },
    });
  };

  return handleMaterialChange;
}
