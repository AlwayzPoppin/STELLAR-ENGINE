import { useStore } from '../../store/useStore';
import { Layers, ChevronRight } from 'lucide-react';

export function MultiSelectionProperties() {
  const selectedIds = useStore(s => s.selectedIds);
  const toggleInspector = useStore(s => s.toggleInspector);
  return (
    <div
      role="region"
      aria-label="Multiple Objects Inspector"
      className="w-full bg-[#0d0f12] border-l border-zinc-800/80 flex flex-col pointer-events-auto select-none"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between px-3.5 py-2.5 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.9)]" />
          <span className="text-[11px] font-bold font-mono uppercase tracking-wider text-zinc-200">INSPECTOR</span>
          <span className="text-[10px] font-mono text-blue-400 bg-blue-950/50 border border-blue-800/60 px-1.5 py-0.5 rounded-full">
            {selectedIds.length} Selected
          </span>
        </div>
        <button
          onClick={toggleInspector}
          className="p-1 hover:bg-zinc-800 rounded-md text-zinc-400 hover:text-white transition-colors cursor-pointer flex items-center justify-center"
          title="Collapse Panel"
        >
          <ChevronRight size={14} />
        </button>
      </div>
      <div className="p-8 text-center text-zinc-400 text-xs flex-1 flex flex-col items-center justify-center">
        <div className="w-12 h-12 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-3 shadow-inner">
          <Layers className="text-blue-400" size={22} />
        </div>
        <div className="text-zinc-200 font-semibold mb-1">Multiple Objects Selected</div>
        <div className="text-zinc-500 max-w-[210px] leading-relaxed text-[11px]">
          {selectedIds.length} scene objects active. Select an individual object to inspect and edit its properties.
        </div>
      </div>
    </div>
  );
}
