import { isObsoleteCelestialModel } from './celestialCycle';

export function sanitizeObjectDirect(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;

  if (obj.type === 'gltf_part' || isObsoleteCelestialModel(obj)) {
    return null;
  }

  const cleanObj: Record<string, any> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (key === 'material' && value && typeof value === 'object') {
      const mat = value as Record<string, any>;
      cleanObj.material = {
        ...mat,
        map: typeof mat.map === 'object' && mat.map ? mat.map.image?.src ?? mat.texturePath ?? null : mat.map,
        color: mat.color || '#ffffff',
        presetMap: mat.presetMap || 'none',
        customMap: typeof mat.customMap === 'string' ? mat.customMap : (mat.customMap?.image?.src || null),
        normalMap: typeof mat.normalMap === 'string' ? mat.normalMap : (mat.normalMap?.image?.src || null),
        roughness: mat.roughness !== undefined ? mat.roughness : 0.5,
        metalness: mat.metalness !== undefined ? mat.metalness : 0,
        envMapIntensity: mat.envMapIntensity !== undefined ? mat.envMapIntensity : 1,
      };
    } else if (value && typeof value === 'object' && ((value as any).isTexture || (value as any).isThreeTexture)) {
      cleanObj[key] = (value as any).image?.src || (value as any).source?.data?.src || (value as any).texturePath || null;
    } else if (typeof HTMLElement !== 'undefined' && value instanceof HTMLElement) {
      cleanObj[key] = null;
    } else {
      cleanObj[key] = value;
    }
  }

  return cleanObj;
}

export function sanitizeObjectsSync(objects: any[]): any[] {
  if (!Array.isArray(objects)) return [];
  const result: any[] = [];
  for (const obj of objects) {
    const clean = sanitizeObjectDirect(obj);
    if (clean) {
      result.push(clean);
    }
  }
  return result;
}
