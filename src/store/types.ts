import { type Placeable } from './prefabs';
import { type GameplayCameraMode } from '../utils/gameplayCamera';
import { type Asset } from './useAssetStore';

export type { GameplayCameraMode } from '../utils/gameplayCamera';
export interface FacialWizardState {
  active: boolean;
  currentStepIndex: number;
  placedLandmarks: Record<string, [number, number, number]>;
  symmetryMode: boolean;
  targetObjectId: string | null;
}

export interface EyeRigProps {
  enabled: boolean;
  leftEyeObjId?: string;
  rightEyeObjId?: string;
  socketDepth: number;
  socketRadius: number;
  eyeScale: number;
  irisColor: string;
  pupilSize: number;
  roughness: number;
  lookAtMode: 'manual' | 'camera';
  lookYaw: number;
  lookPitch: number;
  blinkLeft: number;
  blinkRight: number;
  autoBlink: boolean;
  autoBlinkDuration: number;
  autoBlinkIntervalMin: number;
  autoBlinkIntervalMax: number;
}

export interface QuestObjective {
  id: string;
  description: string;
  type: 'talk_to' | 'defeat_enemy' | 'collect_item' | 'reach_area';
  targetName: string;
  targetCount: number;
  currentCount: number;
  completed: boolean;
}

export interface Quest {
  id: string;
  title: string;
  description: string;
  objectives: QuestObjective[];
  rewardXp: number;
  rewardGold?: number;
  status: 'not_started' | 'active' | 'completed';
}

export interface ScriptedEventAction {
  id: string;
  type: 'dialogue' | 'spawn_prefab' | 'give_item' | 'teleport' | 'trigger_animation' | 'complete_objective' | 'set_variable' | 'toggle_visibility' | 'play_sound' | 'wait_delay' | 'transform_character' | 'spawn_effect' | 'apply_material_effect' | 'adjust_ultimate';
  params: Record<string, any>;
}

export interface ScriptedEvent {
  id: string;
  name: string;
  triggerType: 'on_level_start' | 'on_enter_trigger' | 'on_quest_start' | 'on_quest_complete' | 'on_key_pressed' | 'on_click' | 'on_variable_changed' | 'on_time_elapsed' | 'on_enemy_defeated';
  triggerTargetId?: string;
  actions: ScriptedEventAction[];
  requiresUltimate?: boolean;
}

export interface ActiveDialogue {
  id: string;
  speakerId?: string;
  speakerName?: string;
  text: string;
  position?: 'bottom' | 'overhead';
  duration?: number;
}

export interface AnimationConfig {
  triggerSettings?: {
    triggerMode: 'input' | 'condition' | 'none';
    inputSettings?: {
      isCombination: boolean;
      primaryKey: string;
      secondaryKey: string;
    };
    conditionSettings?: {
      propertySource: 'health' | 'isGrounded' | 'velocity' | 'lastHitType';
      operator: 'less_than' | 'equal_to' | 'greater_than';
      value: number | string;
    };
  };
  timeScale?: number;
  loop?: boolean;
}

