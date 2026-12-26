import { useAssetStore } from '../useAssetStore';
import type { SceneObject, EngineState } from '../types';
import { syncSceneObjects } from '../scene/sync';
import type { SliceContext } from '../context';

type ScriptsSlice = Pick<EngineState,
  | 'createScriptForObject' | 'addScript' | 'openScripts' | 'activeScriptId'
  | 'openScript' | 'closeScript' | 'setActiveScript'
>;

export function createScriptsSlice({ set, get }: SliceContext): ScriptsSlice {
  return {
    createScriptForObject: (objectId) => {
      const scriptId = crypto.randomUUID();
      const obj = get().objects.find((o) => o.id === objectId);
      const isModel = obj && (obj.type === 'gltf' || obj.type === 'mesh' || (obj.type as string) === 'fbx');

      const defaultContent = isModel
        ? `// Interactive Shader Demo Script for energy/VFX meshes
// Cycles between Option A (PBR warp) and Option B (neon glow) every 5 seconds.

if (!self.userData.shaderDemo) {
  const simplexNoiseGLSL = \`
    vec4 permute(vec4 x){return mod(((x*34.0)+1.0)*x, 289.0);}
    float snoise(vec3 v){ 
      const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
      const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);
      vec3 i  = floor(v + dot(v, C.yyy) );
      vec3 x0 =   v - i + dot(i, C.xxx) ;
      vec3 g = step(x0.yzx, x0.xyz);
      vec3 l = 1.0 - g;
      vec3 i1 = min( g.xyz, l.zxy );
      vec3 i2 = max( g.xyz, l.zxy );
      vec3 x1 = x0 - i1 + 1.0 * C.xxx;
      vec3 x2 = x0 - i2 + 2.0 * C.xxx;
      vec3 x3 = x0 - D.yyy;
      i = mod(i, 289.0 ); 
      vec4 p = permute( permute( permute( 
                 i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
               + i.y + vec4(0.0, i1.y, i2.y, 1.0 )) 
               + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));
      float n_ = 0.142857142857; // 1.0/7.0
      vec3  ns = n_ * D.wyz - D.xzx;
      vec4 j = p - 49.0 * floor(p * ns.z *ns.z);  //  mod(p,7*7)
      vec4 x_ = floor(j * ns.z);
      vec4 y_ = floor(j - 7.0 * x_ );    // mod(j,N)
      vec4 x = x_ *ns.x + ns.yyyy;
      vec4 y = y_ *ns.x + ns.yyyy;
      vec4 h = 1.0 - abs(x) - abs(y);
      vec4 b0 = vec4( x.xy, y.xy );
      vec4 b1 = vec4( x.zw, y.zw );
      vec4 s0 = floor(b0)*2.0 + 1.0;
      vec4 s1 = floor(b1)*2.0 + 1.0;
      vec4 sh = -step(h, vec4(0.0));
      vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
      vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;
      vec3 p0 = vec3(a0.xy,h.x);
      vec3 p1 = vec3(a0.zw,h.y);
      vec3 p2 = vec3(a1.xy,h.z);
      vec3 p3 = vec3(a1.zw,h.w);
      vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
      p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
      vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
      m = m * m;
      return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1), 
                                    dot(p2,x2), dot(p3,x3) ) );
    }
  \`;

  const originalMaterials = new Map();
  const customMaterials = new Map();

  self.traverse((child) => {
    if (child.isMesh && child.material) {
      // 1. Keep original material & prepare Option A (onBeforeCompile)
      const matA = child.material.clone();
      const uniformsA = {
        uTime: { value: 0 },
        uSpeed: { value: 6.0 },
        uStrength: { value: 0.15 }
      };
      
      matA.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = uniformsA.uTime;
        shader.uniforms.uSpeed = uniformsA.uSpeed;
        shader.uniforms.uStrength = uniformsA.uStrength;
        shader.vertexShader = \`
          uniform float uTime;
          uniform float uSpeed;
          uniform float uStrength;
          \${simplexNoiseGLSL}
          \${shader.vertexShader}
        \`;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          \`
            #include <begin_vertex>
            float mask = sin(uv.y * 3.14159);
            float noiseX = snoise(vec3(position.xyz * 3.0 + vec3(0.0, uTime * uSpeed, 0.0)));
            float noiseZ = snoise(vec3(position.xyz * 3.0 + vec3(100.0, uTime * uSpeed, 100.0)));
            transformed.x += noiseX * uStrength * mask;
            transformed.z += noiseZ * uStrength * mask;
          \`
        );
      };
      
      originalMaterials.set(child.uuid, { material: matA, uniforms: uniformsA });
      
      // 2. Prepare Option B (Custom ShaderMaterial)
      const matB = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uSpeed: { value: 5.0 },
          uStrength: { value: 0.2 },
          uColor: { value: new THREE.Color('#38bdf8') }
        },
        vertexShader: \`
          uniform float uTime;
          uniform float uSpeed;
          uniform float uStrength;
          varying vec2 vUv;
          \${simplexNoiseGLSL}
          void main() {
            vUv = uv;
            vec3 pos = position;
            float mask = sin(uv.y * 3.14159);
            float noiseX = snoise(vec3(pos.xy * 2.0, uTime * uSpeed));
            float noiseZ = snoise(vec3(pos.yz * 2.0, uTime * uSpeed));
            pos.x += noiseX * uStrength * mask;
            pos.z += noiseZ * uStrength * mask;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
          }
        \`,
        fragmentShader: \`
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float glow = sin(vUv.x * 3.14159);
            gl_FragColor = vec4(uColor * (glow + 0.5), 1.0);
          }
        \`,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      
      customMaterials.set(child.uuid, matB);
    }
  });

  self.userData.shaderDemo = {
    originalMaterials,
    customMaterials,
    lastCycleTime: Date.now(),
    showOptionA: true
  };
  
  console.log("Shader Demo Initialized! Cycles every 5s between Option A (PBR warp) and Option B (neon glow).");
}

const data = self.userData.shaderDemo;

// Cycle every 5 seconds
if (Date.now() - data.lastCycleTime > 5000) {
  data.showOptionA = !data.showOptionA;
  data.lastCycleTime = Date.now();
  console.log("Active Shader Switched to:", data.showOptionA ? "Option A (PBR Warp)" : "Option B (Additive Glow)");
}

const timeSecs = Date.now() * 0.001;

self.traverse((child) => {
  if (child.isMesh) {
    if (data.showOptionA) {
      const entry = data.originalMaterials.get(child.uuid);
      if (entry) {
        child.material = entry.material;
        entry.uniforms.uTime.value = timeSecs;
      }
    } else {
      const matB = data.customMaterials.get(child.uuid);
      if (matB) {
        child.material = matB;
        matB.uniforms.uTime.value = timeSecs;
      }
    }
  }
});`
        : `function update(self, delta) {\n\t// Logic for ${objectId || 'Workspace'}\n}`;

      const newScript = {
        id: scriptId,
        name: 'Script.js',
        type: 'script' as const,
        content: defaultContent,
        category: 'Scripts' as const,
      };

      // 1. Register in Asset Store
      useAssetStore.getState().addAsset(newScript);

      // 2. Link to Object (if applicable)
      if (objectId) {
        set((state) => {
          const newObjects = state.objects.map((obj) =>
            obj.id === objectId
              ? { ...obj, scripts: [...(obj.scripts || []), scriptId] }
              : obj
          );
          return syncSceneObjects(state, newObjects);
        });
      }

      // 3. Open in the new Viewport Tab instantly
      get().openScript(scriptId);
    },
    addScript: (parentFolderId) => {
      const scriptId = `obj_${crypto.randomUUID()}`;

      let targetParentId: string | null = null;
      if (parentFolderId !== undefined) {
        targetParentId = parentFolderId;
      } else {
        // Default to the selected hierarchy folder or Workspace
        const state = get();
        const firstSelectedId = state.selectedIds[0];
        if (firstSelectedId) {
          const selectedObj = state.objects.find(o => o.id === firstSelectedId);
          if (selectedObj) {
            if (selectedObj.type === 'group' || selectedObj.id === 'starter_player') {
              targetParentId = selectedObj.id;
            } else {
              targetParentId = selectedObj.parentId || null;
            }
          }
        }
      }

      const newScript: SceneObject = {
        id: scriptId,
        name: 'Script.js',
        type: 'script',
        scriptCode: `function update(self, delta) {\n    console.log("Hello!");\n}`,
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        scale: [1, 1, 1],
        parentId: targetParentId,
      };

      set((state) => {
        const newObjects = [...state.objects, newScript];
        return {
          ...syncSceneObjects(state, newObjects),
          selectedIds: [scriptId],
        };
      });

      // Open in the new Viewport Tab instantly
      get().openScript(scriptId);
    },
    // Script Document Interface
    openScripts: [],
    activeScriptId: null,
    openScript: (id) =>
      set((state) => state.isPlaying ? state : ({
        openScripts: state.openScripts.includes(id) ? state.openScripts : [...state.openScripts, id],
        activeScriptId: id, workspaceMode: 'logic', gameplayTab: 'scripts',
        animationTargetId: null, activeTool: 'select', animationMode: 'animate',
        activeClonedScene: null, activeSkeleton: [], selectedBoneId: null, isPlayingAnimation: false,
      })),
    closeScript: (id) =>
      set((state) => {
        const remaining = state.openScripts.filter((s) => s !== id);
        const wasActive = state.activeScriptId === id;
        return {
          openScripts: remaining,
          activeScriptId: wasActive ? (remaining[remaining.length - 1] ?? null) : state.activeScriptId,
        };
      }),
    setActiveScript: (id) => id ? get().openScript(id) : set({ activeScriptId: null }),
  };
}
