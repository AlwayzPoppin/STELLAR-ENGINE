import { createPortal } from 'react-dom';
import { registerShortcutContext } from '../hooks/useEditorKeyboard';
import { prefabLibrary, assetCategory, canSavePrefab } from '../store/prefabs';
import * as React from 'react';
import { useState, useMemo } from 'react';
import { Folder, TerminalSquare, Search, Upload, ChevronDown, Sparkles, Trash2, Copy, Boxes, Play, Square } from 'lucide-react';
import { useAssetStore, processImportedFile } from '../store/useAssetStore';
import { useStore, isAnimationTarget } from '../store/useStore';
import { useLogStore, initConsoleInterceptor } from '../store/useLogStore';
import { toast } from '../store/useToastStore';
import { AssetCard, AssetPreviewPortal } from './AssetCard';
import { usePanelResizer } from '../hooks/usePanelResizer';

export async function importFilesBatch(files: File[]): Promise<{ successCount: number; failCount: number; lastSuccessName: string }> {
  let successCount = 0;
  let failCount = 0;
  let lastSuccessName = '';

  for (const file of files) {
    try {
      const imported = await processImportedFile(file);
      successCount++;
      lastSuccessName = imported.name;
    } catch (err) {
      failCount++;
      console.error(`Failed to import ${file.name}:`, err);
    }
  }

  if (successCount === 1) {
    toast.success(`Imported ${lastSuccessName} into Content Browser`);
  } else if (successCount > 1) {
    toast.success(`Imported ${successCount} assets into Content Browser`);
  }

  if (failCount > 0) {
    toast.error(`Failed to import ${failCount} asset${failCount > 1 ? 's' : ''}`);
  }

  return { successCount, failCount, lastSuccessName };
}

