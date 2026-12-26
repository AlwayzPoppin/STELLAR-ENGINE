type CelestialObject = { id: string; type: string };
export const isSunObject = (object: CelestialObject) => object.id === 'sun-light' || object.id === 'obj_sun' || object.type === 'SUN';
export const isMoonObject = (object: CelestialObject) => object.id === 'moon-light' || object.id === 'obj_moon' || object.type === 'MOON';

// Old imported celestial models are disposable; their inspector light records
// are authored settings and must survive every save/recovery path.
export function isObsoleteCelestialModel(object: { id?: string; type?: string; url?: unknown }): boolean {
  const legacyModel = (object.id === 'obj_sun' || object.id === 'obj_moon') &&
    object.type !== 'light' && object.type !== 'SUN' && object.type !== 'MOON';
  const modelUrl = typeof object.url === 'string' &&
    (object.url.includes('_shining_sun') || object.url.includes('shining_moon_'));
  return legacyModel || modelUrl;
}

export function normalizeHour(hour: number): number {
  return Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 12;
}

export function createCelestialClock(hour: number) {
  return { hour: normalizeHour(hour), authoredHour: normalizeHour(hour), wasPlaying: false };
}

// One live clock, owned by DayNightCycle. Runtime progression is transient;
// saving the project retains its authored start hour, not a per-frame autosave.
export function advanceCelestialClock(clock: ReturnType<typeof createCelestialClock>, settings: {
  timeOfDay: number; cycleDuration: number; isPlaying: boolean; isPaused: boolean;
}, delta: number): number {
  const authoredHour = normalizeHour(settings.timeOfDay);
  const rebase = !settings.isPlaying || !clock.wasPlaying || authoredHour !== clock.authoredHour;
  if (rebase) clock.hour = authoredHour;
  else if (!settings.isPaused) {
    const duration = Number.isFinite(settings.cycleDuration) && settings.cycleDuration > 0 ? settings.cycleDuration : 60;
    clock.hour = normalizeHour(clock.hour + Math.max(0, delta) * 24 / duration);
  }
  clock.authoredHour = authoredHour;
  clock.wasPlaying = settings.isPlaying;
  return clock.hour;
}
