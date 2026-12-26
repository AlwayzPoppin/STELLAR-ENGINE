// Procedural Shaders for Celestial Sun & Moon Disks + Atmospheric Halos
export const celestialVertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const sunDiskFragmentShader = `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uIntensity;
  uniform sampler2D uTexture;
  uniform float uHasTexture;
  varying vec2 vUv;

  void main() {
    vec2 center = vUv - vec2(0.5);
    float dist = length(center) * 2.0;
    if (dist > 1.0) discard;

    // Smooth antialiased perimeter edge
    float edgeAlpha = 1.0 - smoothstep(0.9, 1.0, dist);

    // Natural solar limb darkening: luminous incandescent center transitioning to warm rim
    float rim = smoothstep(0.35, 0.96, dist);
    vec3 ivory = vec3(1.0, 0.995, 0.975);
    vec3 paleGold = mix(ivory, uColor, 0.08);
    vec3 diskColor = mix(ivory, paleGold, rim * 0.35);

    if (uHasTexture > 0.5) {
      vec4 tex = texture2D(uTexture, vUv);
      diskColor = mix(diskColor, tex.rgb * diskColor, tex.a);
    }

    // Local radiance keeps the core luminous through the existing tone mapper.
    gl_FragColor = vec4(diskColor * 6.0 * uIntensity, edgeAlpha * uOpacity);
  }
`;

export const sunCoronaFragmentShader = `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uIntensity;
  varying vec2 vUv;

  void main() {
    vec2 center = vUv - vec2(0.5);
    float dist = length(center) * 2.0;
    if (dist > 1.0) discard;

    // Two continuous lobes: concentrated radiance and a much quieter atmosphere.
    // Both peak behind the opaque disk, so no annular bands are introduced.
    float innerGlow = exp(-dist * dist * 18.0);
    float broadHalo = exp(-dist * dist * 5.0);
    float edgeFade = 1.0 - smoothstep(0.65, 1.0, dist);
    float alpha = (innerGlow * 0.9 + broadHalo * 0.075) * edgeFade * uOpacity;
    vec3 glareColor = mix(vec3(1.0, 0.98, 0.93), uColor, 0.08);
    vec3 radiance = glareColor * (1.0 + innerGlow * 8.0);
    gl_FragColor = vec4(radiance * uIntensity, alpha);
  }
`;

export const moonGlowFragmentShader = `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uExponent;
  varying vec2 vUv;

  void main() {
    vec2 center = vUv - vec2(0.5);
    float dist = length(center) * 2.0;
    if (dist > 1.0) discard;

    // Soft exponential nocturnal lunar halo
    float expVal = max(1.2, uExponent);
    float falloff = pow(clamp(1.0 - dist, 0.0, 1.0), expVal);
    float innerGlow = pow(clamp(1.0 - dist, 0.0, 1.0), expVal * 2.2) * 1.6;

    float intensity = (falloff * 0.75 + innerGlow) * uOpacity;
    gl_FragColor = vec4(uColor, intensity);
  }
`;

export const moonDiskFragmentShader = `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform sampler2D uTexture;
  uniform float uHasTexture;
  uniform float uTextureOpacity;
  varying vec2 vUv;

  // High-performance hash for procedural lunar geology
  vec3 hash33(vec3 p3) {
    p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
    p3 += dot(p3, p3.yxz + 33.33);
    return fract((p3.xxy + p3.yxx) * p3.zyx);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = dot(hash33(vec3(i, 0.0)).xy, f - vec2(0.0, 0.0));
    float b = dot(hash33(vec3(i + vec2(1.0, 0.0), 0.0)).xy, f - vec2(1.0, 0.0));
    float c = dot(hash33(vec3(i + vec2(0.0, 1.0), 0.0)).xy, f - vec2(0.0, 1.0));
    float d = dot(hash33(vec3(i + vec2(1.0, 1.0), 0.0)).xy, f - vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.15;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 center = vUv - vec2(0.5);
    float dist = length(center) * 2.0;
    if (dist > 1.0) discard;

    // Smooth antialiased perimeter edge
    float edgeAlpha = 1.0 - smoothstep(0.94, 1.0, dist);

    // 3D Spherical projection for authentic spherical curvature
    float z = sqrt(max(0.0, 1.0 - dist * dist));
    vec2 sphereCoord = center / (z + 0.42);

    // Procedural lunar maria (dark volcanic basalt) and highland crater systems
    float maria = fbm(sphereCoord * 3.8 + vec2(1.7, 2.3));
    float craterRays = fbm(sphereCoord * 11.2 + vec2(0.4, 0.9));
    float terrain = maria * 0.65 + craterRays * 0.35;

    // Rich lunar palette: cool dark basaltic maria vs silvery highland anorthosite
    vec3 mariaColor = uColor * vec3(0.52, 0.56, 0.62);
    vec3 highlandColor = mix(uColor, vec3(0.96, 0.98, 1.0), 0.45);
    vec3 surfaceColor = mix(mariaColor, highlandColor, smoothstep(-0.25, 0.35, terrain));

    // Lunar limb darkening: physical optical falloff towards perimeter
    float limb = pow(z, 0.35);
    vec3 finalColor = surfaceColor * mix(0.72, 1.04, limb);

    // Blend user texture if assigned
    if (uHasTexture > 0.5) {
      vec4 tex = texture2D(uTexture, vUv);
      float blend = clamp(uTextureOpacity * tex.a, 0.0, 1.0);
      finalColor = mix(finalColor, tex.rgb, blend);
    }

    gl_FragColor = vec4(finalColor, edgeAlpha * uOpacity);
  }
`;
