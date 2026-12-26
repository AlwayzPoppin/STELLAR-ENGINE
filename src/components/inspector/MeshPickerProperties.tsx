import { createPortal } from 'react-dom';
import { useStore } from '../../store/useStore';
import { useAssetStore } from '../../store/useAssetStore';
import { Search, X } from 'lucide-react';
import { AssetThumbnailPlaceholder } from '../AssetCard';

import type { SceneObject } from '../../store/types';

export function MeshPickerProperties({ selectedObj, setIsReplacingMesh, meshSearch, setMeshSearch }: { selectedObj: SceneObject; setIsReplacingMesh: (open: boolean) => void; meshSearch: string; setMeshSearch: (value: string) => void }) {
  const updateObject = useStore(s => s.updateObject);
  const assets = useAssetStore(s => s.assets);
  const models = assets.filter(a => a.type === 'model' && a.url);
  return (
    createPortal(
      <div
        className="fixed inset-0 bg-neutral-950/60 backdrop-blur-md z-[1000] flex items-center justify-center p-4 animate-in fade-in duration-200"
        onClick={() => {
          setIsReplacingMesh(false);
          setMeshSearch('');
        }}
      >
        <div
          className="bg-bg-panel/75 backdrop-blur-2xl border border-white/10 rounded-2xl w-full max-w-md p-5 flex flex-col shadow-2xl max-h-[80vh] overflow-hidden relative"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top ambient glow line */}
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-sky-500/60 to-transparent" />

          {/* Header */}
          <div className="flex items-start justify-between mb-4">
            <div className="text-left">
              <h3 className="text-sm font-bold text-text-primary tracking-wide">Replace Mesh</h3>
              <p className="text-[10px] text-text-secondary mt-1 leading-snug">
                Select a 3D model asset to swap the visual mesh. Logic behaviors, parent hierarchy, and physics properties will remain fully intact.
              </p>
            </div>
            <button
              onClick={() => {
                setIsReplacingMesh(false);
                setMeshSearch('');
              }}
              className="text-text-secondary hover:text-text-primary transition-colors p-1 bg-neutral-900 border border-neutral-800 rounded-lg cursor-pointer flex items-center justify-center shrink-0"
            >
              <X size={14} />
            </button>
          </div>

          {/* Search input */}
          <div className="relative mb-4 shrink-0">
            <Search className="absolute left-2.5 top-2.5 text-text-secondary/50" size={12} />
            <input
              type="text"
              placeholder="Search 3D models..."
              value={meshSearch}
              onChange={(e) => setMeshSearch(e.target.value)}
              className="w-full bg-bg-deep border border-border text-text-primary pl-8 pr-3 py-1.5 rounded-lg text-[11px] font-sans placeholder-text-secondary/50 focus:border-accent focus:ring-1 focus:ring-accent focus:outline-none transition-all"
            />
          </div>

          {/* Scrollable Model Grid */}
          <div className="grid grid-cols-3 gap-2.5 overflow-y-auto flex-1 pr-1 scrollbar-thin">
            {models
              .filter((model) => model.name.toLowerCase().includes(meshSearch.toLowerCase()))
              .map((model) => {
                return (
                  <div
                    key={model.id}
                    onClick={() => {
                      const isFbx = model.url?.toLowerCase().endsWith('.fbx');
                      updateObject(selectedObj.id, {
                        type: isFbx ? ('fbx' as any) : 'gltf',
                        url: model.url,
                        geometry: undefined,
                      });
                      setIsReplacingMesh(false);
                      setMeshSearch('');
                    }}
                    className="bg-bg-surface/30 hover:bg-accent/10 hover:border-accent/40 border border-border/50 rounded-xl p-2 flex flex-col items-center gap-2 cursor-pointer transition-all duration-150 group relative"
                  >
                    <div className="w-12 h-12 rounded-lg bg-neutral-950/65 overflow-hidden flex items-center justify-center shrink-0 border border-border/20 shadow-inner">
                      {model.thumbnailUrl ? (
                        <img src={model.thumbnailUrl} alt={model.name} className="w-full h-full object-cover" />
                      ) : (
                        <AssetThumbnailPlaceholder type={model.type} category="Models" />
                      )}
                    </div>
                    <div className="flex flex-col w-full text-center min-w-0">
                      <span className="text-[9px] font-semibold text-text-primary truncate px-0.5" title={model.name}>
                        {model.name}
                      </span>
                      <span className="text-[7.5px] text-text-secondary/60 font-mono mt-0.5">
                        {model.url?.toLowerCase().endsWith('.fbx') ? 'fbx' : 'gltf'}
                      </span>
                    </div>
                  </div>
                );
              })}
            {models.filter((model) => model.name.toLowerCase().includes(meshSearch.toLowerCase())).length === 0 && (
              <div className="col-span-3 py-8 text-center text-[11px] text-text-secondary">
                No matching models found.
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex justify-end pt-3 border-t border-border/30 mt-4 shrink-0">
            <button
              onClick={() => {
                setIsReplacingMesh(false);
                setMeshSearch('');
              }}
              className="px-3.5 py-1.5 bg-neutral-900 border border-neutral-800 hover:bg-neutral-800 text-text-primary rounded-lg text-[10px] font-bold cursor-pointer active:scale-95 transition-all"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>,
      document.body
    )
  );
}
