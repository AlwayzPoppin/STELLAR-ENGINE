import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useStore } from '../../store/useStore';
import * as THREE from 'three';
import { useManagedTexture } from '../../utils/TextureManager';
import { getWindAngle } from './Atmosphere';

function useDynamicTexture(url: string | null) {
  return useManagedTexture(url, { repeatX: 1, repeatY: 1 });
}

export function RainParticles() {
  const environment = useStore((s) => s.environment);
  const count = 1500; // Number of rain streaks
  const pointsRef = useRef<THREE.Points>(null);
  const linesRef = useRef<THREE.LineSegments>(null);

  // Dynamic custom texture
  const customTexture = useDynamicTexture(environment.rainTextureUrl);

  // Generate initial positions and speed multipliers
  const rainData = useMemo(() => {
    const positions = new Float32Array(count * 6); // 2 vertices per line, 3 coords each
    const speeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 200;
      const z = (Math.random() - 0.5) * 200;
      const y = Math.random() * 120; // Scattered heights
      const length = 2.0 + Math.random() * 2.0;

      // Vertex 0: Top
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;

      // Vertex 1: Bottom
      positions[i * 6 + 3] = x;
      positions[i * 6 + 4] = y - length;
      positions[i * 6 + 5] = z;

      speeds[i] = 0.8 + Math.random() * 0.4;
    }
    return { positions, speeds };
  }, [count]);

  const posAttributeRef = useRef<THREE.BufferAttribute>(null);

  useFrame((_, delta) => {
    // Read the absolute latest environment settings from the store to avoid stale closures
    const activeEnv = useStore.getState().environment;
    const isPaused = useStore.getState().isPaused;
    if (isPaused) return;
    const activeRef = activeEnv.rainTextureUrl && customTexture ? pointsRef : linesRef;
    if (!activeRef.current || !activeEnv.rainEnabled || !posAttributeRef.current) return;

    const positions = posAttributeRef.current.array as Float32Array;
    const speed = activeEnv.rainSpeed || 1.0;
    const density = activeEnv.rainIntensity || 0.5;

    // Wind Vector
    const windRad = getWindAngle(activeEnv.windDirection);
    const windX = activeEnv.windEnabled ? Math.cos(windRad) * (activeEnv.windStrength || 2.0) : 0;
    const windZ = activeEnv.windEnabled ? Math.sin(windRad) * (activeEnv.windStrength || 2.0) : 0;

    // We animate the Y and horizontal positions
    for (let i = 0; i < count; i++) {
      // Scale count based on density (deactivate drops that exceed current density)
      if (i > count * density) {
        // Hide drop by setting vertices to 0
        positions[i * 6 + 1] = -10;
        positions[i * 6 + 4] = -10;
        continue;
      }

      const dropSpeed = rainData.speeds[i] * speed * 90.0 * delta;

      let topY = positions[i * 6 + 1];
      topY -= dropSpeed;

      let x = positions[i * 6];
      let z = positions[i * 6 + 2];

      // Wind drift force on drop
      x += windX * delta * 20.0 * rainData.speeds[i];
      z += windZ * delta * 20.0 * rainData.speeds[i];

      // Reset when drop falls below the ground
      if (topY < 0) {
        topY = 100 + Math.random() * 30;
        x = (Math.random() - 0.5) * 200;
        z = (Math.random() - 0.5) * 200;
      }

      positions[i * 6] = x;
      positions[i * 6 + 1] = topY;
      positions[i * 6 + 2] = z;

      // Bottom Vertex slants in wind direction
      positions[i * 6 + 3] = x + windX * 1.5;
      positions[i * 6 + 4] = topY - (2.0 + rainData.speeds[i] * 2.0); // Dynamic length
      positions[i * 6 + 5] = z + windZ * 1.5;
    }

    posAttributeRef.current.needsUpdate = true;
  });

  // Reactive render check
  const renderRain = useStore((state) => state.environment.rainEnabled);
  if (!renderRain) return null;

  if (environment.rainTextureUrl && customTexture) {
    return (
      <points ref={pointsRef}>
        <bufferGeometry>
          <bufferAttribute
            ref={posAttributeRef}
            attach="attributes-position"
            args={[rainData.positions, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          map={customTexture}
          size={1.6}
          sizeAttenuation={true}
          transparent={true}
          opacity={0.8 * (environment.rainIntensity || 0.5)}
          depthWrite={false}
        />
      </points>
    );
  }

  return (
    <lineSegments ref={linesRef}>
      <bufferGeometry>
        <bufferAttribute
          ref={posAttributeRef}
          attach="attributes-position"
          args={[rainData.positions, 3]}
        />
      </bufferGeometry>
      <lineBasicMaterial
        color="#78a0d0"
        transparent={true}
        opacity={0.35 * (environment.rainIntensity || 0.5)}
        depthWrite={false}
        linewidth={1}
      />
    </lineSegments>
  );
}

export function SnowParticles() {
  const environment = useStore((s) => s.environment);
  const count = 1200; // Number of snowflakes
  const pointsRef = useRef<THREE.Points>(null);

  // Dynamic custom texture
  const customTexture = useDynamicTexture(environment.snowTextureUrl);

  // Generate initial positions, speed multipliers, and horizontal drift offsets
  const snowData = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    const offsets = new Float32Array(count); // side-to-side oscillation phase offsets

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 200; // X
      positions[i * 3 + 1] = Math.random() * 120;     // Y
      positions[i * 3 + 2] = (Math.random() - 0.5) * 200; // Z

      speeds[i] = 0.4 + Math.random() * 0.4;
      offsets[i] = Math.random() * Math.PI * 2;
    }
    return { positions, speeds, offsets };
  }, [count]);

  // Soft fluffy circular snowflake texture generated procedurally
  const snowTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 16;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(8, 8, 0, 8, 8, 8);
      gradient.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
      gradient.addColorStop(0.4, 'rgba(255, 255, 255, 0.7)');
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 16, 16);
    }
    return new THREE.CanvasTexture(canvas);
  }, []);

  const posAttributeRef = useRef<THREE.BufferAttribute>(null);

  useFrame((state, delta) => {
    // Read the absolute latest environment settings from the store to avoid stale closures
    const activeEnv = useStore.getState().environment;
    const isPaused = useStore.getState().isPaused;
    if (isPaused) return;
    if (!pointsRef.current || !activeEnv.snowEnabled || !posAttributeRef.current) return;

    const positions = posAttributeRef.current.array as Float32Array;
    const speed = activeEnv.snowSpeed || 1.0;
    const density = activeEnv.snowIntensity || 0.5;
    const time = state.clock.getElapsedTime();

    // Wind Vector
    const windRad = getWindAngle(activeEnv.windDirection);
    const windX = activeEnv.windEnabled ? Math.cos(windRad) * (activeEnv.windStrength || 2.0) : 0;
    const windZ = activeEnv.windEnabled ? Math.sin(windRad) * (activeEnv.windStrength || 2.0) : 0;
    const turbulence = activeEnv.windTurbulence || 0.5;

    for (let i = 0; i < count; i++) {
      if (i > count * density) {
        positions[i * 3 + 1] = -10; // Hide
        continue;
      }

      // Slower snow flutter fall
      let y = positions[i * 3 + 1];
      y -= snowData.speeds[i] * speed * 15.0 * delta;

      // Wind-driven dynamic drift with turbulence gusts
      let x = positions[i * 3];
      let z = positions[i * 3 + 2];

      const gust = activeEnv.windEnabled ? (1.0 + Math.sin(time * 2.0 + snowData.offsets[i]) * turbulence) : 1.0;
      x += windX * gust * delta * 15.0 * snowData.speeds[i] + Math.sin(time * 1.5 + snowData.offsets[i]) * 4.0 * delta;
      z += windZ * gust * delta * 15.0 * snowData.speeds[i] + Math.cos(time * 1.2 + snowData.offsets[i]) * 3.0 * delta;

      // Reset when snow reaches ground Y = 0
      if (y < 0) {
        y = 100 + Math.random() * 20;
        x = (Math.random() - 0.5) * 200;
        z = (Math.random() - 0.5) * 200;
      }

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
    }

    posAttributeRef.current.needsUpdate = true;
  });

  // Reactive render check
  const renderSnow = useStore((state) => state.environment.snowEnabled);
  if (!renderSnow) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          ref={posAttributeRef}
          attach="attributes-position"
          args={[snowData.positions, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        map={customTexture || snowTexture}
        size={1.5}
        sizeAttenuation={true}
        transparent={true}
        opacity={0.8 * (environment.snowIntensity || 0.5)}
        depthWrite={false}
      />
    </points>
  );
}
