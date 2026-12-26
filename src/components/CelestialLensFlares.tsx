import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { LensFlareLayer, useStore } from '../store/useStore';
import { useManagedTexture } from '../utils/TextureManager';
import { classicGhostMapFragment } from './classicFlareGhosts';

const textureOptions = { repeatX: 1, repeatY: 1, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping };
// Approved Classic capture: 237.63px plane in a 549px-high viewport at scale 3600.
// Optical ghosts belong to the screen, not the physical disk's size or distance.
const defaultFlareViewportHeight = 237.63418463765316 / 549;
// Optical sprites are composited after the scene tone mapper. Keep them out of
// the scene pass so the same layer cannot be drawn or tone-mapped twice.
const sunFlareRenderLayer = 31;
const makeVisibility = () => ({
  position: new THREE.Vector3(), direction: new THREE.Vector3(), forward: new THREE.Vector3(),
  projected: new THREE.Vector3(), ray: new THREE.Raycaster(), hits: [] as THREE.Intersection[],
  visibility: 0, target: 0, alignment: 0, sourceOpacity: 1, distance: 380, active: false,
});
type Visibility = ReturnType<typeof makeVisibility>;

function FlareLayer({ layer, sun }: {
  layer: LensFlareLayer; sun: Visibility;
}) {
  const mesh = useRef<THREE.Mesh>(null);
  const classicUniform = useMemo(() => ({ value: false }), []);
  const trailAngle = useRef(0);
  const sunUrl = layer.sunTextureUrl || layer.textureUrl;
  const mapping = useMemo(() => ({ ...textureOptions,
    offsetX: layer.uvOffsetX ?? 0, offsetY: layer.uvOffsetY ?? 0,
    repeatX: layer.uvRepeatX ?? 1, repeatY: layer.uvRepeatY ?? 1,
    rotation: THREE.MathUtils.degToRad(layer.uvRotation ?? 0),
  }), [layer.uvOffsetX, layer.uvOffsetY, layer.uvRepeatX, layer.uvRepeatY, layer.uvRotation]);
  const sunTexture = useManagedTexture(sunUrl, mapping);
  useFrame(({ camera }, delta) => {
    if (!mesh.current || !(camera instanceof THREE.PerspectiveCamera)) return;
    // This manager is sun-owned, including legacy saves with auto/moon fields.
    const target = sun;
    const material = mesh.current.material as THREE.MeshBasicMaterial;
    const map = sunTexture;
    if (material.map !== map) { material.map = map; material.needsUpdate = true; }
    // Classic's dark RGB and low authored alpha compound under additive blending.
    // Compensate this bundled asset in linear RGB, retaining alpha and layer opacity.
    const classic = sunUrl === '/Lens_flares_001-clearcut.png';
    classicUniform.value = classic;
    material.color.setScalar(classic ? 12 : 1);
    material.opacity = (layer.opacity ?? 1) * (layer.textureOpacity ?? 1) * target.alignment * target.visibility * target.sourceOpacity * 0.35;
    mesh.current.visible = layer.enabled !== false && target.active && Boolean(map) && material.opacity > 0.0001;
    if (!mesh.current.visible) return;
    const depth = Math.max(camera.near * 2, 1);
    const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * depth;
    mesh.current.position.set(
      (target.projected.x + (layer.offsetX ?? 0) * 2) * halfHeight * camera.aspect,
      (target.projected.y + (layer.offsetY ?? 0) * 2) * halfHeight,
      -depth,
    ).applyQuaternion(camera.quaternion).add(camera.position);
    mesh.current.quaternion.copy(camera.quaternion);
    // The preset's diagonal ghosts rotate along the sun-to-screen-center axis.
    if (classic) {
      // At screen center the alignment axis is undefined: retain the last angle.
      // Follow the shortest arc continuously across atan2's +/-PI boundary.
      if (Math.hypot(target.projected.x, target.projected.y) > 0.01) {
        const desired = Math.atan2(-target.projected.y, -target.projected.x) + Math.PI / 4;
        const arc = Math.atan2(Math.sin(desired - trailAngle.current), Math.cos(desired - trailAngle.current));
        trailAngle.current += THREE.MathUtils.clamp(arc * (1 - Math.exp(-8 * delta)), -0.08, 0.08);
      }
      mesh.current.rotateZ(trailAngle.current);
    } else if (Math.abs(target.projected.x) + Math.abs(target.projected.y) > 0.001) {
      mesh.current.rotateZ(Math.atan2(-target.projected.y, -target.projected.x) + Math.PI / 4);
    }
    // Convert the configured viewport fraction into camera-plane units. FOV,
    // time of day, disk radius and directional intensity cannot shrink it.
    const size = 2 * halfHeight * defaultFlareViewportHeight * ((layer.scale ?? 3600) / 3600);
    mesh.current.scale.set(size, size, 1);
  }, 0.5); // Current visibility first, then geometry/uniforms, then scene composition.
  return <mesh ref={mesh} layers-mask={1 << sunFlareRenderLayer} name={`Lens Flare ${layer.id}`} visible={false} renderOrder={1000} frustumCulled={false} raycast={() => null}>
    <planeGeometry args={[1, 1]} />
    <meshBasicMaterial transparent depthWrite={false} depthTest={false} blending={THREE.AdditiveBlending} toneMapped={false}
      onBeforeCompile={shader => {
        shader.uniforms.uClassicGhosts = classicUniform;
        shader.fragmentShader = 'uniform bool uClassicGhosts;\n' + shader.fragmentShader.replace('#include <map_fragment>', classicGhostMapFragment);
      }} customProgramCacheKey={() => 'classic-ghost-progression-v1'} />
  </mesh>;
}