function BottomPanel(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState('browser');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(() => {
    const saved = localStorage.getItem('content_browser_category');
    return saved && ['Models','Textures','Materials','Scripts','Audio','Animations','Prefabs','Scenes'].includes(saved) ? saved : 'All';
  });
  const [menu, setMenu] = useState<DOMRect | null>(null);
  React.useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('resize', close);
    const off = registerShortcutContext('menu', event => {
      if (event.key === 'Escape') close();
    });
    return () => { off(); window.removeEventListener('resize', close); };
  }, [menu]);

  const { assets, deleteAsset, error } = useAssetStore();
  const state = useStore();
  const { objects, projectPrefabs, modelAnimations, hierarchyAnimationPreview, openScript } = state;
  const templates = useMemo(() => prefabLibrary({ projectPrefabs }), [projectPrefabs]);
  const clips = useMemo(() => objects.flatMap(o => {
    const names = new Set([...(modelAnimations[o.id] ?? []), ...(o.availableAnimations ?? []), ...Object.keys(o.customAnimations ?? {})]);
    if (!names.size || !isAnimationTarget(o, objects)) return [];
    return [...names].filter(n => n && n !== 'None').map(name => ({ type: 'clip' as const, id: o.id, name, model: o.name }));
  }), [objects, modelAnimations]);
  const selected = state.selectedIds.length === 1 && objects.find(o => o.id === state.selectedIds[0]);
  const savePrefab = (id: string) => {
    if (state.savePrefab(id)) {
      setSearchQuery('');
      handleCategoryChange('Prefabs');
    }
  };

  const { toggleBottomPanel, isPickingAsset, setIsPickingAsset, setActivePickerTarget, activePickerTarget } = state;
  const { handleMouseDown, handleDoubleClick } = usePanelResizer({ defaultHeight: 240, minHeight: 120 });

  // Categories list with Tailwind background and text colors
  const categories = [
    { name: 'All', color: 'bg-neutral-500', text: 'text-text-secondary' },
    { name: 'Models', color: 'bg-sky-500', text: 'text-sky-400' },
    { name: 'Textures', color: 'bg-orange-500', text: 'text-orange-400' },
    { name: 'Materials', color: 'bg-violet-500', text: 'text-violet-400' },
    { name: 'Scripts', color: 'bg-emerald-500', text: 'text-emerald-400' },
    { name: 'Animations', color: 'bg-purple-500', text: 'text-purple-400' },
    { name: 'Audio', color: 'bg-amber-500', text: 'text-amber-400' },
    { name: 'Prefabs', color: 'bg-rose-500', text: 'text-rose-400' },
    { name: 'Scenes', color: 'bg-teal-500', text: 'text-teal-400' },
  ];

  const handleCategoryChange = (category: string) => {
    setSelectedCategory(category);
    localStorage.setItem('content_browser_category', category);
    setMenu(null);
  };


  React.useEffect(() => {
    if (isPickingAsset) {
      setActiveTab('browser');
      setSearchQuery('');
      setSelectedCategory('All');
    }
  }, [isPickingAsset]);

  const tabs = [
    { id: 'browser', label: 'Content Browser', icon: Folder },
    { id: 'ai-generator', label: 'AI Generator', icon: Sparkles },
    { id: 'console', label: 'Output Log', icon: TerminalSquare },
  ];

  return (
    <div
      role="region"
      aria-label="Bottom Panel: Content Browser and Console"
      className="relative flex flex-col h-full bg-[#0d0f12] select-none"
    >
      <div
        onMouseDown={handleMouseDown}
        onDoubleClick={handleDoubleClick}
        className="absolute top-0 left-0 right-0 h-3 cursor-row-resize bg-transparent hover:bg-blue-500/20 hover:border-t hover:border-blue-500/50 transition-all z-[60]"
        title="Drag to resize timeline, double-click to toggle minimized state"
      />
      <div className="relative z-50 bg-zinc-950/90 border-b border-zinc-800/80 flex flex-wrap gap-1 justify-between items-center px-3 py-2 shrink-0 backdrop-blur-md">
        <div className="flex items-center gap-1.5">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                }}
                className={`flex items-center gap-2 px-3 py-1.5 text-[11px] font-mono font-semibold tracking-wide rounded-lg transition-all cursor-pointer select-none ${
                  isActive
                    ? 'bg-blue-600 text-white border border-blue-400/80 shadow-[0_0_12px_rgba(59,130,246,0.35)] z-10'
                    : 'bg-zinc-900/60 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60 border border-zinc-800/60'
                }`}
              >
                <Icon size={13} className={isActive ? 'text-white drop-shadow-[0_0_4px_rgba(255,255,255,0.8)]' : 'text-zinc-400'} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-2.5 text-zinc-400 items-center">
          {activeTab === 'browser' && (
            <>
              {!isPickingAsset && <button type="button" disabled={state.isPlaying || !selected || !canSavePrefab(selected)}
                title="Save a copy of the selected object and its children as a prefab"
                onClick={() => savePrefab(state.selectedIds[0])}
                className="flex items-center gap-1 text-[11px] text-rose-300 disabled:text-zinc-500 hover:text-rose-200">
                <Boxes size={14} /> Save Prefab
              </button>}
              {/* Category Dropdown Selector */}
              <div className="relative">
                <button
                  aria-expanded={!!menu}
                  onClick={e => setMenu(e.currentTarget.getBoundingClientRect())}
                  className="flex items-center gap-1.5 text-[10px] font-mono font-medium text-zinc-300 hover:text-white bg-zinc-900 hover:bg-zinc-800/80 border border-zinc-800 hover:border-zinc-700 px-2.5 py-1 rounded-lg transition-colors cursor-pointer shadow-xs"
                >
                  <span className="text-zinc-500">Category:</span>
                  <span className={categories.find(c => c.name === selectedCategory)?.text || 'text-zinc-200'}>
                    {selectedCategory}
                  </span>
                  <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                </button>

                {menu && createPortal(
                  <>
                    <div
                      className="fixed inset-0 z-[9000]"
                      onClick={() => setMenu(null)}
                    />
                    <div style={{left: Math.max(4, menu.right - 160), bottom: window.innerHeight - menu.top + 4, maxHeight: menu.top - 8}} className="fixed w-40 overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-xl shadow-2xl py-1.5 z-[9001] animate-in fade-in slide-in-from-top-2 duration-150 backdrop-blur-md">
                      {categories.map((cat) => {
                        const isSelected = selectedCategory === cat.name;
                        return (
                          <button
                            key={cat.name}
                            onClick={() => handleCategoryChange(cat.name)}
                            className={`w-full text-left px-3 py-1.5 hover:bg-zinc-800 flex items-center justify-between transition-colors text-[10px] font-mono cursor-pointer ${
                              isSelected ? 'bg-zinc-800/80 text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className={`w-1.5 h-1.5 rounded-full ${cat.color}`} />
                              <span>{cat.name}</span>
                            </div>
                            {isSelected && (
                              <span className="w-1 h-1 rounded-full bg-blue-500 shadow-[0_0_6px_rgba(59,130,246,0.9)]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </>, document.body
                )}
              </div>

              <div className="relative flex items-center">
                <Search size={12} className="absolute left-2.5 text-zinc-500 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search assets..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-zinc-900 border border-zinc-800 rounded-lg pl-7 pr-2.5 py-1 text-[10px] font-mono text-zinc-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40 w-40 placeholder:text-zinc-600 shadow-inner transition-all"
                />
              </div>
              <button
                onClick={() => document.getElementById('asset-upload')?.click()}
                className="flex items-center gap-1.5 text-[10px] font-mono font-medium text-zinc-200 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 px-2.5 py-1 rounded-lg transition-colors cursor-pointer shadow-xs"
              >
                <Upload size={12} className="text-blue-400" /> Import
              </button>
              <input
                id="asset-upload"
                type="file"
                multiple
                accept=".glb,.gltf,.fbx,.obj,.png,.PNG,.jpg,.JPG,.jpeg,.JPEG,.webp,.WEBP,.ktx2,.KTX2,.basis,.BASIS,.js,.ts,.mp3,.wav,.ogg"
                className="hidden"
                onChange={async (e) => {
                  const fileList = e.target.files;
                  if (fileList && fileList.length > 0) {
                    const files = Array.from(fileList);
                    const result = await importFilesBatch(files);
                    if (result.successCount) { setSearchQuery(''); handleCategoryChange('All'); }
                    // Reset the input so the same file can be uploaded again if needed
                    e.target.value = '';
                  }
                }}
              />
            </>
          )}

          <button
            onClick={toggleBottomPanel}
            className="text-zinc-400 hover:text-white p-1 hover:bg-zinc-800 rounded-lg border border-zinc-800 hover:border-zinc-700 bg-zinc-900 transition-colors cursor-pointer flex items-center justify-center shadow-xs"
            title="Collapse Panel"
          >
            <ChevronDown size={13} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto relative">
        {activeTab === 'browser' && isPickingAsset && (
          <div className="mx-5 mt-4 p-3 bg-blue-950/40 border border-blue-500/40 rounded-xl backdrop-blur-md flex items-center justify-between shadow-[0_0_15px_rgba(59,130,246,0.15)] animate-in fade-in slide-in-from-top-1 duration-150">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-500 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500"></span>
              </span>
              <span className="text-[10px] font-mono font-semibold text-zinc-200">
                {activePickerTarget === 'materialMap' || activePickerTarget?.startsWith('faceMaterialMap_')
                  ? 'Selection Mode: Click any texture/image asset below to link it as the Color/Base Map.'
                  : activePickerTarget === 'materialNormalMap'
                  ? 'Selection Mode: Click any texture/image asset below to link it as the Normal Map.'
                  : activePickerTarget === 'celestialTexture'
                  ? 'Selection Mode: Click any texture/image asset below to assign as the celestial surface map.'
                  : activePickerTarget === 'rainTexture'
                  ? 'Selection Mode: Click any texture/image asset below to assign as the Rain particle texture.'
                  : activePickerTarget === 'snowTexture'
                  ? 'Selection Mode: Click any texture/image asset below to assign as the Snow particle texture.'
                  : activePickerTarget?.startsWith('lensFlareTexture')
                  ? 'Selection Mode: Click any texture/image asset below to assign to the selected Lens Flare Layer.'
                  : activePickerTarget === 'terrainSandTexture'
                  ? 'Selection Mode: Click any texture/image asset below to use as the Sand texture.'
                  : activePickerTarget === 'terrainDirtTexture'
                  ? 'Selection Mode: Click any texture/image asset below to use as the Dirt texture.'
                  : 'Selection Mode: Click any asset below to link its path.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsPickingAsset(false);
                setActivePickerTarget(null);
              }}
              className="text-[9px] font-mono text-zinc-300 hover:text-white bg-zinc-900 border border-zinc-800 hover:border-zinc-700 px-2.5 py-1 rounded-md cursor-pointer transition-colors shadow-xs"
            >
              Cancel
            </button>
          </div>
        )}
        {activeTab === 'browser' && (
          <div 
            aria-label="Project assets"
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={async (e) => {
              e.preventDefault();
              const id = e.dataTransfer.getData('application/x-stellar-object');
              if (id && !isPickingAsset) return savePrefab(id);
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                const files = Array.from(e.dataTransfer.files);
                const result = await importFilesBatch(files);
                if (result.successCount) { setSearchQuery(''); handleCategoryChange('All'); }
              }
            }}
            className={`grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-4 p-5 relative min-h-[140px] ${isPickingAsset ? 'pt-3' : ''}`}
          >
            {error && <div className="col-span-full text-red-400 text-xs">{error}</div>}
            {(() => {
              const collection = isPickingAsset ? assets : [...assets, ...templates, ...clips];
              const filtered = collection.filter(asset => {
                const assetCat = asset.type === 'clip' ? 'Animations' : asset.type === 'template' ? 'Prefabs' : assetCategory(asset);
                const matchesCategory = selectedCategory === 'All' || assetCat === selectedCategory;
                const owner = asset.type === 'clip' ? asset.model : asset.type === 'template' ? asset.sceneName : '';
                const matchesSearch = (asset.name + ' ' + owner).toLowerCase().includes(searchQuery.trim().toLowerCase());
                return matchesCategory && matchesSearch;
              });

              filtered.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

              if (filtered.length === 0) {
                if (selectedCategory === 'Prefabs' && !searchQuery) return (
                  <p className="col-span-full text-center text-xs text-zinc-400 py-6">Drag an object here from Explorer or select it and click Save Prefab.</p>
                );
                if (selectedCategory === 'Animations' && !searchQuery) return (
                  <p className="col-span-full text-center text-xs text-zinc-400 py-6">Place an animated model in this scene to preview its clips.</p>
                );
                if (collection.length === 0) {
                  return (
                    <div className="col-span-full flex flex-col items-center justify-center py-12 text-center select-none animate-in fade-in duration-200">
                      <div className="w-12 h-12 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-3 shadow-inner">
                        <Folder className="w-6 h-6 text-blue-400 opacity-80" />
                      </div>
                      <span className="text-zinc-200 text-xs font-semibold font-mono tracking-wide">No project assets yet</span>
                      <p className="text-[11px] text-zinc-500 mt-1 max-w-sm">
                        Import files or drag an Explorer object here to save a prefab.
                      </p>
                      <button type="button" onClick={() => document.getElementById('asset-upload')?.click()}
                        className="mt-3 flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs text-white hover:bg-blue-500 cursor-pointer">
                        <Upload size={14} /> Import Assets
                      </button>
                    </div>
                  );
                }
                return (
                  <div className="col-span-full flex flex-col items-center justify-center py-12 text-center select-none animate-in fade-in duration-200">
                    <span className="text-zinc-500 text-xs font-mono">No project assets match this category or search. Try another filter.</span>
                  </div>
                );
              }

              const card = 'w-24 h-28 flex flex-col justify-center items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 hover:border-blue-500 text-[11px] text-zinc-200';
              return filtered.map(asset => {
                if (asset.type === 'clip') {
                  const playing = hierarchyAnimationPreview?.objectId === asset.id && hierarchyAnimationPreview.clipName === asset.name;
                  return <button key={JSON.stringify(['clip',asset.id,asset.name])} className={card} disabled={state.isPlaying}
                    aria-pressed={playing} title={asset.model + ' · ' + asset.name}
                    onClick={() => {
                      state.selectObject(asset.id);
                      state.toggleHierarchyAnimationPreview(asset.id, asset.name);
                    }}>
                    {playing ? <Square size={18} className="text-purple-300" /> : <Play size={18} className="text-purple-300" />}
                    <span className="max-w-full px-1 truncate">{asset.name}</span>
                    <span className="max-w-full px-1 truncate text-zinc-400">{asset.model}</span>
                  </button>;
                }
                if (asset.type === 'template') {
                  return <div key={JSON.stringify(['template',asset.sceneId,asset.id])} className={card + ' relative group'}>
                    <button draggable disabled={state.isPlaying} className="w-full h-full flex flex-col justify-center items-center gap-1"
                      title={'Insert ' + asset.name + ' · ' + asset.sceneName}
                      onDragStart={e => e.dataTransfer.setData('application/json', JSON.stringify(asset))}
                      onClick={() => state.placeAsset(asset)}>
                      <Boxes size={22} className="text-rose-300" />
                      <span className="max-w-full px-1 truncate">{asset.name}</span>
                      <span className="max-w-full px-1 truncate text-zinc-400">{asset.sceneName}</span>
                      <span className="text-[9px] text-rose-300">PREFAB</span>
                    </button>
                    {!state.isPlaying && <button title={'Delete prefab ' + asset.name}
                      className="absolute top-1 right-1 p-1 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-red-400"
                      onClick={() => { if (confirm('Delete prefab “' + asset.name + '”? Placed copies will stay in the scene.')) state.deletePrefab(asset.sceneId, asset.id); }}>
                      <Trash2 size={12} />
                    </button>}
                  </div>;
                }
                return <AssetCard key={asset.id} asset={asset} onDelete={deleteAsset}
                  onDoubleClick={a => a.type === 'script' ? openScript(a.id) : state.placeAsset(a)} />;
              });
            })()}
          </div>
        )}

        {activeTab === 'console' && (
          <OutputLogTab />
        )}

        {activeTab === 'ai-generator' && (
          <AiGeneratorTab />
        )}

      </div>
      <AssetPreviewPortal />
    </div>
  );
}

function AiGeneratorTab() {
  const { meshyApiKey, setMeshyApiKey, aiGenerationTasks, generateAiAsset } = useStore();
  const [prompt, setPrompt] = useState('');
  const [artStyle, setArtStyle] = useState<'realistic' | 'stylized'>('stylized');
  const [apiKeyInput, setApiKeyInput] = useState(meshyApiKey);
  const [showKeyConfig, setShowKeyConfig] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (needsKey || !prompt.trim()) return;
    await generateAiAsset(prompt.trim(), artStyle);
    setPrompt('');
  };

  const handleSaveKey = () => {
    setMeshyApiKey(apiKeyInput.trim());
    setShowKeyConfig(false);
  };

  const needsKey = !meshyApiKey;

  return (
    <div className="flex-1 flex gap-6 p-4 h-full min-h-0 text-zinc-100 overflow-hidden bg-[#0d0f12]">
      {/* Left: Input Form */}
      <div className="w-80 flex flex-col gap-4 bg-zinc-900/60 border border-zinc-800/80 p-4 rounded-xl shrink-0 shadow-sm backdrop-blur-sm">
        <div className="flex justify-between items-center border-b border-zinc-800/80 pb-2">
          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
            <Sparkles size={14} className="text-blue-400" />
            AI 3D Generator
          </h3>
          <button
            onClick={() => { setApiKeyInput(meshyApiKey); setShowKeyConfig(!showKeyConfig); }}
            className="text-[10px] font-mono text-blue-400 hover:text-blue-300 hover:underline cursor-pointer border-none bg-transparent"
          >
            {showKeyConfig ? 'Cancel' : 'API Config'}
          </button>
        </div>

        {showKeyConfig ? (
          <div className="flex flex-col gap-3 animate-in fade-in duration-200">
            <label className="text-[10px] font-mono font-bold text-zinc-400 uppercase">Meshy API Key</label>
            <input
              type="password"
              placeholder="Paste your msy_... key here"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40"
            />
            <p className="text-[9px] text-zinc-500 leading-normal">
              Generation uses Meshy credits. Clear the key to disable it.
            </p>
            <button
              onClick={handleSaveKey}
              className="bg-blue-600 hover:bg-blue-500 text-white font-semibold py-1.5 rounded-lg text-xs transition-colors cursor-pointer border-none shadow-xs"
            >
              Save API Key
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 flex-1 min-h-0">
            {/* Mode Banner */}
            <div className={`px-2.5 py-1.5 rounded-lg border text-[9px] font-mono flex items-center gap-2 ${
              needsKey
                ? 'bg-amber-500/10 border-amber-500/20 text-amber-300' 
                : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300'
            }`}>
              <div className={`w-1.5 h-1.5 rounded-full ${needsKey ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
              <span>{needsKey ? 'Meshy key required — open API Config' : 'Meshy key saved · unverified'}</span>
            </div>

            {/* Prompt input */}
            <div className="flex flex-col gap-1">
              <label className="text-[9px] font-mono font-bold text-zinc-400 uppercase">Generation Prompt</label>
              <textarea
                placeholder="e.g. grunge baseball bat with barbed wire, low poly..."
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={2}
                className="bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 resize-none focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40"
              />
            </div>

            {/* Art style selector */}
            <div className="flex flex-col gap-1">
              <label className="text-[9px] font-mono font-bold text-zinc-400 uppercase">Art Style</label>
              <select
                value={artStyle}
                onChange={(e) => setArtStyle(e.target.value as any)}
                className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40 cursor-pointer"
              >
                <option value="stylized">Stylized</option>
                <option value="realistic">Realistic</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={needsKey || !prompt.trim()}
              className="mt-auto bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 text-white font-semibold py-2 px-3 rounded-lg text-xs transition-all shadow-[0_0_12px_rgba(59,130,246,0.3)] active:scale-95 cursor-pointer flex items-center justify-center gap-2 border-none"
            >
              <Sparkles size={13} className="fill-current text-white" />
              <span>Generate 3D Asset (uses credits)</span>
            </button>
          </form>
        )}
      </div>

      {/* Right: Active Generation Tasks Queue */}
      <div className="flex-1 flex flex-col gap-3 min-w-0 bg-zinc-900/40 border border-zinc-800/80 p-4 rounded-xl h-full min-h-0 backdrop-blur-sm">
        <h4 className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-400">
          Active Tasks Queue ({aiGenerationTasks.length})
        </h4>

        {aiGenerationTasks.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 border border-dashed border-zinc-800 rounded-xl">
            <span className="text-2xl mb-2 opacity-40">🤖</span>
            <span className="text-zinc-200 text-xs font-semibold font-mono">Queue is Empty</span>
            <p className="text-[10px] text-zinc-500 max-w-[220px] mt-1">
              Enter a prompt on the left to start generating custom textured models in real-time.
            </p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-0">
            {aiGenerationTasks.map((task) => {
              const isPending = task.status === 'PENDING';
              const isProcessing = task.status === 'IN_PROGRESS';
              const isSucceeded = task.status === 'SUCCEEDED';
              const isFailed = task.status === 'FAILED';

              return (
                <div 
                  key={task.id} 
                  className={`border p-3.5 rounded-xl flex flex-col gap-2.5 transition-all ${
                    isSucceeded 
                      ? 'bg-blue-950/20 border-blue-500/30' 
                      : isFailed 
                      ? 'bg-red-950/20 border-red-500/30' 
                      : 'bg-zinc-950/70 border-zinc-800'
                  }`}
                >
                  <div className="flex justify-between items-start gap-3">
                    <div className="flex flex-col min-w-0">
                      <span className="text-zinc-100 text-xs font-semibold truncate max-w-lg" title={task.prompt}>
                        {task.prompt}
                      </span>
                      <span className="text-[9px] text-zinc-500 font-mono mt-0.5">
                        ID: {task.id}
                      </span>
                    </div>

                    {/* Status Badge */}
                    <span className={`px-2 py-0.5 rounded-md text-[8px] font-mono font-bold tracking-wide uppercase ${
                      isSucceeded 
                        ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40 shadow-[0_0_8px_rgba(59,130,246,0.2)]' 
                        : isFailed 
                        ? 'bg-red-500/20 text-red-400 border border-red-500/30' 
                        : isPending 
                        ? 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                        : 'bg-amber-500/20 text-amber-400 border border-amber-500/30 animate-pulse'
                    }`}>
                      {task.status}
                    </span>
                  </div>

                  {/* Progress Section */}
                  {(isPending || isProcessing) && (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex justify-between text-[9px] font-mono text-zinc-400">
                        <span>{isPending ? 'Queued...' : task.stage === 'rigging' ? 'Auto-Rigging Model via Meshy...' : 'Generating Mesh & Textures...'}</span>
                        <span className="font-bold text-white">{task.progress}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-zinc-950 rounded-full overflow-hidden border border-zinc-800">
                        <div 
                          className="h-full bg-gradient-to-r from-blue-600 to-indigo-500 transition-all duration-300"
                          style={{ width: `${task.progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Success State */}
                  {isSucceeded && (
                    <div className="flex items-center justify-between gap-4 bg-blue-950/30 border border-blue-500/20 px-3 py-2 rounded-lg text-[10px] text-blue-200">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs">✨</span>
                        <span className="truncate text-[10px] font-mono">{task.stage === 'rigging' ? 'Rigged model linked to target' : 'Model URL added to assets and scene'}</span>
                      </div>
                      <button
                        onClick={() => {
                          const objId = task.stage === 'rigging' ? (task as any).targetObjectId : `obj_ai_${task.id}`;
                          if (objId) {
                            useStore.getState().selectObject(objId);
                          }
                        }}
                        className="bg-blue-600 hover:bg-blue-500 text-white px-2.5 py-1 rounded-md text-[9px] font-mono font-bold cursor-pointer transition-colors shrink-0 border-none shadow-xs"
                      >
                        Select Object
                      </button>
                    </div>
                  )}

                  {/* Fail State */}
                  {isFailed && (
                    <div className="text-[10px] text-red-400 bg-red-950/20 border border-red-500/10 px-3 py-2 rounded-lg font-mono">
                      ⚠️ <b>{task.stage === 'rigging' ? 'Rigging' : 'Generation'} Failed:</b> {task.errorMsg || 'Unknown error'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function OutputLogTab() {
  const { logs, clearLogs } = useLogStore();
  const [filterType, setFilterType] = useState<'all' | 'log' | 'warn' | 'error'>('all');
  const [searchFilter, setSearchFilter] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const logContainerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    initConsoleInterceptor();
  }, []);

  React.useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (filterType !== 'all' && log.type !== filterType) return false;
      if (searchFilter.trim() && !log.message.toLowerCase().includes(searchFilter.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [logs, filterType, searchFilter]);

  const counts = useMemo(() => {
    let logCount = 0;
    let warnCount = 0;
    let errorCount = 0;
    for (const l of logs) {
      if (l.type === 'log') logCount++;
      else if (l.type === 'warn') warnCount++;
      else if (l.type === 'error') errorCount++;
    }
    return { all: logs.length, log: logCount, warn: warnCount, error: errorCount };
  }, [logs]);

  const handleCopyLogs = () => {
    const text = filteredLogs.map((l) => `[${l.timestamp}] [${l.type.toUpperCase()}] ${l.message}`).join('\n');
    navigator.clipboard.writeText(text);
    toast.success('Logs Copied', 'Console logs copied to clipboard.');
  };

  const visibleLogs = useMemo(() => {
    return filteredLogs.length > 100 ? filteredLogs.slice(-100) : filteredLogs;
  }, [filteredLogs]);

  return (
    <div className="flex-1 flex flex-col h-full min-h-0 bg-[#0d0f12] text-zinc-200 overflow-hidden border border-zinc-800/80 rounded-xl m-2.5 font-mono shadow-md">
      {/* Console Toolbar */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-zinc-950/90 border-b border-zinc-800/80 text-xs shrink-0 select-none backdrop-blur-md">
        <div className="flex items-center gap-1.5">
          {/* Filter Pills */}
          <button
            onClick={() => setFilterType('all')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border transition-colors cursor-pointer shadow-xs ${
              filterType === 'all'
                ? 'bg-blue-600 text-white border-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.3)]'
                : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-200'
            }`}
          >
            All ({counts.all})
          </button>
          <button
            onClick={() => setFilterType('log')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs ${
              filterType === 'log'
                ? 'bg-emerald-950/70 text-emerald-400 border-emerald-500/60 shadow-[0_0_8px_rgba(16,185,129,0.25)]'
                : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-200'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Info ({counts.log})
          </button>
          <button
            onClick={() => setFilterType('warn')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs ${
              filterType === 'warn'
                ? 'bg-amber-950/70 text-amber-400 border-amber-500/60 shadow-[0_0_8px_rgba(245,158,11,0.25)]'
                : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-200'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
            Warnings ({counts.warn})
          </button>
          <button
            onClick={() => setFilterType('error')}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold border transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs ${
              filterType === 'error'
                ? 'bg-red-950/70 text-red-400 border-red-500/60 shadow-[0_0_8px_rgba(239,68,68,0.25)]'
                : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-200'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
            Errors ({counts.error})
          </button>
        </div>

        {/* Right Tools */}
        <div className="flex items-center gap-2.5">
          {/* Search Input */}
          <div className="relative flex items-center">
            <Search className="absolute left-2.5 w-3 h-3 text-zinc-500 pointer-events-none" />
            <input
              type="text"
              placeholder="Filter output..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              className="bg-zinc-900 border border-zinc-800 rounded-lg pl-7 pr-2.5 py-1 text-[10px] font-mono text-zinc-200 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40 w-44 placeholder:text-zinc-500 shadow-inner transition-all"
            />
          </div>

          <button
            onClick={() => setAutoScroll(!autoScroll)}
            className={`text-[10px] font-mono font-semibold px-2.5 py-1 rounded-lg border transition-colors cursor-pointer shadow-xs ${
              autoScroll
                ? 'bg-blue-600/20 text-blue-400 border-blue-500/40 shadow-[0_0_8px_rgba(59,130,246,0.25)]'
                : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:bg-zinc-800 hover:text-zinc-200'
            }`}
            title="Auto-scroll to bottom on new logs"
          >
            Auto-Scroll
          </button>

          <button
            onClick={handleCopyLogs}
            className="p-1.5 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-lg transition-colors cursor-pointer border border-zinc-800 hover:border-zinc-700 bg-zinc-900 shadow-xs"
            title="Copy logs to clipboard"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={clearLogs}
            className="p-1.5 hover:bg-red-950/60 text-zinc-400 hover:text-red-400 rounded-lg transition-colors cursor-pointer border border-zinc-800 hover:border-red-900/50 bg-zinc-900 shadow-xs"
            title="Clear output log"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Log Entries Container */}
      <div ref={logContainerRef} className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-0 select-text bg-[#090a0d]">
        {visibleLogs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-zinc-500 text-xs py-8">
            <span className="font-mono">Terminal ready. No console output recorded.</span>
          </div>
        ) : (
          visibleLogs.map((log) => {
            const isError = log.type === 'error';
            const isWarn = log.type === 'warn';

            return (
              <div
                key={log.id}
                className={`flex gap-2 text-[11px] leading-relaxed p-2 rounded-lg transition-colors font-mono whitespace-pre-wrap break-all ${
                  isError
                    ? 'bg-red-950/30 text-red-200 border-l-2 border-red-500 font-medium hover:bg-red-950/40'
                    : isWarn
                    ? 'bg-amber-950/20 text-amber-200 border-l-2 border-amber-500 hover:bg-amber-950/30'
                    : 'bg-zinc-950/40 hover:bg-zinc-900/60 text-zinc-200 border-l-2 border-emerald-500/60'
                }`}
              >
                <span className="text-zinc-500 shrink-0 text-[10px] select-none font-mono opacity-80">
                  [{log.timestamp}]
                </span>
                <span className={`shrink-0 font-bold text-[10px] uppercase select-none ${
                  isError ? 'text-red-400' : isWarn ? 'text-amber-400' : 'text-emerald-400'
                }`}>
                  [{log.type}]
                </span>
                <span className="flex-1 min-w-0">
                  {log.count && log.count > 1 && (
                    <span className="inline-flex items-center justify-center px-1.5 py-0.5 mr-1.5 text-[9px] font-bold text-white bg-zinc-700 rounded-full leading-none">
                      {log.count}
                    </span>
                  )}
                  {log.message}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default React.memo(BottomPanel);
