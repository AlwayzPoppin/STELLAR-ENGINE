import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

// A stable sparse field with broad, low-contrast density variation, not clusters.
export default function AtmosphericStars() {
  const material = useRef<THREE.ShaderMaterial>(null);
  const geometry = useMemo(() => {
    let seed = 731;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
    const positions: number[] = [], sizes: number[] = [], brightness: number[] = [];
    while (sizes.length < 700) {
      const y = random() * 2 - 1, angle = random() * Math.PI * 2;
      const radius = Math.sqrt(1 - y * y), x = radius * Math.cos(angle), z = radius * Math.sin(angle);
      const density = 0.55 + 0.18 * Math.sin(x * 3 + z * 2) + 0.12 * Math.cos(y * 4 - z);
      if (random() > density) continue;
      positions.push(x * 320, y * 320, z * 320);
      const bright = random() > 0.97;
      sizes.push(bright ? 1.8 + random() * 0.7 : 0.8 + random() * 0.7);
      brightness.push(bright ? 0.5 + random() * 0.25 : 0.045 + Math.pow(random(), 3) * 0.23);
    }
    const result = new THREE.BufferGeometry();
    result.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    result.setAttribute('starSize', new THREE.Float32BufferAttribute(sizes, 1));
    result.setAttribute('starBrightness', new THREE.Float32BufferAttribute(brightness, 1));
    return result;
  }, []);
  const uniforms = useMemo(() => ({ nightOpacity: { value: 0 }, pixelRatio: { value: 1 } }), []);
  useFrame(({ scene, gl, camera }) => {
    if (!material.current) return;
    material.current.uniforms.nightOpacity.value = scene.userData.celestialCycle?.nightBlend ?? 0;
    material.current.uniforms.pixelRatio.value = gl.getPixelRatio();
    // Keep the distant sky centered around the view without parallax.
    points.current?.position.copy(camera.position);
  }, -1);
  const points = useRef<THREE.Points>(null);
  return <points ref={points} name="Atmospheric Stars" geometry={geometry} frustumCulled={false}>
    <shaderMaterial ref={material} uniforms={uniforms} transparent depthWrite={false} toneMapped={false}
      vertexShader={`attribute float starSize; attribute float starBrightness;
        uniform float pixelRatio; varying float brightness; varying float horizon;
        void main(){ brightness=starBrightness; horizon=smoothstep(0.0,0.22,normalize(position).y);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_PointSize=starSize*pixelRatio; }`}
      fragmentShader={`uniform float nightOpacity; varying float brightness; varying float horizon;
        void main(){ float r=length(gl_PointCoord-0.5)*2.0;
          float alpha=(1.0-smoothstep(0.15,1.0,r))*brightness*horizon*nightOpacity;
          gl_FragColor=vec4(vec3(0.82,0.88,1.0),alpha); }`} />
  </points>;
}
