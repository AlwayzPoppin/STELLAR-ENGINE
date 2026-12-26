import { memo, useLayoutEffect, useRef, useState, useMemo, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { EffectComposer, Bloom, ToneMapping, GodRays } from '@react-three/postprocessing';
import { useStore } from '../../store/useStore';
import * as THREE from 'three';
import { BlendFunction, KernelSize, GodRaysEffect, EffectPass, type EffectComposer as Composer } from 'postprocessing';
import { AIUpscalingEffect } from '../AIUpscalingEffect';

// GodRays wrapper — creates a memory-only mesh to avoid scene graph & focus issues
function SunGodRays() {
  const effectRef = useRef<GodRaysEffect>(null);
  const [sourceVisible, setSourceVisible] = useState(false);
  const previousVisibility = useRef(false);
  const sunObj = useStore((s) => s.objects.find((o) => o.id === 'sun-light' || o.id === 'obj_sun' || o.type === 'SUN'));
  const sunCelestial = (sunObj?.celestialProps ?? { volumetricIntensity: 1.0 }) as any;

  // Create a mesh purely in memory. It is NOT rendered in the scene graph,
  // so it cannot steal focus or intercept pointer events!
  const ghostSunMesh = useMemo(() => {
    const geom = new THREE.SphereGeometry(15, 16, 16);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffdd88',
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      toneMapped: false,
    });
    return new THREE.Mesh(geom, mat);
  }, []);

  // Track the actual Physical Sun's position every frame (works in both edit & play mode)
  const { scene } = useThree();
  useFrame(() => {
    const sunNode = scene.getObjectByName('Physical Sun');
    if (sunNode) {
      ghostSunMesh.position.copy(sunNode.position);
      ghostSunMesh.updateMatrixWorld();
    }
    const visible = Boolean(sunNode?.visible);
    if (previousVisibility.current !== visible) {
      previousVisibility.current = visible;
      setSourceVisible(visible);
    }
    const core = sunNode?.getObjectByName('Sun Core') as THREE.Mesh | undefined;
    const sourceOpacity = (core?.material as THREE.ShaderMaterial | undefined)?.uniforms?.uOpacity?.value ?? 0;
    const weight = visible ? sourceOpacity * (sunCelestial.rayWeight ?? 0.6) * (sunCelestial.volumetricIntensity ?? 1) : 0;
    if (effectRef.current) {
      effectRef.current.godRaysMaterial.weight = weight;
    }
    if (scene.userData.celestialCycle) scene.userData.celestialCycle.godRaysWeight = effectRef.current ? weight : 0;
  });
  useEffect(() => () => { ghostSunMesh.geometry.dispose(); (ghostSunMesh.material as THREE.Material).dispose(); }, [ghostSunMesh]);
  if (!sunCelestial.godRaysEnabled || !sourceVisible) return null;

  return (
    <GodRays
      ref={effectRef}
      sun={ghostSunMesh}
      blendFunction={BlendFunction.SCREEN}
      samples={60}
      density={0.97}
      decay={sunCelestial.rayDecay ?? 0.93}
      weight={0}
      exposure={sunCelestial.rayExposure ?? 0.6}
      clampMax={1}
      kernelSize={KernelSize.SMALL}
      blur
    />
  );
}

export const PostProcessing = memo(function PostProcessing({ animationWorkspace }: { animationWorkspace: boolean }) {
  const enabled = useStore(s => s.enginePreferences?.aiUpscalingEnabled);
  const sharpness = useStore(s => s.enginePreferences?.aiUpscalingSharpness);
  const composer = useRef<Composer>(null);

  // The React wrapper removes passes on each children change but leaves listeners
  // attached to the reused effects. Capture this commit's passes before removal.
  useLayoutEffect(() => {
    const passes = composer.current?.passes.filter(pass => pass instanceof EffectPass);
    return () => {
      for (const pass of passes ?? []) {
        // Detach listeners via postprocessing's protected API first. Otherwise
        // dispose() also destroys the live effects owned by the React children.
        pass['setEffects']([]);
        pass.dispose();
      }
    };
  });
  return (
    <EffectComposer ref={composer}>
      <Bloom luminanceThreshold={1.0} intensity={1.5} levels={9} mipmapBlur />
      <ToneMapping />
      {!animationWorkspace && <SunGodRays />}
      {enabled && (
        <AIUpscalingEffect sharpness={sharpness ?? 0.65} />
      )}
    </EffectComposer>
  );
});
