import { useAssetStore } from '../../store/useAssetStore';
import { Layers } from 'lucide-react';
import { AssetThumbnailPlaceholder } from '../AssetCard';

import type { SceneObject } from '../../store/types';
import { Section } from './Section';

export function AssetProperties({ selectedObj, setIsReplacingMesh }: { selectedObj: SceneObject; setIsReplacingMesh: (open: boolean) => void }) {
  const assets = useAssetStore(s => s.assets);
  return (
    <Section title="Asset Source" defaultExpanded={false} icon={Layers} colorClass="text-sky-400">
      <div className="space-y-3">
        {/* Asset visual card */}
        <div className="flex gap-3 bg-bg-deep/40 p-2.5 rounded-lg border border-border/40 items-center">
          {/* Thumbnail area */}
          <div className="w-12 h-12 rounded border border-border/60 bg-neutral-950 overflow-hidden shrink-0 flex items-center justify-center relative shadow-inner">
            {selectedObj.type === 'gltf' || (selectedObj.type as string) === 'fbx' ? (
              (() => {
                const matchedAsset = assets.find(a => a.url === selectedObj.url);
                return (matchedAsset && matchedAsset.thumbnailUrl) ? (
                  <img src={matchedAsset.thumbnailUrl} alt={selectedObj.name} className="w-full h-full object-cover" />
                ) : (
                  <AssetThumbnailPlaceholder type={selectedObj.type} category="Models" />
                );
              })()
            ) : (
              // Primitive visual placeholder (a simple clean Box SVG)
              <svg className="w-8 h-8 opacity-70" viewBox="0 0 100 100" fill="none">
                <rect x="20" y="20" width="60" height="60" rx="4" stroke="#94a3b8" strokeWidth="2" />
                <path d="M20 20 L50 40 L80 20 M50 40 L50 80" stroke="#64748b" strokeWidth="1.5" />
              </svg>
            )}
          </div>

          {/* Details area */}
          <div className="flex-1 min-w-0 text-left">
            <div className="text-[9px] text-text-secondary font-bold uppercase tracking-wider leading-none mb-1">
              {selectedObj.type === 'gltf' || (selectedObj.type as string) === 'fbx' ? '3D Model Asset' : 'Primitive Shape'}
            </div>
            <div className="text-[10.5px] text-text-primary font-bold truncate">
              {selectedObj.type === 'gltf' || (selectedObj.type as string) === 'fbx'
                ? (assets.find(a => a.url === selectedObj.url)?.name || selectedObj.url?.split('/').pop() || 'Unknown Model')
                : `${selectedObj.geometry ? selectedObj.geometry.charAt(0).toUpperCase() + selectedObj.geometry.slice(1) : 'Box'} Geometry`
              }
            </div>
            <div className="text-[8.5px] text-text-secondary/70 font-mono truncate mt-0.5" title={selectedObj.url || 'Built-in Procedural Mesh'}>
              {selectedObj.type === 'gltf' || (selectedObj.type as string) === 'fbx'
                ? selectedObj.url
                : 'Built-in Procedural Mesh'
              }
            </div>
          </div>
        </div>

        {/* Replace Button */}
        <button
          type="button"
          onClick={() => setIsReplacingMesh(true)}
          className="w-full py-1.5 px-3 bg-accent hover:bg-accent/80 text-white font-semibold rounded-md text-[10.5px] font-sans transition-all duration-150 active:scale-[0.98] shadow-sm flex items-center justify-center gap-1.5 cursor-pointer border-none"
        >
          <Layers size={12} />
          <span>Replace Mesh</span>
        </button>
      </div>
    </Section>
  );
}
