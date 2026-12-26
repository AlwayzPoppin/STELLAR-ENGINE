import { Suspense, useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { useStore, FoliageInstanceData } from '../../store/useStore';
import * as THREE from 'three';
import { getProceduralFoliageParts, applyWindSwayShader } from '../../utils/FoliageGeometryLibrary';
import { clusterFoliageInstances, writeInstanceTransforms, computeInstancedCapacity } from '../../utils/FoliageClusterManager';
import { isOrphanedBlobUrl } from '../../utils/blobRegistry';
import { ModelErrorBoundary } from './ModelLoader';

interface FoliageSubMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  localMatrix: THREE.Matrix4;
  baseColorHex?: string;
  enableWindSway?: boolean;
}

function InstancedSubMeshRenderer({
  subMeshes,
  instances,
}: {
  subMeshes: FoliageSubMesh[];
  instances: FoliageInstanceData[];
}) {
  const meshRefs = useRef<THREE.InstancedMesh[]>([]);
  const capacity = useMemo(() => computeInstancedCapacity(instances.length), [instances.length]);

  // Synchronize wind time in useFrame
  useFrame((state) => {
    const time = state.clock.getElapsedTime();
    subMeshes.forEach((part) => {
      const uniforms = (part.material as any).windUniforms;
      if (uniforms && uniforms.uWindTime) {
        uniforms.uWindTime.value = time;
      }
    });
  });

  useEffect(() => {
    if (!subMeshes.length) return;

    subMeshes.forEach((part, meshIdx) => {
      const instancedMesh = meshRefs.current[meshIdx];
      if (!instancedMesh) return;

      const boundingSphere = writeInstanceTransforms(
        instancedMesh,
        instances,
        part.localMatrix,
        part.baseColorHex
      );

      // Frustum culling bounding sphere per cluster
      if (instances.length > 0) {
        instancedMesh.geometry.boundingSphere = boundingSphere;
      }
    });
  }, [instances, subMeshes, capacity]);

  return (
    <group>
      {subMeshes.map((part, i) => (
        <instancedMesh
          key={`${part.geometry.id}_${capacity}`}
          ref={(el) => {
            if (el) meshRefs.current[i] = el;
          }}
          args={[part.geometry, part.material, capacity]}
          castShadow
          receiveShadow
          frustumCulled={true}
        />
      ))}
    </group>
  );
}

function GltfFoliageGroupInner({ url, instances }: { url: string; instances: FoliageInstanceData[] }) {
  const { scene } = useGLTF(url);

  // Extract all sub-meshes with their exact local matrix relative to GLTF scene root
  const subMeshes = useMemo(() => {
    scene.updateMatrixWorld(true);
    const rootInverse = scene.matrixWorld.clone().invert();
    const arr: FoliageSubMesh[] = [];

    scene.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const localMatrix = mesh.matrixWorld.clone().premultiply(rootInverse);

        let mat = mesh.material;
        if (Array.isArray(mat)) mat = mat[0];
        const clonedMat = mat ? mat.clone() : new THREE.MeshStandardMaterial({ color: '#2e7d32' });
        applyWindSwayShader(clonedMat, 0.8);

        arr.push({
          geometry: mesh.geometry,
          material: clonedMat,
          localMatrix,
          baseColorHex: (clonedMat as any).color ? `#${(clonedMat as any).color.getHexString()}` : '#4ade80',
          enableWindSway: true,
        });
      }
    });
    return arr;
  }, [scene]);

  return <InstancedSubMeshRenderer subMeshes={subMeshes} instances={instances} />;
}

function GltfFoliageGroup({ url, instances }: { url: string; instances: FoliageInstanceData[] }) {
  if (!url || isOrphanedBlobUrl(url)) {
    return null;
  }
  return <GltfFoliageGroupInner url={url} instances={instances} />;
}

function ProceduralFoliageGroup({ presetId, instances }: { presetId: string; instances: FoliageInstanceData[] }) {
  const subMeshes = useMemo(() => {
    const parts = getProceduralFoliageParts(presetId);
    return parts || [];
  }, [presetId]);

  return <InstancedSubMeshRenderer subMeshes={subMeshes} instances={instances} />;
}

export function FoliageRenderer() {
  const instances = useStore((state) => state.foliageInstances);

  // Group instances into spatial clusters (32m x 32m) per asset URL
  const clusters = useMemo(() => {
    return clusterFoliageInstances(instances);
  }, [instances]);

  return (
    <>
      {clusters.map((cluster) => {
        if (cluster.assetUrl.startsWith('procedural:')) {
          return (
            <ProceduralFoliageGroup
              key={cluster.chunkKey}
              presetId={cluster.assetUrl}
              instances={cluster.instances}
            />
          );
        }
        return (
          <ModelErrorBoundary key={cluster.chunkKey}>
            <Suspense fallback={null}>
              <GltfFoliageGroup url={cluster.assetUrl} instances={cluster.instances} />
            </Suspense>
          </ModelErrorBoundary>
        );
      })}
    </>
  );
}
