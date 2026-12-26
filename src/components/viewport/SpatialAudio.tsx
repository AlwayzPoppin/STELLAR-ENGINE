import { useMemo, useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { useStore, isDescendantOf } from '../../store/useStore';
import * as THREE from 'three';
import { SpatialAudioManager } from '../../utils/SpatialAudioManager';

/**
 * SpatialAudioSceneController — mounts AudioListener to camera,
 * manages 3D PositionalAudio nodes for objects with audioProps,
 * and renders falloff debug spheres for selected audio objects in editor mode.
 */
export function SpatialAudioSceneController() {
  const { camera, scene } = useThree();
  const objects = useStore((s) => s.objects);
  const selectedIds = useStore((s) => s.selectedIds);
  const isPlaying = useStore((s) => s.isPlaying);

  // Attach listener to camera once
  useEffect(() => {
    const listener = SpatialAudioManager.getListener();
    if (camera && !camera.children.includes(listener)) {
      camera.add(listener);
    }
    return () => {
      if (camera && camera.children.includes(listener)) {
        camera.remove(listener);
      }
    };
  }, [camera]);

  // Sync scene object audio
  useEffect(() => {
    const exportScene = scene.getObjectByName('export_scene');
    if (!exportScene) return;

    for (const obj of objects) {
      if (obj.audioProps?.url && !isDescendantOf(obj.id, 'asset_vault', objects)) {
        let node: THREE.Object3D | null = null;
        exportScene.traverse((child) => {
          if (!node && (child.userData?.id === obj.id || (child.name === obj.name && child !== exportScene))) {
            node = child;
          }
        });

        if (node) {
          SpatialAudioManager.attachAudioToObject(node, obj.id, obj.audioProps.url, {
            ...obj.audioProps,
            muted: !isPlaying && obj.audioProps.autoplay === false,
          });
        }
      } else {
        SpatialAudioManager.removeAudio(obj.id);
      }
    }
  }, [objects, isPlaying, scene]);

  // Find selected object with spatial audio props for falloff wireframe visualization
  const selectedAudioObj = useMemo(() => {
    if (isPlaying || selectedIds.length !== 1) return null;
    return (
      objects.find(
        (o) => o.id === selectedIds[0] && o.audioProps?.url && o.audioProps?.sourceType !== 'ambient'
      ) || null
    );
  }, [objects, selectedIds, isPlaying]);

  if (!selectedAudioObj || !selectedAudioObj.audioProps) return null;

  const refDist = selectedAudioObj.audioProps.refDistance ?? 1;
  const maxDist = selectedAudioObj.audioProps.maxDistance ?? selectedAudioObj.audioProps.distance ?? 50;

  return (
    <group position={selectedAudioObj.position}>
      {/* Ref Distance Sphere (100% Volume Horizon) */}
      <mesh>
        <sphereGeometry args={[refDist, 16, 16]} />
        <meshBasicMaterial color="#10b981" wireframe transparent opacity={0.35} />
      </mesh>

      {/* Max Distance Sphere (Audible Boundary) */}
      <mesh>
        <sphereGeometry args={[maxDist, 24, 24]} />
        <meshBasicMaterial color="#059669" wireframe transparent opacity={0.12} />
      </mesh>
    </group>
  );
}