export type SceneObject = {
  id: string;
  name: string;
  type: 'mesh' | 'light' | 'group' | 'gltf' | 'obj' | 'fbx' | 'csg' | 'script' | 'gltf_part' | 'texture' | 'decal' | 'debris_emitter' | 'SUN' | 'MOON' | 'motor6d';
  geometry?: 'box' | 'sphere' | 'plane' | 'cylinder' | 'cone' | 'wedge' | 'pyramid' | 'roundedCube' | 'roundedBox' | 'torus' | 'torusKnot' | 'ring' | 'doorway' | 'frame' | 'tornado' | 'smoke' | 'water' | 'sparks' | 'fire' | 'halfSphere' | 'star' | 'crescentMoon' | 'teardrop' | 'wingBlade' | 'curvedHorn' | 'taperedTorso' | 'forearm' | 'limb' | 'text' | string;
  primitiveType?: string;
  textString?: string;
  textSize?: number;
  textDepth?: number;
  textFont?: 'pacifico' | 'lobster' | 'bebas' | 'monoton' | 'rye' | 'creepster' | 'pressstart' | 'helvetiker' | 'roboto' | 'impact' | 'gentilis' | 'optimer' | string;
  url?: string;
  assetId?: string;
  fileKey?: string;
  originalModelType?: string;
  textureUrl?: string | null;
  textureName?: string | null;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  // Motor 6D Rigging Joint properties
  motor6dProps?: {
    part0Id?: string;
    part1Id?: string;
    c0?: [number, number, number, number, number, number];
    c1?: [number, number, number, number, number, number];
    currentAngle?: number;
    transform?: [number, number, number];
  };
  // Texture/Decal properties
  sourceId?: string;
  targetFace?: 'front' | 'back' | 'top' | 'bottom' | 'right' | 'left';
  repeatX?: number;
  repeatY?: number;
  offsetX?: number;
  offsetY?: number;
  textureRotation?: number;
  textureOpacity?: number;
  coreDiskRadius?: number;
  glowIntensity?: number;
  glowExponent?: number;
  meshRotationY?: number;
  bevelRadius?: number;
  bevelSegments?: number;
  scriptCode?: string;
  scriptLanguage?: string;
  csgMode?: 'base' | 'addition' | 'subtraction' | 'intersection';
  attachedBoneName?: string;
  gltfNodeName?: string;
  material?: {
    color: string;
    roughness: number;
    metalness: number;
    envMapIntensity: number;
    map?: string;
    normalMap?: string;
    repeatX?: number;
    repeatY?: number;
    opacity?: number;
    waveHeight?: number;
    waveSpeed?: number;
    offsetX?: number;
    offsetY?: number;
    textureRotation?: number;
    reflectance?: number;
    wetness?: number;
    emission?: number;
    emissiveIntensity?: number;
    preset?: string;
    presetMap?: string;
    customMap?: string | null;
  };
  faceMaterials?: Record<
    'right' | 'left' | 'top' | 'bottom' | 'front' | 'back',
    {
      color?: string;
      roughness?: number;
      metalness?: number;
      envMapIntensity?: number;
      map?: string;
      normalMap?: string;
      repeatX?: number;
      repeatY?: number;
      opacity?: number;
    }
  >;
  lightProps?: {
    lightType: 'point' | 'spot' | 'directional';
    color: string;
    intensity: number;
    distance: number;
    angle?: number;
    penumbra?: number;
  };
  celestialProps?: {
    colorTemperature: number;
    diskScale: number;
    volumetricIntensity: number;
    atmosphericContribution: number;
    godRaysEnabled?: boolean;
    rayWeight?: number;
    rayDecay?: number;
    rayExposure?: number;
  };
  behavior?: 'none' | 'spin' | 'float' | 'follow' | 'buoyancy' | 'patrol' | 'wander';
  terrainFollowing?: boolean;
  terrainOffset?: number;
  terrainAlignNormal?: boolean;
  terrainLerpSpeed?: number;
  characterActions?: {
    autoJump: boolean;
    doubleJump: boolean;
    sprintEnabled: boolean;
    crouchEnabled: boolean;
    dashEnabled?: boolean;
    dashDistance?: number;
    dashCooldown?: number;
    autoClimb?: boolean;
    footstepAudioEnabled?: boolean;
    footstepAudioUrl?: string;
    footstepAudioPath?: string;
    cameraZoomEnabled?: boolean;
    minCameraDistance?: number;
    maxCameraDistance?: number;
    orientationOffset?: number;
  };
  blinkingProps?: {
    enabled?: boolean;
    mode?: 'texture' | 'blendshape';
    closedTextureUrl?: string;
    morphTargetName?: string;
    leftEyeMorph?: string;
    rightEyeMorph?: string;
    intervalMin?: number;
    intervalMax?: number;
    duration?: number;
    maxBlinks?: number;
    blinkPattern?: 'fixed' | 'random' | 'alternating';
  };
  morphWeights?: Record<string, number>;
  facialExpressionRig?: {
    mappings: {
      smileFrown: { type: 'morph' | 'bone'; morphUp?: string; morphDown?: string; boneName?: string; property?: 'rotation' | 'position' | 'scale'; axis?: 'x' | 'y' | 'z'; multiplier?: number };
      mouthOpen: { type: 'morph' | 'bone'; morphUp?: string; boneName?: string; property?: 'rotation' | 'position' | 'scale'; axis?: 'x' | 'y' | 'z'; multiplier?: number };
      browsRaise: { type: 'morph' | 'bone'; morphUp?: string; morphDown?: string; boneName?: string; property?: 'rotation' | 'position' | 'scale'; axis?: 'x' | 'y' | 'z'; multiplier?: number };
      eyesSquint: { type: 'morph' | 'bone'; morphUp?: string; morphDown?: string; boneName?: string; property?: 'rotation' | 'position' | 'scale'; axis?: 'x' | 'y' | 'z'; multiplier?: number };
    };
    values: {
      smileFrown: number;
      mouthOpen: number;
      browsRaise: number;
      eyesSquint: number;
    };
  };
  audioProps?: {
    assetId?: string;
    url?: string;
    volume?: number;
    loop?: boolean;
    distance?: number; // Legacy alias for maxDistance
    refDistance?: number; // Reference distance for falloff start (default: 1)
    maxDistance?: number; // Maximum audible distance (default: 50)
    rolloffFactor?: number; // Rolloff attenuation curve factor (default: 1)
    distanceModel?: 'linear' | 'inverse' | 'exponential'; // Falloff attenuation model
    coneInnerAngle?: number; // Directional sound cone inner angle in degrees
    coneOuterAngle?: number; // Directional sound cone outer angle in degrees
    coneOuterGain?: number; // Volume gain outside outer cone (0 to 1)
    autoplay?: boolean;
    muted?: boolean;
    sourceType?: 'point' | 'ambient' | 'surface';
  };
  waterPhysics?: {
    enabled?: boolean;
    buoyancyDensity?: number;
    fluidDrag?: number;
    surfaceBobbing?: boolean;
  };
  walkSpeed?: number;
  runSpeed?: number;
  jumpHeight?: number;
  physics?: 'dynamic' | 'fixed' | 'none';
  scripts?: string[];
  availableAnimations?: string[];
  animationConfigs?: Record<string, AnimationConfig>;
  physicsMass?: number;
  physicsRestitution?: number;
  physicsFriction?: number;
  physicsCollisions?: boolean;
  physicsColliderType?: 'auto' | 'cuboid' | 'ball' | 'trimesh' | 'hull';
  anchored?: boolean;
  isSolid?: boolean;
  parentId?: string | null;
  visible?: boolean;
  locked?: boolean;
  particleProps?: {
    count?: number;
    size?: number;
    opacity?: number;
    color?: string;
    speed?: number;
    shape?: 'square' | 'circle' | 'spark' | 'realistic';
    lifetime?: number;
    emitSparks?: boolean;
    sparksBlendMode?: 'additive' | 'normal';
    sparksEmissionRate?: number;
    applyPhysics?: boolean;
    spread?: number;
  };
  debrisProps?: {
    bounds: [number, number, number];
    assetId?: string | null;
    count: number;
    speed: number;
    spawnRate?: number;
    velocity: [number, number, number];
    particleShape?: 'dust' | 'embers' | 'crystals' | 'rocks' | 'leaves' | 'custom' | string;
    color?: string;
  };
  heightData?: number[];
  splatData?: number[];
  customBounds?: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
  };
  pivotOffset?: [number, number, number];
  activeAnimation?: string;
  animationSpeed?: number;
  alternatingIdles?: boolean;
  alternateAnimation?: string;
  alternateFrequency?: number;
  customAnimations?: Record<string, AnimationTrack[]>;
  customRestPose?: Record<string, { position: [number, number, number]; rotation: [number, number, number]; scale: [number, number, number] }>;
  fingerRigRepairVersion?: number;
  vertexWeights?: Record<string, number[]>;
  paintEffectType?: 'none' | 'electrical';
  weightEffectSpeed?: number;
  weightEffectStrength?: number;
  weightEffectScale?: number;
  weightEffectSpeedR?: number;
  weightEffectStrengthR?: number;
  weightEffectScaleR?: number;
  weightEffectSpeedG?: number;
  weightEffectStrengthG?: number;
  weightEffectScaleG?: number;
  weightEffectSpeedB?: number;
  weightEffectStrengthB?: number;
  weightEffectScaleB?: number;
  weightEffectSpeedA?: number;
  weightEffectStrengthA?: number;
  weightEffectScaleA?: number;
  hasFacialRig?: boolean;
  eyeRigProps?: EyeRigProps;
  health?: number;
  lastHitType?: string | null;
  combatStats?: {
    actionType: 'Projectile' | 'Hitscan' | 'AoE' | 'Melee';
    damage: number;
    speed: number;
    timeToLive: number;
  };
  combatController?: {
    abilities: Record<string, string>;
  };
  availableMorphs?: string[];
  baseLocomotion?: {
    idle: string | null;
    walk: string | null;
    run: string | null;
    jump: string | null;
    fall: string | null;
    land?: string | null;
    crouch_idle?: string | null;
    crouch_walk?: string | null;
    dash?: string | null;
    climb?: string | null;
  };
  animationMap?: {
    idle?: string | null;
    walk_fwd?: string | null;
    walk_back?: string | null;
    walk_left?: string | null;
    walk_right?: string | null;
    run_fwd?: string | null;
    run_back_left?: string | null;
    run_back_right?: string | null;
    jump?: string | null;
    fall?: string | null;
    land?: string | null;
    crouch_idle?: string | null;
    crouch_walk?: string | null;
    dash?: string | null;
    climb?: string | null;
    vault?: string | null;
    punch_1?: string | null;
    punch_2?: string | null;
    heavy_attack?: string | null;
    block?: string | null;
    dodge?: string | null;
    hit_reaction?: string | null;
    knockup?: string | null;
    death?: string | null;
  };
  userData?: Record<string, any>;
};

