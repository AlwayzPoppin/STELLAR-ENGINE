import { afterEach, describe, expect, it, vi } from 'vitest';
import { useStore } from '../useStore';
import { simulationClock } from './simulationClock';

describe('Simulation lifetime', () => {
  afterEach(() => {
    useStore.getState().stopPlay();
    vi.useRealTimers();
  });

  it('freezes active waits and waits scheduled during pause', async () => {
    vi.useFakeTimers({ toFake: ['performance', 'setTimeout', 'clearTimeout'] });
    const clock = simulationClock();
    const done = vi.fn();
    void clock.wait(1000).then(done);
    await vi.advanceTimersByTimeAsync(400);
    clock.setPaused(true);
    void clock.wait(200).then(done);
    await vi.advanceTimersByTimeAsync(2000);
    expect(done).not.toHaveBeenCalled();
    clock.setPaused(false);
    await vi.advanceTimersByTimeAsync(201);
    expect(done).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(400);
    expect(done).toHaveBeenCalledTimes(2);
    clock.stop();
  });

  it('does not dispatch a previous run’s delayed action after rapid restart', async () => {
    vi.useFakeTimers();
    const s = useStore.getState();
    s.startAgentSimulation();
    const task = useStore.getState().executeScriptedEvent({
      name: 'Delay',
      id: 'delay',
      triggerType: 'on_level_start',
      actions: [
        { id: 'wait', type: 'wait_delay', params: { duration: 1 } },
        { id: 'set', type: 'set_variable', params: { key: 'late', value: true } },
      ],
    });
    s.stopPlay();
    s.startAgentSimulation();
    await vi.advanceTimersByTimeAsync(1100);
    await task;
    expect(useStore.getState().gameVariables.late).toBeUndefined();
  });

  it('restores preview state before changing scenes', () => {
    const s = useStore.getState();
    s.startAgentSimulation();
    s.setGameVariable('probe', true);
    s.addPrimitive('box');
    s.createNewScene('Next');
    const after = useStore.getState();
    expect(after.isPlaying).toBe(false);
    expect(after.scenes[s.activeSceneId].objects).toEqual(s.objects);
    expect(after.gameVariables.probe).toBeUndefined();
    expect(useStore.temporal.getState().isTracking).toBe(true);
  });
});
