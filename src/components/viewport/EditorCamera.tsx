import React, { useRef, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useStore } from '../../store/useStore';
import { editorKeys } from '../../hooks/useEditorKeyboard';
import { editorCameraActive, isTyping } from '../../utils/keyboard';
import * as THREE from 'three';
import { toast } from '../../store/useToastStore';

export function CameraController({ orbitRef }: { orbitRef: React.RefObject<any> }) {
  const { camera, gl, scene } = useThree();
  const { selectedIds, environment } = useStore();
  const focusState = useRef<{
    active: boolean;
    targetPos: THREE.Vector3;
    startCamPos: THREE.Vector3;
    endCamPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    progress: number;
  } | null>(null);

  useEffect(() => {
    const cancelFocus = () => { focusState.current = null; };
    gl.domElement.addEventListener('stellar-camera-set', cancelFocus);
    return () => gl.domElement.removeEventListener('stellar-camera-set', cancelFocus);
  }, [gl]);

  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = environment.exposure ?? 1.0;
  }, [environment.exposure, gl]);

  useEffect(() => {
    const handleFocus = () => {
      if (useStore.getState().workspaceMode === 'animation') {
        focusState.current = null;
        window.dispatchEvent(new Event('animation_focus_selected'));
        return;
      }
      if (selectedIds.length > 0 && orbitRef.current) {
        const obj = useStore.getState().objects.find((o) => o.id === selectedIds[0]);
        if (obj) {
          const worldPos = new THREE.Vector3();
          let distance = 3;

          if (obj.id === 'moon-light' || obj.id === 'obj_moon' || obj.type === 'MOON') {
            const physicalMoon = scene.getObjectByName('Physical Moon');
            if (physicalMoon) {
              physicalMoon.getWorldPosition(worldPos);
              distance = 75;
            } else {
              worldPos.set(...(obj.position as [number, number, number]));
            }
          } else if (obj.id === 'sun-light' || obj.id === 'obj_sun' || obj.type === 'SUN') {
            const physicalSun = scene.getObjectByName('Physical Sun');
            if (physicalSun) {
              physicalSun.getWorldPosition(worldPos);
              distance = 85;
            } else {
              worldPos.set(...(obj.position as [number, number, number]));
            }
          } else {
            // Compute world position naively (assuming uniform scale for parent hierarchy for simplicity)
            let currentObj: any = obj;
            const visited = new Set();
            const objMap = new Map(useStore.getState().objects.map((o) => [o.id, o]));

            while (currentObj && !visited.has(currentObj.id)) {
              visited.add(currentObj.id);
              worldPos.add(new THREE.Vector3(...currentObj.position));
              currentObj = objMap.get(currentObj.parentId);
            }

            const maxScale = Math.max(...obj.scale);
            distance = Math.max(maxScale * 4, 3);
          }

          const dir = camera.position.clone().sub(orbitRef.current.target).normalize();
          if (dir.lengthSq() === 0) dir.set(0, 0, 1);

          const endCamPos = worldPos.clone().add(dir.multiplyScalar(distance));

          focusState.current = {
            active: true,
            targetPos: worldPos,
            startCamPos: camera.position.clone(),
            endCamPos: endCamPos,
            startTarget: orbitRef.current.target.clone(),
            progress: 0,
          };
        }
      }
    };

    const handleSnap = (e: Event) => {
      const customEvent = e as CustomEvent;
      const view = customEvent.detail.view;
      if (orbitRef.current) {
        const target = orbitRef.current.target.clone();
        const distance = orbitRef.current.getDistance();

        let newPos = target.clone();
        if (view === 'top') {
          newPos.y += distance;
          newPos.x = target.x;
          newPos.z = target.z;
        } else if (view === 'front') {
          newPos.z += distance;
          newPos.x = target.x;
          newPos.y = target.y;
        } else if (view === 'side') {
          newPos.x += distance;
          newPos.y = target.y;
          newPos.z = target.z;
        }

        focusState.current = {
          active: true,
          targetPos: target,
          startCamPos: camera.position.clone(),
          endCamPos: newPos,
          startTarget: orbitRef.current.target.clone(),
          progress: 0,
        };
      }
    };

    window.addEventListener('focus_camera', handleFocus);
    window.addEventListener('snap_camera', handleSnap);
    return () => {
      window.removeEventListener('focus_camera', handleFocus);
      window.removeEventListener('snap_camera', handleSnap);
    };
  }, [selectedIds, camera]);

  useFrame((_, delta) => {
    if (!orbitRef.current) return;
    if (isTyping() || !editorCameraActive(useStore.getState())) {
      return;
    }

    // Handle Focus Animation
    if (focusState.current && focusState.current.active) {
      focusState.current.progress += delta * 2.5;
      if (focusState.current.progress >= 1) {
        focusState.current.progress = 1;
        focusState.current.active = false;
      }
      const t = focusState.current.progress;
      const ease = 1 - Math.pow(1 - t, 4); // easeOutQuart

      camera.position.lerpVectors(focusState.current.startCamPos, focusState.current.endCamPos, ease);
      orbitRef.current.target.lerpVectors(focusState.current.startTarget, focusState.current.targetPos, ease);
      orbitRef.current.update();

      // Cancel focus if manual movement is attempted
      const isMoving =
        editorKeys.w || editorKeys.a || editorKeys.s || editorKeys.d || editorKeys.q || editorKeys.e;
      if (isMoving) focusState.current.active = false;
      return;
    }

    // Check if any movement keys are pressed
    const isMoving =
      editorKeys.w || editorKeys.a || editorKeys.s || editorKeys.d || editorKeys.q || editorKeys.e;
    if (!isMoving) return;

    const speed = (editorKeys.shift ? 15 : 5) * delta;
    const dir = new THREE.Vector3();
    const right = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);

    camera.getWorldDirection(dir);
    right.crossVectors(dir, up).normalize();

    const deltaPos = new THREE.Vector3();

    if (editorKeys.w) deltaPos.add(dir.clone().multiplyScalar(speed));
    if (editorKeys.s) deltaPos.add(dir.clone().multiplyScalar(-speed));
    if (editorKeys.a) deltaPos.add(right.clone().multiplyScalar(-speed));
    if (editorKeys.d) deltaPos.add(right.clone().multiplyScalar(speed));
    if (editorKeys.e) deltaPos.y += speed;
    if (editorKeys.q) deltaPos.y -= speed;

    if (deltaPos.lengthSq() > 0) {
      camera.position.add(deltaPos);
      orbitRef.current.target.add(deltaPos);
    }
  });

  return null;
}

