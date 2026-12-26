import { useState, useEffect } from 'react';

export interface PerformanceMetrics {
  fps: number;
  frameTime: number; // in milliseconds (e.g. 16.6)
  status: 'optimal' | 'moderate' | 'heavy';
  gpuLoad: number; // estimated frame budget usage % (relative to 16.67ms 60fps target)
  memoryMB: number | null;
}

type MetricSubscriber = (metrics: PerformanceMetrics) => void;

class PerformanceSampler {
  private subscribers = new Set<MetricSubscriber>();
  private rafId: number | null = null;
  private lastTime = 0;
  private emaDelta = 16.67;
  private lastBroadcast = 0;
  private currentMetrics: PerformanceMetrics = {
    fps: 60,
    frameTime: 16.6,
    status: 'optimal',
    gpuLoad: 100,
    memoryMB: null,
  };

  public subscribe(cb: MetricSubscriber): () => void {
    this.subscribers.add(cb);
    cb(this.currentMetrics);

    if (this.subscribers.size === 1) {
      this.start();
    }

    return () => {
      this.subscribers.delete(cb);
      if (this.subscribers.size === 0) {
        this.stop();
      }
    };
  }

  private start() {
    this.lastTime = performance.now();
    this.lastBroadcast = performance.now();
    this.loop();
  }

  private stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private loop = () => {
    const now = performance.now();
    const rawDelta = now - this.lastTime;
    this.lastTime = now;

    // Filter out crazy spikes (like background tab sleep or resume)
    if (rawDelta > 0 && rawDelta < 500) {
      // Exponential moving average for smooth, accurate frame time
      this.emaDelta = this.emaDelta * 0.88 + rawDelta * 0.12;
    }

    // Broadcast at throttled intervals (~200ms) to avoid layout thrashing
    if (now - this.lastBroadcast >= 200) {
      this.lastBroadcast = now;
      const frameTime = parseFloat(this.emaDelta.toFixed(1));
      const fps = Math.min(144, Math.max(1, Math.round(1000 / this.emaDelta)));
      
      let status: 'optimal' | 'moderate' | 'heavy' = 'optimal';
      if (fps < 30) {
        status = 'heavy';
      } else if (fps < 55) {
        status = 'moderate';
      }

      const gpuLoad = Math.min(100, Math.round((frameTime / 16.67) * 100));

      let memoryMB: number | null = null;
      if (typeof window !== 'undefined' && (performance as any)?.memory?.usedJSHeapSize) {
        memoryMB = Math.round((performance as any).memory.usedJSHeapSize / (1024 * 1024));
      }

      this.currentMetrics = {
        fps,
        frameTime,
        status,
        gpuLoad,
        memoryMB,
      };

      this.subscribers.forEach((cb) => cb(this.currentMetrics));
    }

    this.rafId = requestAnimationFrame(this.loop);
  };

  public getSnapshot(): PerformanceMetrics {
    return this.currentMetrics;
  }
}

const sampler = new PerformanceSampler();

/**
 * Hook to retrieve live WebGL frame timing & FPS benchmark.
 * Only samples active frames when enabled is true.
 */
export function usePerformanceMetrics(enabled: boolean = true): PerformanceMetrics {
  const [metrics, setMetrics] = useState<PerformanceMetrics>(() => sampler.getSnapshot());

  useEffect(() => {
    if (!enabled) return;
    return sampler.subscribe((next) => {
      setMetrics(next);
    });
  }, [enabled]);

  return metrics;
}
