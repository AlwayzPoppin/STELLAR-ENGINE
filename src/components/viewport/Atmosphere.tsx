import { useRef, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useStore } from '../../store/useStore';
import * as THREE from 'three';
import { _cloudSunDirection, _cloudSunStrength, _cloudMoonDirection, _cloudMoonStrength, _cloudNightBlend } from './CloudLighting';

const midnightColor = new THREE.Color('#75839e');
const dawnColor = new THREE.Color('#e09375');
const noonColor = new THREE.Color('#ffffff');
const duskColor = new THREE.Color('#e06a3b');
export function getCloudColor(currentHour: number, c = new THREE.Color()) {
  if (currentHour < 4) {
    c.copy(midnightColor);
  } else if (currentHour < 6) {
    const t = (currentHour - 4) / 2;
    c.lerpColors(midnightColor, dawnColor, t);
  } else if (currentHour < 12) {
    const t = (currentHour - 6) / 6;
    c.lerpColors(dawnColor, noonColor, t);
  } else if (currentHour < 16) {
    c.copy(noonColor);
  } else if (currentHour < 18) {
    const t = (currentHour - 16) / 2;
    c.lerpColors(noonColor, duskColor, t);
  } else if (currentHour < 20) {
    const t = (currentHour - 18) / 2;
    c.lerpColors(duskColor, midnightColor, t);
  } else {
    c.copy(midnightColor);
  }
  return c;
}

function seededRandom(seed: number) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

const COMPASS_DEGREES: Record<string, number> = {
  N: 270,
  NE: 315,
  E: 0,
  SE: 45,
  S: 90,
  SW: 135,
  W: 180,
  NW: 225,
};

export function getWindAngle(direction: string | undefined): number {
  const deg = COMPASS_DEGREES[direction || 'SE'] ?? 45;
  return (deg * Math.PI) / 180;
}

function IndividualCloud({
  initialX,
  y,
  z,
  scale,
  speedMultiplier,
  cloudsType,
}: {
  initialX: number;
  y: number;
  z: number;
  scale: number;
  speedMultiplier: number;
  cloudsType: 'volumetric' | 'flat' | 'nimbus' | 'snow' | 'blizzard';
}) {
  const environment = useStore((s) => s.environment);
  const xRef = useRef(initialX);
  const zRef = useRef(z);
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    const isPaused = useStore.getState().isPaused;
    if (isPaused) return;
    if (groupRef.current && environment.cloudsEnabled) {
      // Wind Vector Calculation
      const angle = environment.windEnabled ? getWindAngle(environment.windDirection) : 0.0;
      const strength = environment.windEnabled ? (environment.windStrength || 2.0) * 0.75 : environment.cloudsSpeed * 1.5;

      xRef.current += Math.cos(angle) * strength * speedMultiplier * delta * 4.0;
      zRef.current += Math.sin(angle) * strength * speedMultiplier * delta * 4.0;

      // Boundary reset loop
      if (xRef.current > 180) xRef.current = -180;
      if (xRef.current < -180) xRef.current = 180;
      if (zRef.current > 180) zRef.current = -180;
      if (zRef.current < -180) zRef.current = 180;

      // Dissipation fading near bounds
      const maxDist = Math.max(Math.abs(xRef.current), Math.abs(zRef.current));
      let fade = 1.0;
      if (maxDist > 130) {
        fade = Math.max(0.0, (180 - maxDist) / 50);
      }

      const activeScale = scale * fade;
      groupRef.current.scale.set(activeScale, activeScale, activeScale);
      groupRef.current.position.set(xRef.current, y, zRef.current);
    }
  });

  if (!environment.cloudsEnabled) return null;

  return (
    <group ref={groupRef}>
      {cloudsType === 'flat' ? (
        <FlatCloudCluster position={[0, 0, 0]} scale={1} />
      ) : cloudsType === 'snow' ? (
        <SnowCloudCluster position={[0, 0, 0]} scale={1} />
      ) : (
        <CloudCluster position={[0, 0, 0]} scale={1} />
      )}
    </group>
  );
}

