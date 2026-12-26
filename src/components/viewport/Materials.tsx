import React, { useRef, useMemo, useEffect } from 'react';
import { useFrame } from '@react-three/fiber';
import { useStore, SceneObject } from '../../store/useStore';
import * as THREE from 'three';
import { useManagedTexture } from '../../utils/TextureManager';

export function CustomMaterial({
  material,
  obj,
  meshRef,
}: {
  material: SceneObject['material'];
  obj?: SceneObject;
  meshRef?: React.RefObject<THREE.Mesh | THREE.Object3D | null>;
}) {
  const wireframeMode = useStore((state) => state.wireframeMode);
  const activeTool = useStore((state) => state.activeTool);

  const rx = material?.repeatX ?? 2;
  const ry = material?.repeatY ?? 2;

  const waveHeight = material?.waveHeight ?? 0.08;
  const waveSpeed = material?.waveSpeed ?? 1.0;

  const isWater =
    material?.map === 'water' ||
    material?.normalMap === 'water' ||
    (material?.map && material.map.includes('waternormals.jpg')) ||
    (material?.normalMap && material.normalMap.includes('waternormals.jpg'));

  // Centralized texture acquisition and instance caching
  const texture = useManagedTexture(material?.map, {
    isNormalMap: false,
    repeatX: rx,
    repeatY: ry,
    isWater: !!isWater,
  });

  const normalTexture = useManagedTexture(material?.normalMap, {
    isNormalMap: true,
    repeatX: rx,
    repeatY: ry,
    isWater: !!isWater,
  });

  // Persistent memoized uniforms for shader injection (ensures values update even when Three.js caches WebGLProgram)
  const uniforms = useMemo(() => ({
    uTime: { value: 0 },
    uWaveHeight: { value: waveHeight },
    uWaveSpeed: { value: waveSpeed },
    uWeightTime: { value: 0 },
    uIsWeightPainting: { value: 0 },
    uElectricParams: { value: new THREE.Vector3(1, 1, 1) },
    uWindParams: { value: new THREE.Vector3(1, 1, 1) },
    uPulseParams: { value: new THREE.Vector3(1, 1, 1) },
    uJiggleOffset: { value: new THREE.Vector3(0, 0, 0) },
  }), []);

  const textureRef = useRef<THREE.Texture | null>(null);
  const normalTextureRef = useRef<THREE.Texture | null>(null);

  // Inertial physics state tracking for Jiggle Secondary Motion
  const prevWorldPos = useRef<THREE.Vector3 | null>(null);
  const worldVel = useRef(new THREE.Vector3(0, 0, 0));
  const prevWorldVel = useRef(new THREE.Vector3(0, 0, 0));
  const jiggleDisp = useRef(new THREE.Vector3(0, 0, 0)); // Spring displacement in world space
  const jiggleVel = useRef(new THREE.Vector3(0, 0, 0));  // Spring velocity
  const _tempWorldPos = useMemo(() => new THREE.Vector3(), []);
  const _tempWorldQuat = useMemo(() => new THREE.Quaternion(), []);
  const _tempInvQuat = useMemo(() => new THREE.Quaternion(), []);
  const _tempLocalJiggle = useMemo(() => new THREE.Vector3(), []);
  const _tempAcc = useMemo(() => new THREE.Vector3(), []);
  const _tempForce = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    textureRef.current = texture;
  }, [texture]);

  useEffect(() => {
    normalTextureRef.current = normalTexture;
  }, [normalTexture]);

  useEffect(() => {
    uniforms.uWaveHeight.value = waveHeight;
  }, [waveHeight, uniforms]);

  useEffect(() => {
    uniforms.uWaveSpeed.value = waveSpeed;
  }, [waveSpeed, uniforms]);

  useFrame((state, delta) => {
    const time = state.clock.getElapsedTime();
    if (isWater) {
      uniforms.uTime.value = time;
      if (textureRef.current) {
        textureRef.current.offset.x = time * 0.015;
        textureRef.current.offset.y = time * 0.015;
      }
      if (normalTextureRef.current) {
        normalTextureRef.current.offset.x = -time * 0.02;
        normalTextureRef.current.offset.y = time * 0.01;
      }
    }

    uniforms.uWeightTime.value = time;
    uniforms.uIsWeightPainting.value = activeTool === 'weightPaint' ? 1.0 : 0.0;

    if (obj) {
      uniforms.uElectricParams.value.set(
        obj.weightEffectSpeedR ?? obj.weightEffectSpeed ?? 1.0,
        obj.weightEffectStrengthR ?? obj.weightEffectStrength ?? 1.0,
        obj.weightEffectScaleR ?? obj.weightEffectScale ?? 1.0
      );
      uniforms.uWindParams.value.set(
        obj.weightEffectSpeedG ?? obj.weightEffectSpeed ?? 1.0,
        obj.weightEffectStrengthG ?? obj.weightEffectStrength ?? 1.0,
        obj.weightEffectScaleG ?? obj.weightEffectScale ?? 1.0
      );
      uniforms.uPulseParams.value.set(
        obj.weightEffectSpeedB ?? obj.weightEffectSpeed ?? 1.0,
        obj.weightEffectStrengthB ?? obj.weightEffectStrength ?? 1.0,
        obj.weightEffectScaleB ?? obj.weightEffectScale ?? 1.0
      );
    }

    // Dynamic Inertial Jiggle Physics Simulation (Secondary Motion)
    const dt = Math.min(delta, 0.05);
    if (dt > 0.0001) {
      if (meshRef?.current) {
        meshRef.current.updateWorldMatrix(true, false);
        meshRef.current.getWorldPosition(_tempWorldPos);
        meshRef.current.getWorldQuaternion(_tempWorldQuat);
      } else if (obj) {
        _tempWorldPos.set(obj.position[0], obj.position[1], obj.position[2]);
        _tempWorldQuat.setFromEuler(new THREE.Euler(obj.rotation[0], obj.rotation[1], obj.rotation[2]));
      }

      if (!prevWorldPos.current) {
        prevWorldPos.current = _tempWorldPos.clone();
        worldVel.current.set(0, 0, 0);
        prevWorldVel.current.set(0, 0, 0);
      } else {
        // Calculate velocity (P_t - P_{t-1}) / dt
        worldVel.current.subVectors(_tempWorldPos, prevWorldPos.current).divideScalar(dt);
        prevWorldPos.current.copy(_tempWorldPos);

        // Calculate acceleration (V_t - V_{t-1}) / dt
        _tempAcc.subVectors(worldVel.current, prevWorldVel.current).divideScalar(dt);
        prevWorldVel.current.copy(worldVel.current);

        // Clamp extreme spikes from teleports / resets
        _tempAcc.clampLength(0, 80.0);
        worldVel.current.clampLength(0, 50.0);

        // User parameters from store (sliders range 0.0 to 3.0, default ~1.0)
        const dampingParam = obj?.weightEffectSpeedA ?? obj?.weightEffectSpeed ?? 1.0;
        const stiffnessParam = obj?.weightEffectStrengthA ?? obj?.weightEffectStrength ?? 1.0;
        const scaleParam = obj?.weightEffectScaleA ?? obj?.weightEffectScale ?? 1.0;

        // Stiffness k (natural frequency) and damping c
        const k = Math.max(8.0, stiffnessParam * 32.0);
        const c = Math.max(0.5, dampingParam * 4.2);

        // Inertial force: pushes in opposite direction of acceleration and velocity
        _tempForce
          .copy(_tempAcc)
          .multiplyScalar(-0.15 * scaleParam)
          .addScaledVector(worldVel.current, -0.06 * scaleParam);

        // Spring acceleration = Inertia - k * displacement - c * velocity
        const springAccX = _tempForce.x - k * jiggleDisp.current.x - c * jiggleVel.current.x;
        const springAccY = _tempForce.y - k * jiggleDisp.current.y - c * jiggleVel.current.y;
        const springAccZ = _tempForce.z - k * jiggleDisp.current.z - c * jiggleVel.current.z;

        // Semi-implicit Euler integration
        jiggleVel.current.x += springAccX * dt;
        jiggleVel.current.y += springAccY * dt;
        jiggleVel.current.z += springAccZ * dt;

        jiggleDisp.current.x += jiggleVel.current.x * dt;
        jiggleDisp.current.y += jiggleVel.current.y * dt;
        jiggleDisp.current.z += jiggleVel.current.z * dt;

        // Clamp displacement for stability
        jiggleDisp.current.clampLength(0, 1.2 * Math.max(0.2, scaleParam));

        // Convert world-space displacement into mesh local space
        _tempInvQuat.copy(_tempWorldQuat).invert();
        _tempLocalJiggle.copy(jiggleDisp.current).applyQuaternion(_tempInvQuat);

        uniforms.uJiggleOffset.value.copy(_tempLocalJiggle);
      }
    }
  });

  const hasVertexWeights = Boolean(
    obj?.vertexWeights &&
    Object.keys(obj.vertexWeights).length > 0 &&
    Object.values(obj.vertexWeights).some((w) => Array.isArray(w) && w.length > 0)
  );
  const isWeightPainting = activeTool === 'weightPaint';
  const shouldEnableVertexColors = hasVertexWeights || isWeightPainting;

  const customProgramCacheKey = React.useCallback(() => {
    if (isWater) return 'water_material_custom_shader';
    return shouldEnableVertexColors
      ? 'weight_animated_standard_material_with_colors'
      : 'weight_animated_standard_material_base';
  }, [isWater, shouldEnableVertexColors]);

  const handleBeforeCompile = React.useCallback(
    (shader: any) => {
      // Connect shader uniforms to persistent memoized uniforms object
      Object.assign(shader.uniforms, uniforms);

      if (isWater) {
        shader.vertexShader =
          `
        uniform float uTime;
        uniform float uWaveHeight;
        uniform float uWaveSpeed;
        varying float vWaveHeight;
      ` + shader.vertexShader;

        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float wave = sin(position.x * 4.0 + uTime * 2.0 * uWaveSpeed) * uWaveHeight + 
                       cos(position.z * 4.0 + uTime * 1.5 * uWaveSpeed) * uWaveHeight;
          transformed.y += wave;
          vWaveHeight = wave;
        `
        );

        shader.fragmentShader =
          `
        uniform float uWaveHeight;
        varying float vWaveHeight;
      ` + shader.fragmentShader;

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
          #include <map_fragment>
          
          vec3 baseColor = diffuseColor.rgb;
          vec3 deepColor = baseColor * 0.15;
          vec3 crestColor = clamp(baseColor * 1.4 + vec3(0.0, 0.15, 0.2), 0.0, 1.0);
          
          float heightFactor = (vWaveHeight / max(0.01, uWaveHeight)) * 0.5 + 0.5;
          heightFactor = clamp(heightFactor, 0.0, 1.0);
          
          vec3 waterColor = mix(deepColor, crestColor, heightFactor);
          
          float foamThreshold = 0.85;
          if (heightFactor > foamThreshold) {
            float foamIntensity = (heightFactor - foamThreshold) / (1.0 - foamThreshold);
            waterColor = mix(waterColor, vec3(1.0, 1.0, 1.0), foamIntensity * 0.45);
          }
          
          diffuseColor.rgb = waterColor;
        `
        );
      } else {
        shader.vertexShader =
          `
        uniform float uWeightTime;
        uniform float uIsWeightPainting;
        uniform vec3 uElectricParams;
        uniform vec3 uWindParams;
        uniform vec3 uPulseParams;
        uniform vec3 uJiggleOffset;
        varying vec4 vVertexWeights;
        varying float vElectricGlow;
        varying float vPulseGlow;
      ` + shader.vertexShader;

        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>

          #if defined( USE_COLOR_ALPHA )
            vVertexWeights = color;
            float wElectric = color.r;
            float wWind = color.g;
            float wPulse = color.b;
            float wJiggle = color.a;
          #elif defined( USE_COLOR )
            vVertexWeights = vec4(color, 0.0);
            float wElectric = color.r;
            float wWind = color.g;
            float wPulse = color.b;
            float wJiggle = 0.0;
          #else
            vVertexWeights = vec4(0.0);
            float wElectric = 0.0;
            float wWind = 0.0;
            float wPulse = 0.0;
            float wJiggle = 0.0;
          #endif

          // 1. Wind Sway (Green channel) - organic sine wave sway in X/Z driven by vertex weight
          if (wWind > 0.001) {
            float windTime = uWeightTime * uWindParams.x * 2.5;
            float windWave = sin(windTime + position.y * uWindParams.z * 2.0 + position.x * 1.5) * 
                             cos(windTime * 0.7 + position.z * 1.2);
            vec3 windDisplacement = vec3(windWave * 0.25 * uWindParams.y * wWind, 0.0, windWave * 0.15 * uWindParams.y * wWind);
            transformed += windDisplacement;
          }

          // 2. Electrical Jitter (Red channel) - high-frequency erratic jitter displacement
          if (wElectric > 0.001) {
            float eTime = uWeightTime * uElectricParams.x * 35.0;
            float jitterX = sin(eTime + position.y * 50.0 * uElectricParams.z) * cos(eTime * 1.3);
            float jitterY = cos(eTime * 1.2 + position.x * 50.0 * uElectricParams.z);
            float jitterZ = sin(eTime * 0.9 + position.z * 50.0 * uElectricParams.z);
            transformed += vec3(jitterX, jitterY, jitterZ) * 0.06 * uElectricParams.y * wElectric;
            vElectricGlow = wElectric * (0.5 + 0.5 * sin(eTime * 2.0));
          } else {
            vElectricGlow = 0.0;
          }

          // 3. Dynamic Inertial Jiggle Physics (Alpha channel) - real-time movement inertia, jump/throw lag & bounce
          if (wJiggle > 0.001) {
            vec3 jiggleDisp = uJiggleOffset * wJiggle;
            float jiggleMag = length(uJiggleOffset);
            if (jiggleMag > 0.0001) {
              float normalAlign = dot(normal, normalize(uJiggleOffset));
              vec3 bulgeDisp = normal * (normalAlign * jiggleMag * 0.45) * wJiggle;
              transformed += jiggleDisp + bulgeDisp;
            } else {
              transformed += jiggleDisp;
            }
          }

          // 4. Pulse Glow (Blue channel)
          if (wPulse > 0.001) {
            float pTime = uWeightTime * uPulseParams.x * 3.0;
            vPulseGlow = wPulse * (0.5 + 0.5 * sin(pTime + length(position) * uPulseParams.z * 2.0)) * uPulseParams.y;
          } else {
            vPulseGlow = 0.0;
          }
        `
        );

        shader.fragmentShader =
          `
        uniform float uIsWeightPainting;
        varying vec4 vVertexWeights;
        varying float vElectricGlow;
        varying float vPulseGlow;
      ` + shader.fragmentShader;

        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #if defined( USE_COLOR_ALPHA ) || defined( USE_COLOR )
          if (uIsWeightPainting > 0.5) {
            vec3 weightVisual = vec3(0.0);
            weightVisual += vec3(1.0, 0.2, 0.2) * vVertexWeights.r;
            weightVisual += vec3(0.1, 0.9, 0.3) * vVertexWeights.g;
            weightVisual += vec3(0.2, 0.4, 1.0) * vVertexWeights.b;
            weightVisual += vec3(0.9, 0.2, 0.9) * vVertexWeights.a;
            
            float totalWeight = clamp(vVertexWeights.r + vVertexWeights.g + vVertexWeights.b + vVertexWeights.a, 0.0, 1.0);
            diffuseColor.rgb = mix(diffuseColor.rgb * 0.35, weightVisual, totalWeight);
          } else {
            // Retain illuminated base diffuseColor without multiplying by weight data
            if (vElectricGlow > 0.01) {
              diffuseColor.rgb += vec3(1.0, 0.35, 0.1) * vElectricGlow * 1.5;
            }
            if (vPulseGlow > 0.01) {
              diffuseColor.rgb += vec3(0.2, 0.5, 1.0) * vPulseGlow * 1.5;
            }
          }
          #endif
        `
        );
      }
    },
    [isWater, uniforms]
  );

  if (!material) return null;

  // Three compiles map support into the shader. Rebuild only when a map slot
  // becomes populated or empty, including after asynchronous texture loading.
  const shaderKey = [isWater ? 'water' : 'surface', !!texture, !!normalTexture].join(':');
  if (isWater) {
    return (
      <meshStandardMaterial
        key={shaderKey}
        color={material.color || '#38bdf8'}
        roughness={0.05}
        metalness={0.1}
        envMapIntensity={material.envMapIntensity ?? 1.0}
        map={texture}
        normalMap={normalTexture}
        wireframe={wireframeMode}
        transparent={true}
        opacity={material.opacity !== undefined ? material.opacity : 0.65}
        customProgramCacheKey={customProgramCacheKey}
        onBeforeCompile={handleBeforeCompile}
      />
    );
  }

  return (
    <meshStandardMaterial
      key={shaderKey}
      color={material.color || '#4f46e5'}
      roughness={material.roughness ?? 0.3}
      metalness={material.metalness ?? 0.2}
      envMapIntensity={material.envMapIntensity ?? 1.0}
      map={texture}
      normalMap={normalTexture}
      wireframe={wireframeMode}
      vertexColors={shouldEnableVertexColors}
      transparent={material.opacity !== undefined && material.opacity < 1.0}
      opacity={material.opacity !== undefined ? material.opacity : 1.0}
      customProgramCacheKey={customProgramCacheKey}
      onBeforeCompile={handleBeforeCompile}
    />
  );
}
