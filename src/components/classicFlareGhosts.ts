// Atlas coordinates use texture UVs (the PNG's Y axis is inverted).
// Preserve the authored ghost shapes instead of adding a second flare renderer.
export const CLASSIC_GHOSTS = [
  { source: [0.565, 0.437], sourceRadius: 0.034, position: 0.565, sizeMultiplier: 0.55, opacity: 1, gain: 1 },
  { source: [0.607, 0.392], sourceRadius: 0.034, position: 0.615, sizeMultiplier: 0.80, opacity: 0.82, gain: 3 },
  { source: [0.727, 0.281], sourceRadius: 0.051, position: 0.670, sizeMultiplier: 1.20, opacity: 0.64, gain: 1.2 },
  { source: [0.784, 0.216], sourceRadius: 0.060, position: 0.736, sizeMultiplier: 1.70, opacity: 0.46, gain: 0.5 },
  { source: [0.896, 0.111], sourceRadius: 0.056, position: 0.808, sizeMultiplier: 2.30, opacity: 0.29, gain: 12 },
  { source: [0.953, 0.054], sourceRadius: 0.044, position: 0.890, sizeMultiplier: 3.10, opacity: 0.16, gain: 40 },
] as const;
// Normalize the atlas's uneven authored energy before applying the fade curve.
// In particular, the last red ghost has almost transparent RGB/alpha.

const ghostSamples = CLASSIC_GHOSTS.map(ghost => `
  {
    vec2 source = vec2(${ghost.source.join(', ')});
    float oldDistance = length(vMapUv - source) / ${ghost.sourceRadius};
    retained *= smoothstep(0.9, 1.1, oldDistance);
    vec2 local = (vMapUv - vec2(${ghost.position}, ${1 - ghost.position})) / ${0.034 * ghost.sizeMultiplier};
    float mask = 1.0 - smoothstep(0.78, 1.0, length(local));
    if (mask > 0.0) {
      vec4 ghost = texture2D(map, source + local * ${ghost.sourceRadius});
      float alpha = ghost.a * mask * ${ghost.opacity.toFixed(2)};
      ghostEnergy += ghost.rgb * alpha * ${ghost.gain.toFixed(1)};
      ghostAlpha += alpha;
    }
  }
`).join('\n');

export const classicGhostMapFragment = `
#ifdef USE_MAP
  vec4 sampledDiffuseColor = texture2D(map, vMapUv);
  if (uClassicGhosts) {
    float retained = 1.0;
    vec3 ghostEnergy = vec3(0.0);
    float ghostAlpha = 0.0;
    ${ghostSamples}
    // Sum premultiplied energy, then return straight RGB for SRC_ALPHA blending.
    // This retains layer opacity as a single overall multiplier, even in overlaps.
    ghostEnergy += sampledDiffuseColor.rgb * sampledDiffuseColor.a * retained;
    ghostAlpha += sampledDiffuseColor.a * retained;
    sampledDiffuseColor = vec4(ghostEnergy / max(ghostAlpha, 0.00001), ghostAlpha);
  }
  diffuseColor *= sampledDiffuseColor;
#endif
`;
