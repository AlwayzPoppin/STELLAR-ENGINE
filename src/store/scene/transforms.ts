import type { SceneObject, EngineState } from '../types';
import { syncSceneObjects } from './sync';
import { computeObjectBounds, isDescendantOf, getWorldPositionOfObject, getTerrainWorldHeightAt } from './geometry';
import { updateActivePlayerOnHierarchyChange } from '../gameplay/player';
import type { SliceContext } from '../context';

type TransformsSlice = Pick<EngineState,
  | 'groupSelected' | 'ungroupSelected' | 'csgOperation' | 'snapSelectedToGround'
>;

export function createTransformsSlice({ set }: SliceContext): TransformsSlice {
  return {
    groupSelected: () =>
      set((state) => {
        if (state.selectedIds.length <= 1) return state;

        // Create new group
        const groupId = `obj_${Math.random().toString(36).substr(2, 9)}`;
        // Calculate bounding box or simple center
        let cx = 0,
          cy = 0,
          cz = 0;
        const selectedObjects = state.objects.filter((o) => state.selectedIds.includes(o.id));
        selectedObjects.forEach((o) => {
          cx += o.position[0];
          cy += o.position[1];
          cz += o.position[2];
        });
        const len = selectedObjects.length || 1;
        cx /= len;
        cy /= len;
        cz /= len;

        const newGroup: SceneObject = {
          id: groupId,
          name: 'Group ' + groupId.substring(4, 8),
          type: 'group',
          position: [cx, cy, cz],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          parentId: selectedObjects[0]?.parentId || null, // Assign to first selected object's parent
        };

        const mappedObjects = state.objects.map((obj) => {
          if (state.selectedIds.includes(obj.id)) {
            // Adjust child local position relative to group center
            // (Simplification: ignoring complex nested rotations for now)
            return {
              ...obj,
              parentId: groupId,
              position: [obj.position[0] - cx, obj.position[1] - cy, obj.position[2] - cz] as [
                number,
                number,
                number,
              ],
            };
          }
          return obj;
        });

        const newObjects = [...mappedObjects, newGroup];
        const newActivePlayerId = updateActivePlayerOnHierarchyChange(newObjects, state.activePlayerId);
        return {
          ...syncSceneObjects(state, newObjects),
          selectedIds: [groupId],
          activePlayerId: newActivePlayerId,
        };
      }),
    ungroupSelected: () =>
      set((state) => {
        const groupIds = state.selectedIds.filter((id) => {
          const obj = state.objects.find((o) => o.id === id);
          return obj && (obj.type === 'group' || obj.type === 'csg');
        });
        if (groupIds.length === 0) return state;

        let newObjects = [...state.objects];
        let newSelectedIds = state.selectedIds.filter((id) => !groupIds.includes(id));
        const extractedChildrenIds: string[] = [];

        groupIds.forEach((gid) => {
          const gObj = state.objects.find((o) => o.id === gid);
          if (!gObj) return;
          // Get children
          newObjects = newObjects
            .map((obj) => {
              if (obj.parentId === gid) {
                extractedChildrenIds.push(obj.id);
                // Convert back to world pos approx
                return {
                  ...obj,
                  parentId: gObj.parentId,
                  csgMode: undefined,
                  position: [
                    obj.position[0] + gObj.position[0],
                    obj.position[1] + gObj.position[1],
                    obj.position[2] + gObj.position[2],
                  ] as [number, number, number],
                };
              }
              return obj;
            })
            .filter((o) => o.id !== gid); // Remove the group
        });

        const newActivePlayerId = updateActivePlayerOnHierarchyChange(newObjects, state.activePlayerId);
        return {
          ...syncSceneObjects(state, newObjects),
          selectedIds: [...newSelectedIds, ...extractedChildrenIds],
          activePlayerId: newActivePlayerId,
        };
      }),
    csgOperation: (op) =>
      set((state) => {
        if (state.selectedIds.length <= 1) return state;

        // Create new CSG group
        const csgId = `csg_${Math.random().toString(36).substr(2, 9)}`;
        const selectedObjects = state.selectedIds
          .map((id) => state.objects.find((o) => o.id === id))
          .filter(Boolean) as SceneObject[];

        // Compute average center position (centroid) of all selected objects for CSG group pivot
        const count = selectedObjects.length;
        let sumX = 0, sumY = 0, sumZ = 0;
        selectedObjects.forEach((o) => {
          sumX += o.position[0];
          sumY += o.position[1];
          sumZ += o.position[2];
        });
        const cx = sumX / count;
        const cy = sumY / count;
        const cz = sumZ / count;

        const baseObj = selectedObjects[0];
        const newCsgGroup: SceneObject = {
          id: csgId,
          name: `CSG ${op.charAt(0).toUpperCase() + op.slice(1)}`,
          type: 'csg',
          position: [cx, cy, cz],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          parentId: baseObj.parentId || null,
          material: { ...baseObj.material } as any, // Inherit base material
        };

        const mappedObjects = state.objects.map((obj) => {
          if (state.selectedIds.includes(obj.id)) {
            return {
              ...obj,
              parentId: csgId,
              csgMode: (obj.id === baseObj.id ? 'base' : op) as 'base' | 'addition' | 'subtraction' | 'intersection',
              position: [obj.position[0] - cx, obj.position[1] - cy, obj.position[2] - cz] as [
                number,
                number,
                number,
              ],
            };
          }
          return obj;
        });

        const newObjects = [...mappedObjects, newCsgGroup];
        return {
          ...syncSceneObjects(state, newObjects),
          selectedIds: [csgId],
        };
      }),
    snapSelectedToGround: () => {
      set((state) => {
        if (state.selectedIds.length === 0) return {};

        // Gather all ground/terrain planes in the active scene (excluding Asset Vault templates)
        const terrainObjects = state.objects.filter(
          (o) =>
            o.geometry === 'plane' &&
            (o.id === 'obj_3' || o.name === 'Ground Plane' || o.heightData) &&
            !isDescendantOf(o.id, 'asset_vault', state.objects)
        );

        const newObjects = state.objects.map((obj) => {
          if (!state.selectedIds.includes(obj.id)) return obj;
          // Skip ground planes / terrain objects themselves from snapping
          if (obj.geometry === 'plane') return obj;

          // Get absolute world position of the object
          const [worldX, worldY, worldZ] = getWorldPositionOfObject(obj, state.objects);

          // Calculate bounds relative to position (distance from Y position to bottom bound)
          const bounds = computeObjectBounds(obj);
          const worldBottomY = worldY - bounds.minY;

          let terrainHeight: number | null = null;
          for (const terrain of terrainObjects) {
            const height = getTerrainWorldHeightAt(worldX, worldZ, terrain);
            if (height !== null) {
              if (terrainHeight === null || height > terrainHeight) {
                terrainHeight = height;
              }
            }
          }

          // Fallback to Y=0 if no terrain covers this coordinate
          const finalTerrainHeight = terrainHeight !== null ? terrainHeight : 0;
          const deltaY = finalTerrainHeight - worldBottomY;

          return {
            ...obj,
            position: [obj.position[0], obj.position[1] + deltaY, obj.position[2]] as [number, number, number],
          };
        });

        return {
          ...syncSceneObjects(state, newObjects),
          sceneVersion: state.sceneVersion + 1,
        };
      });
    },
  };
}
