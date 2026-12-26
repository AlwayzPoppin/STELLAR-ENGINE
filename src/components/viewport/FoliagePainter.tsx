import { useRef, useState, useEffect, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useStore, FoliageInstanceData } from '../../store/useStore';
import { editorKeys } from '../../hooks/useEditorKeyboard';
import * as THREE from 'three';

export function FoliagePainterController() {
  const { camera, raycaster, scene, gl } = useThree();
  const activeTool = useStore((s) => s.activeTool);
  const brushAssetUrl = useStore((s) => s.foliageBrushAssetId);
  const brushRadius = useStore((s) => s.foliageBrushRadius);
  const brushDensity = useStore((s) => s.foliageBrushDensity);
  const addFoliageInstances = useStore((s) => s.addFoliageInstances);
  const eraseFoliageInRadius = useStore((s) => s.eraseFoliageInRadius);

  const [isPainting, setIsPainting] = useState(false);
  const mouse = useRef(new THREE.Vector2(0, 0));
  const cursorRef = useRef<THREE.Mesh>(null);

  const paint = useCallback(() => {
    const targetAssetUrl = brushAssetUrl || 'procedural:grass';

    const exportScene = scene.getObjectByName('export_scene');
    if (!exportScene) return;

    raycaster.setFromCamera(mouse.current, camera);
    const intersects = raycaster.intersectObjects(exportScene.children, true);

    if (intersects.length > 0) {
      const hit = intersects[0];
      const point = hit.point;

      if (editorKeys.shift) {
        eraseFoliageInRadius([point.x, point.y, point.z], brushRadius, brushAssetUrl);
      } else {
        const countToSpawn = Math.max(1, Math.floor(brushDensity / 3));
        const newInstances: FoliageInstanceData[] = [];

        for (let i = 0; i < countToSpawn; i++) {
          const angle = Math.random() * Math.PI * 2;
          const dist = Math.sqrt(Math.random()) * brushRadius;
          const offset = new THREE.Vector3(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);

          const rayStart = point.clone().add(offset).add(new THREE.Vector3(0, 10, 0));
          const snapRay = new THREE.Raycaster(rayStart, new THREE.Vector3(0, -1, 0));
          const snapIntersects = snapRay.intersectObjects(exportScene.children, true);

          if (snapIntersects.length > 0) {
            const snapHit = snapIntersects[0];
            const rotY = Math.random() * Math.PI * 2;
            const rotX = (Math.random() - 0.5) * 0.1;
            const rotZ = (Math.random() - 0.5) * 0.1;
            const baseScale = 0.7 + Math.random() * 0.5;

            newInstances.push({
              id: `fol_${crypto.randomUUID()}`,
              assetUrl: targetAssetUrl,
              position: [snapHit.point.x, snapHit.point.y, snapHit.point.z],
              rotation: [rotX, rotY, rotZ],
              scale: [baseScale, baseScale, baseScale],
            });
          }
        }

        if (newInstances.length > 0) {
          addFoliageInstances(newInstances);
        }
      }
    }
  }, [brushAssetUrl, brushRadius, brushDensity, camera, raycaster, scene, addFoliageInstances, eraseFoliageInRadius]);

  useFrame(() => {
    if (activeTool !== 'foliage') return;

    const exportScene = scene.getObjectByName('export_scene');
    if (!exportScene) return;

    raycaster.setFromCamera(mouse.current, camera);
    const intersects = raycaster.intersectObjects(exportScene.children, true);

    if (intersects.length > 0) {
      const hit = intersects[0];
      if (cursorRef.current) {
        cursorRef.current.position.copy(hit.point);
        const lookTarget = hit.point.clone().add(hit.face?.normal || new THREE.Vector3(0, 1, 0));
        cursorRef.current.lookAt(lookTarget);
        cursorRef.current.rotateX(Math.PI / 2);
        cursorRef.current.visible = true;
      }
    } else {
      if (cursorRef.current) cursorRef.current.visible = false;
    }

    if (isPainting) {
      paint();
    }
  });

  useEffect(() => {
    if (activeTool !== 'foliage') {
      setIsPainting(false);
      return;
    }

    const domElement = gl.domElement;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button === 0) {
        setIsPainting(true);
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
  }, [activeTool, gl.domElement]);

  if (activeTool !== 'foliage') return null;

  return (
    <mesh ref={cursorRef} visible={false}>
      <ringGeometry args={[brushRadius - 0.05, brushRadius, 64]} />
      <meshBasicMaterial
        color={editorKeys.shift ? '#ef4444' : '#10b981'}
        transparent
        opacity={0.8}
        depthWrite={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}
