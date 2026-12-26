import { useRef, useState, useMemo, useEffect, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useStore } from '../../store/useStore';
import * as THREE from 'three';
import { applyVertexWeightBrush } from '../../utils/weightPainting';

function matchesTargetHierarchy(obj3D: THREE.Object3D, targetId: string | null): boolean {
  if (!targetId) return true;
  let curr: THREE.Object3D | null = obj3D;
  while (curr) {
    if (curr.userData?.id === targetId || curr.name === targetId) return true;
    curr = curr.parent;
  }
  return false;
}

export function VertexWeightPainterController({
  setOrbitEnabled,
}: {
  setOrbitEnabled: (enabled: boolean) => void;
}) {
  const { camera, scene, gl } = useThree();
  const activeTool = useStore((s) => s.activeTool);
  const weightBrushRadius = useStore((s) => s.weightBrushRadius);
  const weightBrushStrength = useStore((s) => s.weightBrushStrength);
  const weightBrushValue = useStore((s) => s.weightBrushValue);
  const activeWeightChannel = useStore((s) => s.activeWeightChannel);
  const animationTargetId = useStore((s) => s.animationTargetId);
  const objects = useStore((s) => s.objects);
  const updateObject = useStore((s) => s.updateObject);

  const [isPainting, setIsPainting] = useState(false);
  const mouse = useRef(new THREE.Vector2(0, 0));
  const cursorRef = useRef<THREE.Mesh>(null);
  // Dedicated raycaster so R3F's internal event system cannot overwrite the ray
  const paintRaycaster = useRef(new THREE.Raycaster());

  const targetObjId = animationTargetId;
  const targetObj = useMemo(() => objects.find((o) => o.id === targetObjId), [objects, targetObjId]);

  // Enable vertexColors on target materials and attach color attribute
  useEffect(() => {
    if (activeTool !== 'weightPaint') return;

    const exportScene = scene.getObjectByName('export_scene') || scene;
    if (!exportScene) return;

    exportScene.traverse((child: any) => {
      if (child.isMesh && child.geometry) {
        const isTargetMesh = matchesTargetHierarchy(child, targetObjId);
        if (isTargetMesh) {
          const geom = child.geometry as THREE.BufferGeometry;
          const count = geom.attributes.position?.count || 0;
          if (count > 0 && !geom.attributes.color) {
            const colors = new Float32Array(count * 4);
            const key = child.name || 'default';
            const storedWeights =
              targetObj?.vertexWeights?.[key] ||
              targetObj?.vertexWeights?.['default'] ||
              targetObj?.vertexWeights?.[child.uuid] ||
              (targetObj?.vertexWeights ? Object.values(targetObj.vertexWeights)[0] : null);
            if (storedWeights && storedWeights.length === count * 4) {
              colors.set(storedWeights);
            } else {
              colors.fill(0);
            }
            geom.setAttribute('color', new THREE.BufferAttribute(colors, 4));
          }

          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material.forEach((mat: any) => {
                if (mat) {
                  mat.vertexColors = true;
                  mat.needsUpdate = true;
                }
              });
            } else {
              child.material.vertexColors = true;
              child.material.needsUpdate = true;
            }
          }
        }
      }
    });

    const handleReset = () => {
      exportScene.traverse((child: any) => {
        if (child.isMesh && child.geometry && child.geometry.attributes.color) {
          const colorAttr = child.geometry.attributes.color as THREE.BufferAttribute;
          (colorAttr.array as Float32Array).fill(0);
          colorAttr.needsUpdate = true;
        }
      });
    };

    window.addEventListener('weight_paint_reset', handleReset);
    return () => {
      window.removeEventListener('weight_paint_reset', handleReset);
    };
  }, [activeTool, targetObjId, scene, targetObj?.vertexWeights]);

  // Collect all meshes from the export scene for raycasting
  const collectRaycastTargets = useCallback(() => {
    const exportScene = scene.getObjectByName('export_scene') || scene;
    if (!exportScene) return [];
    const meshes: THREE.Object3D[] = [];
    exportScene.traverse((child: any) => {
      if (child.isMesh && child !== cursorRef.current) meshes.push(child);
    });
    return meshes;
  }, [scene]);

  const paint = useCallback(() => {
    if (activeTool !== 'weightPaint') return;
    const targets = collectRaycastTargets();
    if (targets.length === 0) return;

    paintRaycaster.current.setFromCamera(mouse.current, camera);
    const intersects = paintRaycaster.current.intersectObjects(targets, false);

    if (intersects.length === 0) return;

    const hit =
      intersects.find((i) => {
        const isTargetMesh = matchesTargetHierarchy(i.object, targetObjId);
        return isTargetMesh && (i.object as any).isMesh && (i.object as any).geometry;
      }) || ((intersects[0].object as any).isMesh ? intersects[0] : null);

    if (!hit) return;

    const mesh = hit.object as THREE.Mesh;
    const geom = mesh.geometry as THREE.BufferGeometry;
    if (!geom || !geom.attributes.position) return;

    applyVertexWeightBrush({
      mesh,
      geometry: geom,
      hitPoint: hit.point,
      radius: weightBrushRadius,
      strength: weightBrushStrength,
      targetValue: weightBrushValue,
      channel: activeWeightChannel,
    });
  }, [
    activeTool,
    targetObjId,
    activeWeightChannel,
    weightBrushRadius,
    weightBrushStrength,
    weightBrushValue,
    camera,
    collectRaycastTargets,
  ]);

  useFrame(() => {
    if (activeTool !== 'weightPaint') return;

    const targets = collectRaycastTargets();
    if (targets.length === 0) return;

    paintRaycaster.current.setFromCamera(mouse.current, camera);
    const intersects = paintRaycaster.current.intersectObjects(targets, false);

    if (intersects.length > 0 && cursorRef.current) {
      const hit = intersects[0];
      const normal = hit.face?.normal
        ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld)
        : new THREE.Vector3(0, 1, 0);
      cursorRef.current.position.copy(hit.point).addScaledVector(normal, 0.005);
      const lookTarget = cursorRef.current.position.clone().add(normal);
      cursorRef.current.lookAt(lookTarget);
      cursorRef.current.visible = true;
    } else if (cursorRef.current) {
      cursorRef.current.visible = false;
    }

    if (isPainting) {
      paint();
    }
  });

  useEffect(() => {
    if (activeTool !== 'weightPaint') {
      setIsPainting(false);
      return;
    }

    const domElement = gl.domElement;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button === 0) {
        setIsPainting(true);
        setOrbitEnabled(false);
        const rect = domElement.getBoundingClientRect();
        mouse.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = domElement.getBoundingClientRect();
      mouse.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.button === 0) {
        setIsPainting(false);
        setOrbitEnabled(true);

        if (targetObjId) {
          const weightsMap: Record<string, number[]> = {};
          const exportScene = scene.getObjectByName('export_scene') || scene;
          if (exportScene) {
            exportScene.traverse((child: any) => {
              if (
                child.isMesh &&
                child.geometry?.attributes?.color &&
                matchesTargetHierarchy(child, targetObjId)
              ) {
                const key = child.name || 'default';
                weightsMap[key] = Array.from(child.geometry.attributes.color.array);
              }
            });
            updateObject(targetObjId, { vertexWeights: weightsMap });
          }
        }
      }
    };

    domElement.addEventListener('pointerdown', handlePointerDown);
    domElement.addEventListener('pointermove', handlePointerMove);
    domElement.addEventListener('pointerup', handlePointerUp);

    return () => {
      domElement.removeEventListener('pointerdown', handlePointerDown);
      domElement.removeEventListener('pointermove', handlePointerMove);
      domElement.removeEventListener('pointerup', handlePointerUp);
    };
  }, [activeTool, gl.domElement, setOrbitEnabled, targetObjId, scene, updateObject]);

  if (activeTool !== 'weightPaint') return null;

  const channelColor =
    activeWeightChannel === 'r'
      ? '#ef4444'
      : activeWeightChannel === 'g'
      ? '#10b981'
      : activeWeightChannel === 'b'
      ? '#3b82f6'
      : '#d946ef';

  return (
    <mesh ref={cursorRef} visible={false} renderOrder={9999}>
      <ringGeometry args={[Math.max(0.01, weightBrushRadius - 0.04), weightBrushRadius, 64]} />
      <meshBasicMaterial
        color={weightBrushValue === 0 ? '#fbbf24' : channelColor}
        transparent
        opacity={0.85}
        depthTest={false}
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
