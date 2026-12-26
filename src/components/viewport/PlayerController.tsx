import React, { useRef, useState, useMemo, useEffect, useCallback } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { modelOrientationOffset, resolveLandingClip } from '../../utils/characterAnimation';
import { DEFAULT_PLAYER_JUMP_POWER, DEFAULT_PLAYER_RUN_SPEED, DEFAULT_PLAYER_WALK_SPEED, playerJumpVelocity, playerMoveSpeed } from '../../utils/playerMovement';
import { CharacterAirborneState } from '../../utils/characterAirbornePlayback';
import { resolveWorldGravity } from '../../physics/worldGravity';
import { PointerLockControls } from '@react-three/drei';
import { useRapier } from '@react-three/rapier';
import { useStore, loadedAnimationsRegistry } from '../../store/useStore';
import { playerKeys } from '../../hooks/useEditorKeyboard';
import { zoomRange } from '../../utils/gameplayCamera';
import { isTyping } from '../../utils/keyboard';
import * as THREE from 'three';
import { SpatialAudioManager } from '../../utils/SpatialAudioManager';
import { playerBinding } from './PlayerBinding';
import { useGameplayCamera } from './GameplayCamera';

function playProceduralFootstep(node?: THREE.Object3D | null, url?: string) {
  const targetNode = node || SpatialAudioManager.getListener();
  if (targetNode) {
    SpatialAudioManager.playOneShot(targetNode, url && url !== '/sounds/footstep.wav' ? url : undefined, {
      volume: 0.2,
      intensity: 0.5,
      refDistance: 1,
      maxDistance: 25,
    });
  }
}

function playLandingSound(url?: string, node?: THREE.Object3D | null) {
  const targetNode = node || SpatialAudioManager.getListener();
  if (targetNode) {
    SpatialAudioManager.playOneShot(targetNode, url && url !== '/sounds/footstep.wav' ? url : undefined, {
      volume: 0.45,
      intensity: 1.2,
      refDistance: 1,
      maxDistance: 35,
    });
  }
}

