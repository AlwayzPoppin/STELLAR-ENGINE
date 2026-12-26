import { useRef, useState, useMemo, useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PortalEvents } from './PortalEvents';
import { Environment, Billboard } from '@react-three/drei';
import { useStore } from '../../store/useStore';
import AtmosphericStars from '../AtmosphericStars';
import { kelvinToColor } from '../../utils/celestialColor';
import { advanceCelestialClock, createCelestialClock, isMoonObject } from '../../utils/celestialCycle';
import * as THREE from 'three';
import { _cloudSunDirection, _cloudSunStrength, _cloudMoonDirection, _cloudMoonStrength, _cloudNightBlend } from './CloudLighting';
import { celestialVertexShader, sunDiskFragmentShader, sunCoronaFragmentShader, moonGlowFragmentShader, moonDiskFragmentShader } from './CelestialShaders';
import { getCloudColor, PhysicalClouds } from './Atmosphere';
import { RainParticles, SnowParticles } from './Precipitation';

// Convert color temperature in Kelvin to approximate RGB
// Pre-allocated sky color constants (module-scoped to avoid per-frame GC pressure)
const _skyMidnightTop = new THREE.Color('#040919');
const _skyMidnightBottom = new THREE.Color('#283044');
const _skyDawnTop = new THREE.Color('#3a4878');
const _skyDawnBottom = new THREE.Color('#e07a5f');
const _skyNoonTop = new THREE.Color('#1a82e2');
const _skyNoonBottom = new THREE.Color('#a1caff');
const _skyDuskTop = new THREE.Color('#2c3e50');
const _skyDuskBottom = new THREE.Color('#e65c00');
const _skyResultTop = new THREE.Color();
const _skyResultBottom = new THREE.Color();

// Pre-allocated solar Rayleigh scattering & twilight colors
const _sunRayleighGolden = new THREE.Color('#ffc107');
const _sunRayleighSunset = new THREE.Color('#ff6f00');
const _sunRayleighDusk = new THREE.Color('#e65100');
const _celestialWhite = new THREE.Color('#ffffff');
const _hemisphereDay = new THREE.Color('#e0f2fe');
const _hemisphereGround = new THREE.Color('#334155');
const _effectiveSunColor = new THREE.Color();
const _effectiveGlowColor = new THREE.Color();

