import { useStore } from '../../store/useStore';
import { useAssetStore } from '../../store/useAssetStore';
import { Settings2, SlidersHorizontal, Box, Brush, Trash2 } from 'lucide-react';
import { PROCEDURAL_FOLIAGE_PRESETS } from '../../utils/FoliageGeometryLibrary';

import { Section } from './Section';

export function FoliageProperties() {
  const setActiveTool = useStore(s => s.setActiveTool);
  const foliageBrushAssetId = useStore(s => s.foliageBrushAssetId);
  const setFoliageBrushAssetId = useStore(s => s.setFoliageBrushAssetId);
  const foliageBrushRadius = useStore(s => s.foliageBrushRadius);
  const setFoliageBrushRadius = useStore(s => s.setFoliageBrushRadius);
  const foliageBrushDensity = useStore(s => s.foliageBrushDensity);
  const setFoliageBrushDensity = useStore(s => s.setFoliageBrushDensity);
  const clearFoliage = useStore(s => s.clearFoliage);
  const assets = useAssetStore(s => s.assets);
  const models = assets.filter(a => a.type === 'model' && a.url);
  const foliageModels = models.filter((m) =>
    ['grass', 'tree', 'rock', 'stone', 'dirt', 'log', 'bush', 'plant', 'flower'].some((k) =>
      m.name.toLowerCase().includes(k)
    )
  );
  return (
    <div
      role="region"
      aria-label="Foliage Painter Panel"
      className="w-full bg-[#0d0f12] border-l border-zinc-800/80 flex flex-col pointer-events-auto backdrop-blur-md overflow-y-auto select-none"
    >
      <div className="px-3.5 py-2.5 bg-zinc-950/90 border-b border-zinc-800/80 flex justify-between items-center tracking-wide shrink-0">
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.9)]" />
          <Brush size={14} className="text-emerald-400" />
          <span className="text-[11px] font-bold font-mono uppercase tracking-wider text-zinc-200">FOLIAGE PAINTER</span>
        </div>
        <button
          onClick={() => setActiveTool('select')}
          className="text-[10px] font-mono text-zinc-400 hover:text-white bg-zinc-900 border border-zinc-800 hover:border-zinc-700 px-2 py-0.5 rounded-md cursor-pointer transition-colors shadow-xs"
        >
          Exit
        </button>
      </div>

      <div className="p-2.5 space-y-2.5 [&_input]:accent-teal-400 [&_input]:min-w-0 [&_select]:min-w-0">
        <Section title="Brush Type" icon={Box} colorClass="text-sky-400">
          <div className="space-y-3 w-full">
            <div>
              <span className="text-[11px] text-text-secondary block mb-1.5 font-medium">Procedural Presets</span>
              <div className="grid grid-cols-2 gap-1.5">
                {PROCEDURAL_FOLIAGE_PRESETS.map((preset) => {
                  const isSelected = (foliageBrushAssetId || 'procedural:grass') === preset.id;
                  return (
                    <button
                      key={preset.id}
                      onClick={() => setFoliageBrushAssetId(preset.id)}
                      className={`flex items-center gap-2 p-2 rounded-lg border transition-all text-left cursor-pointer min-w-0 ${
                        isSelected
                          ? 'border-accent bg-accent/15 text-text-primary font-semibold shadow-sm'
                          : 'border-border bg-bg-deep/50 text-text-secondary hover:border-text-secondary hover:text-text-primary'
                      }`}
                    >
                      <div
                        className="w-3.5 h-3.5 rounded-full shrink-0 shadow-inner"
                        style={{ backgroundColor: preset.thumbnailColor }}
                      />
                      <span className="text-[10px] truncate">{preset.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {foliageModels.length > 0 && (
              <div>
                <span className="text-[11px] text-text-secondary block mb-1.5 font-medium">Custom 3D Models</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {foliageModels.map((m) => {
                    const isSelected = foliageBrushAssetId === m.url;
                    return (
                      <button
                        key={m.id}
                        onClick={() => setFoliageBrushAssetId(m.url || null)}
                        className={`flex flex-col items-center justify-center p-2 rounded-lg border transition-all text-center cursor-pointer min-w-0 ${
                          isSelected
                            ? 'border-accent bg-accent/15 text-text-primary font-semibold shadow-sm'
                            : 'border-border bg-bg-deep/50 text-text-secondary hover:border-text-secondary hover:text-text-primary'
                        }`}
                      >
                        <Box size={16} className="mb-1 text-sky-400" />
                        <span className="text-[10px] font-medium truncate w-full block">{m.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </Section>

        <Section title="Brush Properties" icon={SlidersHorizontal} colorClass="text-emerald-500">
          <div className="grid grid-cols-[80px_1fr] items-center gap-2 w-full">
            <span className="text-[11px] text-text-secondary">Radius</span>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="0.5"
                max="10"
                step="0.1"
                className="w-full accent-accent cursor-pointer"
                value={foliageBrushRadius}
                onChange={(e) => setFoliageBrushRadius(parseFloat(e.target.value))}
              />
              <span className="w-10 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border shrink-0">
                {(foliageBrushRadius ?? 2.0).toFixed(1)}m
              </span>
            </div>
          </div>

          <div className="grid grid-cols-[80px_1fr] items-center gap-2 w-full">
            <span className="text-[11px] text-text-secondary">Density</span>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="1"
                max="50"
                step="1"
                className="w-full accent-accent cursor-pointer"
                value={foliageBrushDensity ?? 10}
                onChange={(e) => setFoliageBrushDensity(parseInt(e.target.value))}
              />
              <span className="w-10 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border shrink-0">
                {foliageBrushDensity}
              </span>
            </div>
          </div>
        </Section>

        <Section title="Actions" icon={Settings2} colorClass="text-amber-500">
          <div className="space-y-2 w-full">
            <button
              onClick={() => clearFoliage(foliageBrushAssetId || undefined)}
              className="w-full py-2 bg-red-500/10 hover:bg-red-500/25 border border-red-500/30 hover:border-red-500/50 rounded-lg text-xs font-semibold text-red-400 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trash2 size={12} />
              <span>{foliageBrushAssetId ? 'Clear Selected Type' : 'Clear All Foliage'}</span>
            </button>
          </div>
        </Section>

        <div className="text-[10px] text-text-secondary/60 bg-bg-deep/30 border border-border/50 rounded-lg p-3 space-y-1">
          <div className="font-semibold text-text-secondary">Painter Quick Tips:</div>
          <div>• Press <span className="font-mono text-text-primary bg-bg-deep px-1 py-0.5 rounded border border-border">P</span> to toggle the painter tool.</div>
          <div>• <span className="text-accent font-semibold">Click and drag</span> in the viewport to paint foliage on any mesh.</div>
          <div>• Hold <span className="font-mono text-text-primary bg-bg-deep px-1 py-0.5 rounded border border-border">Shift + Click</span> to erase foliage.</div>
        </div>
      </div>
    </div>
  );
}
