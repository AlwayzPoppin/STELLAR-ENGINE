import { Effect } from 'postprocessing';
import { Uniform } from 'three';
import { wrapEffect } from '@react-three/postprocessing';

const fragmentShader = `
uniform float sharpness;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec2 texelSize = 1.0 / resolution;
  
  // Contrast Adaptive Sharpening
  // Samples orthogonal cardinal neighbours
  vec3 a = texture2D(inputBuffer, uv + vec2(0.0, -texelSize.y)).rgb;
  vec3 b = texture2D(inputBuffer, uv + vec2(-texelSize.x, 0.0)).rgb;
  vec3 c = texture2D(inputBuffer, uv).rgb;
  vec3 d = texture2D(inputBuffer, uv + vec2(texelSize.x, 0.0)).rgb;
  vec3 e = texture2D(inputBuffer, uv + vec2(0.0, texelSize.y)).rgb;

  // Local contrast limits
  vec3 minColor = min(c, min(min(a, b), min(d, e)));
  vec3 maxColor = max(c, max(max(a, b), max(d, e)));

  // Edge-aware weight calculation: attenuates high-contrast ringing while sharpening texture details
  vec3 amp = clamp(min(minColor, 2.0 - maxColor) / (maxColor + 0.0001), 0.0, 1.0);
  amp = sqrt(amp);
  
  float peak = -0.125 * (sharpness * 2.0);
  vec3 w = amp * peak;
  
  vec3 reconstructed = (a * w + b * w + c + d * w + e * w) / (1.0 + 4.0 * w);
  
  outputColor = vec4(clamp(reconstructed, 0.0, 1.0), inputColor.a);
}
`;

export class AIUpscalingEffectImpl extends Effect {
  constructor({ sharpness = 0.65 }: { sharpness?: number } = {}) {
    super('AIUpscalingEffect', fragmentShader, {
      uniforms: new Map([['sharpness', new Uniform(sharpness)]]),
    });
  }

  set sharpness(value: number) {
    const u = this.uniforms.get('sharpness');
    if (u) u.value = value;
  }

  get sharpness(): number {
    return this.uniforms.get('sharpness')?.value ?? 0.65;
  }
}

export const AIUpscalingEffect = wrapEffect(AIUpscalingEffectImpl);
export default AIUpscalingEffect;