export function PlayerController() {
  const { camera, scene } = useThree();
  const activePlayerId = useStore((state) => state.activePlayerId);
  const objects = useStore((state) => state.objects);

  const playerObj = useMemo(() => {
    if (activePlayerId) {
      const found = objects.find((o) => o.id === activePlayerId);
      if (found) return found;
    }
    const starterChild = objects.find((o) => o.parentId === 'starter_player' && o.type !== 'script');
    if (starterChild) return starterChild;
    return objects.find((o) => o.id === 'obj_player');
  }, [objects, activePlayerId]);

  const getPlayerNode = useCallback((): THREE.Object3D | null => {
    if (!playerObj) return null;
    let found: THREE.Object3D | null = scene.getObjectByName(playerObj.id) || null;
    if (!found) {
      scene.traverse((child) => {
        if (!found && (child.userData?.id === playerObj.id || child.name === playerObj.id || child.name === playerObj.name)) {
          found = child;
        }
      });
    }
    return found;
  }, [scene, playerObj]);

  const playerRotationQuat = useRef(new THREE.Quaternion());
  useEffect(() => {
    if (playerObj?.rotation) {
      playerRotationQuat.current.setFromEuler(
        new THREE.Euler(playerObj.rotation[0], playerObj.rotation[1], playerObj.rotation[2], 'YXZ')
      );
    }
  }, [playerObj?.id]);

  const playerNode = useMemo(() => {
    return getPlayerNode() || camera;
  }, [getPlayerNode, camera]);

  const velocity = useRef(new THREE.Vector3());
  const direction = useRef(new THREE.Vector3());
  const lastSpacePressed = useRef(false);
  const jumpCooldown = useRef(0);
  const jumpCount = useRef(0);
  const autoJumpLatched = useRef(false);
  const airborneAnimation = useRef(new CharacterAirborneState());
  const [locked, setLocked] = useState(false);
  const isPlaying = useStore((state) => state.isPlaying);
  const environment = useStore((state) => state.environment);
  const gameplaySettings = useStore((state) => state.gameplaySettings);
  const followCamera = useGameplayCamera();
  const isCameraFixed = !!gameplaySettings?.cameraFixed;
  const activeCameraMode = gameplaySettings.cameraMode;
  const { gl } = useThree();
  const zoom = useRef(5);
  const { min, max } = zoomRange(playerObj?.characterActions ?? {});
  const zoomEnabled = playerObj?.characterActions?.cameraZoomEnabled !== false;
  const defaultDistance = activeCameraMode === 'shift_lock' ? 3.6 : 5;
  useEffect(() => {
    zoom.current = defaultDistance;
  }, [playerObj?.id, defaultDistance, zoomEnabled]);
  useEffect(() => {
    if (!zoomEnabled || isCameraFixed || !['third_person', 'shift_lock'].includes(activeCameraMode)) return;
    const wheel = (event: WheelEvent) => {
      const state = useStore.getState();
      if (state.isPaused || state.isPreferencesModalOpen || state.contextMenu || event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      zoom.current = THREE.MathUtils.clamp(THREE.MathUtils.clamp(zoom.current, min, max) + Math.sign(event.deltaY) * 0.5, min, max);
    };
    gl.domElement.addEventListener('wheel', wheel, { passive: false });
    return () => gl.domElement.removeEventListener('wheel', wheel);
  }, [gl, zoomEnabled, min, max, isCameraFixed, activeCameraMode]);

  const requiresPointerLock =
    !isCameraFixed &&
    (activeCameraMode === 'third_person' ||
     activeCameraMode === 'first_person' ||
     activeCameraMode === 'shift_lock');

  useEffect(() => {
    if (!requiresPointerLock && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [requiresPointerLock]);

  const characterActions = useMemo(() => playerObj?.characterActions ?? {
    autoJump: false,
    doubleJump: false,
    sprintEnabled: true,
    crouchEnabled: false,
    dashEnabled: false,
    dashDistance: 5.0,
    dashCooldown: 1.0,
    autoClimb: false,
    footstepAudioEnabled: false,
    footstepAudioUrl: '/sounds/footstep.wav',
  }, [playerObj?.characterActions]);
  const { rapier, world } = useRapier();

  const handleLock = React.useCallback(() => setLocked(true), []);
  const handleUnlock = React.useCallback(() => {
    setLocked(false);
  }, []);

  const isPaused = useStore((state) => state.isPaused);

  // Keep refs for dash state
  const dashTimeLeft = useRef(0);
  const dashDistanceRemaining = useRef(0);
  const dashDirection = useRef(new THREE.Vector3());
  const dashCooldownRemaining = useRef(0);
  const lastQPressed = useRef(false);
  const crouched = useRef(false);

  // Keep refs for climb state
  const isClimbing = useRef(false);
  const climbTimer = useRef(0);
  const mantle = useRef<null | {
    from: THREE.Vector3;
    to: THREE.Vector3;
    elapsed: number;
    duration: number;
    arc: number;
  }>(null);

  // Keep refs for audio state
  const wasGrounded = useRef(true);
  const footstepTimer = useRef(0);

  useEffect(() => {
    if (!isPlaying) {
      lastSpacePressed.current = false;
      lastQPressed.current = false;
      jumpCooldown.current = 0;
      jumpCount.current = 0;
      autoJumpLatched.current = false;
      dashTimeLeft.current = 0;
      dashDistanceRemaining.current = 0;
      dashCooldownRemaining.current = 0;
      isClimbing.current = false;
      climbTimer.current = 0;
      mantle.current = null;
      crouched.current = false;
      wasGrounded.current = true;
    }
  }, [isPlaying, playerObj?.id]);

  useEffect(() => {
    if (!isPlaying && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [isPlaying]);

  const hasInitializedCamera = useRef(false);
  useEffect(() => {
    if (isPlaying && !isCameraFixed && !hasInitializedCamera.current) {
      hasInitializedCamera.current = true;
      if (activeCameraMode === 'third_person' || activeCameraMode === 'shift_lock') {
        const spawnPos = playerObj?.position || [0, 1, 0];
        camera.position.set(spawnPos[0], spawnPos[1] + 1.8, spawnPos[2] + 5.0);
        camera.lookAt(spawnPos[0], spawnPos[1] + 1.2, spawnPos[2]);
        camera.updateMatrixWorld();
      }
    } else if (!isPlaying) {
      hasInitializedCamera.current = false;
    }
  }, [isPlaying, isCameraFixed, activeCameraMode, camera, playerObj]);

  useEffect(() => {
    if (!isCameraFixed && camera.position.y < 1) camera.position.y = 1.6;
  }, [camera, isCameraFixed]);

  useFrame((_, delta) => {
    if (isTyping()) {
      velocity.current.set(0, 0, 0);
    }
    if (isPaused) return;

    const applyOrientationOffset = (mesh: THREE.Object3D, baseQuat: THREE.Quaternion) => {
      if (playerBinding.body?.isValid?.()) {
        // Rapier owns the parent. Heading goes there; the child's local model-axis
        // correction remains independent and cannot be overwritten by physics.
        playerBinding.body.setRotation(baseQuat, true);
      } else {
        mesh.quaternion.copy(baseQuat).multiply(new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0), modelOrientationOffset(playerObj) * THREE.MathUtils.DEG2RAD));
      }
    };

    // A disposed world's body cannot safely answer isValid(). Check ownership
    // against the current world first when simulation or the scene remounts.
    if (playerBinding.body && (world?.bodies.get(playerBinding.body.handle) !== playerBinding.body ||
        (playerBinding.body.userData as { id?: string } | undefined)?.id !== playerObj?.id)) playerBinding.body = null;
    if (!playerBinding.body || typeof playerBinding.body.isValid !== 'function' || !playerBinding.body.isValid()) {
      if (world && playerObj) {
        world.bodies.forEach((body: any) => {
          if (body.userData?.isPlayer || body.userData?.id === playerObj.id) {
            playerBinding.body = body;
          }
        });
      }
    }

    if (playerBinding.body && typeof playerBinding.body.isValid === 'function' && playerBinding.body.isValid()) {
      if (jumpCooldown.current > 0) {
        jumpCooldown.current -= delta;
      }
      if (dashCooldownRemaining.current > 0) {
        dashCooldownRemaining.current -= delta;
      }
      if (!characterActions.dashEnabled && dashTimeLeft.current > 0) {
        // The current displacement is already collision-checked; disabling the
        // ability cancels only the remaining dash distance immediately.
        dashTimeLeft.current = 0;
        dashDistanceRemaining.current = 0;
      }
      if (climbTimer.current > 0) {
        climbTimer.current -= delta;
      }

      // 1. Get player position from physics engine
      let translation = playerBinding.body.translation();

      // Check if player fell off the map (Y threshold)
      if (translation.y < -20) {
        const spawnPos = playerObj?.position || [0, 1, 0];
        playerBinding.body.setTranslation({ x: spawnPos[0], y: spawnPos[1], z: spawnPos[2] }, true);
        playerBinding.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        translation = playerBinding.body.translation(); // Get updated position
      }

      const playerPos = new THREE.Vector3(translation.x, translation.y, translation.z);

      // --- DETECT IF PLAYER IS IN WATER ---
      let isInWater = false;
      let waterSurfaceY = -999;

      const waterObjects = objects.filter((o) => {
        if (playerObj && o.id === playerObj.id) return false;
        return o.material && (
          o.material.map === 'water' ||
          o.material.normalMap === 'water' ||
          (o.material.map && o.material.map.includes('waternormals.jpg')) ||
          (o.material.normalMap && o.material.normalMap.includes('waternormals.jpg'))
        );
      });

      for (const water of waterObjects) {
        const halfScaleX = water.scale[0] * 0.5;
        const halfScaleZ = water.scale[2] * 0.5;
        const isWaterPlane = water.geometry === 'plane';

        const wx = water.position[0];
        const wy = water.position[1];
        const wz = water.position[2];

        const px = playerPos.x;
        const py = playerPos.y;
        const pz = playerPos.z;

        if (isWaterPlane) {
          const dx = Math.abs(px - wx);
          const dz = Math.abs(pz - wz);
          if (dx <= halfScaleX && dz <= halfScaleZ) {
            if (py <= wy + 0.5) {
              isInWater = true;
              waterSurfaceY = Math.max(waterSurfaceY, wy);
            }
          }
        } else {
          const halfScaleY = water.scale[1] * 0.5;
          const dx = Math.abs(px - wx);
          const dy = Math.abs(py - wy);
          const dz = Math.abs(pz - wz);

          if (dx <= halfScaleX && dy <= halfScaleY + 0.8 && dz <= halfScaleZ) {
            isInWater = true;
            waterSurfaceY = Math.max(waterSurfaceY, wy + halfScaleY);
          }
        }
      }

      const followDistance = zoomEnabled ? THREE.MathUtils.clamp(zoom.current, min, max) : defaultDistance;
      if (!isCameraFixed) followCamera(camera, activeCameraMode, playerPos, followDistance, delta, playerBinding.body);

      // 3. Movement controls (always active during play simulation)
      const canMove = true;
      if (canMove) {
        const moveDir = new THREE.Vector3();

        // Project camera forward and right vectors onto horizontal XZ plane
        const camForward = new THREE.Vector3();
        camera.getWorldDirection(camForward);
        camForward.y = 0;
        if (camForward.lengthSq() < 0.0001) {
          const localUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
          camForward.copy(localUp);
          camForward.y = 0;
          if (camForward.lengthSq() < 0.0001) {
            camForward.set(0, 0, -1);
          }
        }
        camForward.normalize();

        const worldUp = new THREE.Vector3(0, 1, 0);
        const camRight = new THREE.Vector3();
        camRight.crossVectors(camForward, worldUp).normalize();

        const forwardInput = (playerKeys.w ? 1 : 0) - (playerKeys.s ? 1 : 0);
        const strafeInput = (playerKeys.d ? 1 : 0) - (playerKeys.a ? 1 : 0);

        if (activeCameraMode === 'side_scroll') {
          // In 2.5D Side-Scroller: A is Left (-X), D is Right (+X)
          moveDir.x = strafeInput;
        } else if (activeCameraMode === 'top_down' || activeCameraMode === 'isometric_brawl') {
          // Direct screen-space orthogonal/isometric navigation:
          // W = Up screen (-Z), S = Down screen (+Z), A = Left (-X), D = Right (+X)
          moveDir.z = -forwardInput;
          moveDir.x = strafeInput;
        } else {
          // 3D Perspective modes (third_person, first_person, shift_lock):
          // Forward/backward input aligns with camera horizontal forward vector
          // Strafe left/right input aligns with camera horizontal right vector
          moveDir.addScaledVector(camForward, forwardInput);
          moveDir.addScaledVector(camRight, strafeInput);
        }

        if (moveDir.lengthSq() > 0) {
          moveDir.normalize();
        }

        // --- DASH LOGIC ---
        const dashEnabled = characterActions.dashEnabled;
        const dashDistance = characterActions.dashDistance ?? 5.0;
        const dashCooldown = characterActions.dashCooldown ?? 1.0;
        const qPressed = playerKeys.q;
        const qNewlyPressed = qPressed && !lastQPressed.current;
        lastQPressed.current = qPressed;

        if (isPlaying && dashEnabled && qNewlyPressed && dashCooldownRemaining.current <= 0 && dashTimeLeft.current <= 0 && !isClimbing.current) {
          dashTimeLeft.current = 0.15; // 150ms dash duration
          dashDistanceRemaining.current = Math.max(0, dashDistance);
          dashCooldownRemaining.current = dashCooldown;
          if (moveDir.lengthSq() > 0) {
            dashDirection.current.copy(moveDir).normalize();
          } else {
            dashDirection.current.set(0, 0, 1).applyQuaternion(playerRotationQuat.current).normalize();
          }
        }

        // --- GROUNDED RAYCAST ---
        let isGrounded = false;
        let animationGrounded = false;
        if (world && rapier) {
          // Match the collider's foot even when width and height have different scales.
          const capsuleScaleY = playerObj?.scale[1] || 1;
          const capsuleRadius = .35 * Math.max(playerObj?.scale[0] || 1, playerObj?.scale[2] || 1);
          const capsuleFootOffset = .85 * capsuleScaleY - .5 * capsuleScaleY - capsuleRadius;
          const origin = { x: translation.x, y: translation.y + capsuleFootOffset + 0.1, z: translation.z };
          const ray = new rapier.Ray(origin, { x: 0, y: -1, z: 0 });
          const maxToi = 0.25;
          const hit = world.castRay(
            ray,
            maxToi,
            true,
            undefined,
            undefined,
            undefined,
            undefined,
            (collider) => {
              const parent = collider.parent();
              return !parent || parent.handle !== playerBinding.body.handle;
            }
          );
          isGrounded = hit !== null && playerBinding.body.linvel().y <= 0.1;
          // The existing longer probe still controls jump eligibility. Animation
          // landing requires contact near the capsule foot, rather than anticipation.
          // Downward solver corrections at the foot are still contact. Only an
          // upward launch should reject it; abs(vy) caused duplicate landings.
          animationGrounded = hit !== null && hit.timeOfImpact <= .12 && playerBinding.body.linvel().y < .5;
        } else {
          isGrounded = Math.abs(playerBinding.body.linvel().y) < 0.1;
          animationGrounded = isGrounded;
        }

        if (isGrounded) {
          jumpCount.current = 0;
        }

        // Shrink/restore the active Rapier capsule around its feet. Standing is
        // delayed until a full-height capsule has clear space above it.
        if (playerBinding.capsule && rapier) {
          const scaleY = Math.max(0.01, playerObj?.scale[1] || 1);
          const radius = 0.35 * Math.max(playerObj?.scale[0] || 1, playerObj?.scale[2] || 1);
          const standingHalfHeight = 0.5 * scaleY;
          const standingCenter = 0.85 * scaleY;
          const crouchHalfHeight = Math.max(0.02, 0.55 * scaleY - radius);
          const crouchCenter = crouchHalfHeight + radius;
          const wantsCrouch = characterActions.crouchEnabled && playerKeys.c;
          let canStand = true;
          if (!wantsCrouch && crouched.current && world) {
            const standingShape = new rapier.Capsule(standingHalfHeight, radius);
            const blocked = world.intersectionWithShape(
              { x: translation.x, y: translation.y + standingCenter + 0.02, z: translation.z },
              playerBinding.body.rotation(),
              standingShape,
              undefined,
              undefined,
              undefined,
              playerBinding.body,
            );
            canStand = blocked === null;
          }
          const nextCrouched = wantsCrouch || (crouched.current && !canStand);
          if (nextCrouched !== crouched.current) {
            crouched.current = nextCrouched;
            playerBinding.capsule.setHalfHeight(nextCrouched ? crouchHalfHeight : standingHalfHeight);
            playerBinding.capsule.setTranslationWrtParent({
              x: 0, y: nextCrouched ? crouchCenter : standingCenter, z: 0,
            });
          }
        }

        // --- LANDING AND FOOTSTEP AUDIO TRIGGER ---
        const landed = isGrounded && !wasGrounded.current;
        wasGrounded.current = isGrounded;

        if (landed && characterActions.footstepAudioEnabled) {
          playLandingSound(characterActions.footstepAudioUrl, playerNode);
        }

        if (isGrounded && moveDir.lengthSq() > 0 && characterActions.footstepAudioEnabled && dashTimeLeft.current <= 0 && !isClimbing.current) {
          const stepInterval = playerKeys.shift ? 0.28 : 0.38;
          footstepTimer.current += delta;
          if (footstepTimer.current >= stepInterval) {
            footstepTimer.current = 0;
            playProceduralFootstep(playerNode, characterActions.footstepAudioUrl);
          }
        } else {
          footstepTimer.current = 0;
        }

        // --- AUTO-CLIMB / MANTLE ---
        if (!characterActions.autoClimb) mantle.current = null;
        const forwardDir = moveDir.clone().setY(0);
        if (forwardDir.lengthSq() > 0) forwardDir.normalize();
        if (!mantle.current && characterActions.autoClimb && isGrounded && !crouched.current &&
            !playerKeys.space && forwardDir.lengthSq() > 0 && dashTimeLeft.current <= 0 &&
            world && rapier && playerBinding.capsule) {
          const scaleY = Math.max(0.01, playerObj?.scale[1] || 1);
          const radius = 0.35 * Math.max(playerObj?.scale[0] || 1, playerObj?.scale[2] || 1);
          const standingHalfHeight = 0.5 * scaleY;
          const standingCenter = 0.85 * scaleY;
          const wallOrigin = { x: translation.x, y: translation.y + 0.4 * scaleY, z: translation.z };
          const wallHit = world.castRay(
            new rapier.Ray(wallOrigin, { x: forwardDir.x, y: 0, z: forwardDir.z }),
            radius + 0.45,
            true,
            undefined, undefined, undefined, undefined,
            (collider) => collider.parent()?.handle !== playerBinding.body.handle,
          );
          if (wallHit) {
            const probeDistance = wallHit.timeOfImpact + radius + 0.12;
            const probeX = translation.x + forwardDir.x * probeDistance;
            const probeZ = translation.z + forwardDir.z * probeDistance;
            const probeY = translation.y + 1.8 * scaleY;
            const topHit = world.castRay(
              new rapier.Ray({ x: probeX, y: probeY, z: probeZ }, { x: 0, y: -1, z: 0 }),
              2.2 * scaleY,
              true,
              undefined, undefined, undefined, undefined,
              (collider) => collider.parent()?.handle !== playerBinding.body.handle,
            );
            if (topHit) {
              const topY = probeY - topHit.timeOfImpact;
              const rise = topY - translation.y;
              if (rise >= 0.18 * scaleY && rise <= 1.25 * scaleY) {
                const destination = new THREE.Vector3(probeX, topY + 0.025, probeZ);
                const standingShape = new rapier.Capsule(standingHalfHeight, radius);
                const occupied = world.intersectionWithShape(
                  { x: destination.x, y: destination.y + standingCenter + 0.02, z: destination.z },
                  playerBinding.body.rotation(),
                  standingShape,
                  undefined, undefined, undefined, playerBinding.body,
                );
                if (!occupied) {
                  mantle.current = {
                    from: new THREE.Vector3(translation.x, translation.y, translation.z),
                    to: destination,
                    elapsed: 0,
                    duration: 0.38 + rise * 0.08,
                    arc: Math.max(0.75 * scaleY, Math.min(1.2 * scaleY, rise * 0.75)),
                  };
                }
              }
            }
          }
        }
        if (mantle.current && world && playerBinding.capsule) {
          const action = mantle.current;
          action.elapsed = Math.min(action.duration, action.elapsed + Math.min(delta, 0.05));
          const t = action.elapsed / action.duration;
          // Lift clear before traversing the ledge face, then descend onto the
          // validated destination. A symmetric arc moved forward too early.
          const traverse = THREE.MathUtils.clamp((t - 0.32) / 0.68, 0, 1);
          const desired = action.from.clone().lerp(action.to, traverse);
          desired.y = THREE.MathUtils.lerp(action.from.y, action.to.y, t) + Math.sin(Math.PI * t) * action.arc;
          const currentCollider = playerBinding.capsule.translation();
          const bodyPos = playerBinding.body.translation();
          const localOffset = new THREE.Vector3(
            currentCollider.x - bodyPos.x, currentCollider.y - bodyPos.y, currentCollider.z - bodyPos.z,
          ).applyQuaternion(playerBinding.body.rotation());
          const currentShapePos = { x: currentCollider.x, y: currentCollider.y, z: currentCollider.z };
          const nextShapePos = desired.clone().add(localOffset);
          const stepTime = Math.max(0.001, Math.min(delta, 0.05));
          const sweep = (world as any).castShape(
            { x: currentShapePos.x, y: currentShapePos.y + 0.02, z: currentShapePos.z },
            playerBinding.capsule.rotation(),
            {
              x: (nextShapePos.x - currentShapePos.x) / stepTime,
              y: (nextShapePos.y - currentShapePos.y) / stepTime,
              z: (nextShapePos.z - currentShapePos.z) / stepTime,
            },
            playerBinding.capsule.shape,
            stepTime,
            true,
            undefined, undefined, undefined, playerBinding.body,
          );
          if (sweep) {
            mantle.current = null;
          } else {
            playerBinding.body.setTranslation({ x: desired.x, y: desired.y, z: desired.z }, true);
            playerBinding.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
            if (t >= 1) mantle.current = null;
          }
        }
        isClimbing.current = mantle.current !== null;

        // --- VELOCITY DETERMINATION ---
        let targetVelX = 0;
        let targetVelY = playerBinding.body.linvel().y;
        let targetVelZ = 0;
        let jumpAccepted = false;
        let autoJumpDebug: Record<string, unknown> = { enabled: !!characterActions.autoJump, grounded: isGrounded };
        let dashSweepDebug: Record<string, unknown> | null = null;

        if (dashTimeLeft.current > 0) {
          const dashDurationRemaining = Math.max(0.001, dashTimeLeft.current);
          const dashStepTime = Math.max(0, Math.min(delta, dashDurationRemaining));
          const requestedStep = Math.min(
            dashDistanceRemaining.current,
            dashDistanceRemaining.current * dashStepTime / dashDurationRemaining,
          );
          dashTimeLeft.current = Math.max(0, dashTimeLeft.current - delta);
          let safeDashDistance = requestedStep;
          if (world && playerBinding.capsule && rapier) {
            const dashStepSpeed = dashStepTime > 0 ? requestedStep / dashStepTime : 0;
            const sweepPosition = playerBinding.capsule.translation();
            const sweepOrigin = { x: sweepPosition.x, y: sweepPosition.y + 0.02, z: sweepPosition.z };
            const sweepVelocity = {
              x: dashDirection.current.x * dashStepSpeed,
              y: 0,
              z: dashDirection.current.z * dashStepSpeed,
            };
            const castDashSweep = (excludeCollider?: any) => (world as any).castShape(
              sweepOrigin,
              playerBinding.capsule!.rotation(),
              sweepVelocity,
              playerBinding.capsule!.shape,
              Math.max(0.001, dashStepTime),
              true,
              undefined,
              undefined,
              excludeCollider,
              playerBinding.body,
            );
            let shapeHit = castDashSweep();
            let ignoredParallelContacts = 0;
            // A grounded capsule can begin a horizontal cast touching the floor.
            // Skip only horizontal contact planes (parallel to travel), then cast
            // again so a wall behind that support surface still blocks the dash.
            while (shapeHit && ignoredParallelContacts < 8 && Math.abs(shapeHit.normal2?.y ?? 0) > 0.7) {
              ignoredParallelContacts++;
              shapeHit = castDashSweep(shapeHit.collider);
            }
            if (shapeHit) {
              const toi = Number(shapeHit.toi ?? shapeHit.time_of_impact ?? shapeHit.timeOfImpact);
              const hitBody = shapeHit.collider?.parent?.();
              dashSweepDebug = {
                toi,
                colliderId: hitBody?.userData?.id ?? null,
                colliderName: hitBody?.userData?.name ?? null,
                colliderHandle: shapeHit.collider?.handle ?? null,
                normal: shapeHit.normal2 ?? null,
                sweepPosition,
                ignoredParallelContacts,
              };
              if (Number.isFinite(toi)) {
                safeDashDistance = Math.max(0, Math.min(requestedStep, toi * dashStepSpeed - 0.03));
              }
            }
          }
          const bodyPosition = playerBinding.body.translation();
          playerBinding.body.setTranslation({
            x: bodyPosition.x + dashDirection.current.x * safeDashDistance,
            y: bodyPosition.y,
            z: bodyPosition.z + dashDirection.current.z * safeDashDistance,
          }, true);
          dashDistanceRemaining.current = Math.max(0, dashDistanceRemaining.current - safeDashDistance);
          if (safeDashDistance + 0.001 < requestedStep) dashTimeLeft.current = 0;
          targetVelX = 0;
          targetVelZ = 0;
          targetVelY = playerBinding.body.linvel().y;
        } else if (isClimbing.current) {
          targetVelY = 0;
          targetVelX = 0;
          targetVelZ = 0;
        } else {
          const crouching = crouched.current;
          const walkSpeed = playerMoveSpeed(playerObj?.walkSpeed, DEFAULT_PLAYER_WALK_SPEED);
          const runSpeed = playerMoveSpeed(playerObj?.runSpeed, DEFAULT_PLAYER_RUN_SPEED);
          const speed = isInWater
            ? 3.0
            : crouching
              ? walkSpeed * 0.5
              : (characterActions.sprintEnabled && playerKeys.shift && moveDir.lengthSq() > 0)
                ? runSpeed
                : walkSpeed;
          targetVelX = moveDir.x * speed;
          targetVelZ = moveDir.z * speed;

          const playerMesh = getPlayerNode();

          if (activeCameraMode === 'shift_lock' || activeCameraMode === 'first_person') {
            const forward = new THREE.Vector3();
            camera.getWorldDirection(forward);
            forward.y = 0;
            if (forward.lengthSq() > 0.0001) {
              forward.normalize();
              const angle = Math.atan2(forward.x, forward.z);
              const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
              playerRotationQuat.current.slerp(q, Math.min(1.0, delta * 20.0));
              if (playerMesh && playerMesh !== camera) {
                applyOrientationOffset(playerMesh, playerRotationQuat.current);
              }
            }
          } else if (activeCameraMode === 'side_scroll') {
            // Face left (-X) or right (+X)
            if (moveDir.x > 0.05) {
              const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI * 0.5);
              playerRotationQuat.current.slerp(q, Math.min(1.0, delta * 20.0));
              if (playerMesh && playerMesh !== camera) {
                applyOrientationOffset(playerMesh, playerRotationQuat.current);
              }
            } else if (moveDir.x < -0.05) {
              const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI * 0.5);
              playerRotationQuat.current.slerp(q, Math.min(1.0, delta * 20.0));
              if (playerMesh && playerMesh !== camera) {
                applyOrientationOffset(playerMesh, playerRotationQuat.current);
              }
            }
          } else if (moveDir.lengthSq() > 0.0001) {
            const angle = Math.atan2(moveDir.x, moveDir.z);
            const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
            playerRotationQuat.current.slerp(q, Math.min(1.0, delta * 15.0));
            if (playerMesh && playerMesh !== camera) {
              applyOrientationOffset(playerMesh, playerRotationQuat.current);
            }
          } else {
            if (playerMesh && playerMesh !== camera) {
              applyOrientationOffset(playerMesh, playerRotationQuat.current);
            }
          }

          const spacePressedThisFrame = playerKeys.space || (activeCameraMode === 'side_scroll' && playerKeys.w);
          const spaceNewlyPressed = spacePressedThisFrame && !lastSpacePressed.current;
          lastSpacePressed.current = spacePressedThisFrame;

          if (isInWater) {
            const targetSurfaceY = waterSurfaceY - 0.4;
            if (playerKeys.space) {
              targetVelY = 3.0; // Swim up
            } else if (playerPos.y < targetSurfaceY) {
              // Float up to surface
              const floatForce = (targetSurfaceY - playerPos.y) * 4.0;
              targetVelY = Math.min(2.0, targetVelY + floatForce * delta * 8.0);
            } else {
              // Sinking damping
              if (targetVelY < -1.0) targetVelY = -1.0;
            }
          } else {
            if (!characterActions.autoJump || moveDir.lengthSq() < 0.001) autoJumpLatched.current = false;
            if (!crouching && !isClimbing.current && characterActions.autoJump && isGrounded &&
                moveDir.lengthSq() > 0 && jumpCooldown.current <= 0 && world && rapier) {
              const scaleY = Math.max(0.01, playerObj?.scale[1] || 1);
              const radius = 0.35 * Math.max(playerObj?.scale[0] || 1, playerObj?.scale[2] || 1);
              const jumpPower = Number.isFinite(playerObj?.jumpHeight) ? playerObj!.jumpHeight! : DEFAULT_PLAYER_JUMP_POWER;
              const jumpVelocity = playerJumpVelocity(jumpPower);
              const gravityMagnitude = Math.max(0.01, Math.abs(resolveWorldGravity(environment.gravity)));
              const maxRise = (jumpVelocity * jumpVelocity) / (2 * gravityMagnitude);
              const rayDir = { x: moveDir.x, y: 0, z: moveDir.z };
              const rayFilter = (collider: any) => collider.parent()?.handle !== playerBinding.body.handle;
              const kneeHit = world.castRay(
                new rapier.Ray({ x: translation.x, y: translation.y + 0.32 * scaleY, z: translation.z }, rayDir),
                radius + 0.5 * scaleY,
                true, undefined, undefined, undefined, undefined, rayFilter,
              );
              autoJumpDebug = {
                enabled: true, grounded: isGrounded, latched: autoJumpLatched.current,
                kneeHit: !!kneeHit, distance: kneeHit?.timeOfImpact ?? null,
                radius, scaleY, jumpVelocity, maxRise,
              };
              if (!kneeHit && isGrounded) autoJumpLatched.current = false;
              if (kneeHit) {
                const obstacleDistance = kneeHit.timeOfImpact;
                const headHit = world.castRay(
                  new rapier.Ray({ x: translation.x, y: translation.y + 1.25 * scaleY, z: translation.z }, rayDir),
                  obstacleDistance + 0.08,
                  true, undefined, undefined, undefined, undefined, rayFilter,
                );
                const overheadHit = world.castRay(
                  new rapier.Ray({ x: translation.x, y: translation.y + 1.25 * scaleY, z: translation.z }, { x: 0, y: 1, z: 0 }),
                  Math.max(0.2, maxRise - 0.12),
                  true, undefined, undefined, undefined, undefined, rayFilter,
                );
                let obstacleHalfLength = 0.3 * scaleY;
                const extents = kneeHit.collider?.halfExtents?.();
                if (extents) {
                  const rotation = kneeHit.collider.rotation();
                  const localDirection = new THREE.Vector3(rayDir.x, 0, rayDir.z).applyQuaternion(
                    new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w).invert(),
                  );
                  obstacleHalfLength =
                    Math.abs(localDirection.x) * extents.x + Math.abs(localDirection.z) * extents.z;
                }
                // The destination must clear the far face by a full player
                // radius. Using only the near-ray distance lands inside blocks.
                const landingDistance = obstacleDistance + obstacleHalfLength * 2 + radius + 0.2 * scaleY;
                const landingRayY = translation.y + maxRise + 0.5 * scaleY;
                const landingHit = world.castRay(
                  new rapier.Ray({ x: translation.x + rayDir.x * landingDistance, y: landingRayY, z: translation.z + rayDir.z * landingDistance },
                    { x: 0, y: -1, z: 0 }),
                  maxRise + 1.2 * scaleY,
                  true, undefined, undefined, undefined, undefined, rayFilter,
                );
                Object.assign(autoJumpDebug, {
                  headHit: !!headHit, overheadHit: !!overheadHit,
                  landingHit: !!landingHit, landingDistance,
                });
                if (!headHit && !overheadHit && landingHit) {
                  const landingY = landingRayY - landingHit.timeOfImpact;
                  const rise = landingY - translation.y;
                  const standingShape = new rapier.Capsule(0.5 * scaleY, radius);
                  const destinationBlocked = world.intersectionWithShape(
                    {
                      x: translation.x + rayDir.x * landingDistance,
                      y: landingY + 0.85 * scaleY + 0.02,
                      z: translation.z + rayDir.z * landingDistance,
                    },
                    playerBinding.body.rotation(),
                    standingShape,
                    undefined, undefined, undefined, playerBinding.body,
                  );
                  Object.assign(autoJumpDebug, { landingY, rise, destinationBlocked: !!destinationBlocked });
                  if (!autoJumpLatched.current && jumpVelocity > 0 && rise >= -0.25 * scaleY && rise <= Math.min(0.8 * scaleY, maxRise * 0.7) &&
                      !destinationBlocked) {
                    targetVelY = jumpVelocity;
                    jumpAccepted = true;
                    jumpCooldown.current = 0.35;
                    jumpCount.current = 1;
                    autoJumpLatched.current = true;
                  } else {
                    autoJumpLatched.current = true;
                  }
                } else if (headHit || overheadHit) {
                  autoJumpLatched.current = true;
                }
              }
            }

            if (!crouching && !jumpAccepted && spaceNewlyPressed && jumpCooldown.current <= 0) {
              const jumpVelocity = playerJumpVelocity(Number.isFinite(playerObj?.jumpHeight) ? playerObj!.jumpHeight! : DEFAULT_PLAYER_JUMP_POWER);
              if (isGrounded) {
              if (jumpVelocity > 0) {
                targetVelY = jumpVelocity;
                jumpAccepted = true;
                jumpCooldown.current = 0.2;
                jumpCount.current = 1;
              }
              } else if (characterActions.doubleJump && jumpCount.current === 1) {
              if (jumpVelocity > 0) {
                targetVelY = jumpVelocity;
                jumpAccepted = true;
                jumpCooldown.current = 0.2;
                jumpCount.current = 2;
              }
              }
            }
          }
        }

        // Read the simulated horizontal result before issuing this frame's command.
        // A wall can block movement even while intent remains nonzero.
        const actualVelocity = playerBinding.body.linvel();
        playerBinding.body.setLinvel({
          x: targetVelX,
          y: targetVelY,
          z: targetVelZ
        }, true);

        // --- ANIMATION STATE SYNCHRONIZATION ---
        const landingClip = resolveLandingClip(playerObj, loadedAnimationsRegistry[playerObj?.id ?? ''] ?? []);
        const landingSpeed = landingClip && playerObj?.animationConfigs?.[landingClip.name]?.timeScale;
        const transition = airborneAnimation.current.update({ grounded: animationGrounded,
          verticalSpeed: actualVelocity.y, horizontalSpeed: Math.hypot(actualVelocity.x, actualVelocity.z),
          input: moveDir.lengthSq() > 0, sprint: characterActions.sprintEnabled && playerKeys.shift && !crouched.current,
          climbing: isClimbing.current, dashing: dashTimeLeft.current > 0, swimming: isInWater,
          crouching: crouched.current,
          jumpAccepted, delta, landingDuration: landingClip ? landingClip.duration / Math.max(.01, landingSpeed ?? 1) : 0 });
        const nextAnimState = transition.role;
        const current = useStore.getState();
        if (current.playerAnimationState !== nextAnimState || current.playerAnimationEvent !== transition.event)
          useStore.setState({ playerAnimationState: nextAnimState, playerAnimationEvent: transition.event });
        if ((window as any).__STELLAR_ANIMATION_DEBUG__) scene.userData.characterMovement = {
          objectId: playerObj?.id, keys: { ...playerKeys }, grounded: isGrounded, intent: moveDir.toArray(),
          velocity: [actualVelocity.x, actualVelocity.y, actualVelocity.z], role: nextAnimState,
          jumpAccepted, animationGrounded, phase: airborneAnimation.current.phase,
          landed: transition.landed, event: transition.event, rigidBody: playerBinding.body, world,
          walkSpeed: playerObj?.walkSpeed ?? 5, runSpeed: playerObj?.runSpeed ?? 10,
          jumpPower: playerObj?.jumpHeight ?? 15, crouched: crouched.current,
          capsuleHalfHeight: playerBinding.capsule?.halfHeight?.() ?? null,
          dashActive: dashTimeLeft.current > 0, dashCooldown: dashCooldownRemaining.current,
          mantleActive: mantle.current !== null, jumpCount: jumpCount.current,
          autoJump: autoJumpDebug,
          dashSweep: dashSweepDebug,
          heading: playerRotationQuat.current.toArray(), body: playerBinding.body.rotation(),
          camera: camera.quaternion.toArray(), position: playerBinding.body.translation() };

      } else {
        const currentVel = playerBinding.body.linvel();
        playerBinding.body.setLinvel({
          x: 0,
          y: currentVel.y,
          z: 0
        }, true);
        useStore.getState().setPlayerAnimationState('idle');
      }
    } else if (isPlaying) {
      const playerMesh = getPlayerNode();
      if (playerMesh && playerMesh !== camera) {
        // Fallback kinematic movement if rigid body is initializing
        const d = Math.min(delta, 0.1);
        const speed = playerKeys.shift && characterActions.sprintEnabled
          ? playerMoveSpeed(playerObj?.runSpeed, DEFAULT_PLAYER_RUN_SPEED)
          : playerMoveSpeed(playerObj?.walkSpeed, DEFAULT_PLAYER_WALK_SPEED);
        const camForward = new THREE.Vector3();
        camera.getWorldDirection(camForward);
        camForward.y = 0;
        if (camForward.lengthSq() < 0.0001) {
          camForward.set(0, 0, -1);
        }
        camForward.normalize();

        const worldUp = new THREE.Vector3(0, 1, 0);
        const camRight = new THREE.Vector3();
        camRight.crossVectors(camForward, worldUp).normalize();

        const forwardInput = (playerKeys.w ? 1 : 0) - (playerKeys.s ? 1 : 0);
        const strafeInput = (playerKeys.d ? 1 : 0) - (playerKeys.a ? 1 : 0);

        const moveDir = new THREE.Vector3();
        if (activeCameraMode === 'side_scroll') {
          moveDir.x = strafeInput;
        } else if (activeCameraMode === 'top_down' || activeCameraMode === 'isometric_brawl') {
          moveDir.z = -forwardInput;
          moveDir.x = strafeInput;
        } else {
          moveDir.addScaledVector(camForward, forwardInput);
          moveDir.addScaledVector(camRight, strafeInput);
        }

        if (moveDir.lengthSq() > 0.0001) {
          moveDir.normalize();
          playerMesh.position.x += moveDir.x * speed * d;
          playerMesh.position.z += moveDir.z * speed * d;
          const angle = Math.atan2(moveDir.x, moveDir.z);
          const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
          playerRotationQuat.current.slerp(q, Math.min(1.0, delta * 15.0));
          applyOrientationOffset(playerMesh, playerRotationQuat.current);
          useStore.getState().setPlayerAnimationState(
            characterActions.crouchEnabled && playerKeys.c ? 'crouch_walk' : (characterActions.sprintEnabled && playerKeys.shift ? 'sprint' : 'walk')
          );
        } else {
          useStore.getState().setPlayerAnimationState('idle');
        }
      } else {
        if (!locked) return;
        const d = Math.min(delta, 0.1);
        const speed = playerKeys.shift ? 25.0 : 15.0;

        velocity.current.x -= velocity.current.x * 10.0 * d;
        velocity.current.z -= velocity.current.z * 10.0 * d;
        velocity.current.y += resolveWorldGravity(environment.gravity) * d;

        direction.current.z = Number(playerKeys.w) - Number(playerKeys.s);
        direction.current.x = Number(playerKeys.d) - Number(playerKeys.a);
        direction.current.normalize();

        if (playerKeys.w || playerKeys.s) velocity.current.z -= direction.current.z * speed * d;
        if (playerKeys.a || playerKeys.d) velocity.current.x += direction.current.x * speed * d;

        camera.translateX(velocity.current.x * d);
        camera.translateZ(velocity.current.z * d);
        camera.position.y += velocity.current.y * d;

        if (camera.position.y < 1.6) {
          velocity.current.y = 0;
          camera.position.y = 1.6;
          if (playerKeys.space) {
            velocity.current.y = 15;
          }
        }
      }
    }
  }, -1);

  return requiresPointerLock ? (
    <PointerLockControls selector="[data-stellar-viewport] canvas" onLock={handleLock} onUnlock={handleUnlock} />
  ) : null;
}
