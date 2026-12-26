import { scriptMode } from '../../utils/scriptMode';
import React, { Suspense, useRef, useMemo, useEffect, useCallback } from 'react';
import { useFrame } from '@react-three/fiber';
import { modelOrientationOffset } from '../../utils/characterAnimation';
import { Outlines } from '@react-three/drei';
import type { SimulationBodies } from './Simulation';
import { Geometry, Base, Addition, Subtraction, Intersection } from '@react-three/csg';
import { useStore, SceneObject } from '../../store/useStore';
import { CollisionEventBroker } from '../../physics/CollisionEventBroker';
import { isSunObject, isMoonObject } from '../../utils/celestialCycle';
import { calculateEntityTerrainTargetY, getTerrainSurfaceNormal } from '../../physics/TerrainFollowingController';
import { useAssetStore } from '../../store/useAssetStore';
import * as THREE from 'three';
import { ModelErrorBoundary, useAnimationRoot, GltfModel, FbxModel, ObjModel, isObjFormat, isFbxFormat } from './ModelLoader';
import { GizmoWrapper } from './SelectionTools';
import { CustomMaterial } from './Materials';
import { PrimitiveMeshNode, renderGeometry } from './PrimitiveMesh';
import { compiledScripts, failedScripts } from './ScriptCache';
import { ParticleEmitter } from './ParticleEmitter';
import { playerBinding } from './PlayerBinding';

// Module-scoped scratch objects for zero-allocation per-frame physics & behavior updates
const _tempTranslation = { x: 0, y: 0, z: 0 };
const _tempQuat = new THREE.Quaternion();
const _tempDeltaQuat = new THREE.Quaternion();
const _tempAxisY = new THREE.Vector3(0, 1, 0);
const _tempEulerA = new THREE.Euler();
const _tempEulerB = new THREE.Euler();
const _tempQuatA = new THREE.Quaternion();
const _tempQuatB = new THREE.Quaternion();
const _tempVecA = new THREE.Vector3();
const _tempVecB = new THREE.Vector3();
const _tempUpVector = new THREE.Vector3(0, 1, 0);

