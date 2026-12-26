import { useLayoutEffect, useRef } from 'react';
import { GizmoHelper, GizmoViewport } from '@react-three/drei';
import { PortalEvents } from './PortalEvents';
import { CanvasTexture, Group, Sprite } from 'three';

function AxisHeads() {
  const group = useRef<Group>(null);

  useLayoutEffect(() => {
    // Capture the private axis maps while the portal children are attached.
    // Disposing a sprite material alone does not dispose its texture.
    const maps = new Set<CanvasTexture>();
    group.current?.traverse(node => {
      if (node instanceof Sprite && node.material.map instanceof CanvasTexture) {
        maps.add(node.material.map);
      }
    });
    return () => {
      for (const map of maps) map.dispose();
    };
  }, []);

  return (
    <group ref={group}>
      <GizmoViewport axisColors={['#ff3653', '#8adb00', '#2c8fff']} labelColor="white" />
    </group>
  );
}

// Keep one Fiber portal per viewport. Recreating it on every Stop retains
// another mirrored root subscription. Only the interactive heads need unmounting.
export function OrientationGizmo({ visible }: { visible: boolean }) {
  return (
    <GizmoHelper renderPriority={3} alignment="top-right" margin={[80, 80]}>
      <PortalEvents hud />
      {visible && <AxisHeads />}
    </GizmoHelper>
  );
}
