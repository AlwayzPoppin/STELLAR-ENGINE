import { describe, expect, it } from 'vitest';
import { advanceCelestialClock, createCelestialClock, isSunObject, isMoonObject } from './celestialCycle';

describe('celestial runtime clock', () => {
  const settings = { timeOfDay: 12, cycleDuration: 60, isPlaying: true, isPaused: false };
  it('starts Test Mode at the authored hour and wraps a complete day', () => {
    const clock = createCelestialClock(12);
    expect(advanceCelestialClock(clock, settings, 4)).toBe(12);
    expect(advanceCelestialClock(clock, settings, 15)).toBe(18);
    expect(advanceCelestialClock(clock, settings, 15)).toBe(0);
    expect(advanceCelestialClock(clock, settings, 30)).toBe(12);
  });
  it('freezes the runtime hour on pause, resumes, and restores the editor hour on exit', () => {
    const clock = createCelestialClock(12);
    advanceCelestialClock(clock, settings, 0);
    advanceCelestialClock(clock, settings, 15);
    expect(advanceCelestialClock(clock, { ...settings, isPaused: true }, 20)).toBe(18);
    expect(advanceCelestialClock(clock, settings, 5)).toBe(20);
    expect(advanceCelestialClock(clock, { ...settings, isPlaying: false }, 3)).toBe(12);
  });
  it('rebases a manual time edit during Test Mode without applying elapsed time again', () => {
    const clock = createCelestialClock(12);
    advanceCelestialClock(clock, settings, 0);
    advanceCelestialClock(clock, settings, 15);
    expect(advanceCelestialClock(clock, { ...settings, timeOfDay: 6 }, 5)).toBe(6);
    expect(advanceCelestialClock(clock, { ...settings, timeOfDay: 6, cycleDuration: 120 }, 5)).toBe(7);
  });
  it('treats 24 as midnight and uses a valid fallback duration for legacy settings', () => {
    const clock = createCelestialClock(24);
    const legacy = { ...settings, timeOfDay: 24, cycleDuration: 0 };
    expect(advanceCelestialClock(clock, legacy, 0)).toBe(0);
    expect(advanceCelestialClock(clock, legacy, 15)).toBe(6);
  });
  it('recognizes legacy celestial lights without treating ordinary lights as celestial', () => {
    expect(isSunObject({ id: 'obj_sun', type: 'light' })).toBe(true);
    expect(isMoonObject({ id: 'obj_moon', type: 'light' })).toBe(true);
    expect(isSunObject({ id: 'custom', type: 'light' })).toBe(false);
  });
});