export interface BoneNode {
  id: string;
  name: string;
  children: BoneNode[];
}

export interface AnimationTrack {
  boneName: string;
  property: 'position' | 'rotation' | 'scale' | 'morph' | 'expression';
  keyframes: Record<number, any>; // Keyed by frame number
}

export type LensFlareLayer = {
  /** Optional per-layer UV mapping; absent values preserve the original atlas. */
  uvOffsetX?: number;
  uvOffsetY?: number;
  uvRepeatX?: number;
  uvRepeatY?: number;
  uvRotation?: number;
  textureOpacity?: number;
  id: string;
  name?: string;
  enabled: boolean;
  textureUrl: string;
  sunTextureUrl?: string;
  /** Legacy save fields; the Sun manager never transfers layers to the moon. */
  moonTextureUrl?: string;
  autoSwitch?: boolean;
  offsetX: number;
  offsetY: number;
  scale: number;
  opacity: number;
  targetCelestial?: 'auto' | 'sun' | 'moon';
};

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type WeatherPreset = 'clear' | 'overcast' | 'rain' | 'snow' | 'storm';

export interface GameplaySettings {
  showCrosshair: boolean;
  crosshairStyle: 'classic' | 'dot' | 'circle' | 'dynamic';
  crosshairColor: string;
  cameraMode: GameplayCameraMode;
  cameraFixed?: boolean;
  fixedCameraPosition?: [number, number, number];
  fixedCameraRotation?: [number, number, number];
  fov: number;
  pvpDamage: boolean;
  fallDamage: boolean;
  respawnTime: number;
}

