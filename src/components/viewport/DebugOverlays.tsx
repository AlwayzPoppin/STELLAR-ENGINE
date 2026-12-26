import { useRef, useState, useEffect } from 'react';
import { useStore } from '../../store/useStore';
import { ChevronLeft, ChevronRight, ChevronUp, Play, Pause } from 'lucide-react';
import { AssetStagingManager, StagingProgressEvent } from '../../utils/AssetStagingManager';

export function AssetStagingIndicator() {
  const [progress, setProgress] = useState<StagingProgressEvent>({
    total: 0,
    completed: 0,
    inFlight: 0,
    percent: 100,
  });

  useEffect(() => {
    return AssetStagingManager.subscribeProgress((p) => {
      setProgress(p);
    });
  }, []);

  if (progress.total === 0 || progress.percent >= 100) return null;

  return (
    <div className="absolute top-4 left-4 z-40 bg-bg-panel/90 backdrop-blur-md border border-accent/40 px-3 py-2 rounded-xl shadow-lg flex items-center gap-2.5 text-xs text-text-primary animate-in fade-in slide-in-from-top-2 duration-200 select-none pointer-events-none">
      <div className="w-3.5 h-3.5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      <div className="flex flex-col">
        <span className="font-semibold text-[11px] text-white">Staging 3D Assets...</span>
        <span className="text-[10px] text-text-secondary">
          {progress.completed} of {progress.total} assets staged ({progress.percent}%)
        </span>
      </div>
    </div>
  );
}