const CirrusShader = {
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform vec3 uColor;
    uniform float uDensity;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      vec2 shift = vec2(100.0);
      mat2 rot = mat2(cos(0.5), sin(0.5), -sin(0.5), cos(0.5));
      for (int i = 0; i < 4; ++i) {
        v += a * noise(p);
        p = rot * p * 2.0 + shift;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = vUv * 6.0;
      uv.x -= uTime * 0.012;
      uv.y += uTime * 0.004;

      float n1 = fbm(uv * 1.6);
      float n2 = fbm(uv * 3.2 + vec2(n1 * 1.5));
      
      float wispVal = n2 * n1;

      float alpha = smoothstep(0.18, 0.55, wispVal * uDensity);

      float distFromCenter = length(vUv - vec2(0.5));
      float borderFade = smoothstep(0.5, 0.32, distFromCenter);

      gl_FragColor = vec4(uColor, alpha * borderFade * 0.9);
    }
  `
};

function CirrusClouds() {
  const { scene } = useThree();
  const environment = useStore((s) => s.environment);
  const cloudColor = useMemo(() => getCloudColor(useStore.getState().environment.timeOfDay), []);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const timeRef = useRef(0);

  useFrame((_, delta) => {
    const isPaused = useStore.getState().isPaused;
    if (materialRef.current && environment.cloudsEnabled) {
      materialRef.current.uniforms.uColor.value.copy(scene.userData.celestialCycle?.cloudColor ?? cloudColor);
      materialRef.current.uniforms.uDensity.value = environment.cloudsDensity;
      if (isPaused) return;
      const speed = environment.windEnabled ? (environment.windStrength || 2.0) * 0.2 : environment.cloudsSpeed * 0.4;
      timeRef.current += delta * speed;
      materialRef.current.uniforms.uTime.value = timeRef.current;
    }
  });

  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uColor: { value: new THREE.Color() },
    uDensity: { value: 1.0 },
  }), []);

  if (!environment.cloudsEnabled) return null;

  return (
    <mesh position={[0, 160, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[2000, 2000, 4, 4]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={CirrusShader.vertexShader}
        fragmentShader={CirrusShader.fragmentShader}
        uniforms={uniforms}
        transparent={true}
        depthWrite={false}
        side={THREE.DoubleSide}
        blending={THREE.NormalBlending}
      />
    </mesh>
  );
}

export function PhysicalClouds() {
  const environment = useStore((s) => s.environment);
  const { scene } = useThree();
  const cloudGroup = useRef<THREE.Group>(null);
  useFrame(() => {
    const color = scene.userData.celestialCycle?.cloudColor;
    if (!color) return;
    cloudGroup.current?.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(material => {
        if (material instanceof THREE.MeshStandardMaterial) material.color.copy(color);
      });
    });
  }, -1);

  const cloudsList = useMemo(() => {
    const arr = [];
    let seed = 100;
    for (let i = 0; i < 24; i++) {
      const rx = seededRandom(seed++);
      const rz = seededRandom(seed++);
      const ry = seededRandom(seed++);
      const rs = seededRandom(seed++);
      const rsp = seededRandom(seed++);

      const x = (rx - 0.5) * 360;
      const z = (rz - 0.5) * 360;
      const y = 30 + ry * 12;
      const scale = 0.7 + rs * 1.3;
      const speedMultiplier = 0.7 + rsp * 0.6;

      arr.push({ id: i, x, y, z, scale, speedMultiplier });
    }
    return arr;
  }, []);

  if (!environment.cloudsEnabled) return null;

  if (environment.cloudsType === 'cirrus') {
    return <group ref={cloudGroup} name="Atmospheric Clouds"><CirrusClouds /></group>;
  }

  if (environment.cloudsType === 'nimbus') {
    return <group ref={cloudGroup} name="Atmospheric Clouds"><NimbusCirrusClouds /></group>;
  }

  if (environment.cloudsType === 'blizzard') {
    return <group ref={cloudGroup} name="Atmospheric Clouds"><BlizzardCirrusClouds /></group>;
  }

  return (
    <group ref={cloudGroup} name="Atmospheric Clouds">
      {cloudsList.map((cloud) => (
        <IndividualCloud
          key={cloud.id}
          initialX={cloud.x}
          y={cloud.y}
          z={cloud.z}
          scale={cloud.scale}
          speedMultiplier={cloud.speedMultiplier}
          cloudsType={environment.cloudsType as any}

        />
      ))}
    </group>
  );
}

// Reuse existing celestial directions plus a low night-sky scattering term.
const addCelestialCloudRim: THREE.MeshStandardMaterial['onBeforeCompile'] = (shader) => {
  shader.uniforms.uCloudSunDirection = _cloudSunDirection;
  shader.uniforms.uCloudSunStrength = _cloudSunStrength;
  shader.uniforms.uCloudMoonDirection = _cloudMoonDirection;
  shader.uniforms.uCloudMoonStrength = _cloudMoonStrength;
  shader.uniforms.uCloudNightBlend = _cloudNightBlend;
  shader.fragmentShader = 'uniform vec3 uCloudSunDirection;\nuniform float uCloudSunStrength;\nuniform vec3 uCloudMoonDirection;\nuniform float uCloudMoonStrength;\nuniform float uCloudNightBlend;\n' + shader.fragmentShader;
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    `
    #if NUM_DIR_LIGHTS > 0
      float sunFacing = max(dot(normal, uCloudSunDirection), 0.0);
      float cloudRim = pow(1.0 - abs(normal.z), 2.0);
      float daylight = uCloudSunStrength;
      outgoingLight += vec3(1.0, 0.72, 0.36) * sunFacing * cloudRim * daylight * 0.12;
      float moonFacing = max(dot(normal, uCloudMoonDirection), 0.0);
      outgoingLight += vec3(0.34, 0.43, 0.65) * uCloudNightBlend * 0.012;
      outgoingLight += vec3(0.46, 0.60, 0.88) * moonFacing * cloudRim * uCloudMoonStrength * 0.065;
    #endif
    #include <opaque_fragment>
    `,
  );
};

function CloudCluster({
  position,
  scale = 1,
}: {
  position: [number, number, number];
  scale?: number;
}) {
  const environment = useStore((s) => s.environment);
  const cloudColor = useMemo(() => getCloudColor(useStore.getState().environment.timeOfDay), []);

  return (
    <group name="Sun-lit Cloud" position={position} scale={[scale, scale, scale]}>
      {/* Overlapping opaque spheres that seamlessly blend into a continuous organic mass */}
      {/* Base Center Puff */}
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[10 * environment.cloudsDensity, 16, 16]} />
        <meshStandardMaterial onBeforeCompile={addCelestialCloudRim}
          color={cloudColor}
          roughness={0.95}
          metalness={0.0}
        />
      </mesh>
      {/* Right Puff */}
      <mesh position={[6 * environment.cloudsDensity, -1 * environment.cloudsDensity, -2 * environment.cloudsDensity]} castShadow receiveShadow>
        <sphereGeometry args={[8 * environment.cloudsDensity, 16, 16]} />
        <meshStandardMaterial onBeforeCompile={addCelestialCloudRim}
          color={cloudColor}
          roughness={0.95}
          metalness={0.0}
        />
      </mesh>
      {/* Left Puff */}
      <mesh position={[-6 * environment.cloudsDensity, -1.5 * environment.cloudsDensity, 2 * environment.cloudsDensity]} castShadow receiveShadow>
        <sphereGeometry args={[7 * environment.cloudsDensity, 16, 16]} />
        <meshStandardMaterial onBeforeCompile={addCelestialCloudRim}
          color={cloudColor}
          roughness={0.95}
          metalness={0.0}
        />
      </mesh>
      {/* Top Puff */}
      <mesh position={[0, 4 * environment.cloudsDensity, 0]} castShadow receiveShadow>
        <sphereGeometry args={[7 * environment.cloudsDensity, 16, 16]} />
        <meshStandardMaterial onBeforeCompile={addCelestialCloudRim}
          color={cloudColor}
          roughness={0.95}
          metalness={0.0}
        />
      </mesh>
      {/* Front Puff */}
      <mesh position={[2 * environment.cloudsDensity, -1 * environment.cloudsDensity, 5 * environment.cloudsDensity]} castShadow receiveShadow>
        <sphereGeometry args={[6 * environment.cloudsDensity, 16, 16]} />
        <meshStandardMaterial onBeforeCompile={addCelestialCloudRim}
          color={cloudColor}
          roughness={0.95}
          metalness={0.0}
        />
      </mesh>
      {/* Back Puff */}
      <mesh position={[-2 * environment.cloudsDensity, -0.5 * environment.cloudsDensity, -5 * environment.cloudsDensity]} castShadow receiveShadow>
        <sphereGeometry args={[6 * environment.cloudsDensity, 16, 16]} />
        <meshStandardMaterial onBeforeCompile={addCelestialCloudRim}
          color={cloudColor}
          roughness={0.95}
          metalness={0.0}
        />
      </mesh>
    </group>
  );
}

function FlatCloudCluster({
  position,
  scale = 1,
}: {
  position: [number, number, number];
  scale?: number;
}) {
  const environment = useStore((s) => s.environment);
  const cloudColor = useMemo(() => getCloudColor(useStore.getState().environment.timeOfDay), []);

  return (
    <group name="Sun-lit Cloud" position={position} scale={[scale, scale, scale]}>
      {/* Low-poly horizontal flat clouds layers */}
      {/* Base Layer */}
      <mesh castShadow receiveShadow>
        <boxGeometry args={[30 * environment.cloudsDensity, 1.2 * environment.cloudsDensity, 16 * environment.cloudsDensity]} />
        <meshStandardMaterial onBeforeCompile={addCelestialCloudRim}
          color={cloudColor}
          roughness={0.95}
          metalness={0.0}
        />
      </mesh>
      {/* Top Offset Layer */}
      <mesh position={[4 * environment.cloudsDensity, 0.6 * environment.cloudsDensity, -2 * environment.cloudsDensity]} castShadow receiveShadow>
        <boxGeometry args={[18 * environment.cloudsDensity, 0.8 * environment.cloudsDensity, 10 * environment.cloudsDensity]} />
        <meshStandardMaterial onBeforeCompile={addCelestialCloudRim}
          color={cloudColor}
          roughness={0.95}
          metalness={0.0}
        />
      </mesh>
      {/* Secondary side-wing layer */}
      <mesh position={[-6 * environment.cloudsDensity, -0.3 * environment.cloudsDensity, 3 * environment.cloudsDensity]} castShadow receiveShadow>
        <boxGeometry args={[12 * environment.cloudsDensity, 0.6 * environment.cloudsDensity, 8 * environment.cloudsDensity]} />
        <meshStandardMaterial onBeforeCompile={addCelestialCloudRim}
          color={cloudColor}
          roughness={0.95}
          metalness={0.0}
        />
      </mesh>
    </group>
  );
}

const NimbusCirrusShader = {
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform vec3 uColor;
    uniform float uDensity;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      vec2 shift = vec2(100.0);
      mat2 rot = mat2(cos(0.5), sin(0.5), -sin(0.5), cos(0.5));
      for (int i = 0; i < 5; ++i) {
        v += a * noise(p);
        p = rot * p * 2.1 + shift;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec2 uv = vUv * 5.0;
      uv.x -= uTime * 0.024;
      uv.y += uTime * 0.008;

      float n1 = fbm(uv * 1.4);
      float n2 = fbm(uv * 2.8 + vec2(n1 * 2.0));
      
      float stormVal = n2 * 0.7 + n1 * 0.5;

      float alpha = smoothstep(0.12, 0.45, stormVal * uDensity * 1.3);

      float distFromCenter = length(vUv - vec2(0.5));
      float borderFade = smoothstep(0.5, 0.35, distFromCenter);

      gl_FragColor = vec4(uColor, alpha * borderFade * 0.95);
    }
  `
};