export interface SeasonSettings {
  enabled: boolean;
  activeSeason: Season;
  seasonCycleSpeed: number; // Duration per season in seconds (0 = manual lock)
  currentWeather: WeatherPreset;
  weatherTransitionSpeed: number; // Speed multiplier for lerp transitions
  autoWeatherChange: boolean; // Random weather variations based on season
}

export type EnvironmentSettings = {
  ambientIntensity: number;
  directionalIntensity: number;
  bloomIntensity: number;
  bloomMipmapBlur?: boolean;
  preset: 'city' | 'sunset' | 'dawn' | 'night' | 'warehouse' | 'forest' | 'apartment' | 'studio' | 'park' | 'lobby' | string;
  skyPreset?: string;
  fogEnabled: boolean;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  fogDensity: number;
  exposure: number;
  timeOfDay: number;
  cycleDuration: number;
  cloudsEnabled: boolean;
  cloudsDensity: number;
  cloudsSpeed: number;
  cloudsAltitude?: number;
  cloudsSize?: number;
  cloudsType: 'volumetric' | 'flat' | 'cirrus' | 'nimbus' | 'blizzard';
  rainEnabled: boolean;
  rainIntensity: number;
  rainSpeed: number;
  rainTextureUrl: string | null;
  snowEnabled: boolean;
  snowIntensity: number;
  snowSpeed: number;
  snowTextureUrl: string | null;
  windEnabled: boolean;
  windStrength: number;
  windDirection: 'N' | 'NE' | 'E' | 'SE' | 'S' | 'SW' | 'W' | 'NW';
  windTurbulence: number;
  gravity: number;
  spaceEnabled: boolean;
  spaceMode?: boolean;
  cameraMode?: 'third-person' | 'top-down' | 'side-scroller' | 'moba' | 'isometric-brawl' | 'first-person' | 'shift-lock';
  cameraSensitivity?: number;
  invertCameraY?: boolean;
  cameraType?: string;
  freezeTime?: boolean;
  godRaysEnabled?: boolean;
  godRaysQuality?: 'performance' | 'balanced' | 'cinematic';
  cameraFollow?: boolean;
  lensFlareEnabled?: boolean;
  lensFlareAutoSwitch?: boolean;
  lensFlareLayers?: LensFlareLayer[];
  lensFlareTextureUrl?: string;
  lensFlareOffsetX?: number;
  lensFlareOffsetY?: number;
  lensFlareScale?: number;
  globalDebrisEnabled?: boolean;
  globalDebrisAssetId?: string | null;
  globalDebrisCount?: number;
  globalDebrisSpeed?: number;
  globalDebrisShape?: 'dust' | 'embers' | 'crystals' | 'rocks' | 'leaves' | string;
  seasonSettings?: SeasonSettings;
};

export interface FoliageInstanceData {
  id: string;
  assetUrl: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}

// --- Multi-Scene types ---
export type SceneData = {
  id: string;
  name: string;
  objects: SceneObject[];
};

