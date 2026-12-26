import { useStore } from '../../store/useStore';
import { Layers, Trash2, Plus } from 'lucide-react';
import { toast } from '../../store/useToastStore';

import { Section } from './Section';

export function SkyLayersProperties() {
  const environment = useStore(s => s.environment);
  const updateEnvironment = useStore(s => s.updateEnvironment);
  const skyLayers = (environment as any).skyLayers || [
    {
      id: 'sky-layer-1',
      name: 'Ethereal Clouds',
      enabled: true,
      textureUrl: null,
      offsetX: 0,
      offsetY: 0,
      scale: 1.0,
      opacity: 0.8,
    },
  ];
  return (
    <Section defaultExpanded={false} title="Sky Layers" icon={Layers} colorClass="text-indigo-400">
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-secondary font-medium">Multi-Layer Sky Maps</span>
          <button
            type="button"
            onClick={() => {
              const newSky = {
                id: `sky-${Date.now()}`,
                name: `Sky Layer ${skyLayers.length + 1}`,
                enabled: true,
                textureUrl: null,
                offsetX: 0,
                offsetY: 0,
                scale: 1.0,
                opacity: 0.8,
              };
              updateEnvironment({ skyLayers: [...skyLayers, newSky] } as any);
              toast.success('Sky Layer Added', 'New planar sky layer created.');
            }}
            className="px-2 py-1 bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-500/30 text-indigo-400 rounded text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer"
          >
            <Plus size={12} /> Add Sky Layer
          </button>
        </div>

        <div className="space-y-2 mt-2">
          {skyLayers.map((layer: any, idx: number) => (
            <div key={layer.id || idx} className="p-2.5 bg-bg-deep border border-border rounded-lg space-y-2 relative">
              <div className="flex items-center justify-between pb-1 border-b border-border/40">
                <span className="text-[10px] font-bold text-text-primary uppercase tracking-wider">
                  Sky Layer {idx + 1}: {layer.name || 'Ethereal Clouds'}
                </span>
                {skyLayers.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      const updated = skyLayers.filter((_: any, i: number) => i !== idx);
                      updateEnvironment({ skyLayers: updated } as any);
                    }}
                    className="text-text-secondary hover:text-rose-400 transition-colors p-0.5 cursor-pointer"
                    title="Remove Layer"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-[80px_1fr] items-center gap-2">
                <span className="text-[10px] text-text-secondary">Preset Texture</span>
                <select
                  className="w-full bg-bg-surface border border-border rounded px-1.5 py-0.5 text-[10px] text-text-primary outline-none"
                  value={layer.name || 'Ethereal Clouds'}
                  onChange={(e) => {
                    const updated = [...skyLayers];
                    updated[idx] = { ...updated[idx], name: e.target.value };
                    updateEnvironment({ skyLayers: updated } as any);
                  }}
                >
                  <option value="Ethereal Clouds">Ethereal Clouds</option>
                  <option value="Wispy Cirrus">Wispy Cirrus</option>
                  <option value="Cumulus Puffs">Cumulus Puffs</option>
                  <option value="Nebula Glow">Nebula Glow</option>
                </select>
              </div>

              <div className="grid grid-cols-[80px_1fr] items-center gap-2">
                <span className="text-[10px] text-text-secondary">Offset X / Y</span>
                <div className="grid grid-cols-2 gap-1">
                  <input
                    type="range"
                    min="-1"
                    max="1"
                    step="0.01"
                    className="w-full accent-indigo-400"
                    value={layer.offsetX ?? 0}
                    onChange={(e) => {
                      const updated = [...skyLayers];
                      updated[idx] = { ...updated[idx], offsetX: parseFloat(e.target.value) };
                      updateEnvironment({ skyLayers: updated } as any);
                    }}
                  />
                  <input
                    type="range"
                    min="-1"
                    max="1"
                    step="0.01"
                    className="w-full accent-indigo-400"
                    value={layer.offsetY ?? 0}
                    onChange={(e) => {
                      const updated = [...skyLayers];
                      updated[idx] = { ...updated[idx], offsetY: parseFloat(e.target.value) };
                      updateEnvironment({ skyLayers: updated } as any);
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-[80px_1fr] items-center gap-2">
                <span className="text-[10px] text-text-secondary">Scale & Opacity</span>
                <div className="grid grid-cols-2 gap-1">
                  <input
                    type="range"
                    min="0.1"
                    max="10"
                    step="0.1"
                    className="w-full accent-indigo-400"
                    value={layer.scale ?? 1.0}
                    onChange={(e) => {
                      const updated = [...skyLayers];
                      updated[idx] = { ...updated[idx], scale: parseFloat(e.target.value) };
                      updateEnvironment({ skyLayers: updated } as any);
                    }}
                  />
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.05"
                    className="w-full accent-indigo-400"
                    value={layer.opacity ?? 0.8}
                    onChange={(e) => {
                      const updated = [...skyLayers];
                      updated[idx] = { ...updated[idx], opacity: parseFloat(e.target.value) };
                      updateEnvironment({ skyLayers: updated } as any);
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