function NimbusCirrusClouds() {
  const { scene } = useThree();
  const environment = useStore((s) => s.environment);
  const cloudColor = useMemo(() => new THREE.Color('#2a3342'), []);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const timeRef = useRef(0);

  useFrame((_, delta) => {
    const isPaused = useStore.getState().isPaused;
    if (materialRef.current && environment.cloudsEnabled) {
      materialRef.current.uniforms.uColor.value.copy(cloudColor);
      if (scene.userData.celestialCycle) materialRef.current.uniforms.uColor.value.multiply(scene.userData.celestialCycle.cloudColor);
      materialRef.current.uniforms.uDensity.value = environment.cloudsDensity;
      if (isPaused) return;
      const speed = environment.windEnabled ? (environment.windStrength || 2.0) * 0.3 : environment.cloudsSpeed * 0.6;
      timeRef.current += delta * speed;
      materialRef.current.uniforms.uTime.value = timeRef.current;
    }
  });

  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uColor: { value: new THREE.Color('#2a3342') },
    uDensity: { value: 1.0 },
  }), []);

  if (!environment.cloudsEnabled) return null;

  return (
    <mesh position={[0, 160, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[2000, 2000, 4, 4]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={NimbusCirrusShader.vertexShader}
        fragmentShader={NimbusCirrusShader.fragmentShader}
        uniforms={uniforms}
        transparent={true}
        depthWrite={false}
        side={THREE.DoubleSide}
        blending={THREE.NormalBlending}
      />
    </mesh>
  );
}

function BlizzardCirrusClouds() {
  const { scene } = useThree();
  const environment = useStore((s) => s.environment);
  const cloudColor = useMemo(() => new THREE.Color('#e5edf5'), []); // Crispy cold snow-white blizzard overcast
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const timeRef = useRef(0);

  useFrame((_, delta) => {
    const isPaused = useStore.getState().isPaused;
    if (materialRef.current && environment.cloudsEnabled) {
      materialRef.current.uniforms.uColor.value.copy(cloudColor);
      if (scene.userData.celestialCycle) materialRef.current.uniforms.uColor.value.multiply(scene.userData.celestialCycle.cloudColor);
      materialRef.current.uniforms.uDensity.value = environment.cloudsDensity;
      if (isPaused) return;
      const speed = environment.windEnabled ? (environment.windStrength || 2.0) * 0.3 : environment.cloudsSpeed * 0.6;
      timeRef.current += delta * speed;
      materialRef.current.uniforms.uTime.value = timeRef.current;
    }
  });

  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uColor: { value: new THREE.Color('#e5edf5') },
    uDensity: { value: 1.0 },
  }), []);

  if (!environment.cloudsEnabled) return null;

  return (
    <mesh position={[0, 160, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[2000, 2000, 4, 4]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={NimbusCirrusShader.vertexShader}
        fragmentShader={NimbusCirrusShader.fragmentShader}
        uniforms={uniforms}
        transparent={true}
        depthWrite={false}
        side={THREE.DoubleSide}
        blending={THREE.NormalBlending}
      />
    </mesh>
  );
}

function SnowCloudCluster({
  position,
  scale = 1,
}: {
  position: [number, number, number];
  scale?: number;
}) {
  const environment = useStore((s) => s.environment);
  const cloudColor = '#eef3f8'; // Crisp, cold fluffy snow white
  const d = environment.cloudsDensity;

  return (
    <group position={position} scale={[scale, scale, scale]}>
      {/* Thick overlapping cold snow pillows - flattened Y, expanded X/Z */}
      {/* Base Center Puff */}
      <mesh castShadow receiveShadow scale={[1.6, 0.7, 1.6]}>
        <sphereGeometry args={[9 * d, 16, 16]} />
        <meshStandardMaterial color={cloudColor} roughness={0.98} metalness={0.0} />
      </mesh>
      {/* Right Puff */}
      <mesh position={[6 * d, -0.5 * d, -2 * d]} scale={[1.5, 0.65, 1.5]} castShadow receiveShadow>
        <sphereGeometry args={[7.5 * d, 16, 16]} />
        <meshStandardMaterial color={cloudColor} roughness={0.98} metalness={0.0} />
      </mesh>
      {/* Left Puff */}
      <mesh position={[-6 * d, -0.5 * d, 2 * d]} scale={[1.5, 0.65, 1.5]} castShadow receiveShadow>
        <sphereGeometry args={[7 * d, 16, 16]} />
        <meshStandardMaterial color={cloudColor} roughness={0.98} metalness={0.0} />
      </mesh>
      {/* Top Puff */}
      <mesh position={[0, 3 * d, 0]} scale={[1.4, 0.6, 1.4]} castShadow receiveShadow>
        <sphereGeometry args={[7 * d, 16, 16]} />
        <meshStandardMaterial color={cloudColor} roughness={0.98} metalness={0.0} />
      </mesh>
      {/* Front Puff */}
      <mesh position={[2 * d, -0.2 * d, 6 * d]} scale={[1.4, 0.6, 1.4]} castShadow receiveShadow>
        <sphereGeometry args={[6.5 * d, 16, 16]} />
        <meshStandardMaterial color={cloudColor} roughness={0.98} metalness={0.0} />
      </mesh>
      {/* Back Puff */}
      <mesh position={[-2 * d, -0.2 * d, -6 * d]} scale={[1.4, 0.6, 1.4]} castShadow receiveShadow>
        <sphereGeometry args={[6.5 * d, 16, 16]} />
        <meshStandardMaterial color={cloudColor} roughness={0.98} metalness={0.0} />
      </mesh>
    </group>
  );
}
