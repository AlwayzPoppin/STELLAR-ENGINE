import * as THREE from 'three';

export function kelvinToColor(kelvin = 5600): THREE.Color {
  // Persisted/partial celestial props may omit temperature; never emit NaN colors.
  const temp = THREE.MathUtils.clamp(Number.isFinite(kelvin) ? kelvin : 5600, 1000, 40000) / 100;
  let r: number, g: number, b: number;

  if (temp <= 66) {
    r = 255;
    g = Math.max(0, Math.min(255, 99.4708025861 * Math.log(temp) - 161.1195681661));
  } else {
    r = Math.max(0, Math.min(255, 329.698727446 * Math.pow(temp - 60, -0.1332047592)));
    g = Math.max(0, Math.min(255, 288.1221695283 * Math.pow(temp - 60, -0.0755148492)));
  }

  if (temp >= 66) {
    b = 255;
  } else if (temp <= 19) {
    b = 0;
  } else {
    b = Math.max(0, Math.min(255, 138.5177312231 * Math.log(temp - 10) - 305.0447927307));
  }

  return new THREE.Color(r / 255, g / 255, b / 255);
}

