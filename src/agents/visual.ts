import { addAfterEffect, useFrame, useThree, type RootState } from '@react-three/fiber';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { Box3, Mesh, PerspectiveCamera, Vector3 } from 'three';
import type { OrbitControls } from 'three-stdlib';
import type { z } from 'zod';
import type { visualTools } from './protocol';
import { useStore } from '../store/useStore';

type Args = z.infer<(typeof visualTools)[keyof typeof visualTools]['schema']>;
type View = { state: RootState; orbit: OrbitControls | null };
let nextFrame: undefined | (() => Promise<View>);

// Wait for this Canvas, even when other R3F roots render in the same RAF.
// Read the back buffer after all render priorities and before browser compositing.
export function VisualBridge({ orbitRef }: { orbitRef: RefObject<OrbitControls | null> }) {
  const get = useThree((s) => s.get);
  const frame = useRef(0);
  useFrame(() => {
    frame.current++;
  });
  useLayoutEffect(() => {
    let cancel: (() => void) | undefined;
    nextFrame = () =>
      new Promise<View>((resolve, reject) => {
        const ready = frame.current + 2;
        const finish = () => {
          remove();
          clearTimeout(timer);
          cancel = undefined;
        };
        const remove = addAfterEffect(() => {
          if (frame.current < ready) return;
          finish();
          resolve({ state: get(), orbit: orbitRef.current });
        });
        cancel = () => {
          finish();
          reject(Error('Viewport unavailable. Keep Stellar visible and retry.'));
        };
        const timer = setTimeout(cancel, 5000);
        get().invalidate(2);
      });
    return () => {
      nextFrame = undefined;
      cancel?.();
    };
  }, [get, orbitRef]);
  return null;
}

function snapshot(canvas: HTMLCanvasElement, limit = 1024) {
  const scale = Math.min(1, limit / Math.max(canvas.width, canvas.height));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(canvas.width * scale));
  out.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = out.getContext('2d');
  if (!ctx) throw Error('No image encoder available.');
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  for (const quality of [0.92, 0.75]) {
    const url = out.toDataURL('image/jpeg', quality);
    if (url.startsWith('data:image/jpeg;base64,') && url.length < 3000000)
      return { width: out.width, height: out.height, jpeg: url.split(',')[1] };
  }
  throw Error('Capture failed. Try a smaller maxSize.');
}

type Pose = { position: Vector3; target: Vector3; fov: number };
export function visualSession(access: { images: boolean; camera: boolean }) {
  let saved: Pose | undefined;
  async function execute(args: Args, tool: string, guard: () => void) {
    guard();
    if (tool === 'capture_viewport' && !access.images)
      throw Error('Enable viewport image sharing when pairing.');
    if ('revision' in args && !access.camera) throw Error('Enable editor camera control when pairing.');
    if (!nextFrame) throw Error('Open the level viewport first.');
    const {
      state: { gl, camera, scene, invalidate },
      orbit,
    } = await nextFrame();
    guard();
    const s = useStore.getState();
    const canvas = gl.domElement;
    if (
      !(camera instanceof PerspectiveCamera) ||
      !canvas.width ||
      !canvas.height ||
      gl.getContext().isContextLost()
    )
      throw Error('Viewport is not ready.');
    if ('revision' in args) {
      if (!orbit || orbit.object !== camera || !orbit.enabled) throw Error('Release camera controls first.');
      const original = { position: camera.position.clone(), target: orbit.target.clone(), fov: camera.fov };
      let pose: Pose;
      if ('position' in args) {
        pose = {
          position: new Vector3(args.position[0], args.position[1], args.position[2]),
          target: new Vector3(args.target[0], args.target[1], args.target[2]),
          fov: args.fov ?? camera.fov,
        };
      } else if ('id' in args) {
        const object = scene.getObjectByName(args.id);
        if (!object || object.userData.id !== args.id) throw Error('Object is not in the viewport.');
        object.updateWorldMatrix(true, true);
        const box = new Box3();
        object.traverseVisible((child) => {
          if (!(child instanceof Mesh)) return;
          if ('isSkinnedMesh' in child || 'isInstancedMesh' in child) {
            box.expandByObject(child, true);
            return;
          }
          if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
          box.union(child.geometry.boundingBox.clone().applyMatrix4(child.matrixWorld));
        });
        if (box.isEmpty()) throw Error('Object has no visible geometry.');
        const target = box.getCenter(new Vector3());
        const half = Math.atan(
          Math.tan((camera.getEffectiveFOV() * Math.PI) / 360) * Math.min(1, camera.aspect),
        );
        const distance =
          (box.getSize(new Vector3()).length() * 0.5 * (args.padding ?? 1.12)) / Math.sin(half);
        pose = {
          target,
          position: target.clone().addScaledVector(camera.getWorldDirection(new Vector3()), -distance),
          fov: camera.fov,
        };
      } else {
        if (!saved) throw Error('No saved camera in this session.');
        pose = saved;
      }
      const d = pose.position.clone().sub(pose.target);
      if (!(
        d.length() > camera.near &&
        d.length() < camera.far &&
        d.length() >= orbit.minDistance &&
        d.length() <= orbit.maxDistance &&
        Math.hypot(d.x, d.z) > 1e-6 &&
        pose.position.length() < 1e6 &&
        pose.target.length() < 1e6
      ))
        throw Error('Choose a nonvertical view within camera limits.');
      saved = tool === 'restore_camera' ? undefined : (saved ?? original);
      canvas.dispatchEvent(new Event('stellar-camera-set'));
      camera.position.copy(pose.position);
      orbit.target.copy(pose.target);
      camera.fov = pose.fov;
      camera.updateProjectionMatrix();
      orbit.update();
      camera.updateMatrixWorld();
      invalidate();
    }
    return {
      camera: {
        position: camera.position.toArray(),
        direction: camera.getWorldDirection(new Vector3()).toArray(),
        target: !s.isPlaying && orbit ? orbit.target.toArray() : null,
        fov: camera.fov,
        aspect: camera.aspect,
      },
      runId: s.isPlaying ? s.simulationRun?.id : null,
      paused: s.isPaused,
      canRestore: !!saved,
      ...(tool === 'capture_viewport' ? snapshot(canvas, 'maxSize' in args ? args.maxSize : undefined) : {}),
    };
  }
  return { execute };
}
