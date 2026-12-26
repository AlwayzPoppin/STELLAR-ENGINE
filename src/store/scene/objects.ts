import { toast } from '../useToastStore';
import type { SceneObject, EngineState } from '../types';
import { syncSceneObjects } from './sync';
import { getWorldPositionOfObject } from './geometry';
import { updateActivePlayerOnHierarchyChange, preparePlayer } from '../gameplay/player';
import { INITIAL_SCENE_ID, getInitialObjects, initialScenes } from './initial';
import type { SliceContext } from '../context';

type ObjectsSlice = Pick<EngineState,
  | 'sceneId' | 'scenes' | 'activeSceneId' | 'sceneHistories'
  | 'objects' | 'updateObject' | 'updateObjects' | 'addObject'
  | 'addObjects' | 'deleteObject' | 'duplicateObject' | 'duplicateAndMirrorObject'
  | 'addPrimitive' | 'setParent'
>;

export function createObjectsSlice({ set, get }: SliceContext): ObjectsSlice {
  return {
    sceneId: 'default',
    // --- Multi-scene state ---
    scenes: initialScenes,
    activeSceneId: INITIAL_SCENE_ID,
    sceneHistories: {},
    // Flat objects kept in sync with scenes[activeSceneId].objects
    objects: getInitialObjects(),
    updateObject: (id, updates) =>
      set((state) => {
        let exists = state.objects.some((obj) => obj.id === id);
        let newObjects: SceneObject[];
        if (!exists && (id === 'sun-light' || id === 'moon-light')) {
          const defaultObj: SceneObject = {
            id,
            name: id === 'sun-light' ? 'Sun (Directional Light)' : 'Moon (Directional Light)',
            type: id === 'sun-light' ? 'SUN' : 'MOON',
            position: id === 'sun-light' ? [100, 100, 100] : [-100, -100, -100],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
            textureUrl: null,
            parentId: 'lighting',
            ...updates,
          };
          newObjects = [...state.objects, defaultObj];
        } else {
          newObjects = state.objects.map((obj) => (obj.id === id ? { ...obj, ...updates } : obj));
        }
        return syncSceneObjects(state, newObjects);
      }),
    updateObjects: (updatesMap) =>
      set((state) => {
        const newObjects = state.objects.map((obj) => {
          const updates = updatesMap[obj.id];
          return updates ? { ...obj, ...updates } : obj;
        });
        return syncSceneObjects(state, newObjects);
      }),
    addObject: (obj) =>
      set((state) => {
        const preparedObj = obj.parentId === 'starter_player' ? preparePlayer(obj) : obj;
        const newObjects = [...state.objects, preparedObj];
        const newActivePlayerId = updateActivePlayerOnHierarchyChange(newObjects, state.activePlayerId);
        return {
          ...syncSceneObjects(state, newObjects),
          activePlayerId: newActivePlayerId,
        };
      }),
    addObjects: (objs) =>
      set((state) => {
        const newObjects = [...state.objects, ...objs];
        const newActivePlayerId = updateActivePlayerOnHierarchyChange(newObjects, state.activePlayerId);
        return {
          ...syncSceneObjects(state, newObjects),
          activePlayerId: newActivePlayerId,
        };
      }),
    deleteObject: (id) =>
      set((state) => {
        if (id === 'asset_vault') return state;
        const idsToDelete = new Set<string>([id]);
        const findDescendantsToDelete = (parentId: string) => {
          state.objects.forEach((obj) => {
            if (obj.parentId === parentId && !idsToDelete.has(obj.id)) {
              idsToDelete.add(obj.id);
              findDescendantsToDelete(obj.id);
            }
          });
        };
        findDescendantsToDelete(id);

        const newObjects = state.objects.filter((obj) => !idsToDelete.has(obj.id));
        const newActivePlayerId = updateActivePlayerOnHierarchyChange(newObjects, state.activePlayerId);
        return {
          ...syncSceneObjects(state, newObjects),
          selectedIds: state.selectedIds.filter((selected) => !idsToDelete.has(selected)),
          activePlayerId: newActivePlayerId,
        };
      }),
    duplicateObject: (id) =>
      set((state) => {
        const objToCopy = state.objects.find((o) => o.id === id);
        if (!objToCopy) return state;

        const duplicatedObjects: SceneObject[] = [];
        const idMap = new Map<string, string>();

        const duplicateHierarchy = (nodeId: string, newParentId: string | null) => {
          const originalNode = state.objects.find((o) => o.id === nodeId);
          if (!originalNode) return;

          const newId = `obj_${crypto.randomUUID()}`;
          idMap.set(nodeId, newId);

          const duplicatedNode: SceneObject = {
            ...originalNode,
            id: newId,
            parentId: newParentId,
          };

          if (originalNode.position) duplicatedNode.position = [...originalNode.position];
          if (originalNode.rotation) duplicatedNode.rotation = [0, 0, 0];
          if (originalNode.scale) duplicatedNode.scale = [...originalNode.scale];
          if (originalNode.material) duplicatedNode.material = { ...originalNode.material };
          if (originalNode.lightProps) duplicatedNode.lightProps = { ...originalNode.lightProps };
          if (originalNode.celestialProps) duplicatedNode.celestialProps = { ...originalNode.celestialProps };
          if (originalNode.particleProps) duplicatedNode.particleProps = { ...originalNode.particleProps };
          if (originalNode.customRestPose) duplicatedNode.customRestPose = JSON.parse(JSON.stringify(originalNode.customRestPose));
          if (originalNode.vertexWeights) duplicatedNode.vertexWeights = JSON.parse(JSON.stringify(originalNode.vertexWeights));
          if (originalNode.combatStats) duplicatedNode.combatStats = { ...originalNode.combatStats };

          if (nodeId === id) {
            duplicatedNode.position = [originalNode.position[0] + 0.5, originalNode.position[1], originalNode.position[2] + 0.5];
            duplicatedNode.name = `${originalNode.name} (Copy)`;
          }

          duplicatedObjects.push(duplicatedNode);

          const children = state.objects.filter((o) => o.parentId === nodeId);
          children.forEach((child) => duplicateHierarchy(child.id, newId));
        };

        duplicateHierarchy(id, objToCopy.parentId);

        const newObjects = [...state.objects, ...duplicatedObjects];
        return { ...syncSceneObjects(state, newObjects), selectedIds: [idMap.get(id)!] };
      }),
    duplicateAndMirrorObject: (id, axis = 'x') =>
      set((state) => {
        const objToCopy = state.objects.find((o) => o.id === id);
        if (!objToCopy) return state;

        const duplicatedObjects: SceneObject[] = [];
        const idMap = new Map<string, string>();

        const duplicateHierarchy = (nodeId: string, newParentId: string | null) => {
          const originalNode = state.objects.find((o) => o.id === nodeId);
          if (!originalNode) return;

          const newId = `obj_${crypto.randomUUID()}`;
          idMap.set(nodeId, newId);

          const duplicatedNode: SceneObject = {
            ...originalNode,
            id: newId,
            parentId: newParentId,
          };

          if (originalNode.position) duplicatedNode.position = [...originalNode.position];
          if (originalNode.rotation) duplicatedNode.rotation = [...originalNode.rotation];
          if (originalNode.scale) duplicatedNode.scale = [...originalNode.scale];
          if (originalNode.material) duplicatedNode.material = { ...originalNode.material };
          if (originalNode.lightProps) duplicatedNode.lightProps = { ...originalNode.lightProps };
          if (originalNode.celestialProps) duplicatedNode.celestialProps = { ...originalNode.celestialProps };
          if (originalNode.particleProps) duplicatedNode.particleProps = { ...originalNode.particleProps };
          if (originalNode.customRestPose) duplicatedNode.customRestPose = JSON.parse(JSON.stringify(originalNode.customRestPose));
          if (originalNode.vertexWeights) duplicatedNode.vertexWeights = JSON.parse(JSON.stringify(originalNode.vertexWeights));
          if (originalNode.combatStats) duplicatedNode.combatStats = { ...originalNode.combatStats };

          if (nodeId === id) {
            const [px, py, pz] = originalNode.position;
            const [rx, ry, rz] = originalNode.rotation;
            const [sx, sy, sz] = originalNode.scale;

            if (axis === 'x') {
              const mirroredX = px !== 0 ? -px : -1.0;
              duplicatedNode.position = [mirroredX, py, pz];
              duplicatedNode.scale = [-sx, sy, sz];
              duplicatedNode.rotation = [rx, -ry, -rz];
            } else if (axis === 'y') {
              const mirroredY = py !== 0 ? -py : 1.0;
              duplicatedNode.position = [px, mirroredY, pz];
              duplicatedNode.scale = [sx, -sy, sz];
              duplicatedNode.rotation = [-rx, ry, -rz];
            } else {
              const mirroredZ = pz !== 0 ? -pz : -1.0;
              duplicatedNode.position = [px, py, mirroredZ];
              duplicatedNode.scale = [sx, sy, -sz];
              duplicatedNode.rotation = [-rx, -ry, rz];
            }

            duplicatedNode.name = `${originalNode.name} (Mirrored)`;
          }

          duplicatedObjects.push(duplicatedNode);

          const children = state.objects.filter((o) => o.parentId === nodeId);
          children.forEach((child) => duplicateHierarchy(child.id, newId));
        };

        duplicateHierarchy(id, objToCopy.parentId);

        const newObjects = [...state.objects, ...duplicatedObjects];
        toast.success(
          'Object Mirrored',
          `Duplicated & mirrored "${objToCopy.name}" along ${axis.toUpperCase()}-axis`
        );

        return { ...syncSceneObjects(state, newObjects), selectedIds: [idMap.get(id)!] };
      }),
    addPrimitive: (type) => {
      const state = get();
      if (type === 'motor6d') {
        const selected = state.selectedIds;
        const part0Id = selected[0] || undefined;
        const part1Id = selected[1] || undefined;
        const newJointId = `joint_${crypto.randomUUID().substring(0, 8)}`;
        state.addObject({
          id: newJointId,
          name: 'Motor6D Joint',
          type: 'motor6d',
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          parentId: part0Id || null,
          motor6dProps: {
            part0Id,
            part1Id,
            c0: [0, 0, 0, 0, 0, 0],
            c1: [0, 0, 0, 0, 0, 0],
            currentAngle: 0,
          },
        });
        toast.success('Motor6D Joint Created', part0Id && part1Id ? 'Connected selected parts!' : 'Created Motor6D joint node');
        return;
      }
      if (type === 'group') {
        state.addObject({
          id: `obj_${crypto.randomUUID()}`,
          name: 'Group',
          type: 'group',
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
        });
        return;
      }
      if (type === 'light') {
        state.addObject({
          id: `obj_${crypto.randomUUID()}`,
          name: `Point Light`,
          type: 'light',
          position: [0, 2, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          lightProps: { lightType: 'point', color: '#ffddaa', intensity: 3, distance: 10 },
        });
        return;
      }
      if (type === 'wall') {
        state.addObject({
          id: `obj_${crypto.randomUUID()}`,
          name: 'Wall',
          type: 'mesh',
          geometry: 'box',
          position: [0, 4, 0],
          rotation: [0, 0, 0],
          scale: [0.2, 8, 12],
          physics: 'fixed',
          material: { color: '#ffffff', roughness: 0.5, metalness: 0, envMapIntensity: 1 },
        });
        return;
      }
      if (type === 'floor') {
        state.addObject({
          id: `obj_${crypto.randomUUID()}`,
          name: 'Floor',
          type: 'mesh',
          geometry: 'box',
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          scale: [20, 0.2, 20],
          physics: 'fixed',
          material: { color: '#ffffff', roughness: 0.5, metalness: 0, envMapIntensity: 1 },
        });
        return;
      }
      if (type === 'ceiling') {
        state.addObject({
          id: `obj_${crypto.randomUUID()}`,
          name: 'Ceiling',
          type: 'mesh',
          geometry: 'box',
          position: [0, 10, 0],
          rotation: [0, 0, 0],
          scale: [20, 0.2, 20],
          physics: 'fixed',
          material: { color: '#ffffff', roughness: 0.5, metalness: 0, envMapIntensity: 1 },
        });
        return;
      }
      if (type === 'groundPlane') {
        state.addObject({
          id: `obj_${crypto.randomUUID()}`,
          name: 'Ground Plane',
          type: 'mesh',
          geometry: 'plane',
          position: [0, 0, 0],
          rotation: [-Math.PI / 2, 0, 0],
          scale: [100, 100, 1],
          physics: 'fixed',
          material: { color: '#3f3f46', roughness: 0.8, metalness: 0, envMapIntensity: 1 },
        });
        return;
      }
      if (type === 'horizontalFrame') {
        state.addObject({
          id: `obj_${crypto.randomUUID()}`,
          name: 'Horizontal Frame',
          type: 'mesh',
          geometry: 'frame',
          position: [0, 0.1, 0],
          rotation: [-Math.PI / 2, 0, 0],
          scale: [1, 1, 1],
          physics: 'fixed',
          material: { color: '#ffffff', roughness: 0.5, metalness: 0, envMapIntensity: 1 },
        });
        return;
      }
      if (['tornado', 'smoke', 'water', 'sparks', 'fire'].includes(type)) {
        let count = 1200;
        let size = 0.25;
        let opacity = 0.6;
        let color = '#ffffff';
        let speed = 1.5;
        let shape: 'circle' | 'spark' | 'square' | 'realistic' = 'circle';
        let lifetime = 4.0;

        let emitSparks = true;
        let sparksBlendMode: 'additive' | 'normal' = 'additive';
        let sparksEmissionRate = 200;
        let applyPhysics = true;

        if (type === 'fire') { color = '#f97316'; size = 0.38; opacity = 0.75; shape = 'realistic'; lifetime = 4.0; count = 2200; speed = 1.6; }
        else if (type === 'tornado') { color = '#a3a3a3'; size = 0.6; opacity = 0.7; shape = 'realistic'; lifetime = 4.0; count = 1600; speed = 1.8; }
        else if (type === 'smoke') { color = '#a3a3a3'; size = 0.6; opacity = 0.3; shape = 'circle'; lifetime = 4.5; count = 1400; speed = 1.4; }
        else if (type === 'water') { color = '#38bdf8'; size = 0.28; opacity = 0.65; shape = 'circle'; lifetime = 4.0; count = 1600; speed = 1.8; }
        else if (type === 'sparks') { color = '#eab308'; size = 0.16; opacity = 0.95; shape = 'spark'; lifetime = 3.5; count = 1200; speed = 2.0; }

        state.addObject({
          id: `obj_${crypto.randomUUID()}`,
          name: `New ${type.charAt(0).toUpperCase() + type.slice(1)}`,
          type: 'mesh',
          geometry: type,
          position: [0, 1, 0],
          rotation: [0, 0, 0],
          scale: [1, 1, 1],
          physics: 'fixed',
          physicsCollisions: false,
          isSolid: false,
          material: { color: '#ffffff', roughness: 0.5, metalness: 0, envMapIntensity: 1 },
          particleProps: {
            count, size, opacity, color, speed, shape, lifetime, spread: 1.0,
            emitSparks, sparksBlendMode, sparksEmissionRate, applyPhysics
          }
        });
        return;
      }
      state.addObject({
        id: `obj_${crypto.randomUUID()}`,
        name: `New ${type.charAt(0).toUpperCase() + type.slice(1)}`,
        type: 'mesh',
        geometry: type,
        position: [0, 1, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        physics: type === 'plane' ? 'fixed' : 'dynamic',
        material: { color: '#4f46e5', roughness: 0.3, metalness: 0.2, envMapIntensity: 1 },
      });
    },
    setParent: (childId, parentId) =>
      set((state) => {
        if (childId === parentId) return state;

        let currentParent = parentId;
        while (currentParent) {
          if (currentParent === childId) return state;
          const parentObj = state.objects.find((o) => o.id === currentParent);
          currentParent = parentObj?.parentId || null;
        }

        const childObj = state.objects.find((o) => o.id === childId);
        if (!childObj) return state;

        // Preserve world position during reparenting
        const childWorldPos = getWorldPositionOfObject(childObj, state.objects);
        let newParentWorldPos: [number, number, number] = [0, 0, 0];
        if (parentId) {
          const newParentObj = state.objects.find((o) => o.id === parentId);
          if (newParentObj) {
            newParentWorldPos = getWorldPositionOfObject(newParentObj, state.objects);
          }
        }
        const newLocalPos: [number, number, number] = [
          childWorldPos[0] - newParentWorldPos[0],
          childWorldPos[1] - newParentWorldPos[1],
          childWorldPos[2] - newParentWorldPos[2],
        ];

        const newObjects = state.objects.map((obj) => {
          if (obj.id === childId) {
            if (parentId === 'starter_player') {
              return preparePlayer({ ...obj, parentId, position: newLocalPos });
            } else if (obj.parentId === 'starter_player' && parentId !== 'starter_player') {
              return {
                ...obj,
                parentId,
                position: newLocalPos,
                physics: undefined,
                physicsMass: undefined,
                physicsCollisions: undefined,
                physicsColliderType: undefined,
                characterActions: undefined,
                walkSpeed: undefined,
                runSpeed: undefined,
                jumpHeight: undefined,
              };
            }
            return { ...obj, parentId, position: newLocalPos };
          }
          return obj;
        });
        const newActivePlayerId = updateActivePlayerOnHierarchyChange(newObjects, state.activePlayerId);
        return {
          ...syncSceneObjects(state, newObjects),
          activePlayerId: newActivePlayerId,
        };
      }),
  };
}