export function ViewportOverlays({ marqueeBox }: {
  marqueeBox: { startX: number; startY: number; endX: number; endY: number } | null;
}) {
  const { isPlaying, isPaused, sidebarVisible, bottomPanelVisible, inspectorVisible,
    toggleSidebar, toggleBottomPanel, toggleInspector } = useStore();
  const pauseOverlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isPlaying && isPaused) {
      pauseOverlayRef.current?.focus();
    }
  }, [isPlaying, isPaused]);

  return (
    <>
      {/* Marquee Selection Rectangle Overlay */}
      {marqueeBox && (
        <div
          className="absolute pointer-events-none border border-sky-400 bg-sky-500/20 rounded-[2px] z-40 backdrop-blur-[0.5px] shadow-[0_0_8px_rgba(56,189,248,0.25)]"
          style={{
            left: Math.min(marqueeBox.startX, marqueeBox.endX),
            top: Math.min(marqueeBox.startY, marqueeBox.endY),
            width: Math.abs(marqueeBox.endX - marqueeBox.startX),
            height: Math.abs(marqueeBox.endY - marqueeBox.startY),
          }}
        />
      )}

      {isPlaying && !isPaused && (
        <>
          <div className="absolute top-6 left-1/2 transform -translate-x-1/2 pointer-events-none text-center z-10 font-mono select-none drop-shadow-lg">
            <div className="text-emerald-400 text-sm font-bold tracking-widest bg-emerald-950/60 px-4 py-1.5 rounded-full backdrop-blur-md border border-emerald-500/30">
              TEST MODE ACTIVE
            </div>
            <div className="text-white/60 text-[10px] mt-1.5 drop-shadow-md">
              Click canvas to lock mouse • ESC to release
            </div>
          </div>
          {/* Simple Crosshair */}
          <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10">
            <div className="w-1 h-1 bg-white/80 rounded-full"></div>
          </div>
        </>
      )}

      {/* Visually striking glassmorphic Pause Overlay */}
      {isPlaying && isPaused && (
        <div
          ref={pauseOverlayRef}
          tabIndex={0}
          onClick={() => useStore.getState().setPaused(false)}
          className="absolute inset-0 bg-neutral-950/60 backdrop-blur-md flex items-center justify-center z-40 select-none animate-in fade-in duration-300 cursor-pointer outline-none focus:outline-none"
        >
          <div className="bg-bg-panel/40 backdrop-blur-xl border border-white/10 p-8 rounded-2xl flex flex-col items-center gap-6 shadow-2xl max-w-sm text-center transform scale-100 hover:scale-[1.02] transition-transform duration-300 relative overflow-hidden group">
            {/* Ambient inner glow */}
            <div className="absolute -top-10 -left-10 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none group-hover:bg-amber-500/20 transition-colors duration-500" />
            <div className="absolute -bottom-10 -right-10 w-32 h-32 bg-sky-500/10 rounded-full blur-2xl pointer-events-none group-hover:bg-sky-500/20 transition-colors duration-500" />

            <div className="flex items-center justify-center w-16 h-16 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 shadow-[0_0_20px_rgba(245,158,11,0.15)] animate-pulse">
              <Pause size={24} className="text-amber-400" />
            </div>

            <div className="flex flex-col gap-1.5">
              <h2 className="text-white text-lg font-bold tracking-widest uppercase">Simulation Paused</h2>
              <p className="text-text-secondary text-[11px] font-mono leading-relaxed">
                Physics engine, animation updates, and scripting execution are frozen.
              </p>
            </div>

            <button
              onClick={(e) => {
                e.stopPropagation();
                useStore.getState().setPaused(false);
              }}
              className="w-full bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold py-2 px-6 rounded-lg text-xs transition-all duration-150 shadow-md hover:shadow-lg active:scale-95 cursor-pointer flex items-center justify-center gap-1.5 border-none"
            >
              <Play size={12} className="fill-current" />
              <span>Resume Simulation</span>
            </button>

            <div className="text-[10px] text-text-secondary/60 font-mono">
              Press <span className="bg-neutral-900 border border-neutral-800 px-1 py-0.5 rounded text-white font-sans font-bold">P</span> to resume • Click anywhere
            </div>
          </div>
        </div>
      )}

      {/* REOPEN LEFT SIDEBAR */}
      {!sidebarVisible && (
        <button
          onClick={toggleSidebar}
          className="absolute left-0 top-1/2 -translate-y-1/2 z-50 group flex items-center cursor-pointer"
          title="Open Sidebar"
        >
          <div className="h-20 w-1 bg-sky-500/20 group-hover:bg-sky-500/60 rounded-r-full transition-all" />
          <div className="p-1.5 bg-neutral-900 border border-l-0 border-neutral-800 rounded-r-lg text-neutral-400 group-hover:text-white shadow-xl -ml-px flex items-center justify-center">
            <ChevronRight size={14} />
          </div>
        </button>
      )}

      {/* REOPEN RIGHT INSPECTOR */}
      {!inspectorVisible && (
        <button
          onClick={toggleInspector}
          className="absolute right-0 top-1/2 -translate-y-1/2 z-50 group flex flex-row-reverse items-center cursor-pointer"
          title="Open Inspector"
        >
          <div className="h-20 w-1 bg-sky-500/20 group-hover:bg-sky-500/60 rounded-l-full transition-all" />
          <div className="p-1.5 bg-neutral-900 border border-r-0 border-neutral-800 rounded-l-lg text-neutral-400 group-hover:text-white shadow-xl -mr-px flex items-center justify-center">
            <ChevronLeft size={14} />
          </div>
        </button>
      )}

      {/* REOPEN BOTTOM PANEL */}
      {!bottomPanelVisible && (
        <button
          onClick={toggleBottomPanel}
          className="absolute bottom-0 left-1/2 -translate-x-1/2 z-50 group flex flex-col-reverse items-center cursor-pointer"
          title="Open Bottom Panel"
        >
          <div className="w-20 h-1 bg-sky-500/20 group-hover:bg-sky-500/60 rounded-t-full transition-all" />
          <div className="p-1 bg-neutral-900 border border-b-0 border-neutral-800 rounded-t-lg text-neutral-400 group-hover:text-white shadow-xl -mb-px flex items-center justify-center">
            <ChevronUp size={14} />
          </div>
        </button>
      )}
    </>
  );
}