type SceneHistoryEntry = {
  pastStates: any[];
  futureStates: any[];
  timeline?: Pick<EngineState, 'tracks' | 'maxFrames' | 'timelineOwner' | 'timelineDrafts'>;
};

export interface EnginePreferences {
  graphicsQuality: 'performance' | 'balanced' | 'cinematic' | 'ultra' | 'custom';
  renderScale: 0.75 | 1.0 | 1.25 | 1.5;
  godRaysEnabled: boolean;
  showFpsCounter: boolean;
  shadowQuality: 'low' | 'medium' | 'high' | 'ultra';
  promptSessionRecovery?: boolean;
  aiUpscalingEnabled?: boolean;
  aiUpscalingMode?: 'auto' | 'quality' | 'balanced' | 'performance' | 'ultra_performance';
  aiUpscalingSharpness?: number;
}

export interface StoreState {
  activeTool: 'select' | 'foliage' | 'TerrainBrush' | 'weightPaint';
  setActiveTool: (tool: 'select' | 'foliage' | 'TerrainBrush' | 'weightPaint') => void;
  weightBrushRadius: number;
  setWeightBrushRadius: (r: number) => void;
  weightBrushStrength: number;
  setWeightBrushStrength: (s: number) => void;
  weightBrushValue: number;
  setWeightBrushValue: (v: number) => void;
  activeWeightChannel: 'r' | 'g' | 'b' | 'a';
  setActiveWeightChannel: (channel: 'r' | 'g' | 'b' | 'a') => void;
  brushSettings: {
    size: number;
    strength: number;
    mode: 'raise' | 'lower' | 'flatten' | 'smooth' | 'paint_sand' | 'paint_dirt' | 'erase';
    sandTextureUrl?: string;
    dirtTextureUrl?: string;
    textureTiling?: number;
    textureOffsetX?: number;
    textureOffsetY?: number;
  };
  setBrushSettings: (settings: Partial<{
    size: number;
    strength: number;
    mode: 'raise' | 'lower' | 'flatten' | 'smooth' | 'paint_sand' | 'paint_dirt' | 'erase';
    sandTextureUrl?: string;
    dirtTextureUrl?: string;
    textureTiling?: number;
    textureOffsetX?: number;
    textureOffsetY?: number;
  }>) => void;
  foliageBrushAssetId: string | null;
  setFoliageBrushAssetId: (id: string | null) => void;
  foliageInstances: FoliageInstanceData[];
  addFoliageInstance: (instance: FoliageInstanceData) => void;
  addFoliageInstances: (instances: FoliageInstanceData[]) => void;
  clearFoliage: (assetUrl?: string) => void;
  eraseFoliageInRadius: (point: [number, number, number], radius: number, assetUrl?: string | null) => void;
  foliageBrushRadius: number;
  setFoliageBrushRadius: (r: number) => void;
  foliageBrushDensity: number;
  setFoliageBrushDensity: (d: number) => void;
  environment: EnvironmentSettings;
  updateEnvironment: (updates: Partial<EnvironmentSettings>) => void;
  // Multi-scene data
  scenes: Record<string, SceneData>;
  activeSceneId: string;
  sceneHistories: Record<string, SceneHistoryEntry>;
  // Backward-compatible flat property kept in sync with scenes[activeSceneId].objects
  objects: SceneObject[];
  selectedIds: string[];
  activeFaceTab: 'all' | 'front' | 'back' | 'top' | 'bottom' | 'right' | 'left';
  setActiveFaceTab: (tab: 'all' | 'front' | 'back' | 'top' | 'bottom' | 'right' | 'left') => void;
  transformMode: 'select' | 'translate' | 'rotate' | 'scale';
  setTransformMode: (mode: 'select' | 'translate' | 'rotate' | 'scale') => void;
  pivotMode: 'center' | 'base';
  setPivotMode: (mode: 'center' | 'base') => void;
  gizmoFocused: boolean;
  setGizmoFocused: (focused: boolean) => void;
  facialFocusMode: boolean;
  setFacialFocusMode: (mode: boolean) => void;
  isDraggingTimeOfDay: boolean;
  setIsDraggingTimeOfDay: (isDragging: boolean) => void;
  activePreviewAsset: Asset | null;
  previewRect: { top: number; left: number; width: number; height: number } | null;
  setActivePreviewAsset: (asset: Asset | null, rect: { top: number; left: number; width: number; height: number } | null) => void;
  snapGrid: boolean;
  toggleSnapGrid: () => void;
  snapValue: number;
  setSnapValue: (val: number) => void;
  rotationSnapAngle: number;
  setRotationSnapAngle: (val: number) => void;
  showGrid: boolean;
  toggleGrid: () => void;
  showOverlays: boolean;
  toggleOverlays: () => void;
  showPhysicsDebug: boolean;
  togglePhysicsDebug: () => void;
  spatialPartitioningEnabled: boolean;
  toggleSpatialPartitioning: () => void;
  spatialStructureType: 'octree' | 'bvh';
  setSpatialStructureType: (type: 'octree' | 'bvh') => void;
  frustumCullingEnabled: boolean;
  toggleFrustumCulling: () => void;
  showSpatialDebug: boolean;
  toggleSpatialDebug: () => void;
  spatialStats: { total: number; visible: number; culled: number; queryTimeMs: number };
  setSpatialStats: (stats: { total: number; visible: number; culled: number; queryTimeMs: number }) => void;
  showEmitters: boolean;
  toggleEmitters: () => void;
  wireframeMode: boolean;
  toggleWireframeMode: () => void;
  simulationRun: { id: string; clock: ReturnType<typeof import('./gameplay/simulationClock').simulationClock>; preview?: Partial<EngineState> } | null;
  startAgentSimulation: () => void;
  isPlaying: boolean;
  togglePlay: () => void;
  stopPlay: () => void;
  isPaused: boolean;
  togglePause: () => void;
  setPaused: (paused: boolean) => void;
  playerAnimationState: string;
  playerAnimationEvent: number;
  setPlayerAnimationState: (animState: string) => void;
  modelAnimations: Record<string, string[]>;
  setObjectAnimations: (id: string, clipNames: string[]) => void;
  selectObject: (id: string | null, multi?: boolean) => void;
  setSelectedIds: (ids: string[]) => void;
  marqueeSelectedIds: string[];
  setMarqueeSelectedIds: (ids: string[]) => void;
  updateObject: (id: string, updates: Partial<SceneObject>) => void;
  updateObjects: (updatesMap: Record<string, Partial<SceneObject>>) => void;
  addObject: (obj: SceneObject) => void;
  addObjects: (objs: SceneObject[]) => void;
  deleteObject: (id: string) => void;
  restoreAssetUrls: (urlMap: Map<string, string> | Record<string, string>) => void;
  duplicateObject: (id: string) => void;
  duplicateAndMirrorObject: (id: string, axis?: 'x' | 'y' | 'z') => void;
  projectPrefabs: { sceneId: string; objects: SceneObject[] }[];
  deletePrefab: (sceneId: string, id: string) => void;
  savePrefab: (id: string) => boolean;
  placeAsset: (asset: Placeable, parent?: string | null, position?: SceneObject['position']) => void;
  clonePrefab: (sourceNodeId: string, targetParentId: string | null, sceneId?: string, position?: SceneObject['position']) => void;
  addPrimitive: (
    type:
      | 'box'
      | 'sphere'
      | 'plane'
      | 'cylinder'
      | 'cone'
      | 'wedge'
      | 'torus'
      | 'torusKnot'
      | 'ring'
      | 'doorway'
      | 'frame'
      | 'horizontalFrame'
      | 'light'
      | 'group'
      | 'groundPlane'
      | 'halfSphere'
      | 'star'
      | 'crescentMoon'
      | 'tornado'
      | 'smoke'
      | 'water'
      | 'sparks'
      | 'fire'
      | 'text'
      | 'wall'
      | 'floor'
      | 'ceiling'
      | 'motor6d'
      | 'pyramid'
      | 'roundedCube'
      | 'teardrop'
      | 'wingBlade'
      | 'curvedHorn'
      | 'taperedTorso'
      | 'forearm'
      | 'limb'
      | string,
  ) => void;
  setParent: (childId: string, parentId: string | null) => void;
  clearScene: () => void;
  startNewScene: () => void;
  embeddedFiles: Record<string,string>;
  projectName: string;
  setProjectName: (name: string) => void;
  saveProject: () => void;
  saveProjectAs: () => void;
  loadProject: (jsonData: string) => void;
  contextMenu: { x: number; y: number; type: 'hierarchy' | 'viewport' | 'workspace' | 'lighting' | 'animation' | 'asset' | 'sceneTab'; targetId: string | null; extra?: any } | null;
  openContextMenu: (x: number, y: number, type: 'hierarchy' | 'viewport' | 'workspace' | 'lighting' | 'animation' | 'asset' | 'sceneTab', targetId: string | null, extra?: any) => void;
  closeContextMenu: () => void;
  renamingId: string | null;
  setRenamingId: (id: string | null) => void;
  renamingAssetId: string | null;
  setRenamingAssetId: (id: string | null) => void;
  groupSelected: () => void;
  ungroupSelected: () => void;
  csgOperation: (op: 'addition' | 'subtraction' | 'intersection') => void;
  createScriptForObject: (objectId?: string) => void;
  addScript: (parentFolderId?: string | null) => void;
  // Script Document Interface
  openScripts: string[];
  activeScriptId: string | null;
  openScript: (id: string) => void;
  closeScript: (id: string) => void;
  setActiveScript: (id: string | null) => void;
  copiedProperties: Partial<SceneObject> | null;
  copyProperties: (obj: SceneObject) => void;
  pasteProperties: (targetId: string) => void;
  copiedObject: SceneObject | SceneObject[] | null;
  copyObject: (obj: SceneObject) => void;
  pasteObject: (targetParentId: string) => void;
  copiedFaceTexture: Partial<SceneObject> | null;
  copyFaceTexture: (textureNode: SceneObject) => void;
  pasteFaceTexture: (targetParentId: string, targetFace: string) => void;
  sidebarVisible: boolean;
  bottomPanelVisible: boolean;
  inspectorVisible: boolean;
  isPreferencesModalOpen: boolean;
  setPreferencesModalOpen: (open: boolean) => void;
  enginePreferences: EnginePreferences;
  updateEnginePreferences: (updates: Partial<EnginePreferences>) => void;
  showRecoveryModal: boolean;
  setShowRecoveryModal: (show: boolean) => void;
  recoverySessionData: {
    projectName: string;
    objectCount: number;
    timestamp: number | null;
  } | null;
  setRecoverySessionData: (data: { projectName: string; objectCount: number; timestamp: number | null } | null) => void;
  restoreSession: () => void;
  startFreshSession: () => void;
  gameplaySettings: GameplaySettings;
  updateGameplaySettings: (updates: Partial<GameplaySettings>) => void;
  toggleSidebar: () => void;
  toggleBottomPanel: () => void;
  toggleInspector: () => void;
  panelWidth: number;
  setPanelWidth: (w: number) => void;
  hasHydrated: boolean;
  setHasHydrated: (hydrated: boolean) => void;
  isPickingAsset: boolean;
  setIsPickingAsset: (isPicking: boolean) => void;
  activePickerTarget: string | null;
  setActivePickerTarget: (target: string | null) => void;
  sceneId: string;
  sceneVersion: number;
  undo: () => void;
  redo: () => void;
  // Multi-scene actions
  createNewScene: (name?: string) => void;
  switchScene: (sceneId: string) => void;
  renameScene: (sceneId: string, name: string) => void;
  deleteScene: (sceneId: string) => void;
  duplicateScene: (sceneId: string) => void;
  snapSelectedToGround: () => void;
  activePlayerId: string | null;
  setActivePlayerId: (id: string | null) => void;
  workspaceMode: 'level' | 'animation' | 'logic';
  gameplayTab: 'scripts' | 'events' | 'variables' | 'quests';
  setWorkspaceMode: (mode: 'level' | 'script' | 'animation' | 'logic') => void;
  animationMode: 'animate' | 'rig' | 'expressions';
  animationTargetId: string | null;
  timelineOwner: string | null;
  timelineDrafts: Record<string, Pick<EngineState, 'tracks' | 'maxFrames'> & { clip?: string }>;
  setAnimationTargetId: (id: string | null) => void;
  animationVersion: number;
  currentFrame: number;
  setCurrentFrame: (frame: number) => void;
  maxFrames: number;
  setMaxFrames: (max: number) => void;
  isPlayingAnimation: boolean;
  setIsPlayingAnimation: (playing: boolean) => void;
  hierarchyAnimationPreview: { objectId: string; clipName: string } | null;
  toggleHierarchyAnimationPreview: (objectId: string, clipName: string) => void;
  stopHierarchyAnimationPreview: () => void;
  loopMode: 'repeat' | 'once';
  setLoopMode: (mode: 'repeat' | 'once') => void;
  alternatingIdles: boolean;
  setAlternatingIdles: (val: boolean) => void;
  activeSkeleton: BoneNode[];
  setActiveSkeleton: (skeleton: BoneNode[]) => void;
  selectedBoneId: string | null;
  setSelectedBoneId: (id: string | null) => void;
  riggingSymmetry: boolean;
  setRiggingSymmetry: (val: boolean) => void;
  tracks: AnimationTrack[];
  setTracks: (tracks: AnimationTrack[]) => void;
  updateKeyframe: (boneName: string, property: 'position' | 'rotation' | 'scale' | 'morph' | 'expression', frame: number, value: any) => void;
  loadClipToTimeline: (objId: string, clipName: string) => void;
  bakeAnimationToStore: (customClipName?: string) => void;
  renameAnimation: (objId: string, oldClipName: string, newClipName: string) => void;
  deleteAnimation: (objId: string, clipName: string) => void;
  copyAnimationToTarget: (sourceObjId: string, targetObjId: string, clipName: string) => void;
  cloneActiveAnimation: () => string | null;
  activeClonedScene: any | null;
  setActiveClonedScene: (scene: any | null) => void;
  keyframeClipboard: {
    type: 'single' | 'bone_all';
    property?: 'position' | 'rotation' | 'scale' | 'morph' | 'expression';
    value?: any;
    values?: Record<string, any>;
  } | null;
  setKeyframeClipboard: (clipboard: any) => void;
  isSkeletonUnbound: boolean;
  setIsSkeletonUnbound: (val: boolean) => void;
  unbindSkeleton: () => void;
  rebindSkeleton: () => void;
  resetRestPose: () => void;
  syncSkeletonPose: () => void;
  defaultRestPoses: Record<string, Record<string, { position: [number, number, number]; rotation: [number, number, number, number]; scale: [number, number, number] }>>;
  setDefaultRestPose: (objId: string, pose: Record<string, { position: [number, number, number]; rotation: [number, number, number, number]; scale: [number, number, number] }>) => void;
  resetFrameToDefault: () => void;
  resetSelectedBoneFrameToDefault: () => void;
  deleteKeyframe: (boneName: string, property: 'position' | 'rotation' | 'scale' | 'morph' | 'expression', frame: number) => void;
  deleteSelectedFrameGlobal: () => void;
  flipPoseSymmetrically: () => void;
  weaponSocket: 'none' | 'baseball_bat' | 'knife';
  setWeaponSocket: (socket: 'none' | 'baseball_bat' | 'knife') => void;
  addRootBoneToRig: (targetObjId: string, boneName?: string) => void;
  generateBasicRig: (targetObjId: string) => void;
  addBoneToRig: (parentBoneName: string, newBoneName: string) => void;
  deleteBoneFromRig: (boneName: string) => void;
  renameBone: (oldName: string, newName: string) => void;
  generateFacialRig: (targetObjId: string, customOffsets?: Record<string, [number, number, number]>) => void;
  removeFacialRig: (targetObjId: string) => void;
  alignFacialRigToMesh: (targetObjId: string) => void;
  generateEyeRig: (targetObjId: string, customPositions?: any) => void;
  removeEyeRig: (targetObjId: string) => void;
  updateEyeRigProps: (targetObjId: string, updates: Partial<EyeRigProps>) => void;
  facialWizardState: FacialWizardState;
  startFacialRigWizard: (targetObjId: string) => void;
  setFacialWizardLandmark: (landmarkKey: string, localPos: [number, number, number]) => void;
  nextFacialWizardStep: () => void;
  prevFacialWizardStep: () => void;
  skipFacialWizardStep: () => void;
  cancelFacialRigWizard: () => void;
  finishFacialRigWizard: () => void;
  toggleFacialWizardSymmetry: () => void;
  // Meshy AI 3D Generation & Auto-Rigging Pipeline
  meshyApiKey: string;
  setMeshyApiKey: (key: string) => void;
  aiGenerationTasks: Array<{ id: string; prompt: string; artStyle: 'realistic' | 'stylized'; status: string; progress: number; url: string | null; thumbnailUrl?: string; errorMsg?: string; stage?: 'preview' | 'refine' | 'rigging'; targetObjectId?: string }>;
  generateAiAsset: (prompt: string, artStyle: 'realistic' | 'stylized') => Promise<string>;
  rigModelAsset: (objectId: string) => Promise<void>;
  timelineHeight: number;
  setTimelineHeight: (height: number) => void;
  // Gameplay & Quests state
  quests: Quest[];
  scriptedEvents: ScriptedEvent[];
  gameVariables: Record<string, boolean | number | string>;
  addQuest: (quest: Quest) => void;
  updateQuest: (id: string, updates: Partial<Quest>) => void;
  deleteQuest: (id: string) => void;
  addScriptedEvent: (event: ScriptedEvent) => void;
  updateScriptedEvent: (id: string, updates: Partial<ScriptedEvent>) => void;
  deleteScriptedEvent: (id: string) => void;
  setGameVariable: (key: string, value: boolean | number | string) => void;
  deleteGameVariable: (key: string) => void;
  triggerScriptedEvents: (triggerType: ScriptedEvent['triggerType'], triggerTargetId?: string) => void;
  executeScriptedEvent: (event: ScriptedEvent) => Promise<void>;
  activeDialogue: ActiveDialogue | null;
  setActiveDialogue: (dialogue: ActiveDialogue | null) => void;
  ultimateCharge: number;
  setUltimateCharge: (v: number) => void;
  ultimateActive: boolean;
  setUltimateActive: (v: boolean) => void;
  ultimateCharacterId: string | null;
  ultimateDuration: number;
  setUltimateDuration: (v: number) => void;
}

export type EngineState = StoreState;