/**
 * FixedCameraManager handles capturing the current 3D camera pose,
 * restoring/snapping to captured fixed views, and enforcing stationary
 * camera coordinates when cameraFixed is enabled.
 */
export function FixedCameraManager({ orbitRef }: { orbitRef: React.RefObject<any> }) {
  const { camera } = useThree();
  const gameplaySettings = useStore((s) => s.gameplaySettings);
  const fallbackCamPos = useRef<THREE.Vector3 | null>(null);
  const fallbackCamQuat = useRef<THREE.Quaternion | null>(null);
  const playing = useStore(s => s.isPlaying);
  const editorPose = useRef<{position: THREE.Vector3; rotation: THREE.Quaternion; target: THREE.Vector3; fov: number} | null>(null);

  // Capture once before the simulation mounts its camera controls.
  React.useLayoutEffect(() => useStore.subscribe((next, previous) => {
    if (next.isPlaying && !previous.isPlaying && orbitRef.current && camera instanceof THREE.PerspectiveCamera) {
      editorPose.current = { position: camera.position.clone(), rotation: camera.quaternion.clone(),
        target: orbitRef.current.target.clone(), fov: camera.fov };
    }
  }), [camera, orbitRef]);

  React.useLayoutEffect(() => {
    if (!playing || !(camera instanceof THREE.PerspectiveCamera)) return;
    camera.fov = gameplaySettings.fov;
    camera.updateProjectionMatrix();
  }, [playing, camera, gameplaySettings.fov]);

  useEffect(() => {
    const handleCapture = () => {
      camera.updateMatrixWorld();
      const pos: [number, number, number] = [
        parseFloat(camera.position.x.toFixed(3)),
        parseFloat(camera.position.y.toFixed(3)),
        parseFloat(camera.position.z.toFixed(3)),
      ];
      const rot: [number, number, number] = [
        parseFloat(camera.rotation.x.toFixed(3)),
        parseFloat(camera.rotation.y.toFixed(3)),
        parseFloat(camera.rotation.z.toFixed(3)),
      ];

      fallbackCamPos.current = camera.position.clone();
      fallbackCamQuat.current = camera.quaternion.clone();

      useStore.getState().updateGameplaySettings({
        cameraFixed: true,
        fixedCameraPosition: pos,
        fixedCameraRotation: rot,
      });

      toast.success(
        'Fixed Camera Angle Captured',
        `Locked at [${pos.join(', ')}]`
      );
    };

    const handleSnap = () => {
      const gs = useStore.getState().gameplaySettings;
      if (gs?.fixedCameraPosition && gs?.fixedCameraRotation) {
        camera.position.set(...gs.fixedCameraPosition);
        camera.rotation.set(...gs.fixedCameraRotation);
        camera.updateMatrixWorld();

        if (orbitRef.current) {
          const forward = new THREE.Vector3();
          camera.getWorldDirection(forward);
          if (forward.lengthSq() < 0.0001) forward.set(0, 0, -1);
          forward.normalize();
          orbitRef.current.target.copy(camera.position).addScaledVector(forward, 8);
          orbitRef.current.update();
        }
        toast.info('Camera Snapped', 'Restored captured fixed camera angle');
      } else {
        toast.warn('No Fixed Angle', 'Capture a camera angle first before snapping');
      }
    };

    window.addEventListener('capture_fixed_camera', handleCapture);
    window.addEventListener('snap_fixed_camera', handleSnap);
    return () => {
      window.removeEventListener('capture_fixed_camera', handleCapture);
      window.removeEventListener('snap_fixed_camera', handleSnap);
    };
  }, [camera, orbitRef]);

  // Keep camera locked each frame when cameraFixed is true
  useFrame(() => {
    // The editor controls mount after Stop. Wait for their ref before restoring the target.
    const saved = editorPose.current;
    // A frame may still have the editor render snapshot immediately after Play.
    if (!playing && saved && !useStore.getState().isPlaying && orbitRef.current && camera instanceof THREE.PerspectiveCamera) {
      camera.position.copy(saved.position);
      camera.quaternion.copy(saved.rotation);
      camera.fov = saved.fov;
      camera.updateProjectionMatrix();
      orbitRef.current.target.copy(saved.target);
      orbitRef.current.update();
      editorPose.current = null;
    }
    if (!playing || !gameplaySettings.cameraFixed) {
      fallbackCamPos.current = null;
      fallbackCamQuat.current = null;
      return;
    }

    if (gameplaySettings.fixedCameraPosition && gameplaySettings.fixedCameraRotation) {
      camera.position.set(
        gameplaySettings.fixedCameraPosition[0],
        gameplaySettings.fixedCameraPosition[1],
        gameplaySettings.fixedCameraPosition[2]
      );
      camera.rotation.set(
        gameplaySettings.fixedCameraRotation[0],
        gameplaySettings.fixedCameraRotation[1],
        gameplaySettings.fixedCameraRotation[2]
      );
    } else {
      if (!fallbackCamPos.current) {
        fallbackCamPos.current = camera.position.clone();
        fallbackCamQuat.current = camera.quaternion.clone();
      }
      camera.position.copy(fallbackCamPos.current);
      camera.quaternion.copy(fallbackCamQuat.current);
    }
    camera.updateMatrixWorld();
  });

  return null;
}
