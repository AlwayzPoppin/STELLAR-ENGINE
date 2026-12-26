import { useRef, useMemo, useEffect } from 'react';
import { Outlines } from '@react-three/drei';
import { useStore, SceneObject } from '../../store/useStore';
import * as THREE from 'three';
import { createEyeCanvasTexture, createEyeballGeometry } from '../../utils/EyeGeometryLibrary';
import { CustomMaterial } from './Materials';

export function PrimitiveMeshNode({
  obj,
  isPlaying,
  isSelected,
  showOverlays,
  activeTool,
  isCSGChild,
}: {
  obj: SceneObject;
  isPlaying: boolean;
  isSelected: boolean;
  showOverlays: boolean;
  activeTool: string;
  isCSGChild?: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);

  const isObjWater = !!(
    obj.material &&
    (obj.material.map === 'water' ||
      obj.material.normalMap === 'water' ||
      (obj.material.map && obj.material.map.includes('waternormals.jpg')) ||
      (obj.material.normalMap && obj.material.normalMap.includes('waternormals.jpg')))
  );

  // Synchronize and apply vertex weights onto geometry on mount and on vertexWeights changes
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || !mesh.geometry) return;
    const geom = mesh.geometry as THREE.BufferGeometry;
    const count = geom.attributes.position?.count || 0;
    if (count === 0) return;

    const key = mesh.name || obj.name || 'default';
    const storedWeights =
      obj.vertexWeights?.[key] ||
      obj.vertexWeights?.['default'] ||
      obj.vertexWeights?.[mesh.uuid] ||
      (obj.vertexWeights ? Object.values(obj.vertexWeights)[0] : null);

    if (storedWeights && storedWeights.length === count * 4) {
      const colors = new Float32Array(storedWeights);
      geom.setAttribute('color', new THREE.BufferAttribute(colors, 4));
      (geom.attributes.color as THREE.BufferAttribute).needsUpdate = true;
    } else if (activeTool === 'weightPaint' && !geom.attributes.color) {
      const colors = new Float32Array(count * 4);
      colors.fill(0);
      geom.setAttribute('color', new THREE.BufferAttribute(colors, 4));
    }
  }, [obj.vertexWeights, activeTool]);

  const isEyeSphere = !!obj.userData?.isEyeSphere;
  const objects = useStore((s) => s.objects);
  const parentObj = useMemo(() => objects.find((o) => o.id === obj.parentId), [objects, obj.parentId]);
  const eyeRig = parentObj?.eyeRigProps;

  const eyeTexture = useMemo(() => {
    if (!isEyeSphere) return null;
    return createEyeCanvasTexture({
      irisColor: eyeRig?.irisColor || '#2563eb',
      pupilSize: eyeRig?.pupilSize ?? 0.35,
      resolution: 512,
    });
  }, [isEyeSphere, eyeRig?.irisColor, eyeRig?.pupilSize]);

  const eyeGeometry = useMemo(() => {
    if (!isEyeSphere) return null;
    return createEyeballGeometry(0.5, 32);
  }, [isEyeSphere]);

  if (isEyeSphere) {
    return (
      <mesh
        ref={meshRef}
        name={obj.name || 'default'}
        userData={{ id: obj.id }}
        castShadow
        receiveShadow
        visible={!isCSGChild && obj.visible !== false}
      >
        {eyeGeometry && <primitive object={eyeGeometry} attach="geometry" />}
        <meshStandardMaterial
          map={eyeTexture}
          roughness={eyeRig?.roughness ?? 0.05}
          metalness={0.0}
          envMapIntensity={1.5}
        />
        {isSelected && !isPlaying && showOverlays && activeTool !== 'weightPaint' && (
          <Outlines thickness={0.035} color="#38bdf8" />
        )}
      </mesh>
    );
  }

  return (
    <mesh
      ref={meshRef}
      name={obj.name || 'default'}
      userData={{ id: obj.id }}
      castShadow
      receiveShadow
      visible={!isCSGChild && obj.visible !== false}
    >
      {renderGeometry(obj.geometry, isObjWater)}
      <CustomMaterial material={obj.material || { color: '#4f46e5', roughness: 0.3, metalness: 0.2, envMapIntensity: 1.0 }} obj={obj} meshRef={meshRef} />
      {isSelected && !isPlaying && showOverlays && activeTool !== 'weightPaint' && (
        <Outlines thickness={0.035} color="#38bdf8" />
      )}
    </mesh>
  );
}

export function renderGeometry(geometryType?: string, isWater?: boolean) {
  switch (geometryType) {
    case 'box':
      return <boxGeometry args={[1, 1, 1, isWater ? 16 : 16, isWater ? 16 : 16, isWater ? 16 : 16]} />;
    case 'sphere':
      return <sphereGeometry args={[0.5, 64, 64]} />;
    case 'plane':
      return <planeGeometry args={[1, 1, isWater ? 64 : 32, isWater ? 64 : 32]} />;
    case 'cylinder':
      return <cylinderGeometry args={[0.5, 0.5, 1, 32, 16]} />;
    case 'cone':
      return <coneGeometry args={[0.5, 1, 32, 16]} />;
    case 'torus':
      return <torusGeometry args={[0.5, 0.2, 16, 64]} />;
    case 'torusKnot':
      return <torusKnotGeometry args={[0.4, 0.1, 64, 16]} />;
    case 'ring':
      return <ringGeometry args={[0.3, 0.6, 32, 8]} />;
    case 'wedge':
      return (
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={18}
            array={
              new Float32Array([
                0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5, -0.5, -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5,
                -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, -0.5, -0.5, -0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5,
                -0.5, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5,
                0.5, -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, -0.5, 0.5, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5,
              ])
            }
            itemSize={3}
          />
          <bufferAttribute
            attach="attributes-normal"
            count={18}
            array={
              new Float32Array([
                1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1,
                0, 0, -1, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0.707, -0.707, 0, 0.707, -0.707,
                0, 0.707, -0.707, 0, 0.707, -0.707, 0, 0.707, -0.707, 0, 0.707, -0.707,
              ])
            }
            itemSize={3}
          />
        </bufferGeometry>
      );
    default:
      return <boxGeometry args={[1, 1, 1]} />;
  }
}
