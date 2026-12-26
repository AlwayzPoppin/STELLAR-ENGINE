import React, { useRef, useState, useMemo, useEffect, useCallback } from 'react';
import { useThree } from '@react-three/fiber';
import { TransformControls } from '@react-three/drei';
import { useStore, SceneObject } from '../../store/useStore';
import * as THREE from 'three';

/**
 * Refined Gizmo occlusion filter: Drops raycast intersections ONLY if they are
 * at or behind the actual distance of the gizmo axis/handle from the camera.
 * Allows foreground meshes in front of the active gizmo to receive pointer interactions.
 */
export function filterGizmoOccludedIntersections(
  items: THREE.Intersection[],
  isGizmoFocused: boolean,
  camera?: THREE.Camera | null,
  selectedObjects?: { position: [number, number, number] }[]
): THREE.Intersection[] {
  if (!isGizmoFocused || items.length === 0) {
    return items;
  }

  // 1. Check if any intersection item itself is part of TransformControls
  const gizmoHit = items.find(
    (item) =>
      (item.object as any)?.isTransformControls ||
      (item.object as any)?.isTransformControlsGizmo ||
      (item.object as any)?.isTransformControlsPlane ||
      (item.object as any)?.userData?.isGizmo ||
      (item.object as any)?.userData?.isDragHandle ||
      item.object.name?.includes('TransformControls') ||
      item.object.parent?.name?.includes('TransformControls') ||
      (item.object.parent as any)?.isTransformControls
  );

  let gizmoDistance = gizmoHit ? gizmoHit.distance : Infinity;

  // 2. If gizmo is not in explicit items, compute distance from camera to active target centroid
  if (!gizmoHit && selectedObjects && selectedObjects.length > 0 && camera) {
    const centroid = new THREE.Vector3();
    selectedObjects.forEach((obj) => {
      centroid.add(new THREE.Vector3(obj.position[0], obj.position[1], obj.position[2]));
    });
    centroid.divideScalar(selectedObjects.length);
    gizmoDistance = camera.position.distanceTo(centroid);
  }

  // 3. Only filter out intersections that are strictly at or behind the gizmo distance.
  // Intersections closer to camera than the gizmo (item.distance < gizmoDistance) are preserved.
  return items.filter((item) => item.distance < gizmoDistance);
}

/**
 * GizmoWrapper — robust transform-controls wrapper that:
 * 1. Never gets stuck in grasp state (global pointerup + safety timeout)
 * 2. Shows grab/grabbing cursor feedback
 */
