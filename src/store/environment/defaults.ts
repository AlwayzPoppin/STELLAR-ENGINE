import { DEFAULT_WORLD_GRAVITY, resolveWorldGravity } from '../../physics/worldGravity';
import type { EnvironmentSettings } from '../types';

export const defaultEnvironment: EnvironmentSettings = {
  ambientIntensity: 0.6,
  directionalIntensity: 1.5,
  bloomIntensity: 1.5,
  bloomMipmapBlur: true,
  preset: 'sunset',
  fogEnabled: false,
  fogColor: '#94a3b8',
  fogNear: 5,
  fogFar: 30,
  fogDensity: 0.025,
  exposure: 1,
  timeOfDay: 12,
  cycleDuration: 60,
  cloudsEnabled: true,
  cloudsDensity: 0.5,
  cloudsSpeed: 1.0,
  cloudsAltitude: 350,
  cloudsSize: 1.0,
  cloudsType: 'volumetric',
  godRaysEnabled: true,
  godRaysQuality: 'balanced',
  rainEnabled: false,
  rainIntensity: 0.5,
  rainSpeed: 1.0,
  rainTextureUrl: null,
  snowEnabled: false,
  snowIntensity: 0.5,
  snowSpeed: 1.0,
  snowTextureUrl: null,
  windEnabled: false,
  windStrength: 2.0,
  windDirection: 'SE',
  windTurbulence: 0.5,
  gravity: DEFAULT_WORLD_GRAVITY,
  spaceEnabled: false,
  spaceMode: false,
  globalDebrisEnabled: false,
  globalDebrisAssetId: null,
  globalDebrisCount: 150,
  globalDebrisSpeed: 1.0,
  globalDebrisShape: 'dust',
  seasonSettings: {
    enabled: false,
    activeSeason: 'spring',
    seasonCycleSpeed: 120,
    currentWeather: 'clear',
    weatherTransitionSpeed: 1.0,
    autoWeatherChange: true,
  },
  cameraSensitivity: 1.0,
  invertCameraY: false,
  cameraType: 'THIRD_PERSON',
  cameraFollow: true,
  freezeTime: false,
  lensFlareEnabled: true,
  lensFlareAutoSwitch: false,
  lensFlareLayers: [
    {
      id: 'layer-1',
      name: 'Clearcut Photorealistic',
      enabled: true,
      textureUrl: '/Lens_flares_001-clearcut.png',
      sunTextureUrl: '/Lens_flares_001-clearcut.png',
      targetCelestial: 'sun',
      autoSwitch: false,
      offsetX: -0.06,
      offsetY: 0.05,
      scale: 3600,
      opacity: 1.0,
    },
  ],
  lensFlareTextureUrl: '/Lens_flares_001-clearcut.png',
  lensFlareOffsetX: -0.06,
  lensFlareOffsetY: 0.05,
  lensFlareScale: 3600,
};

const getInitialEnvironment = (): EnvironmentSettings => {
  let env = { ...defaultEnvironment };
  try {
    if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
      const saved = localStorage.getItem('stellar-engine-environment-autosave');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          env = { ...env, ...parsed };
        }
      }
    }
  } catch (e) {
    console.error('Failed to parse environment autosave data', e);
  }
  return { ...env, gravity: resolveWorldGravity(env.gravity) };
};

export const { cameraMode: initialCameraMode, ...initialEnvironment } = getInitialEnvironment();
