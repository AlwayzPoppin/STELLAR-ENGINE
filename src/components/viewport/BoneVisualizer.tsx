import { useRef, useMemo, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { TransformControls } from '@react-three/drei';
import { useStore } from '../../store/useStore';
import * as THREE from 'three';

export function BoneVisualizer() {
  const workspaceMode = useStore((s) => s.workspaceMode);
  const activeClonedScene = useStore((s) => s.activeClonedScene);
  const selectedBoneId = useStore((s) => s.selectedBoneId);
  const transformMode = useStore((s) => s.transformMode);
  const helperRef = useRef<THREE.SkeletonHelper | null>(null);
  const { scene } = useThree();

  useEffect(() => {
    if (workspaceMode !== 'animation' || !activeClonedScene) {
      if (helperRef.current) {
        scene.remove(helperRef.current);
        helperRef.current.dispose();
        helperRef.current = null;
      }
      return;
    }

    const helper = new THREE.SkeletonHelper(activeClonedScene);
    (helper.material as THREE.LineBasicMaterial).linewidth = 3;
    (helper.material as THREE.LineBasicMaterial).depthTest = false;
    (helper.material as THREE.LineBasicMaterial).transparent = true;
    (helper.material as THREE.LineBasicMaterial).opacity = 0.85;
    helperRef.current = helper;
    scene.add(helper);

    return () => {
      if (helperRef.current) {
        scene.remove(helperRef.current);
        helperRef.current.dispose();
        helperRef.current = null;
      }
    };
  }, [workspaceMode, activeClonedScene, scene]);

  useFrame(() => {
    if (helperRef.current && typeof (helperRef.current as any).update === 'function') {
      (helperRef.current as any).update();
    }
  });

  const selectedBoneObject = useMemo(() => {
    if (!activeClonedScene || !selectedBoneId) return null;
    let found: THREE.Object3D | null = null;
    activeClonedScene.traverse((child: any) => {
      if (child.name === selectedBoneId || child.uuid === selectedBoneId) {
        found = child;
      }
    });
    return found;
  }, [activeClonedScene, selectedBoneId]);

  const facialWizardActive = useStore((s) => s.facialWizardState.active);

  if (workspaceMode !== 'animation' || transformMode === 'select' || facialWizardActive) return null;

  return (
    <>
      {selectedBoneObject && (
        <TransformControls
          object={selectedBoneObject}
          mode={transformMode as any}
          size={0.75}
          space="local"
        />
      )}
    </>
  );
}
