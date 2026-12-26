// Physics uses metres, seconds and kilograms: Y is up, negative gravity is down.
export const DEFAULT_WORLD_GRAVITY = -12.5;
export const PHYSICS_TIME_STEP = 1 / 60;

/** Missing/invalid settings inherit the default; zero and custom signed values are valid. */
export function resolveWorldGravity(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : DEFAULT_WORLD_GRAVITY;
}
