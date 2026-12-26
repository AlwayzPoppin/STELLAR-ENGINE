/**
 * Hardware Tier & Render Scale Detector
 * Evaluates GPU architecture, WebGL capabilities, and live framerate telemetry
 * to determine the suggested render scale profile.
 */

export type HardwareTier = 'high' | 'medium' | 'entry';
export type UpscalingMode = 'auto' | 'quality' | 'balanced' | 'performance' | 'ultra_performance';

export interface HardwareProfile {
  gpuName: string;
  vendor: string;
  tier: HardwareTier;
  isRtxCapable: boolean;
  recommendedUpscalingMode: 'quality' | 'balanced' | 'performance';
  unmaskedRenderer: string;
  internalScaleFactor: number; // e.g. 0.75
}

let cachedProfile: HardwareProfile | null = null;

export function detectHardwareProfile(): HardwareProfile {
  if (cachedProfile) return cachedProfile;

  let gpuName = 'Standard WebGL Renderer';
  let vendor = 'Unknown Vendor';
  let unmaskedRenderer = 'Generic WebGL';
  let isRtxCapable = false;
  let tier: HardwareTier = 'medium';

  if (typeof document !== 'undefined') {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (gl) {
        const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
        if (debugInfo) {
          unmaskedRenderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || unmaskedRenderer;
          vendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) || vendor;
        } else {
          unmaskedRenderer = gl.getParameter(gl.RENDERER) || unmaskedRenderer;
          vendor = gl.getParameter(gl.VENDOR) || vendor;
        }
      }
    } catch {
      // Graceful fallback if WebGL creation is restricted in sandbox
    }
  }

  gpuName = unmaskedRenderer;

  const rendererLower = unmaskedRenderer.toLowerCase();

  // RTX / High-Performance classification
  const isNvidiaRtx =
    rendererLower.includes('rtx') ||
    rendererLower.includes('titan') ||
    rendererLower.includes('geforce rtx') ||
    rendererLower.includes('quadro rtx');

  const isHighEndAmd =
    rendererLower.includes('radeon rx 7') ||
    rendererLower.includes('radeon rx 6') ||
    rendererLower.includes('radeon pro');

  const isAppleSiliconPro =
    rendererLower.includes('apple m') &&
    (rendererLower.includes('pro') || rendererLower.includes('max') || rendererLower.includes('ultra'));

  const isAppleSiliconBase = rendererLower.includes('apple m');

  const isIntegratedIntel =
    rendererLower.includes('intel') ||
    rendererLower.includes('uhd') ||
    rendererLower.includes('iris') ||
    rendererLower.includes('hd graphics');

  const isSoftwareRenderer =
    rendererLower.includes('swiftshader') ||
    rendererLower.includes('llvmpipe') ||
    rendererLower.includes('mesa');

  if (isNvidiaRtx || isHighEndAmd || isAppleSiliconPro) {
    tier = 'high';
    isRtxCapable = isNvidiaRtx;
  } else if (isIntegratedIntel || isSoftwareRenderer) {
    tier = 'entry';
    isRtxCapable = false;
  } else if (isAppleSiliconBase || rendererLower.includes('gtx') || rendererLower.includes('radeon')) {
    tier = 'medium';
    isRtxCapable = false;
  } else {
    tier = 'medium';
    isRtxCapable = false;
  }

  let recommendedUpscalingMode: 'quality' | 'balanced' | 'performance' = 'balanced';
  let internalScaleFactor = 0.75;

  if (tier === 'high') {
    recommendedUpscalingMode = 'quality';
    internalScaleFactor = 0.85;
  } else if (tier === 'entry') {
    recommendedUpscalingMode = 'performance';
    internalScaleFactor = 0.65;
  } else {
    recommendedUpscalingMode = 'balanced';
    internalScaleFactor = 0.75;
  }

  cachedProfile = {
    gpuName: cleanGpuName(gpuName),
    vendor,
    tier,
    isRtxCapable,
    recommendedUpscalingMode,
    unmaskedRenderer,
    internalScaleFactor,
  };

  return cachedProfile;
}

function cleanGpuName(raw: string): string {
  if (!raw || raw === 'Generic WebGL') return 'Hardware Accelerated GPU';
  // Strip common WebGL angle driver wrappers like ANGLE (NVIDIA, GeForce RTX 3080 Direct3D11 vs_5_0 ps_5_0, D3D11)
  let clean = raw.replace(/^ANGLE\s*\(/i, '').replace(/\)$/, '');
  clean = clean.split(',')[1]?.trim() || clean.split(',')[0]?.trim() || clean;
  return clean.replace(/Direct3D.*/i, '').trim() || raw;
}

/**
 * Calculates effective internal render scale factor based on upscaling mode & hardware profile
 */
export function getEffectiveScaleFactor(
  mode: UpscalingMode,
  profile: HardwareProfile
): number {
  switch (mode) {
    case 'quality':
      return 0.85;
    case 'balanced':
      return 0.75;
    case 'performance':
      return 0.67;
    case 'ultra_performance':
      return 0.50;
    case 'auto':
    default:
      return profile.internalScaleFactor;
  }
}