export const SceneNode = React.memo(function SceneNode({
  obj,
  isSelected,
  setOrbitEnabled,
  bodies,
  isCSGChild = false,
}: {
  obj: SceneObject;
  isSelected: boolean;
  setOrbitEnabled: (v: boolean) => void;
  bodies?: SimulationBodies;
  isCSGChild?: boolean;
}) {
  const ref = useRef<any>(null);
  const initialPos = useRef(obj.position);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const updateObject = useStore((state) => state.updateObject);
  const transformMode = useStore((state) => state.transformMode);
  const selectObject = useStore((state) => state.selectObject);
  const snapGrid = useStore((state) => state.snapGrid);
  const showOverlays = useStore((state) => state.showOverlays);
  const snapValue = useStore((state) => state.snapValue);
  const showEmitters = useStore((state) => state.showEmitters);
  const selectedIds = useStore((state) => state.selectedIds);
  const activeTool = useStore((state) => state.activeTool);
  const facialWizardActive = useStore((state) => state.facialWizardState.active);

  const objects = useStore((state) => state.objects);
  const assets = useAssetStore((state) => state.assets);
  const children = useMemo(() => objects.filter((o) => o.parentId === obj.id), [objects, obj.id]);
  const isPlaying = !!bodies;

  // Eagerly compile custom scripts outside of the render loop with cleanup
  useEffect(() => {
    if (!obj.scripts || obj.scripts.length === 0) return;
    obj.scripts.forEach((scriptId) => {
      const script = assets.find((a) => a.id === scriptId);
      if (script?.content && (!scriptMode(script) || scriptMode(script) === 'javascript')) {
        try {
          const fn = new Function('self', 'delta', script.content);
          compiledScripts.set(scriptId, fn);
          failedScripts.delete(scriptId); // Reset blacklisting when script is updated/recompiled
        } catch (e: any) {
          failedScripts.add(scriptId);
          compiledScripts.delete(scriptId);
          console.error(`[Script Compile Error] ${scriptId}:`, e.message);
        }
      } else {
        compiledScripts.delete(scriptId);
        failedScripts.delete(scriptId);
      }
    });

    return () => {
      // Cleanup scripts that are no longer referenced by any scene objects
      const allObjects = useStore.getState().objects;
      const referencedScripts = new Set<string>();
      for (const otherObj of allObjects) {
        if (otherObj.id !== obj.id && otherObj.scripts) {
          for (const sId of otherObj.scripts) referencedScripts.add(sId);
        }
      }
      if (obj.scripts) {
        for (const sId of obj.scripts) {
          if (!referencedScripts.has(sId)) {
            compiledScripts.delete(sId);
            failedScripts.delete(sId);
          }
        }
      }
    };
  }, [obj.scripts, obj.id, assets]);

  // Ensure floors/walls and the active character under starter_player always enter physics simulation
  const activePlayerId = useStore((state) => state.activePlayerId);
  const isPlayer = useMemo(() => {
    if (activePlayerId) return obj.id === activePlayerId;
    if (obj.parentId === 'starter_player') {
      const firstStarterChild = objects.find((o) => o.parentId === 'starter_player' && o.type !== 'script');
      return firstStarterChild?.id === obj.id;
    }
    return obj.id === 'obj_player';
  }, [obj.id, obj.parentId, activePlayerId, objects]);

  const hasPhysics = (obj.physics && obj.physics !== 'none') || obj.anchored || isPlayer;
  const isSimulating = isPlaying && hasPhysics;

  const ownedRigidBody = useRef<any>(null);
  const handleRigidBodyRef = useCallback((node: any) => {
    const previous = ownedRigidBody.current;
    ownedRigidBody.current = node;
    ref.current = node;
    if (isPlayer) {
      if (node && typeof node.translation === 'function') {
        playerBinding.body = node;
      } else if (!node && playerBinding.body === previous) playerBinding.body = null;
    }
  }, [isPlayer]);

  useAnimationRoot(!obj.url && (obj.type === 'mesh' || obj.type === 'csg') ? obj.id : undefined, ref);
  const handleGroupRef = useCallback((node: any) => {
    if (!isSimulating) {
      ref.current = node;
    }
  }, [isSimulating]);

  useFrame((state, delta) => {
    const isPaused = useStore.getState().isPaused;
    if (!isPlaying || isPaused || !ref.current) return;
    if (isSimulating) {
      if (obj.behavior === 'spin') {
        const r = ref.current.rotation();
        _tempQuat.set(r.x, r.y, r.z, r.w);
        _tempDeltaQuat.setFromAxisAngle(_tempAxisY, delta);
        _tempQuat.multiply(_tempDeltaQuat);
        if (typeof ref.current.setNextKinematicRotation === 'function') {
          ref.current.setNextKinematicRotation(_tempQuat);
        } else {
          ref.current.setRotation(_tempQuat, true);
        }
      } else if (obj.behavior === 'float') {
        const t = ref.current.translation();
        const newY = initialPos.current[1] + Math.sin(state.clock.elapsedTime * 2 + obj.position[0]) * 0.5;
        _tempTranslation.x = t.x;
        _tempTranslation.y = newY;
        _tempTranslation.z = t.z;
        if (typeof ref.current.setNextKinematicTranslation === 'function') {
          ref.current.setNextKinematicTranslation(_tempTranslation);
        } else {
          ref.current.setTranslation(_tempTranslation, true);
        }
      } else if (obj.behavior === 'buoyancy') {
        const t = ref.current.translation();
        const time = state.clock.elapsedTime;
        const speed = 1.5;
        const phase = obj.position[0] * 0.5 + obj.position[2] * 0.5;
        const newY = initialPos.current[1] + Math.sin(time * speed + phase) * 0.2;
        _tempTranslation.x = t.x;
        _tempTranslation.y = newY;
        _tempTranslation.z = t.z;
        if (typeof ref.current.setNextKinematicTranslation === 'function') {
          ref.current.setNextKinematicTranslation(_tempTranslation);
        } else {
          ref.current.setTranslation(_tempTranslation, true);
        }

        const pitch = Math.sin(time * speed * 0.8 + phase) * 0.05;
        const roll = Math.cos(time * speed * 0.6 + phase + 1.0) * 0.05;
        _tempEulerA.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
        _tempEulerB.set(pitch, 0, roll);
        _tempQuatA.setFromEuler(_tempEulerA);
        _tempQuatB.setFromEuler(_tempEulerB);
        _tempQuatA.multiply(_tempQuatB);
        if (typeof ref.current.setNextKinematicRotation === 'function') {
          ref.current.setNextKinematicRotation(_tempQuatA);
        } else {
          ref.current.setRotation(_tempQuatA, true);
        }
      } else if (obj.behavior === 'follow' || obj.behavior === 'patrol' || obj.behavior === 'wander' || obj.terrainFollowing) {
        const t = ref.current.translation();
        let targetX = t.x;
        let targetZ = t.z;

        if (obj.behavior === 'follow') {
          _tempVecA.copy(state.camera.position);
          _tempVecB.set(t.x, t.y, t.z);
          _tempVecB.lerp(_tempVecA, delta * 1.5);
          targetX = _tempVecB.x;
          targetZ = _tempVecB.z;
        } else if (obj.behavior === 'patrol') {
          const time = state.clock.elapsedTime * 0.8;
          targetX = initialPos.current[0] + Math.sin(time) * 8.0;
          targetZ = initialPos.current[2] + Math.cos(time) * 8.0;
        } else if (obj.behavior === 'wander') {
          const time = state.clock.elapsedTime * 0.4;
          targetX = initialPos.current[0] + Math.sin(time) * 6.0;
          targetZ = initialPos.current[2] + Math.sin(time * 1.7) * 6.0;
        }

        const terrainTargetY = calculateEntityTerrainTargetY(
          obj,
          targetX,
          targetZ,
          objects,
          obj.terrainOffset || 0
        );

        const lerpSpeed = obj.terrainLerpSpeed || 10.0;
        const newY = THREE.MathUtils.lerp(t.y, terrainTargetY, Math.min(1.0, delta * lerpSpeed));

        _tempTranslation.x = targetX;
        _tempTranslation.y = newY;
        _tempTranslation.z = targetZ;

        if (typeof ref.current.setNextKinematicTranslation === 'function') {
          ref.current.setNextKinematicTranslation(_tempTranslation);
        } else {
          ref.current.setTranslation(_tempTranslation, true);
        }

        if (obj.terrainAlignNormal) {
          const normal = getTerrainSurfaceNormal(targetX, targetZ, objects, 0.5, _tempAxisY);
          _tempQuatA.setFromUnitVectors(_tempUpVector, normal);
          if (typeof ref.current.setNextKinematicRotation === 'function') {
            ref.current.setNextKinematicRotation(_tempQuatA);
          } else {
            ref.current.setRotation(_tempQuatA, true);
          }
        }
      }
    } else {
      if (obj.behavior === 'spin') {
        ref.current.rotation.y += delta;
        ref.current.rotation.x += delta * 0.5;
      } else if (obj.behavior === 'float') {
        ref.current.position.y = initialPos.current[1] + Math.sin(state.clock.elapsedTime * 2 + obj.position[0]) * 0.5;
      } else if (obj.behavior === 'buoyancy') {
        const time = state.clock.elapsedTime;
        const speed = 1.5;
        const phase = obj.position[0] * 0.5 + obj.position[2] * 0.5;
        ref.current.position.y = initialPos.current[1] + Math.sin(time * speed + phase) * 0.2;

        const pitch = Math.sin(time * speed * 0.8 + phase) * 0.05;
        const roll = Math.cos(time * speed * 0.6 + phase + 1.0) * 0.05;
        _tempEulerA.set(obj.rotation[0], obj.rotation[1], obj.rotation[2]);
        _tempEulerB.set(pitch, 0, roll);
        _tempQuatA.setFromEuler(_tempEulerA);
        _tempQuatB.setFromEuler(_tempEulerB);
        _tempQuatA.multiply(_tempQuatB);
        ref.current.rotation.setFromQuaternion(_tempQuatA);
      } else if (obj.userData?.isEyeSphere) {
        const parentObj = objects.find((o) => o.id === obj.parentId);
        if (parentObj?.eyeRigProps?.lookAtMode === 'camera') {
          _tempVecA.setFromMatrixPosition(state.camera.matrixWorld);
          ref.current.lookAt(_tempVecA);
        }
      } else if (obj.behavior === 'follow' || obj.behavior === 'patrol' || obj.behavior === 'wander' || obj.terrainFollowing) {
        let targetX = ref.current.position.x;
        let targetZ = ref.current.position.z;

        if (obj.behavior === 'follow') {
          _tempVecA.copy(state.camera.position);
          _tempVecA.y = ref.current.position.y;
          ref.current.position.lerp(_tempVecA, delta * 1.5);
          targetX = ref.current.position.x;
          targetZ = ref.current.position.z;
          ref.current.lookAt(_tempVecA.x, ref.current.position.y, _tempVecA.z);
        } else if (obj.behavior === 'patrol') {
          const time = state.clock.elapsedTime * 0.8;
          targetX = initialPos.current[0] + Math.sin(time) * 8.0;
          targetZ = initialPos.current[2] + Math.cos(time) * 8.0;
          ref.current.position.x = targetX;
          ref.current.position.z = targetZ;
        } else if (obj.behavior === 'wander') {
          const time = state.clock.elapsedTime * 0.4;
          targetX = initialPos.current[0] + Math.sin(time) * 6.0;
          targetZ = initialPos.current[2] + Math.sin(time * 1.7) * 6.0;
          ref.current.position.x = targetX;
          ref.current.position.z = targetZ;
        }

        const terrainTargetY = calculateEntityTerrainTargetY(
          obj,
          targetX,
          targetZ,
          objects,
          obj.terrainOffset || 0
        );

        const lerpSpeed = obj.terrainLerpSpeed || 10.0;
        ref.current.position.y = THREE.MathUtils.lerp(ref.current.position.y, terrainTargetY, Math.min(1.0, delta * lerpSpeed));

        if (obj.terrainAlignNormal) {
          const normal = getTerrainSurfaceNormal(targetX, targetZ, objects, 0.5, _tempAxisY);
          _tempQuatA.setFromUnitVectors(_tempUpVector, normal);
          ref.current.quaternion.slerp(_tempQuatA, Math.min(1.0, delta * 5.0));
        }
      }
    }

    if (obj.scripts && obj.scripts.length > 0) {
      obj.scripts.forEach((scriptId) => {
        if (failedScripts.has(scriptId)) return;
        const fn = compiledScripts.get(scriptId);
        if (fn) {
          try {
            fn(ref.current, delta);
          } catch (e: any) {
            failedScripts.add(scriptId);
            console.error(`[Script Runtime Error] Script "${scriptId}" failed and was paused:`, e.message);
          }
        }
      });
    }
  });

  const groupContent = (
    <group
      ref={handleGroupRef}
      name={obj.id}
      visible={obj.visible !== false}
      userData={{ id: obj.id, name: obj.name, spatialRoot: true }}
      position={isSimulating ? [0, 0, 0] : obj.position}
      rotation={isSimulating ? [0, isPlayer ? modelOrientationOffset(obj) * THREE.MathUtils.DEG2RAD : 0, 0] : [
        obj.rotation[0],
        obj.rotation[1] + (isPlayer ? modelOrientationOffset(obj) * THREE.MathUtils.DEG2RAD : 0),
        obj.rotation[2]
      ]}
      scale={obj.scale}
      onPointerDown={(e) => {
        if (e.button === 0 && !obj.locked) {
          e.stopPropagation();
          selectObject(obj.id);
        }
        if (e.button === 2) {
          dragStartRef.current = { x: e.clientX, y: e.clientY };
        }
      }}
      onContextMenu={(e) => {
        e.stopPropagation();

        if (dragStartRef.current) {
          const deltaX = Math.abs(e.clientX - dragStartRef.current.x);
          const deltaY = Math.abs(e.clientY - dragStartRef.current.y);
          const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
          dragStartRef.current = null;
          if (distance > 5) {
            return;
          }
        }

        selectObject(obj.id);
        useStore.getState().openContextMenu(e.clientX, e.clientY, 'viewport', obj.id);
      }}
    >
      <>
        {!isObjFormat(obj) && !isFbxFormat(obj) && !['gltf', 'obj', 'fbx', 'light', 'group', 'csg', 'script', 'texture', 'decal', 'motor6d', 'SUN', 'MOON', 'empty', 'helper'].includes(obj.type) && !obj.url && !obj.userData?.isFacialMarker && (() => {
          const isParticle = ['tornado', 'smoke', 'water', 'sparks', 'fire'].includes(obj.type) || ['tornado', 'smoke', 'water', 'sparks', 'fire'].includes(obj.geometry || '');
          return (
            isParticle ? (
              <ParticleEmitter type={['tornado', 'smoke', 'water', 'sparks', 'fire'].includes(obj.type) ? obj.type : (obj.geometry || '')} isPlaying={isPlaying} particleProps={obj.particleProps} />
            ) : (
              <PrimitiveMeshNode
                obj={obj}
                isPlaying={isPlaying}
                isSelected={isSelected}
                showOverlays={showOverlays}
                activeTool={activeTool}
                isCSGChild={isCSGChild}
              />
            )
          );
        })()}

        {obj.type === 'csg' && (
          <mesh userData={{ id: obj.id }} castShadow receiveShadow>
            <Geometry>
              {children.map((child) => {
                const geom = renderGeometry(child.geometry);
                const props = {
                  position: child.position,
                  rotation: child.rotation,
                  scale: child.scale,
                };
                if (child.csgMode === 'base') return <Base key={`csg-${child.id}`} {...props}>{geom}</Base>;
                if (child.csgMode === 'subtraction') return <Subtraction key={`csg-${child.id}`} {...props}>{geom}</Subtraction>;
                if (child.csgMode === 'addition') return <Addition key={`csg-${child.id}`} {...props}>{geom}</Addition>;
                if (child.csgMode === 'intersection') return <Intersection key={`csg-${child.id}`} {...props}>{geom}</Intersection>;
                return <Base key={`csg-${child.id}`} {...props}>{geom}</Base>;
              })}
            </Geometry>
            {obj.material && <CustomMaterial material={obj.material} obj={obj} />}
            {isSelected && !isPlaying && showOverlays && activeTool !== 'weightPaint' && (
              <Outlines thickness={0.035} color="#38bdf8" />
            )}
          </mesh>
        )}

        {isObjFormat(obj) && obj.url && (
          <ModelErrorBoundary
            assetName={obj.name}
            fallback={
              <mesh>
                <boxGeometry args={[1, 1, 1]} />
                <meshBasicMaterial color="#ef4444" wireframe />
              </mesh>
            }
          >
            <Suspense fallback={<meshBasicMaterial wireframe color="#3b82f6" />}>
              <ObjModel url={obj.url} objId={obj.id} />
            </Suspense>
          </ModelErrorBoundary>
        )}

        {isFbxFormat(obj) && !isObjFormat(obj) && obj.url && (
          <ModelErrorBoundary
            assetName={obj.name}
            fallback={
              <mesh>
                <boxGeometry args={[1, 1, 1]} />
                <meshBasicMaterial color="#ef4444" wireframe />
              </mesh>
            }
          >
            <Suspense fallback={<meshBasicMaterial wireframe color="#3b82f6" />}>
              <FbxModel url={obj.url} isPlayer={isPlayer} objId={obj.id} />
            </Suspense>
          </ModelErrorBoundary>
        )}

        {(obj.type === 'gltf' || (!isObjFormat(obj) && !isFbxFormat(obj) && (obj.type as string) === 'model')) && obj.url && (
          <ModelErrorBoundary
            assetName={obj.name}
            fallback={
              <mesh>
                <boxGeometry args={[1, 1, 1]} />
                <meshBasicMaterial color="#ef4444" wireframe />
              </mesh>
            }
          >
            <Suspense fallback={<meshBasicMaterial wireframe color="#3b82f6" />}>
              <GltfModel url={obj.url} isPlayer={isPlayer} objId={obj.id} />
            </Suspense>
          </ModelErrorBoundary>
        )}

        {obj.type === 'light' && obj.lightProps && !isSunObject(obj) && !isMoonObject(obj) && (
          <>
            {(!obj.lightProps.lightType || obj.lightProps.lightType === 'point') && (
              <pointLight
                color={obj.lightProps.color}
                intensity={obj.lightProps.intensity}
                distance={obj.lightProps.distance}
                castShadow
              />
            )}

            {obj.lightProps.lightType === 'spot' && (
              <spotLight
                color={obj.lightProps.color}
                intensity={obj.lightProps.intensity}
                distance={obj.lightProps.distance}
                angle={obj.lightProps.angle ?? 0.5}
                penumbra={obj.lightProps.penumbra ?? 0.5}
                castShadow
                shadow-mapSize={[1024, 1024]}
              />
            )}

            {obj.lightProps.lightType === 'directional' && (
              <directionalLight
                color={obj.lightProps.color}
                intensity={obj.lightProps.intensity}
                castShadow
                shadow-mapSize={[2048, 2048]}
                shadow-camera-far={50}
                shadow-camera-left={-10}
                shadow-camera-right={10}
                shadow-camera-top={10}
                shadow-camera-bottom={-10}
              />
            )}

            {showEmitters && (!isPlaying || isSelected) && (
              <mesh>
                {(!obj.lightProps.lightType || obj.lightProps.lightType === 'point') && (
                  <sphereGeometry args={[0.2, 16, 16]} />
                )}
                {obj.lightProps.lightType === 'spot' && (
                  <coneGeometry args={[0.25, 0.5, 16]} />
                )}
                {obj.lightProps.lightType === 'directional' && (
                  <boxGeometry args={[0.3, 0.3, 0.3]} />
                )}
                <meshBasicMaterial color={obj.lightProps.color} wireframe />
              </mesh>
            )}
          </>
        )}
      </>

      {children.map((child) => (
        <SceneNode
          key={child.id}
          obj={child}
          isSelected={selectedIds.includes(child.id)}
          setOrbitEnabled={setOrbitEnabled}
          bodies={bodies}
          isCSGChild={obj.type === 'csg'}
        />
      ))}
    </group>
  );

  const isPlane = obj.geometry === 'plane';

  const getColliderProp = () => {
    if (obj.physicsCollisions === false || obj.isSolid === false) return false;
    // Emitters should not generate collision hitboxes!
    if (['fire', 'smoke', 'water', 'sparks', 'tornado'].includes(obj.type) || ['fire', 'smoke', 'water', 'sparks', 'tornado'].includes(obj.geometry || '')) return false;
    if (isPlane || obj.geometry === 'box' || obj.geometry === 'sphere') return false;
    const type = obj.physicsColliderType || 'auto';
    if (type !== 'auto') return type as any;
    if (obj.type === 'mesh') return 'hull';
    if (obj.type === 'gltf' || (obj.type as string) === 'fbx' || (obj.type as string) === 'obj' || isObjFormat(obj) || isFbxFormat(obj)) return 'hull';
    return undefined;
  };

  // FIX 2: Keep the RigidBody's rotation equal to the object's rotation so
  //         rotated planes (walls, ramps) have correctly-oriented colliders.
  const isKinematicBehavior =
    obj.behavior === 'spin' ||
    obj.behavior === 'float' ||
    obj.behavior === 'buoyancy' ||
    obj.behavior === 'follow' ||
    obj.behavior === 'patrol' ||
    obj.behavior === 'wander' ||
    obj.terrainFollowing;

  const wrapperProps = isSimulating
    ? {
        type: isPlayer
          ? 'dynamic'
          : (isKinematicBehavior
            ? 'kinematicPosition'
            : (obj.anchored || obj.physics === 'fixed' ? 'fixed' : 'dynamic')),
        position: obj.position,
        rotation: obj.rotation,
        colliders: isPlayer ? false : getColliderProp(),
        ...(obj.physicsMass !== undefined ? { mass: obj.physicsMass } : (isPlayer ? { mass: 80 } : {})),
        restitution: obj.physicsRestitution !== undefined ? obj.physicsRestitution : (isPlayer ? 0.0 : 0.2),
        friction: obj.physicsFriction !== undefined ? obj.physicsFriction : (isPlayer ? 0.0 : 0.5),
        ccd: true,
        ...(isPlayer ? { enabledRotations: [false, false, false] } : {}),
      }
    : {};

  return (
    <>
      {isSimulating && bodies ? (
        <bodies.RigidBody
          key={`${obj.id}-${obj.url || ''}-${obj.geometry || ''}`}
          {...wrapperProps}
          name={isPlayer ? `player_rigidbody_${obj.id}` : obj.id}
          userData={{ id: obj.id, name: obj.name, isPlayer }}
          ref={handleRigidBodyRef}
          onCollisionEnter={(payload) => {
            if (isSimulating) {
              CollisionEventBroker.handleRapierCollisionEnter(obj.id, payload, ref.current, obj);
            }
          }}
          onCollisionExit={(payload) => {
            if (isSimulating) {
              CollisionEventBroker.handleRapierCollisionExit(obj.id, payload, obj);
            }
          }}
          onIntersectionEnter={(payload) => {
            if (isSimulating) {
              CollisionEventBroker.handleRapierIntersectionEnter(obj.id, payload, obj);
            }
          }}
          onIntersectionExit={(payload) => {
            if (isSimulating) {
              CollisionEventBroker.handleRapierIntersectionExit(obj.id, payload, obj);
            }
          }}
        >
          {/* groupContent inherits the RigidBody transform — no extra wrapper needed */}
          {groupContent}

          {/* Player capsule collider for smooth character movement and step clearance */}
          {isPlayer && (
            <bodies.CapsuleCollider
              ref={(node) => {
                if (node) playerBinding.capsule = node;
                else if (playerBinding.capsule) playerBinding.capsule = null;
              }}
              mass={obj.physicsMass ?? 80}
              args={[
                0.5 * (obj.scale[1] || 1),
                0.35 * Math.max(obj.scale[0] || 1, obj.scale[2] || 1)
              ]}
              position={[0, 0.85 * (obj.scale[1] || 1), 0]}
            />
          )}

          {/* Plane collider lives in local space. The visual plane is on the XY axes, facing +Z.
              We give it a half-thickness of 0.5 on Z, and offset it by -0.5 so its +Z face
              exactly aligns with the visual plane at Z=0. */}
          {!isPlayer && obj.physicsCollisions !== false && obj.isSolid !== false && isPlane && (
            <bodies.CuboidCollider
              mass={obj.physicsMass}
              args={[obj.scale[0] * 0.5, obj.scale[1] * 0.5, 0.5]}
              position={[0, 0, -0.5]}
            />
          )}
          {!isPlayer && obj.physicsCollisions !== false && obj.isSolid !== false && !isPlane && obj.geometry === 'box' && (
            <bodies.CuboidCollider
              mass={obj.physicsMass}
              args={[obj.scale[0] * 0.5, obj.scale[1] * 0.5, obj.scale[2] * 0.5]}
            />
          )}
          {!isPlayer && obj.physicsCollisions !== false && obj.isSolid !== false && !isPlane && obj.geometry === 'sphere' && (
            <bodies.BallCollider
              mass={obj.physicsMass}
              args={[obj.scale[0] * 0.5]}
            />
          )}
        </bodies.RigidBody>
      ) : (
        groupContent
      )}

      {isSelected && selectedIds.length === 1 && !isPlaying && activeTool !== 'foliage' && activeTool !== 'weightPaint' && transformMode !== 'select' && !facialWizardActive && obj.type !== 'group' && (
        <GizmoWrapper
          objRef={ref}
          objId={obj.id}
          transformMode={transformMode as 'translate' | 'rotate' | 'scale'}
          snapGrid={snapGrid}
          snapValue={snapValue}
          setOrbitEnabled={setOrbitEnabled}
          updateObject={updateObject}
        />
      )}
    </>
  );
});