export default function CelestialLensFlares() {
  const group = useRef<THREE.Group>(null);
  const environment = useStore(s => s.environment);
  const resources = useMemo(() => ({ sun: makeVisibility(), elapsed: 1, occluders: [] as THREE.Mesh[] }), []);
  const layers = environment.lensFlareLayers ?? [{
    id: 'legacy-flare', enabled: true, textureUrl: environment.lensFlareTextureUrl || '/Lens_flares_001-clearcut.png',
    offsetX: environment.lensFlareOffsetX ?? -0.06, offsetY: environment.lensFlareOffsetY ?? 0.05,
    scale: environment.lensFlareScale ?? 3600, opacity: 1,
    targetCelestial: 'sun',
  }];
  const enabled = environment.lensFlareEnabled !== false;
  useFrame(({ scene, camera }, delta) => {
    resources.elapsed += delta;
    const sample = resources.elapsed >= 0.1;
    if (sample && enabled) {
      resources.elapsed = 0;
      resources.occluders.length = 0;
      scene.traverseVisible(object => {
        if (!(object instanceof THREE.Mesh)) return;
        let parent: THREE.Object3D | null = object;
        while (parent && parent.name !== 'export_scene' && parent.name !== 'Sun-lit Cloud') parent = parent.parent;
        if (!parent) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        if (materials.some(material => material.visible && material.depthWrite && (!material.transparent || material.opacity > 0.95))) resources.occluders.push(object);
      });
    }
    {
      const target = resources.sun;
      const source = scene.getObjectByName('Physical Sun');
      if (!enabled || !source?.visible) { target.active = false; target.visibility = 0; return; }
      source.getWorldPosition(target.position);
      target.direction.copy(target.position).sub(camera.position);
      target.distance = target.direction.length();
      target.direction.normalize();
      camera.getWorldDirection(target.forward);
      target.alignment = THREE.MathUtils.smoothstep(target.forward.dot(target.direction), 0.9, 0.999);
      target.projected.copy(target.position).project(camera);
      target.active = target.alignment > 0 && Math.abs(target.projected.x) < 1.1 && Math.abs(target.projected.y) < 1.1 && target.projected.z < 1;
      const core = source.getObjectByName('Sun Core') as THREE.Mesh | undefined;
      const diskOpacity = (core?.material as THREE.ShaderMaterial | undefined)?.uniforms?.uOpacity?.value ?? 1;
      // The atmospheric disk remains visible slightly below the horizon. Its
      // twilight glow must not keep optical Sun ghosts alive after sunset.
      const opticalHorizonFade = THREE.MathUtils.smoothstep(target.position.y / target.position.length(), 0, 0.12);
      target.sourceOpacity = Math.min(diskOpacity, opticalHorizonFade);
      if (sample && target.active) {
        target.ray.set(camera.position, target.direction);
        target.ray.far = target.distance - 1;
        target.hits.length = 0;
        target.ray.intersectObjects(resources.occluders, false, target.hits);
        target.target = target.hits.length ? 0 : 1;
      }
      target.visibility = THREE.MathUtils.damp(target.visibility, target.active ? target.target : 0, 10, delta);
    }
  }, 0.25); // Sample after camera/cloud motion and before the layer callbacks.
  useFrame(({ gl, camera }) => {
    const overlay = group.current;
    if (!overlay || !overlay.children.some(child => child.visible)) return;
    const previousMask = camera.layers.mask;
    const previousAutoClear = gl.autoClear;
    try {
      camera.layers.set(sunFlareRenderLayer);
      gl.autoClear = false;
      // Rendering only this group has no sky background, scene lights, or bloom
      // pass. The existing Sun-owned sprites are the sole optical contribution.
      gl.render(overlay, camera);
    } finally {
      camera.layers.mask = previousMask;
      gl.autoClear = previousAutoClear;
    }
  }, 2);
  return <group ref={group} name="Lens Flares">
    {enabled && layers.filter(layer => layer.enabled !== false).map(layer => <FlareLayer key={layer.id} layer={layer}
      sun={resources.sun} />)}
  </group>;
}
