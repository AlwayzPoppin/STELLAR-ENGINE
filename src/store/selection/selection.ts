import { toast } from '../useToastStore';
import type { SceneObject, EngineState } from '../types';
import { syncSceneObjects } from '../scene/sync';
import { targetChange } from '../animation/targets';
import type { SliceContext } from '../context';

type SelectionSlice = Pick<EngineState,
  | 'selectedIds' | 'setSelectedIds' | 'marqueeSelectedIds' | 'setMarqueeSelectedIds'
  | 'selectObject' | 'copiedProperties' | 'copyProperties' | 'pasteProperties'
  | 'copiedObject' | 'copyObject' | 'pasteObject' | 'copiedFaceTexture'
  | 'copyFaceTexture' | 'pasteFaceTexture'
>;

export function createSelectionSlice({ set, get }: SliceContext): SelectionSlice {
  return {
    selectedIds: [],
    setSelectedIds: (ids) => set(state => ({
      selectedIds: ids,
      ...(state.workspaceMode === 'animation' ? targetChange(state, ids.length === 1 ? ids[0] : null) : {}),
    })),
    marqueeSelectedIds: [],
    setMarqueeSelectedIds: (ids) => set({ marqueeSelectedIds: ids }),
    selectObject: (id, multi) =>
      set((state) => {
        let selectedIds = [];
        if (multi && id) {
          if (state.selectedIds.includes(id)) {
            selectedIds = state.selectedIds.filter((v) => v !== id);
          } else {
            selectedIds = [...state.selectedIds, id];
          }
        } else {
          selectedIds = id ? [id] : [];
        }

        const updates: any = { selectedIds, activeFaceTab: 'all' };

        if (state.workspaceMode === 'animation') {
          Object.assign(updates, targetChange(state, selectedIds.length === 1 ? selectedIds[0] : null));
        }
        return updates;
      }),
    copiedProperties: null,
    copyProperties: (obj) => {
      const { position, rotation, scale, material } = obj;
      set({ copiedProperties: { position, rotation, scale, material } });
    },
    pasteProperties: (targetId) =>
      set((state) => {
        if (!state.copiedProperties) return state;
        const newObjects = state.objects.map((obj) =>
          obj.id === targetId ? { ...obj, ...state.copiedProperties } : obj
        );
        return syncSceneObjects(state, newObjects);
      }),
    copiedObject: null,
    copyObject: (obj) => {
      const family: SceneObject[] = [];
      const gatherChildren = (nodeId: string) => {
        const node = get().objects.find((o) => o.id === nodeId);
        if (node) {
          family.push(node);
          const children = get().objects.filter((o) => o.parentId === nodeId);
          children.forEach((c) => gatherChildren(c.id));
        }
      };
      gatherChildren(obj.id);
      set({ copiedObject: JSON.parse(JSON.stringify(family)) });
      toast.success('Copied Object', `"${obj.name}" copied to clipboard.`);
    },
    pasteObject: (targetParentId) =>
      set((state) => {
        if (!state.copiedObject) {
          toast.error('Paste Failed', 'Clipboard is empty.');
          return state;
        }

        const family = Array.isArray(state.copiedObject) ? state.copiedObject : [state.copiedObject];
        const rootCopied = family[0];
        if (!rootCopied) return state;

        const isTexture = rootCopied.type === 'texture' || rootCopied.type === 'decal';

        if (isTexture) {
          const targetParent = state.objects.find((o) => o.id === targetParentId);
          if (!targetParent || (targetParent.type !== 'mesh' && targetParent.type !== 'csg')) {
            toast.error('Paste Failed', 'Textures can only be pasted onto Mesh or CSG objects.');
            return state;
          }

          const newId = `obj_${crypto.randomUUID()}`;
          const newObjects = state.objects
            .filter((o) => !(o.parentId === targetParentId && (o.type === 'texture' || o.type === 'decal') && o.targetFace === rootCopied.targetFace))
            .concat({
              ...rootCopied,
              id: newId,
              name: rootCopied.name,
              parentId: targetParentId,
              position: [0, 0, 0],
              rotation: [0, 0, 0],
              scale: [1, 1, 1],
            });

          toast.success('Texture Applied', `Pasted texture onto "${targetParent.name}".`);
          return {
            ...syncSceneObjects(state, newObjects),
            selectedIds: [newId],
          };
        } else {
          const idMap = new Map<string, string>();
          const newIdList: string[] = [];
          const pastedObjects: SceneObject[] = [];

          family.forEach((originalNode, index) => {
            const newId = `obj_${crypto.randomUUID()}`;
            idMap.set(originalNode.id, newId);

            let newParentId: string | null = null;
            if (index === 0) {
              newParentId = targetParentId === 'workspace' ? null : targetParentId;
            } else {
              newParentId = idMap.get(originalNode.parentId!) || null;
            }

            const pastedNode: SceneObject = {
              ...originalNode,
              id: newId,
              parentId: newParentId,
            };

            if (index === 0) {
              pastedNode.name = originalNode.name.endsWith(' (Copy)') ? originalNode.name : `${originalNode.name} (Copy)`;
              pastedNode.position = [originalNode.position[0] + 0.5, originalNode.position[1], originalNode.position[2] + 0.5];
            }

            pastedObjects.push(pastedNode);
            newIdList.push(newId);
          });

          const newObjects = [...state.objects, ...pastedObjects];
          toast.success('Object Pasted', `"${pastedObjects[0].name}" pasted successfully.`);
          return {
            ...syncSceneObjects(state, newObjects),
            selectedIds: [newIdList[0]],
          };
        }
      }),
    copiedFaceTexture: null,
    copyFaceTexture: (textureNode) => {
      const { sourceId, repeatX, repeatY, offsetX, offsetY, textureRotation } = textureNode;
      set({ copiedFaceTexture: { sourceId, repeatX, repeatY, offsetX, offsetY, textureRotation } });
      toast.success('Face texture copied', 'Texture mapping properties copied to clipboard.');
    },
    pasteFaceTexture: (targetParentId, targetFace) =>
      set((state) => {
        if (!state.copiedFaceTexture) {
          toast.error('Paste Failed', 'Clipboard is empty.');
          return state;
        }

        const existingTexture = state.objects.find(
          (o) => o.parentId === targetParentId && (o.type === 'texture' || o.type === 'decal') && o.targetFace === targetFace
        );

        let newObjects = [...state.objects];

        if (existingTexture) {
          newObjects = newObjects.map((obj) =>
            obj.id === existingTexture.id
              ? {
                  ...obj,
                  sourceId: state.copiedFaceTexture!.sourceId,
                  repeatX: state.copiedFaceTexture!.repeatX,
                  repeatY: state.copiedFaceTexture!.repeatY,
                  offsetX: state.copiedFaceTexture!.offsetX,
                  offsetY: state.copiedFaceTexture!.offsetY,
                  textureRotation: state.copiedFaceTexture!.textureRotation,
                }
              : obj
          );
        } else {
          const newId = `obj_${crypto.randomUUID()}`;
          const faceFormatted = targetFace.charAt(0).toUpperCase() + targetFace.slice(1);
          const newTextureObj: SceneObject = {
            id: newId,
            name: `Texture - ${faceFormatted}`,
            type: 'texture',
            parentId: targetParentId,
            targetFace: targetFace as any,
            sourceId: state.copiedFaceTexture.sourceId,
            repeatX: state.copiedFaceTexture.repeatX,
            repeatY: state.copiedFaceTexture.repeatY,
            offsetX: state.copiedFaceTexture.offsetX,
            offsetY: state.copiedFaceTexture.offsetY,
            textureRotation: state.copiedFaceTexture.textureRotation,
            position: [0, 0, 0],
            rotation: [0, 0, 0],
            scale: [1, 1, 1],
          };
          newObjects.push(newTextureObj);
        }

        // Keep parent's faceMaterials in sync for compatibility
        const parentObj = newObjects.find((o) => o.id === targetParentId);
        if (parentObj) {
          const updatedFaceMaterials = {
            ...parentObj.faceMaterials,
            [targetFace]: {
              ...parentObj.faceMaterials?.[targetFace as any],
              map: state.copiedFaceTexture.sourceId,
              repeatX: state.copiedFaceTexture.repeatX,
              repeatY: state.copiedFaceTexture.repeatY,
              offsetX: state.copiedFaceTexture.offsetX,
              offsetY: state.copiedFaceTexture.offsetY,
              textureRotation: state.copiedFaceTexture.textureRotation,
            },
          };
          newObjects = newObjects.map((obj) =>
            obj.id === targetParentId ? { ...obj, faceMaterials: updatedFaceMaterials } : obj
          );
        }

        toast.success('Face texture pasted', `Applied texture mapping properties to ${targetFace}.`);
        return syncSceneObjects(state, newObjects);
      }),
  };
}