// Pre-allocated 1x1 white fallback texture to prevent unbound WebGL sampler errors
const _dummyWhiteTexture = (() => {
  const data = new Uint8Array([255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
})();

export function DayNightCycle() {
  const environment = useStore((state) => state.environment);
  const objects = useStore((state) => state.objects);
  const selectedIds = useStore((state) => state.selectedIds);
  const { scene } = useThree();
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const moonLightRef = useRef<THREE.DirectionalLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);
  const hemisphereLightRef = useRef<THREE.HemisphereLight>(null);
  const sunGroupRef = useRef<THREE.Group>(null);
  const sunMeshRef = useRef<THREE.Mesh>(null);
  const sunCoronaRef = useRef<THREE.Mesh>(null);
  const moonGroupRef = useRef<THREE.Group>(null);
  const moonMeshRef = useRef<THREE.Mesh>(null);
  const moonGlowRef = useRef<THREE.Mesh>(null);
  const sunTargetRef = useRef<THREE.Object3D>(null);
  const moonTargetRef = useRef<THREE.Object3D>(null);

  // Read celestial properties from the store (support active sun-light/moon-light IDs, SUN/MOON types, and legacy obj_sun/obj_moon)
  const sunObjStore = objects.find((o) => o.id === 'sun-light' || o.id === 'obj_sun' || o.type === 'SUN');
  const moonObjStore = objects.find((o) => o.id === 'moon-light' || o.id === 'obj_moon' || o.type === 'MOON');

  const isSunSelected = selectedIds.includes('sun-light') || selectedIds.includes('obj_sun') || (!!sunObjStore && selectedIds.includes(sunObjStore.id));
  const isMoonSelected = selectedIds.includes('moon-light') || selectedIds.includes('obj_moon') || (!!moonObjStore && selectedIds.includes(moonObjStore.id));

  const sunCelestial = sunObjStore?.celestialProps ?? {
    colorTemperature: 5600, diskScale: 1.0, volumetricIntensity: 1.0, atmosphericContribution: 1.0,
  };
  const moonCelestial = moonObjStore?.celestialProps ?? {
    colorTemperature: 4000, diskScale: 0.8, volumetricIntensity: 0.5, atmosphericContribution: 0.2,
  };

  // Optional custom textures for celestial bodies
  const [sunTexture, setSunTexture] = useState<THREE.Texture | null>(null);
  const [moonTexture, setMoonTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!sunObjStore?.textureUrl) {
      setSunTexture(null);
      return;
    }
    const loader = new THREE.TextureLoader();
    let cancelled = false;
    loader.load(
      sunObjStore.textureUrl,
      (tex) => { if (!cancelled) setSunTexture(tex); },
      undefined,
      () => { if (!cancelled) setSunTexture(null); }
    );
    return () => { cancelled = true; };
  }, [sunObjStore?.textureUrl]);

  useEffect(() => {
    if (!moonObjStore?.textureUrl) {
      setMoonTexture(null);
      return;
    }
    const loader = new THREE.TextureLoader();
    let cancelled = false;
    loader.load(
      moonObjStore.textureUrl,
      (tex) => { if (!cancelled) setMoonTexture(tex); },
      undefined,
      () => { if (!cancelled) setMoonTexture(null); }
    );
    return () => { cancelled = true; };
  }, [moonObjStore?.textureUrl]);

  const sunColor = useMemo(() => {
    if (sunObjStore?.lightProps?.color) {
      return new THREE.Color(sunObjStore.lightProps.color);
    }
    return kelvinToColor(sunCelestial.colorTemperature);
  }, [sunObjStore?.lightProps?.color, sunCelestial.colorTemperature]);

  const moonColor = useMemo(() => {
    if (moonObjStore?.lightProps?.color) {
      return new THREE.Color(moonObjStore.lightProps.color);
    }
    if (moonCelestial.colorTemperature && moonCelestial.colorTemperature !== 4000) {
      return kelvinToColor(moonCelestial.colorTemperature);
    }
    return new THREE.Color('#dce6f2');
  }, [moonObjStore?.lightProps?.color, moonCelestial.colorTemperature]);

  const sunScaleMultiplier = useMemo(() => {
    const disk = sunCelestial.diskScale ?? 1.0;
    const core = sunObjStore?.coreDiskRadius ? sunObjStore.coreDiskRadius / 280 : 1.0;
    return Math.max(0.2, disk * core);
  }, [sunCelestial.diskScale, sunObjStore?.coreDiskRadius]);

  const moonScaleMultiplier = useMemo(() => {
    const disk = moonCelestial.diskScale ?? 1.0;
    const core = moonObjStore?.coreDiskRadius ? moonObjStore.coreDiskRadius / 220 : 1.0;
    return Math.max(0.25, disk * core);
  }, [moonCelestial.diskScale, moonObjStore?.coreDiskRadius]);

  // Pre-allocated Shader Uniforms
  const sunDiskUniforms = useMemo(() => ({
    uColor: { value: new THREE.Color(1, 1, 1) },
    uIntensity: { value: 1.0 },
    uOpacity: { value: 1.0 },
    uTexture: { value: _dummyWhiteTexture as THREE.Texture },
    uHasTexture: { value: 0.0 },
  }), []);

  const sunCoronaUniforms = useMemo(() => ({
    uColor: { value: new THREE.Color(1, 0.85, 0.5) },
    uIntensity: { value: 1.0 },
    uOpacity: { value: 1.0 },
  }), []);

  const moonDiskUniforms = useMemo(() => ({
    uColor: { value: new THREE.Color(0.92, 0.94, 0.98) },
    uOpacity: { value: 1.0 },
    uTexture: { value: _dummyWhiteTexture as THREE.Texture },
    uHasTexture: { value: 0.0 },
    uTextureOpacity: { value: 0.85 },
  }), []);

  const moonGlowUniforms = useMemo(() => ({
    uColor: { value: new THREE.Color('#a8cbf5') },
    uOpacity: { value: 0.85 },
    uExponent: { value: 2.4 },
  }), []);

  const cycle = useMemo(() => ({ ...createCelestialClock(environment.timeOfDay),
    cloudColor: new THREE.Color(), skyTop: new THREE.Color('#1a82e2'), skyBottom: new THREE.Color('#a1caff'), environmentIntensity: 1, nightBlend: 0,
  }), []);
  useEffect(() => {
    scene.userData.celestialCycle = cycle;
    return () => { if (scene.userData.celestialCycle === cycle) delete scene.userData.celestialCycle; };
  }, [scene, cycle]);

  const skyUniforms = useMemo(() => {
    return {
      colorTop: { value: cycle.skyTop },
      colorBottom: { value: cycle.skyBottom },
      nightBlend: { value: 0 },
    };
  }, []);

  useFrame((state, delta) => {
    // Renderer frames must use the current settings even while React's canvas
    // tree is still committing an inspector update.
    const { environment, objects, isPlaying, isPaused } = useStore.getState();
    const sunObjStore = objects.find((o) => o.id === 'sun-light' || o.id === 'obj_sun' || o.type === 'SUN');
    const moonObjStore = objects.find(isMoonObject);
    const sunCelestial = sunObjStore?.celestialProps;
    const moonCelestial = moonObjStore?.celestialProps ?? { volumetricIntensity: 0.8, atmosphericContribution: 0.2 };
    const userDirIntensity = sunObjStore?.lightProps?.intensity ?? environment.directionalIntensity ?? 1.5;
    // Keep the improved radiance at the existing default, with no brightness floor.
    const sunRadiance = Math.max(0, userDirIntensity) / 1.5;
    // R3F copies uniform entries into the material. Mutate the active material's
    // uniforms, not the memoized prop's detached numeric value wrappers.
    const activeSunDiskUniforms = (sunMeshRef.current?.material as THREE.ShaderMaterial | undefined)?.uniforms;
    const activeSunCoronaUniforms = (sunCoronaRef.current?.material as THREE.ShaderMaterial | undefined)?.uniforms;
    const activeMoonDiskUniforms = (moonMeshRef.current?.material as THREE.ShaderMaterial | undefined)?.uniforms;
    const activeMoonGlowUniforms = (moonGlowRef.current?.material as THREE.ShaderMaterial | undefined)?.uniforms;
    const currentHour = advanceCelestialClock(cycle, {
      timeOfDay: environment.timeOfDay, cycleDuration: environment.cycleDuration, isPlaying, isPaused,
    }, delta);
    getCloudColor(currentHour, cycle.cloudColor);

    // Update sky colors using pre-allocated result colors
    getSkyColors(currentHour);
    // SkyDome is in Environment's virtual scene, not the main scene graph.
    skyUniforms.colorTop.value.copy(_skyResultTop);
    skyUniforms.colorBottom.value.copy(_skyResultBottom);

    // Natural celestial trajectory with southerly inclination tilt
    const timeAngle = (currentHour / 24) * Math.PI * 2 - Math.PI / 2;
    const radius = 380;
    const elevation = Math.sin(timeAngle);
    const azimuth = Math.cos(timeAngle);
    const tilt = 0.32; // ~18.5 deg southerly meridian inclination

    const x = azimuth * radius;
    const y = elevation * Math.cos(tilt) * radius;
    const z = elevation * Math.sin(tilt) * radius;

    const sunHeight = y / radius;
    cycle.nightBlend = 1 - THREE.MathUtils.smoothstep(sunHeight, -0.3, 0.02);
    skyUniforms.nightBlend.value = cycle.nightBlend;
    _cloudNightBlend.value = cycle.nightBlend;
    const isDay = sunHeight > -0.05;

    // Dynamic atmospheric Rayleigh scattering & sunset tinting
    if (sunHeight > 0.35) {
      _effectiveSunColor.copy(sunColor);
      _effectiveGlowColor.set('#ffe8b0');
    } else if (sunHeight > 0.12) {
      const t = (sunHeight - 0.12) / 0.23;
      _effectiveSunColor.lerpColors(_sunRayleighGolden, sunColor, t);
      _effectiveGlowColor.lerpColors(_sunRayleighSunset, new THREE.Color('#ffe8b0'), t);
    } else if (sunHeight > 0.0) {
      const t = sunHeight / 0.12;
      _effectiveSunColor.lerpColors(_sunRayleighSunset, _sunRayleighGolden, t);
      _effectiveGlowColor.lerpColors(_sunRayleighDusk, _sunRayleighSunset, t);
    } else {
      const t = THREE.MathUtils.smoothstep(sunHeight, -0.05, 0);
      _effectiveSunColor.lerpColors(_sunRayleighDusk, _sunRayleighSunset, t);
      _effectiveGlowColor.lerpColors(_sunRayleighDusk, _sunRayleighSunset, t);
    }

    // Mathematically seamless Hermite smoothstep horizon fading (eliminates sudden pops)
    const sunHorizonFade = THREE.MathUtils.smoothstep(sunHeight, -0.04, 0.12);
    const moonHeight = -sunHeight;
    const moonHorizonFade = THREE.MathUtils.smoothstep(moonHeight, -0.04, 0.12);

    // Update shader uniforms smoothly without garbage collection
    if (activeSunDiskUniforms) {
      activeSunDiskUniforms.uColor.value.copy(_effectiveSunColor);
      activeSunDiskUniforms.uIntensity.value = sunRadiance;
      activeSunDiskUniforms.uOpacity.value = sunRadiance > 0 ? sunHorizonFade : 0;
      activeSunDiskUniforms.uTexture.value = sunTexture || _dummyWhiteTexture;
      activeSunDiskUniforms.uHasTexture.value = sunTexture ? 1 : 0;
    }
    if (activeSunCoronaUniforms) {
      activeSunCoronaUniforms.uColor.value.copy(_effectiveGlowColor);
      activeSunCoronaUniforms.uIntensity.value = sunRadiance;
      activeSunCoronaUniforms.uOpacity.value = sunRadiance > 0 ? sunHorizonFade * (sunCelestial?.volumetricIntensity ?? 1.0) * 0.9 : 0;
    }

    if (activeMoonDiskUniforms) {
      activeMoonDiskUniforms.uColor.value.copy(moonColor);
      activeMoonDiskUniforms.uOpacity.value = moonHorizonFade;
      activeMoonDiskUniforms.uTexture.value = moonTexture || _dummyWhiteTexture;
      activeMoonDiskUniforms.uHasTexture.value = moonTexture ? 1 : 0;
      activeMoonDiskUniforms.uTextureOpacity.value = moonObjStore?.textureOpacity ?? 0.85;
    }

    const moonGlowIntensity = moonObjStore?.glowIntensity ?? 0.85;
    const moonVolumetric = moonCelestial.volumetricIntensity ?? 0.8;
    if (activeMoonGlowUniforms) {
      activeMoonGlowUniforms.uColor.value.set('#a8cbf5');
      activeMoonGlowUniforms.uOpacity.value = moonHorizonFade * moonGlowIntensity * moonVolumetric;
      activeMoonGlowUniforms.uExponent.value = moonObjStore?.glowExponent ?? 2.4;
    }

    // Update physical mesh representations directly in the 3D scene
    if (sunGroupRef.current) {
      sunGroupRef.current.position.set(x, y, z);
      sunGroupRef.current.visible = sunHorizonFade > 0.001 && sunRadiance > 0;
    }
    if (sunMeshRef.current) {
      const baseDiameter = 32 * sunScaleMultiplier;
      sunMeshRef.current.scale.set(baseDiameter, baseDiameter, 1);
    }
    if (sunCoronaRef.current) {
      const coronaDiameter = 32 * sunScaleMultiplier * 5.0;
      sunCoronaRef.current.scale.set(coronaDiameter, coronaDiameter, 1);
    }

    if (moonGroupRef.current) {
      moonGroupRef.current.position.set(-x, -y, -z);
      moonGroupRef.current.visible = moonHorizonFade > 0.001;
    }
    if (moonMeshRef.current) {
      const baseDiameter = 30 * moonScaleMultiplier;
      moonMeshRef.current.scale.set(baseDiameter, baseDiameter, 1);
    }
    if (moonGlowRef.current) {
      const glowMultiplier = 3.6 * (moonObjStore?.glowExponent ? 2.6 / moonObjStore.glowExponent : 1.0);
      const glowDiameter = 30 * moonScaleMultiplier * glowMultiplier;
      moonGlowRef.current.scale.set(glowDiameter, glowDiameter, 1);
    }

    // Calculate light intensities respecting user environment settings & object overrides
    const userAmbientIntensity = environment.ambientIntensity ?? 0.6;

    const daylight = THREE.MathUtils.smoothstep(sunHeight, -0.12, 0.12);
    const baseAmbientDay = userAmbientIntensity * (0.6 + Math.max(0, sunHeight) * 0.4);
    const ambientDay = baseAmbientDay * (sunCelestial?.atmosphericContribution ?? 1.0);
    const ambientNight = userAmbientIntensity * 0.35 + (moonCelestial.atmosphericContribution ?? 0.2) * 0.1;
    const newAmbientInt = THREE.MathUtils.lerp(ambientNight, ambientDay, daylight);

    const isNimbus = environment.cloudsEnabled && environment.cloudsType === 'nimbus';
    const isSnowOrBlizzard = environment.cloudsEnabled && (environment.cloudsType === 'blizzard');
    const finalAmbient = isNimbus ? newAmbientInt * 0.7 : (isSnowOrBlizzard ? newAmbientInt * 0.85 : newAmbientInt);

    // Direct Three.js light updates via refs (zero React re-renders!)
    if (ambientLightRef.current) {
      ambientLightRef.current.intensity = finalAmbient;
      ambientLightRef.current.color.copy(_skyResultBottom).lerp(_celestialWhite, daylight);
    }
    if (hemisphereLightRef.current) {
      hemisphereLightRef.current.intensity = THREE.MathUtils.lerp(0.06, 0.5, daylight) * userAmbientIntensity / 0.6;
      hemisphereLightRef.current.color.copy(_skyResultTop).lerp(_hemisphereDay, daylight);
      hemisphereLightRef.current.groundColor.copy(_hemisphereGround).multiplyScalar(THREE.MathUtils.lerp(0.25, 1, daylight));
    }

    // Sun directional light: smoothly transitions and adopts Rayleigh color as it approaches the horizon
    const sunTransition = Math.max(0, Math.min(1, (sunHeight + 0.05) / 0.25));
    // Volumetric intensity belongs to the corona/god rays, not physical lighting.
    const finalSunIntensity = Math.max(0, userDirIntensity) * sunTransition;
    _cloudSunDirection.value.set(x, y, z).transformDirection(state.camera.matrixWorldInverse);
    _cloudSunStrength.value = Math.min(1, finalSunIntensity);

    if (sunLightRef.current) {
      sunLightRef.current.position.set(x, y, z);
      sunLightRef.current.intensity = finalSunIntensity;
      sunLightRef.current.color.copy(_effectiveSunColor);
      sunLightRef.current.castShadow = isDay && finalSunIntensity > 0.05;
      if (sunTargetRef.current) {
        sunLightRef.current.target = sunTargetRef.current;
        sunTargetRef.current.updateMatrixWorld();
      }
    }

    // Moon directional light
    const moonUserIntensity = moonObjStore?.lightProps?.intensity ?? 0.45;
    const moonTransition = Math.max(0, Math.min(1, (moonHeight + 0.05) / 0.25));
    const finalMoonIntensity = Math.max(0, moonUserIntensity) * moonTransition;
    _cloudMoonDirection.value.set(-x, -y, -z).transformDirection(state.camera.matrixWorldInverse);
    _cloudMoonStrength.value = Math.min(1, finalMoonIntensity) * cycle.nightBlend;

    if (moonLightRef.current) {
      moonLightRef.current.position.set(-x, -y, -z);
      moonLightRef.current.intensity = finalMoonIntensity;
      moonLightRef.current.color.copy(moonColor);
      moonLightRef.current.castShadow = !isDay && finalMoonIntensity > 0.05;
      if (moonTargetRef.current) {
        moonLightRef.current.target = moonTargetRef.current;
        moonTargetRef.current.updateMatrixWorld();
      }
    }


    cycle.environmentIntensity = THREE.MathUtils.lerp(0.15, Math.max(0.4, sunHeight * 1.2), daylight);
    scene.environmentIntensity = cycle.environmentIntensity;
  }, -2); // Synchronize before environment capture, cloud shading and lens flares.

  // Calculate sky colors using pre-allocated module-scope constants (zero allocations)
  const getSkyColors = (hour: number) => {
    if (hour < 4) {
      _skyResultTop.copy(_skyMidnightTop);
      _skyResultBottom.copy(_skyMidnightBottom);
    } else if (hour < 6) {
      const t = (hour - 4) / 2;
      _skyResultTop.lerpColors(_skyMidnightTop, _skyDawnTop, t);
      _skyResultBottom.lerpColors(_skyMidnightBottom, _skyDawnBottom, t);
    } else if (hour < 12) {
      const t = (hour - 6) / 6;
      _skyResultTop.lerpColors(_skyDawnTop, _skyNoonTop, t);
      _skyResultBottom.lerpColors(_skyDawnBottom, _skyNoonBottom, t);
    } else if (hour < 16) {
      _skyResultTop.copy(_skyNoonTop);
      _skyResultBottom.copy(_skyNoonBottom);
    } else if (hour < 18) {
      const t = (hour - 16) / 2;
      _skyResultTop.lerpColors(_skyNoonTop, _skyDuskTop, t);
      _skyResultBottom.lerpColors(_skyNoonBottom, _skyDuskBottom, t);
    } else if (hour < 20) {
      const t = (hour - 18) / 2;
      _skyResultTop.lerpColors(_skyDuskTop, _skyMidnightTop, t);
      _skyResultBottom.lerpColors(_skyDuskBottom, _skyMidnightBottom, t);
    } else {
      _skyResultTop.copy(_skyMidnightTop);
      _skyResultBottom.copy(_skyMidnightBottom);
    }
  };

  return (
    <>
      <Environment background frames={Infinity} environmentIntensity={cycle.environmentIntensity}>
        <PortalEvents />
        <mesh name="SkyDome" scale={[100, 100, 100]}>
          <sphereGeometry args={[1, 32, 32]} />
          <shaderMaterial
            side={THREE.BackSide}
            depthWrite={false}
            vertexShader={`
              varying vec3 vWorldPosition;
              void main() {
                vec4 worldPosition = modelMatrix * vec4(position, 1.0);
                vWorldPosition = worldPosition.xyz;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `}
            fragmentShader={`
              uniform vec3 colorTop;
              uniform vec3 colorBottom;
              uniform float nightBlend;
              varying vec3 vWorldPosition;
              void main() {
                vec3 normalPos = normalize(vWorldPosition);
                float h = normalPos.y * 0.5 + 0.5; // Map -1..1 to 0..1
                // Night horizon haze occupies the lower sky; the zenith stays deep.
                float nightHeight = smoothstep(-0.08, 0.8, normalPos.y);
                h = mix(h, nightHeight, nightBlend);
                gl_FragColor = vec4(mix(colorBottom, colorTop, h), 1.0);
              }
            `}
            uniforms={skyUniforms}
          />
        </mesh>
      </Environment>

      <AtmosphericStars />

      {/* Light targets positioned at scene center */}
      <object3D ref={sunTargetRef} position={[0, 0, 0]} />
      <object3D ref={moonTargetRef} position={[0, 0, 0]} />

      <ambientLight ref={ambientLightRef} name="Celestial Ambient Light" intensity={0} />

      <hemisphereLight ref={hemisphereLightRef} name="Celestial Hemisphere Light" args={['#e0f2fe', '#334155', 0]} />

      {/* Sun Directional Light with full-frustum shadow support */}
      <directionalLight
        ref={sunLightRef}
        name="Sun Directional Light"
        position={[200, 400, 180]}
        intensity={1.5}
        color={sunColor}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-camera-near={10}
        shadow-camera-far={800}
        shadow-camera-left={-150}
        shadow-camera-right={150}
        shadow-camera-top={150}
        shadow-camera-bottom={-150}
      />

      {/* Moon Directional Light with full-frustum shadow support */}
      <directionalLight
        ref={moonLightRef}
        name="Moon Directional Light"
        position={[-200, -400, -180]}
        intensity={0.45}
        color={moonColor}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-camera-near={10}
        shadow-camera-far={800}
        shadow-camera-left={-150}
        shadow-camera-right={150}
        shadow-camera-top={150}
        shadow-camera-bottom={-150}
      />

      {/* Physical Sun Visual Celestial System with Procedural Radiant Disk, Atmospheric Corona & Lens Flare */}
      <group
        ref={sunGroupRef}
        name="Physical Sun"
        position={[200, 400, 180]}
        raycast={() => null}
      >
        <Billboard follow lockX={false} lockY={false} lockZ={false}>
          {/* Warm atmosphere uses alpha blending to retain its hue over blue skies. */}
          <mesh ref={sunCoronaRef} position={[0, 0, 0.2]}>
            <planeGeometry args={[1, 1]} />
            <shaderMaterial
              transparent
              depthWrite={false}
              blending={THREE.NormalBlending}
              vertexShader={celestialVertexShader}
              fragmentShader={sunCoronaFragmentShader}
              uniforms={sunCoronaUniforms}
            />
          </mesh>

          {/* Incandescent Core Solar Disk */}
          <mesh ref={sunMeshRef} name="Sun Core" position={[0, 0, 0]}>
            <planeGeometry args={[1, 1]} />
            <shaderMaterial
              transparent
              depthWrite={false}
              vertexShader={celestialVertexShader}
              fragmentShader={sunDiskFragmentShader}
              uniforms={sunDiskUniforms}
            />
          </mesh>


          {/* Interactive Celestial Selection Ring */}
          {isSunSelected && (
            <mesh position={[0, 0, 0.6]}>
              <ringGeometry args={[18 * sunScaleMultiplier, 19.5 * sunScaleMultiplier, 64]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          )}
        </Billboard>
      </group>

      {/* Physical Moon Visual Celestial System with High-Fidelity Procedural Lunar Surface & Soft Glow */}
      <group
        ref={moonGroupRef}
        name="Physical Moon"
        position={[-200, -400, -180]}
        raycast={() => null}
      >
        <Billboard follow lockX={false} lockY={false} lockZ={false}>
          {/* Soft Nocturnal Ethereal Glow */}
          <mesh ref={moonGlowRef} position={[0, 0, -0.4]}>
            <planeGeometry args={[1, 1]} />
            <shaderMaterial
              transparent
              depthWrite={false}
              blending={THREE.AdditiveBlending}
              vertexShader={celestialVertexShader}
              fragmentShader={moonGlowFragmentShader}
              uniforms={moonGlowUniforms}
            />
          </mesh>

          {/* High-Fidelity Procedural Lunar Disk */}
          <mesh ref={moonMeshRef} name="Moon Core" position={[0, 0, 0]}>
            <planeGeometry args={[1, 1]} />
            <shaderMaterial
              transparent
              depthWrite={false}
              vertexShader={celestialVertexShader}
              fragmentShader={moonDiskFragmentShader}
              uniforms={moonDiskUniforms}
            />
          </mesh>

          {/* Interactive Celestial Selection Ring */}
          {isMoonSelected && (
            <mesh position={[0, 0, 0.6]}>
              <ringGeometry args={[16.5 * moonScaleMultiplier, 18 * moonScaleMultiplier, 64]} />
              <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          )}
        </Billboard>
      </group>

      <PhysicalClouds />
      <RainParticles />
      <SnowParticles />
    </>
  );
}
