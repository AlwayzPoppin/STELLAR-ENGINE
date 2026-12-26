import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { idbWorkspaceEngine, useStore } from '../store/useStore';
import { DEFAULT_WORLD_GRAVITY, resolveWorldGravity } from './worldGravity';
import { updateWaterBuoyancy } from './PhysicsEngine';

describe('shared world gravity and persistence', () => {
  it('recovers a newer synchronous save while preserving newer or legacy IndexedDB data', async () => {
    const mirror = new Map<string, string>();
    let record: { value: string; writtenAt?: number } = { value: 'legacy custom gravity' };
    const database = { transaction: () => ({ objectStore: () => ({ get: () => {
      const request: any = {};
      queueMicrotask(() => { request.result = record; request.onsuccess(); });
      return request;
    } }) }) };
    const indexedDB = { open: () => {
      const request: any = {};
      queueMicrotask(() => { request.result = database; request.onsuccess(); });
      return request;
    } };
    vi.stubGlobal('window', { indexedDB });
    vi.stubGlobal('indexedDB', indexedDB);
    vi.stubGlobal('localStorage', { getItem: (key: string) => mirror.get(key) ?? null });
    try {
      mirror.set('gravity-reload-test', 'legacy mirror');
      expect(await idbWorkspaceEngine.getItem('gravity-reload-test')).toBe('legacy custom gravity');
      mirror.set('gravity-reload-test', '{"gravity":0}');
      mirror.set('gravity-reload-test:written-at', '200');
      record = { value: '{"gravity":-3}', writtenAt: 100 };
      expect(await idbWorkspaceEngine.getItem('gravity-reload-test')).toBe('{"gravity":0}');
      record = { value: '{"gravity":-5}', writtenAt: 300 };
      expect(await idbWorkspaceEngine.getItem('gravity-reload-test')).toBe('{"gravity":-5}');
    } finally { vi.unstubAllGlobals(); }
  });
  it('inherits only missing or invalid values, including legacy project loads', () => {
    const original = useStore.getState();
    for (const value of [undefined, null, NaN, Infinity, '-9.81'])
      expect(resolveWorldGravity(value)).toBe(DEFAULT_WORLD_GRAVITY);
    for (const gravity of [0, -9.81, -3, 4]) {
      expect(resolveWorldGravity(gravity)).toBe(gravity);
      useStore.getState().loadProject(JSON.stringify({ objects: [], environment: { gravity } }));
      expect(useStore.getState().environment.gravity).toBe(gravity);
    }
    useStore.getState().loadProject(JSON.stringify({ objects: [], environment: {} }));
    expect(useStore.getState().environment.gravity).toBe(DEFAULT_WORLD_GRAVITY);
    useStore.setState(original);
  });

  it('new projects reset the default; scenes inherit intentional project settings', () => {
    const original = useStore.getState();
    useStore.getState().updateEnvironment({ gravity: 0 });
    useStore.getState().createNewScene('Zero gravity scene');
    expect(useStore.getState().environment.gravity).toBe(0);
    useStore.getState().startNewScene();
    expect(useStore.getState().environment.gravity).toBe(DEFAULT_WORLD_GRAVITY);
    const state = useStore.getState();
    const saved = JSON.stringify({ scenes: state.scenes, activeSceneId: state.activeSceneId, environment: { ...state.environment, gravity: -3 } });
    useStore.getState().loadProject(saved);
    expect(useStore.getState().environment.gravity).toBe(-3);
    useStore.setState(original);
  });

  it('buoyancy uses shared, zero and custom signed gravity without a second default', () => {
    const object = () => ({ position: new THREE.Vector3(0, -0.5, 0), velocity: new THREE.Vector3(), quaternion: new THREE.Quaternion(), mass: 5, scale: new THREE.Vector3(1,1,1) });
    const defaultBody = object(), zero = object(), custom = object(), reversed = object();
    updateWaterBuoyancy(defaultBody, 0, 0, .016);
    updateWaterBuoyancy(zero, 0, 0, .016, undefined, 1, .92, 0);
    updateWaterBuoyancy(custom, 0, 0, .016, undefined, 1, .92, -6.25);
    updateWaterBuoyancy(reversed, 0, 0, .016, undefined, 1, .92, 12.5);
    expect(zero.velocity.y).toBe(0);
    expect(custom.velocity.y).toBeCloseTo(defaultBody.velocity.y / 2);
    expect(reversed.velocity.y).toBeCloseTo(-defaultBody.velocity.y);
  });
});
