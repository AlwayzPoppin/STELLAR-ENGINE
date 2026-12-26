import { useRef, useCallback } from 'react';
import * as THREE from 'three';

import type { RapierRigidBody } from '@react-three/rapier';
import type { GameplayCameraMode } from '../../utils/gameplayCamera';

// Called by the controller after water detection and before camera-relative steering.
export function useGameplayCamera() {
  const brawlLeadX = useRef(0);
  const brawlLeadZ = useRef(0);
  return useCallback((
    camera: THREE.Camera, activeCameraMode: GameplayCameraMode, playerPos: THREE.Vector3,
    followDistance: number, delta: number, body: RapierRigidBody,
  ) => {
    if (activeCameraMode === 'first_person') {
      // 1st Person FPS: Eye height
      const eyePos = playerPos.clone();
      eyePos.y += 1.6;
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      camera.position.copy(eyePos).add(forward.clone().multiplyScalar(0.15));
    } else if (activeCameraMode === 'shift_lock') {
      // Shift Lock: Right-shoulder offset
      const distance = followDistance;
      const heightOffset = 1.45;
      const shoulderOffset = 0.8;

      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      const right = new THREE.Vector3();
      right.crossVectors(forward, camera.up).normalize();

      const target = playerPos.clone();
      target.y += heightOffset;

      camera.position.copy(target)
        .sub(forward.clone().multiplyScalar(distance))
        .add(right.clone().multiplyScalar(shoulderOffset));
      camera.position.y = Math.max(playerPos.y + 0.3, camera.position.y);
    } else if (activeCameraMode === 'side_scroll') {
      // 2.5D Side-Scroller: Fixed lateral camera looking down Z onto the X-Y plane
      const sideCamTarget = new THREE.Vector3(playerPos.x, playerPos.y + 1.5, playerPos.z);
      const sideCamPos = new THREE.Vector3(playerPos.x, playerPos.y + 2.4, playerPos.z + 12.0);
      camera.position.lerp(sideCamPos, Math.min(1.0, delta * 7.5));
      camera.lookAt(sideCamTarget);
    } else if (activeCameraMode === 'top_down') {
      // Direct Overhead Bird's-Eye View
      const topCamTarget = new THREE.Vector3(playerPos.x, playerPos.y + 0.5, playerPos.z);
      const topCamPos = new THREE.Vector3(playerPos.x, playerPos.y + 14.5, playerPos.z + 1.8);
      camera.position.lerp(topCamPos, Math.min(1.0, delta * 8.0));
      camera.lookAt(topCamTarget);
    } else if (activeCameraMode === 'isometric_brawl') {
      // Dynamic Isometric (Brawl Stars style): ~55° downward pitch with dynamic velocity leading
      const curLinvel = body.linvel ? body.linvel() : { x: 0, y: 0, z: 0 };
      const leadTargetX = Math.max(-2.5, Math.min(2.5, curLinvel.x * 0.28));
      const leadTargetZ = Math.max(-2.5, Math.min(2.5, curLinvel.z * 0.28));
      brawlLeadX.current = THREE.MathUtils.lerp(brawlLeadX.current, leadTargetX, delta * 3.5);
      brawlLeadZ.current = THREE.MathUtils.lerp(brawlLeadZ.current, leadTargetZ, delta * 3.5);

      const brawlTarget = new THREE.Vector3(
        playerPos.x + brawlLeadX.current,
        playerPos.y + 0.9,
        playerPos.z + brawlLeadZ.current
      );
      const brawlCamPos = new THREE.Vector3(
        brawlTarget.x,
        playerPos.y + 10.5,
        brawlTarget.z + 9.2
      );
      camera.position.lerp(brawlCamPos, Math.min(1.0, delta * 8.5));
      camera.lookAt(brawlTarget);
    } else {
      // Default: 3rd Person Over-Shoulder
      const distance = followDistance;
      const heightOffset = 1.5; // Look height offset above player origin

      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);

      const target = playerPos.clone();
      target.y += heightOffset;

      camera.position.copy(target).sub(forward.clone().multiplyScalar(distance));
      camera.position.y = Math.max(playerPos.y + 0.2, camera.position.y);
    }

  }, []);
}
