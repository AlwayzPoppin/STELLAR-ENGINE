import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useStore } from '../store/useStore';
import { animationPartFrame, resolveAnimationPart } from '../utils/animationFraming';

// The live model/mixer stays mounted. Only temporary Three visibility changes
// are applied to sibling branches, never authored scene objects or settings.
export default function AnimationWorkspaceView({ orbitRef }: { orbitRef: React.RefObject<any> }) {
  const { scene, camera, gl } = useThree();
  const active = useStore((s) => s.workspaceMode === 'animation' && !!s.animationTargetId && !s.isPlaying);
  const visibility = useRef(new Map<THREE.Object3D, boolean>());
  const selection = useRef<{ root: THREE.Object3D; bone: string | null } | null>(null);
  const transition = useRef<{
    from: THREE.Vector3;
    to: THREE.Vector3;
    targetFrom: THREE.Vector3;
    targetTo: THREE.Vector3;
    time: number;
  } | null>(null);
  const force = useRef(false);
  const black = useRef(new THREE.Color('#000000'));
  useEffect(() => {
    if (!active) return;
    const orbit = orbitRef.current;
    const saved = {
      position: camera.position.clone(),
      quaternion: camera.quaternion.clone(),
      target: orbit?.target.clone(),
      background: scene.background,
      environment: scene.environment,
      fog: scene.fog,
    };
    const cancel = () => {
      transition.current = null;
    };
    const focus = () => {
      force.current = true;
    };
    orbit?.addEventListener('start', cancel);
    gl.domElement.addEventListener('wheel', cancel);
    window.addEventListener('editor_camera_move', cancel);
    window.addEventListener('animation_focus_selected', focus);
    selection.current = null;
    return () => {
      visibility.current.forEach((visible, node) => {
        node.visible = visible;
      });
      visibility.current.clear();
      scene.background = saved.background;
      scene.environment = saved.environment;
      scene.fog = saved.fog;
      camera.position.copy(saved.position);
      camera.quaternion.copy(saved.quaternion);
      if (orbit && saved.target) {
        orbit.target.copy(saved.target);
        orbit.update();
      }
      transition.current = null;
      selection.current = null;
      orbit?.removeEventListener('start', cancel);
      gl.domElement.removeEventListener('wheel', cancel);
      window.removeEventListener('editor_camera_move', cancel);
      window.removeEventListener('animation_focus_selected', focus);
    };
  }, [active, camera, scene, gl, orbitRef]);

  useFrame((_, delta) => {
    if (!active) return;
    scene.background = black.current;
    scene.environment = null;
    scene.fog = null;
    const state = useStore.getState(),
      root = state.activeClonedScene;
    const exportRoot = scene.getObjectByName('export_scene');
    const valid = root && root.userData.id === state.animationTargetId && scene.getObjectById(root.id) === root;
    const ancestors = new Set<THREE.Object3D>();
    if (valid) {
      let node = root;
      while (node) {
        ancestors.add(node);
        node = node.parent;
      }
    }
    visibility.current.forEach((visible, node) => {
      node.visible = visible;
    });
    const isolate = (node: THREE.Object3D) => {
      if (!visibility.current.has(node)) visibility.current.set(node, node.visible);
      if (node === root && valid) {
        node.visible = visibility.current.get(node)!;
        return;
      }
      node.visible = ancestors.has(node) && visibility.current.get(node)!;
      // Hiding a branch hides its descendants; do not walk unrelated meshes.
      if (ancestors.has(node)) node.children.forEach(isolate);
    };
    if (exportRoot) exportRoot.children.forEach(isolate);
    const orbit = orbitRef.current;
    if (!valid || !orbit) return;
    const changedRoot = selection.current?.root !== root;
    if (changedRoot || selection.current?.bone !== state.selectedBoneId || force.current) {
      const part = changedRoot ? root : resolveAnimationPart(root, state.selectedBoneId);
      selection.current = { root, bone: state.selectedBoneId };
      force.current = false;
      if (part) {
        const frame = animationPartFrame(root, part, camera as THREE.PerspectiveCamera);
        const direction = camera.position.clone().sub(orbit.target).normalize();
        if (!direction.lengthSq()) direction.set(0, 0.2, 1).normalize();
        transition.current = {
          from: camera.position.clone(),
          to: frame.center.clone().addScaledVector(direction, frame.distance),
          targetFrom: orbit.target.clone(),
          targetTo: frame.center,
          time: 0,
        };
      }
    }
    const moving = transition.current;
    if (moving) {
      moving.time = Math.min(1, moving.time + delta / 0.35);
      const t = 1 - Math.pow(1 - moving.time, 3);
      camera.position.lerpVectors(moving.from, moving.to, t);
      orbit.target.lerpVectors(moving.targetFrom, moving.targetTo, t);
      orbit.update();
      if (moving.time === 1) transition.current = null;
    }
  });
  return active ? (
    <group name="Animation Preview Lighting">
      <ambientLight intensity={0.8} />
      <directionalLight position={[4, 8, 5]} intensity={2} />
      <directionalLight position={[-4, 3, -3]} intensity={1} color="#b6c9ee" />
    </group>
  ) : null;
}
