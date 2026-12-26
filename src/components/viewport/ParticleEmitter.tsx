import React from 'react';
import { useFrame } from '@react-three/fiber';
import { SceneObject } from '../../store/useStore';
import * as THREE from 'three';

let cachedCircleTexture: THREE.CanvasTexture | null = null;
function getCircleTexture() {
  if (cachedCircleTexture) return cachedCircleTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    gradient.addColorStop(0.3, 'rgba(255, 255, 255, 0.6)');
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);
  }
  cachedCircleTexture = new THREE.CanvasTexture(canvas);
  return cachedCircleTexture;
}

let cachedRealisticTexture: THREE.CanvasTexture | null = null;
function getRealisticTexture() {
  if (cachedRealisticTexture) return cachedRealisticTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 64);
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = 64;
    tempCanvas.height = 64;
    const tempCtx = tempCanvas.getContext('2d');
    if (tempCtx) {
      const drawPuff = (x: number, y: number, r: number, op: number) => {
        tempCtx.fillStyle = `rgba(255, 255, 255, ${op})`;
        tempCtx.beginPath();
        tempCtx.arc(x, y, r, 0, Math.PI * 2);
        tempCtx.fill();
      };
      drawPuff(32, 32, 13, 0.45);
      const numPuffs = 12;
      for (let i = 0; i < numPuffs; i++) {
        const angle = (i / numPuffs) * Math.PI * 2;
        const dist = 6 + Math.sin(angle * 3) * 6 + Math.cos(angle * 5) * 3;
        const px = 32 + Math.cos(angle) * dist;
        const py = 32 + Math.sin(angle) * dist;
        const size = 5 + Math.random() * 8;
        drawPuff(px, py, size, 0.15 + Math.random() * 0.2);
      }
      ctx.filter = 'blur(4px)';
      ctx.drawImage(tempCanvas, 0, 0);
    }
    const imgData = ctx.getImageData(0, 0, 64, 64);
    const data = imgData.data;
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const idx = (y * 64 + x) * 4;
        const alpha = data[idx + 3];
        if (alpha > 0) {
          const nx = x - 32;
          const ny = y - 32;
          const dist = Math.sqrt(nx * nx + ny * ny);
          const s1 = Math.sin(x * 0.35 + 2.0) * Math.cos(y * 0.35 + 1.0);
          const s2 = Math.sin(x * 0.7 + y * 0.4) * 0.45;
          const noise = (s1 + s2 + 1.45) / 2.9;
          const edgeFade = Math.max(0, 1 - (dist / 32));
          data[idx + 3] = alpha * (0.55 + noise * 0.45) * edgeFade;
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);
  }
  cachedRealisticTexture = new THREE.CanvasTexture(canvas);
  return cachedRealisticTexture;
}

let cachedSparkTexture: THREE.CanvasTexture | null = null;
function getSparkTexture() {
  if (cachedSparkTexture) return cachedSparkTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 32, 32);
    const baseGrad = ctx.createRadialGradient(16, 16, 0, 16, 16, 10);
    baseGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    baseGrad.addColorStop(0.4, 'rgba(255, 255, 255, 0.4)');
    baseGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = baseGrad;
    ctx.beginPath();
    ctx.arc(16, 16, 16, 0, Math.PI * 2);
    ctx.fill();
    const flareGradX = ctx.createLinearGradient(0, 16, 32, 16);
    flareGradX.addColorStop(0, 'rgba(255, 255, 255, 0.0)');
    flareGradX.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
    flareGradX.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.strokeStyle = flareGradX;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 16);
    ctx.lineTo(32, 16);
    ctx.stroke();
    const flareGradY = ctx.createLinearGradient(16, 0, 16, 32);
    flareGradY.addColorStop(0, 'rgba(255, 255, 255, 0.0)');
    flareGradY.addColorStop(0.5, 'rgba(255, 255, 255, 1.0)');
    flareGradY.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.strokeStyle = flareGradY;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(16, 32);
    ctx.stroke();
  }
  cachedSparkTexture = new THREE.CanvasTexture(canvas);
  return cachedSparkTexture;
}