export function GizmoWrapper({
  objRef,
  objId,
  transformMode,
  snapGrid,
  snapValue,
  setOrbitEnabled,
  updateObject,
}: {
  objRef: React.RefObject<any>;
  objId: string;
  transformMode: 'translate' | 'rotate' | 'scale';
  snapGrid: boolean;
  snapValue: number;
  setOrbitEnabled: (v: boolean) => void;
  updateObject: (id: string, updates: Partial<SceneObject>) => void;
}) {
  const isDragging = useRef(false);
  const safetyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [tc, setTc] = useState<any>(null);

  // Robust release function
  const releaseGrasp = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;

    if (safetyTimer.current) {
      clearTimeout(safetyTimer.current);
      safetyTimer.current = null;
    }

    setOrbitEnabled(true);
    document.body.style.cursor = '';
    // Reset gizmo focus on release so selection guard is cleared
    useStore.getState().setGizmoFocused(false);

    if (objRef.current) {
      const o = objRef.current;
      updateObject(objId, {
        position: [o.position.x, o.position.y, o.position.z],
        rotation: [o.rotation.x, o.rotation.y, o.rotation.z],
        scale: [o.scale.x, o.scale.y, o.scale.z],
      });
    }
  }, [objRef, objId, updateObject, setOrbitEnabled]);

  // Global safety listeners to catch missed releases
  useEffect(() => {
    const onGlobalPointerUp = () => {
      if (isDragging.current) releaseGrasp();
      // Always clear gizmoFocused on any pointer release as a safety net
      useStore.getState().setGizmoFocused(false);
    };

    const onBlurOrHidden = () => {
      if (isDragging.current) releaseGrasp();
      useStore.getState().setGizmoFocused(false);
    };

    const onVisibilityChange = () => {
      if (document.hidden && isDragging.current) releaseGrasp();
    };

    window.addEventListener('pointerup', onGlobalPointerUp);
    window.addEventListener('blur', onBlurOrHidden);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('pointerup', onGlobalPointerUp);
      window.removeEventListener('blur', onBlurOrHidden);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      // Ensure clean state on unmount
      if (isDragging.current) {
        isDragging.current = false;
        setOrbitEnabled(true);
        document.body.style.cursor = '';
      }
      // Always clear gizmoFocused on unmount to prevent stuck block
      useStore.getState().setGizmoFocused(false);
      if (safetyTimer.current) {
        clearTimeout(safetyTimer.current);
        safetyTimer.current = null;
      }
    };
  }, [releaseGrasp, setOrbitEnabled]);

  // Gizmo handle hover detection using three.js TransformControls' internal `axis` property.
  // `tc.axis` is non-null ONLY when the pointer is directly over a gizmo handle (e.g. "X", "Y", "XY").
  // This replaces the old pointerenter/pointerleave approach which operated on the domElement
  // (which covers the entire canvas, not just the handles).
  useEffect(() => {
    if (!tc) return;

    const domEl = tc.domElement || tc.el;
    if (!domEl) return;

    // On every pointermove, sync tc.axis to gizmoFocused in the store.
    // This ensures the guard state is always accurate before any click.
    const onPointerMove = () => {
      if (isDragging.current) return; // Don't change during active drag
      const isOverHandle = (tc as any).axis !== null;
      const state = useStore.getState();
      if (isOverHandle !== state.gizmoFocused) {
        state.setGizmoFocused(isOverHandle);
      }
      // Cursor feedback
      document.body.style.cursor = isOverHandle ? 'grab' : '';
    };

    // Capture-phase pointerdown: fires BEFORE R3F's bubble-phase raycaster.
    // Sets gizmoFocused synchronously so that R3F's event filter (on Canvas)
    // can reject all raycast hits for this event. We do NOT call
    // stopImmediatePropagation() because TransformControls' own handler
    // also listens on the same element and must still receive the event
    // to start the drag operation.
    const onPointerDown = () => {
      const axis = (tc as any).axis;
      if (axis !== null) {
        useStore.getState().setGizmoFocused(true);
      }
    };

    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerdown', onPointerDown, true); // capture phase

    return () => {
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [tc]);

  return (
    <TransformControls
      ref={setTc}
      object={objRef}
      mode={transformMode}
      size={1.35}
      translationSnap={snapGrid ? snapValue : null}
      rotationSnap={snapGrid ? Math.PI / 8 : null}
      scaleSnap={snapGrid ? 0.5 : null}
      onMouseDown={() => {
        isDragging.current = true;
        setOrbitEnabled(false);
        document.body.style.cursor = 'grabbing';

        // Safety timeout: auto-release after 150ms of no dragging-end event
        if (safetyTimer.current) clearTimeout(safetyTimer.current);
        safetyTimer.current = setTimeout(() => {
          // Only fire if still dragging (event was missed)
          // We don't auto-release during active drag, instead reset on next pointerup
        }, 150);
      }}
      onMouseUp={() => {
        releaseGrasp();
      }}
      onChange={() => {
        // Reset safety timer on each change (proves drag is active)
        if (safetyTimer.current) {
          clearTimeout(safetyTimer.current);
          safetyTimer.current = null;
        }
        // DO NOT call updateObject() here!
        // TransformControls updates objRef.current in real-time.
        // Full Zustand store update + Zundo history occurs onMouseUp (releaseGrasp).
      }}
    />
  );
}

/**
 * MultiSelectionGizmo — renders a unified transform handle positioned at the shared centroid
 * when multiple objects are selected simultaneously.
 * Supports translation, rotation around centroid, and scaling from centroid.
 */
export function MultiSelectionGizmo({
  setOrbitEnabled,
}: {
  setOrbitEnabled: (v: boolean) => void;
}) {
  const { scene } = useThree();
  const selectedIds = useStore((s) => s.selectedIds);
  const objects = useStore((s) => s.objects);
  const transformMode = useStore((s) => s.transformMode);
  const snapGrid = useStore((s) => s.snapGrid);
  const snapValue = useStore((s) => s.snapValue);
  const isPlaying = useStore((s) => s.isPlaying);
  const activeTool = useStore((s) => s.activeTool);
  const updateObjects = useStore((s) => s.updateObjects);

  const anchorRef = useRef<THREE.Group>(null);
  const [tc, setTc] = useState<any>(null);
  const isDragging = useRef(false);
  const safetyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const selectedStoreObjects = useMemo(() => {
    if (selectedIds.length <= 1) return [];
    return objects.filter(
      (o) => selectedIds.includes(o.id) && o.type !== 'group' && o.visible !== false
    );
  }, [selectedIds, objects]);

  // Compute shared centroid position across all selected objects
  const currentCentroid = useMemo(() => {
    if (selectedStoreObjects.length === 0) return null;
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    for (let i = 0; i < selectedStoreObjects.length; i++) {
      const p = selectedStoreObjects[i].position;
      sumX += p[0];
      sumY += p[1];
      sumZ += p[2];
    }
    const count = selectedStoreObjects.length;
    return new THREE.Vector3(sumX / count, sumY / count, sumZ / count);
  }, [selectedStoreObjects]);

  // Sync anchor group position to centroid when not dragging
  useEffect(() => {
    if (!isDragging.current && anchorRef.current && currentCentroid) {
      anchorRef.current.position.copy(currentCentroid);
      anchorRef.current.quaternion.identity();
      anchorRef.current.scale.set(1, 1, 1);
      anchorRef.current.updateMatrixWorld(true);
    }
  }, [currentCentroid]);

  // Store snapshot of transforms when drag commences
  const dragSnapshotRef = useRef<{
    objects: Array<{
      id: string;
      node: THREE.Object3D;
      initialPos: THREE.Vector3;
      initialQuat: THREE.Quaternion;
      initialScale: THREE.Vector3;
      offsetFromCentroid: THREE.Vector3;
    }>;
  } | null>(null);

  const releaseGrasp = useCallback(() => {
    if (!isDragging.current) return;
    isDragging.current = false;

    if (safetyTimer.current) {
      clearTimeout(safetyTimer.current);
      safetyTimer.current = null;
    }

    setOrbitEnabled(true);
    document.body.style.cursor = '';
    useStore.getState().setGizmoFocused(false);

    if (dragSnapshotRef.current) {
      const updatesMap: Record<string, Partial<SceneObject>> = {};
      for (const item of dragSnapshotRef.current.objects) {
        const node = item.node;
        updatesMap[item.id] = {
          position: [node.position.x, node.position.y, node.position.z],
          rotation: [node.rotation.x, node.rotation.y, node.rotation.z],
          scale: [node.scale.x, node.scale.y, node.scale.z],
        };
      }
      updateObjects(updatesMap);
      dragSnapshotRef.current = null;
    }
  }, [setOrbitEnabled, updateObjects]);

  // Global safety listeners
  useEffect(() => {
    const onGlobalPointerUp = () => {
      if (isDragging.current) releaseGrasp();
      useStore.getState().setGizmoFocused(false);
    };
    const onBlurOrHidden = () => {
      if (isDragging.current) releaseGrasp();
      useStore.getState().setGizmoFocused(false);
    };
    const onVisibilityChange = () => {
      if (document.hidden && isDragging.current) releaseGrasp();
    };

    window.addEventListener('pointerup', onGlobalPointerUp);
    window.addEventListener('blur', onBlurOrHidden);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('pointerup', onGlobalPointerUp);
      window.removeEventListener('blur', onBlurOrHidden);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (isDragging.current) {
        isDragging.current = false;
        setOrbitEnabled(true);
        document.body.style.cursor = '';
      }
      useStore.getState().setGizmoFocused(false);
      if (safetyTimer.current) {
        clearTimeout(safetyTimer.current);
        safetyTimer.current = null;
      }
    };
  }, [releaseGrasp, setOrbitEnabled]);

  // Gizmo handle hover detection
  useEffect(() => {
    if (!tc) return;
    const domEl = tc.domElement || tc.el;
    if (!domEl) return;

    const onPointerMove = () => {
      if (isDragging.current) return;
      const isOverHandle = (tc as any).axis !== null;
      const state = useStore.getState();
      if (isOverHandle !== state.gizmoFocused) {
        state.setGizmoFocused(isOverHandle);
      }
      document.body.style.cursor = isOverHandle ? 'grab' : '';
    };

    const onPointerDown = () => {
      const axis = (tc as any).axis;
      if (axis !== null) {
        useStore.getState().setGizmoFocused(true);
      }
    };

    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerdown', onPointerDown, true);

    return () => {
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [tc]);

  const facialWizardActive = useStore((s) => s.facialWizardState.active);

  if (isPlaying || activeTool === 'foliage' || activeTool === 'weightPaint' || transformMode === 'select' || facialWizardActive || selectedStoreObjects.length <= 1 || !currentCentroid) {
    return null;
  }

  return (
    <>
      <group ref={anchorRef} position={currentCentroid.toArray()} name="multi_selection_anchor" />
      {anchorRef.current && (
        <TransformControls
          ref={setTc}
          object={anchorRef}
          mode={(transformMode as any) === 'select' ? 'translate' : (transformMode as any)}
          size={1.35}
          translationSnap={snapGrid ? snapValue : null}
          rotationSnap={snapGrid ? Math.PI / 8 : null}
          scaleSnap={snapGrid ? 0.5 : null}
          onMouseDown={() => {
            if (!anchorRef.current) return;
            isDragging.current = true;
            setOrbitEnabled(false);
            document.body.style.cursor = 'grabbing';

            const exportScene = scene.getObjectByName('export_scene');
            if (!exportScene) return;

            const snapList: NonNullable<typeof dragSnapshotRef.current>['objects'] = [];
            const initialCentroid = anchorRef.current.position.clone();

            for (const obj of selectedStoreObjects) {
              let node: THREE.Object3D | null = null;
              exportScene.traverse((child) => {
                if (!node && (child.userData?.id === obj.id || (child.name === obj.name && child !== exportScene))) {
                  node = child;
                }
              });

              if (node) {
                const initialPos = (node as THREE.Object3D).position.clone();
                const initialQuat = (node as THREE.Object3D).quaternion.clone();
                const initialScale = (node as THREE.Object3D).scale.clone();
                const offset = initialPos.clone().sub(initialCentroid);

                snapList.push({
                  id: obj.id,
                  node: node as THREE.Object3D,
                  initialPos,
                  initialQuat,
                  initialScale,
                  offsetFromCentroid: offset,
                });
              }
            }

            dragSnapshotRef.current = {
              objects: snapList,
            };
          }}
          onMouseUp={releaseGrasp}
          onChange={() => {
            if (!isDragging.current || !dragSnapshotRef.current || !anchorRef.current) return;
            if (safetyTimer.current) {
              clearTimeout(safetyTimer.current);
              safetyTimer.current = null;
            }

            const { objects: snapObjects } = dragSnapshotRef.current;
            const currentAnchorPos = anchorRef.current.position;
            const anchorQuat = anchorRef.current.quaternion;
            const anchorScale = anchorRef.current.scale;

            for (const item of snapObjects) {
              // 1. Scaled and rotated offset from anchor
              const scaledOffset = item.offsetFromCentroid.clone().multiply(anchorScale);
              scaledOffset.applyQuaternion(anchorQuat);
              item.node.position.copy(currentAnchorPos).add(scaledOffset);

              // 2. Combined orientation
              item.node.quaternion.copy(anchorQuat).multiply(item.initialQuat);

              // 3. Combined scale
              item.node.scale.copy(item.initialScale).multiply(anchorScale);

              item.node.updateMatrixWorld(true);
            }
          }}
        />
      )}
    </>
  );
}
