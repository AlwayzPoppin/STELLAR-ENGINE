import React from 'react';
import { usePerformanceMetrics } from '../hooks/usePerformanceMetrics';
import { Activity } from 'lucide-react';

interface PerformanceMonitorHUDProps {
  className?: string;
}

export function PerformanceMonitorHUD({ className = '' }: PerformanceMonitorHUDProps): React.JSX.Element {
  const metrics = usePerformanceMetrics(true);

  const statusColor =
    metrics.status === 'optimal'
      ? 'text-emerald-400 border-emerald-500/30 bg-emerald-950/40 shadow-emerald-500/10'
      : metrics.status === 'moderate'
      ? 'text-amber-400 border-amber-500/30 bg-amber-950/40 shadow-amber-500/10'
      : 'text-rose-400 border-rose-500/30 bg-rose-950/40 shadow-rose-500/10';

  const dotColor =
    metrics.status === 'optimal'
      ? 'bg-emerald-400 animate-pulse'
      : metrics.status === 'moderate'
      ? 'bg-amber-400'
      : 'bg-rose-400 animate-ping';

  return (
    <div
      className={`absolute bottom-3 left-3 z-30 pointer-events-none select-none flex items-center gap-2 px-2.5 py-1 rounded-lg border backdrop-blur-md font-mono text-[11px] shadow-lg transition-all ${statusColor} ${className}`}
      role="status"
      aria-label="Performance Monitor HUD"
    >
      <Activity size={12} className="opacity-80" />
      <div className="flex items-center gap-1.5 font-bold">
        <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
        <span>{metrics.fps} FPS</span>
      </div>
      <span className="opacity-40">•</span>
      <span className="text-[10px] opacity-90">{metrics.frameTime}ms</span>
      {metrics.memoryMB && (
        <>
          <span className="opacity-40">•</span>
          <span className="text-[9.5px] opacity-75">{metrics.memoryMB}MB</span>
        </>
      )}
    </div>
  );
}

export default PerformanceMonitorHUD;