export function ParticleEmitter({ type, isPlaying, particleProps }: { type: string; isPlaying: boolean; particleProps?: SceneObject['particleProps'] }) {
  const count = particleProps?.count ?? 150;
  const speedVal = particleProps?.speed ?? 1.5;
  const sizeVal = particleProps?.size ?? (type === 'fire' ? 0.35 : type === 'tornado' ? 0.55 : type === 'smoke' ? 0.55 : type === 'water' ? 0.25 : type === 'sparks' ? 0.15 : 0.2);
  const colorVal = particleProps?.color ?? (type === 'fire' ? '#f97316' : type === 'tornado' ? '#a3a3a3' : type === 'smoke' ? '#a3a3a3' : type === 'water' ? '#38bdf8' : type === 'sparks' ? '#eab308' : '#ffffff');
  const opacityVal = particleProps?.opacity ?? (type === 'fire' ? 0.75 : type === 'tornado' ? 0.7 : type === 'smoke' ? 0.25 : type === 'water' ? 0.6 : type === 'sparks' ? 0.9 : 0.5);
  const shapeVal = particleProps?.shape ?? ((type === 'fire' || type === 'tornado') ? 'realistic' : type === 'sparks' ? 'spark' : 'circle');
  const lifetimeVal = particleProps?.lifetime ?? (type === 'smoke' ? 4.5 : type === 'sparks' ? 3.5 : 4.0);

  const emitSparks = particleProps?.emitSparks ?? true;
  const sparksBlendMode = particleProps?.sparksBlendMode ?? 'additive';
  const sparksEmissionRate = particleProps?.sparksEmissionRate ?? 200;
  const spreadVal = particleProps?.spread ?? 1.0;

  const pointsRef = React.useRef<THREE.Points>(null);
  const embersRef = React.useRef<THREE.Points>(null);

  const circleTexture = getCircleTexture();
  const realisticTexture = getRealisticTexture();
  const sparkTexture = getSparkTexture();

  const activeTexture = React.useMemo(() => {
    if (shapeVal === 'circle') return circleTexture;
    if (shapeVal === 'realistic') return realisticTexture;
    if (shapeVal === 'spark') return sparkTexture;
    return null;
  }, [shapeVal, circleTexture, realisticTexture, sparkTexture]);

  const tintColor = React.useMemo(() => new THREE.Color(colorVal), [colorVal]);

  const [positions, phases, velocities, maxLifes] = React.useMemo(() => {
    const pos = new Float32Array(count * 3);
    const phs = new Float32Array(count);
    const vels = new Float32Array(count * 3);
    const mlf = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      phs[i] = Math.random() * lifetimeVal; // Start life offset
      mlf[i] = lifetimeVal;

      vels[i * 3] = (Math.random() - 0.5) * speedVal * 0.25;
      vels[i * 3 + 1] = speedVal * (1.2 + Math.random() * 0.8);
      vels[i * 3 + 2] = (Math.random() - 0.5) * speedVal * 0.25;
    }
    return [pos, phs, vels, mlf];
  }, [count, lifetimeVal, speedVal]);

  const embersCount = Math.floor(sparksEmissionRate * 1.5);

  const [ePositions, ePhases, eVelocities, eMaxLifes] = React.useMemo(() => {
    if (type !== 'fire') return [new Float32Array(0), new Float32Array(0), new Float32Array(0), new Float32Array(0)];
    const pos = new Float32Array(embersCount * 3);
    const phs = new Float32Array(embersCount);
    const vels = new Float32Array(embersCount * 3);
    const mlf = new Float32Array(embersCount);

    for (let i = 0; i < embersCount; i++) {
      phs[i] = Math.random() * (lifetimeVal * 0.8);
      mlf[i] = lifetimeVal * 0.8;

      vels[i * 3] = (Math.random() - 0.5) * speedVal * 0.5;
      vels[i * 3 + 1] = speedVal * (1.8 + Math.random() * 1.0);
      vels[i * 3 + 2] = (Math.random() - 0.5) * speedVal * 0.5;
    }
    return [pos, phs, vels, mlf];
  }, [type, embersCount, lifetimeVal, speedVal]);

  const typeInt = type === 'fire' ? 0 : type === 'tornado' ? 1 : type === 'smoke' ? 2 : type === 'water' ? 3 : type === 'sparks' ? 4 : 5;

  const uniforms = React.useMemo(() => ({
    uTime: { value: 0 },
    uColor: { value: tintColor },
    uSize: { value: sizeVal },
    uSpeed: { value: speedVal },
    uSpread: { value: spreadVal },
    uOpacity: { value: opacityVal },
    uTexture: { value: activeTexture },
    uHasTexture: { value: activeTexture !== null },
    uType: { value: typeInt },
    uIsPlaying: { value: isPlaying ? 1.0 : 0.0 }
  }), [tintColor, sizeVal, speedVal, spreadVal, opacityVal, activeTexture, typeInt, isPlaying]);

  const embersUniforms = React.useMemo(() => ({
    uTime: { value: 0 },
    uColor: { value: tintColor },
    uSize: { value: sizeVal * 0.22 },
    uSpeed: { value: speedVal },
    uSpread: { value: spreadVal },
    uOpacity: { value: opacityVal * 0.9 },
    uTexture: { value: sparkTexture },
    uHasTexture: { value: true },
    uType: { value: 6 }, // 6 = Embers
    uIsPlaying: { value: isPlaying ? 1.0 : 0.0 }
  }), [tintColor, sizeVal, speedVal, spreadVal, opacityVal, sparkTexture, isPlaying]);

  useFrame((state) => {
    if (!isPlaying) return;
    const time = state.clock.getElapsedTime();
    if (pointsRef.current) {
      (pointsRef.current.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
    }
    if (embersRef.current) {
      (embersRef.current.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
    }
  });

  const effectStyles = React.useMemo(() => {
    switch (type) {
      case 'fire': return { blending: THREE.AdditiveBlending };
      case 'tornado': return { blending: THREE.NormalBlending };
      case 'smoke': return { blending: THREE.NormalBlending };
      case 'water': return { blending: THREE.NormalBlending };
      case 'sparks': return { blending: THREE.AdditiveBlending };
      default: return { blending: THREE.NormalBlending };
    }
  }, [type]);

  const vertexShader = React.useMemo(() => `
    uniform float uTime;
    uniform float uSize;
    uniform int uType;
    uniform float uSpeed;
    uniform float uSpread;
    uniform float uIsPlaying;

    attribute float aPhase;
    attribute float aMaxLife;
    attribute vec3 aVelocity;

    varying float vLifeProgress;
    varying float vPhase;

    void main() {
      float simulatedTime = uIsPlaying > 0.5 ? uTime : 0.0;
      float life = mod(simulatedTime * uSpeed + aPhase, aMaxLife);
      float progress = life / aMaxLife;
      vLifeProgress = progress;
      vPhase = aPhase;

      vec3 pos = position;

      if (uType == 0) { // Fire
        float height = progress * aMaxLife;
        pos.y += height;

        float rCoeff = abs(sin(aPhase * 14.3));
        float neckFactor = progress < 0.15 ? 1.0 : (progress < 0.5 ? 0.35 : 0.9);
        float baseRadius = 0.28 * uSpread * neckFactor * (1.1 - progress * 0.4) * rCoeff;
        
        pos.x += cos(aPhase) * baseRadius;
        pos.z += sin(aPhase) * baseRadius;
      } 
      else if (uType == 6) { // Embers
        pos.y += progress * aMaxLife;
        float radialDist = 0.08 * uSpread * (1.0 - progress * 0.35);
        float spin = progress * 3.5 + aPhase;
        pos.x += cos(spin) * radialDist;
        pos.z += sin(spin) * radialDist;
        
        pos.x += aVelocity.x * life;
        pos.y += aVelocity.y * life * 0.5;
        pos.z += aVelocity.z * life;
      }
      else {
        pos.x += aVelocity.x * life;
        pos.y += aVelocity.y * life;
        pos.z += aVelocity.z * life;
      }

      vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
      
      float sizeMultiplier = 1.0;
      if (uType == 0) sizeMultiplier = (1.1 - progress * 0.45);
      else if (uType == 1) sizeMultiplier = (1.0 + progress * 0.5);
      else if (uType == 6) sizeMultiplier = (1.0 - progress * 0.5);
      else sizeMultiplier = (0.6 + progress * 1.0);

      gl_PointSize = uSize * sizeMultiplier * (300.0 / -mvPosition.z);
      gl_Position = projectionMatrix * mvPosition;
    }
  `, []);

  const fragmentShader = React.useMemo(() => `
    uniform vec3 uColor;
    uniform float uOpacity;
    uniform sampler2D uTexture;
    uniform bool uHasTexture;
    uniform int uType;

    varying float vLifeProgress;
    varying float vPhase;

    void main() {
      float alpha = 1.0;
      if (vLifeProgress < 0.1) alpha = vLifeProgress / 0.1;
      else if (vLifeProgress > 0.5) alpha = 1.0 - (vLifeProgress - 0.5) / 0.5;

      alpha = clamp(alpha, 0.0, 1.0) * uOpacity;

      vec3 finalColor = uColor;

      if (uType == 0) { // Fire
        if (vLifeProgress < 0.15) {
          float t = vLifeProgress / 0.15;
          finalColor = mix(vec3(3.0, 2.8, 2.5), vec3(2.0, 1.4, 0.2), t) * uColor;
        } else if (vLifeProgress < 0.65) {
          float t = (vLifeProgress - 0.15) / 0.5;
          finalColor = mix(vec3(2.0, 1.4, 0.2), vec3(1.6, 0.35, 0.0), t) * uColor;
        } else {
          float t = (vLifeProgress - 0.65) / 0.35;
          finalColor = mix(vec3(1.6, 0.35, 0.0), vec3(0.1, 0.1, 0.1), t) * uColor;
        }
      } 
      else if (uType == 6) { // Embers
        if (vLifeProgress < 0.2) {
          finalColor = vec3(1.2, 1.0, 0.6);
        } else if (vLifeProgress < 0.7) {
          finalColor = vec3(1.0, 0.45, 0.05);
        } else {
          float fade = max(0.0, 1.0 - (vLifeProgress - 0.7) / 0.3);
          finalColor = vec3(0.9 * fade, 0.1 * fade, 0.0);
        }
      }

      if (uHasTexture) {
        vec4 texColor = texture2D(uTexture, gl_PointCoord);
        if (texColor.a < 0.01) discard;
        gl_FragColor = vec4(finalColor, alpha * texColor.a);
      } else {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float dist = length(uv);
        if (dist > 0.5) discard;
        float circleAlpha = (0.5 - dist) * 2.0;
        gl_FragColor = vec4(finalColor, alpha * circleAlpha);
      }
    }
  `, []);

  return (
    <>
      <points ref={pointsRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          <bufferAttribute attach="attributes-aPhase" args={[phases, 1]} />
          <bufferAttribute attach="attributes-aMaxLife" args={[maxLifes, 1]} />
          <bufferAttribute attach="attributes-aVelocity" args={[velocities, 3]} />
        </bufferGeometry>
        <shaderMaterial
          uniforms={uniforms}
          vertexShader={vertexShader}
          fragmentShader={fragmentShader}
          transparent={true}
          depthWrite={false}
          blending={effectStyles.blending}
        />
      </points>
      {type === 'fire' && emitSparks && (
        <points ref={embersRef}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[ePositions, 3]} />
            <bufferAttribute attach="attributes-aPhase" args={[ePhases, 1]} />
            <bufferAttribute attach="attributes-aMaxLife" args={[eMaxLifes, 1]} />
            <bufferAttribute attach="attributes-aVelocity" args={[eVelocities, 3]} />
          </bufferGeometry>
          <shaderMaterial
            uniforms={embersUniforms}
            vertexShader={vertexShader}
            fragmentShader={fragmentShader}
            transparent={true}
            depthWrite={false}
            blending={sparksBlendMode === 'additive' ? THREE.AdditiveBlending : THREE.NormalBlending}
          />
        </points>
      )}
    </>
  );
}
