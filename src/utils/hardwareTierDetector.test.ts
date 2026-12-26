import { describe, it, expect } from 'vitest';
import {
  detectHardwareProfile,
  getEffectiveScaleFactor,
  HardwareProfile,
} from './hardwareTierDetector';

describe('hardwareTierDetector', () => {
  it('should detect a valid hardware profile with expected fields', () => {
    const profile = detectHardwareProfile();
    expect(profile).toBeDefined();
    expect(typeof profile.gpuName).toBe('string');
    expect(['high', 'medium', 'entry']).toContain(profile.tier);
    expect(typeof profile.isRtxCapable).toBe('boolean');
    expect(['quality', 'balanced', 'performance']).toContain(profile.recommendedUpscalingMode);
    expect(profile.internalScaleFactor).toBeGreaterThan(0);
    expect(profile.internalScaleFactor).toBeLessThanOrEqual(1.0);
  });

  it('should return correct effective scale factor for each upscaling mode', () => {
    const mockProfile: HardwareProfile = {
      gpuName: 'NVIDIA GeForce RTX 3080',
      vendor: 'NVIDIA Corporation',
      tier: 'high',
      isRtxCapable: true,
      recommendedUpscalingMode: 'quality',
      unmaskedRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3080 Direct3D11)',
      internalScaleFactor: 0.85,
    };

    expect(getEffectiveScaleFactor('quality', mockProfile)).toBe(0.85);
    expect(getEffectiveScaleFactor('balanced', mockProfile)).toBe(0.75);
    expect(getEffectiveScaleFactor('performance', mockProfile)).toBe(0.67);
    expect(getEffectiveScaleFactor('ultra_performance', mockProfile)).toBe(0.50);
    expect(getEffectiveScaleFactor('auto', mockProfile)).toBe(0.85);
  });

  it('should fallback to profile scale factor on auto for entry tier', () => {
    const entryProfile: HardwareProfile = {
      gpuName: 'Intel UHD Graphics 620',
      vendor: 'Intel',
      tier: 'entry',
      isRtxCapable: false,
      recommendedUpscalingMode: 'performance',
      unmaskedRenderer: 'Intel UHD Graphics 620',
      internalScaleFactor: 0.65,
    };

    expect(getEffectiveScaleFactor('auto', entryProfile)).toBe(0.65);
  });
});
