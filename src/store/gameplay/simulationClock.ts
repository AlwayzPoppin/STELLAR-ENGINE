// One timer group per simulation. Pausing retains the remaining delay, and
// stopping resolves pending waits without letting the next run inherit them.
export function simulationClock() {
  let paused = false,
    stopped = false;
  const timers = new Set<{ pause: () => void; resume: () => void; cancel: () => void }>();
  return {
    wait(ms: number) {
      return new Promise<boolean>((resolve) => {
        if (stopped) return resolve(false);
        let remaining = ms,
          started = 0;
        let handle: ReturnType<typeof setTimeout> | undefined;
        const timer = {
          pause() {
            clearTimeout(handle);
            remaining = Math.max(0, remaining - (performance.now() - started));
          },
          resume() {
            started = performance.now();
            handle = setTimeout(() => {
              timers.delete(timer);
              resolve(true);
            }, remaining);
          },
          cancel() {
            clearTimeout(handle);
            resolve(false);
          },
        };
        timers.add(timer);
        if (!paused) timer.resume();
      });
    },
    setPaused(value: boolean) {
      if (paused === value) return;
      paused = value;
      for (const timer of timers) value ? timer.pause() : timer.resume();
    },
    stop() {
      stopped = true;
      for (const timer of timers) timer.cancel();
      timers.clear();
    },
  };
}
