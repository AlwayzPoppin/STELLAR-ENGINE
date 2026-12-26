import { registerShortcutContext } from '../hooks/useEditorKeyboard';
import React from 'react';
import EditorMenus from './EditorMenus';
import { createPortal } from 'react-dom';
import {
  Undo2,
  Redo2,
  Download,
  Box,
  Bone,
  Circle,
  FilePlus,
  FolderOpen,
  FolderPlus,
  Lightbulb,
  Magnet,
  Move,
  MousePointer,
  Play,
  Pause,
  RotateCcw,
  Save,
  SaveAll,
  Scaling,
  Square,
  Settings,
  Sliders,
  ChevronDown,
  Grid,
  Layers,
  Cylinder,
  Triangle,
  Star,
  Moon,
  Sparkles,
  Flame,
  Wind,
  Droplets,
  Zap,
  Code2,
  Film,
  DoorOpen,
  BoxSelect,
  LayoutTemplate,
  Plus,
  Target,
  Cpu,
} from 'lucide-react';
import { useStore as useZustandStore } from 'zustand';
import { listBackups, type Backup } from '../store/project/storage';
import { useStore, switchProject } from '../store/useStore';
import { toast } from '../store/useToastStore';
import { usePerformanceMetrics } from '../hooks/usePerformanceMetrics';
import { detectHardwareProfile, getEffectiveScaleFactor } from '../utils/hardwareTierDetector';

function TopBar() {
  const {
    transformMode,
    setTransformMode,
    addPrimitive,
    selectedIds,
    snapGrid,
    toggleSnapGrid,
    saveProject,
    saveProjectAs,
    isPlaying,
    togglePlay,
    stopPlay,
    isPaused,
    togglePause,
    snapValue,
    setSnapValue,
    rotationSnapAngle,
    setRotationSnapAngle,
    undo,
    redo,
    addScript,
    objects,
    workspaceMode,
    setWorkspaceMode,
  } = useStore();

  const { pastStates, futureStates } = useZustandStore(useStore.temporal);

  const [isProjectMenuOpen, setIsProjectMenuOpen] = React.useState(false);
  const [backups, setBackups] = React.useState<Backup[]>([]);
  React.useEffect(() => {
    if (!isProjectMenuOpen) return;
    let active = true;
    listBackups().then(entries => { if (active) setBackups(entries); })
      .catch(() => { if (active) toast.error('Could not read recovery history'); });
    return () => { active = false; setBackups([]); };
  }, [isProjectMenuOpen]);
  const [isInsertMenuOpen, setIsInsertMenuOpen] = React.useState(false);
  const [isEffectsMenuOpen, setIsEffectsMenuOpen] = React.useState(false);
  const [isSnapMenuOpen, setIsSnapMenuOpen] = React.useState(false);
  const [isRotSnapMenuOpen, setIsRotSnapMenuOpen] = React.useState(false);

  const menuOpen = isProjectMenuOpen || isInsertMenuOpen || isEffectsMenuOpen || isSnapMenuOpen || isRotSnapMenuOpen;
  React.useEffect(() => {
    if (!menuOpen) return;
    return registerShortcutContext('menu', event => {
      if (event.key !== 'Escape') return;
      setIsProjectMenuOpen(false);
      setIsInsertMenuOpen(false);
      setIsEffectsMenuOpen(false);
      setIsSnapMenuOpen(false);
      setIsRotSnapMenuOpen(false);
    });
  }, [menuOpen]);

  // Accordion toggle states for Insert menu
  const [isPrimitivesExpanded, setIsPrimitivesExpanded] = React.useState(true);
  const [isAdvancedExpanded, setIsAdvancedExpanded] = React.useState(false);
  const [isUtilitiesExpanded, setIsUtilitiesExpanded] = React.useState(false);

  const handleLoad = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fileName = file.name.replace(/\.(stellar|json)$/i, '');
    void file.text().then(content => switchProject(content, fileName))
      .catch(error => toast.error('Could not read project', String(error)));
    e.target.value = '';
  };

  const handleExport = () => {
    window.dispatchEvent(new CustomEvent('export_gltf'));
  };

  const selectedId = selectedIds[0] || null;
  const selectedObj = selectedId ? objects.find((o) => o.id === selectedId) : null;
  const isCharacterSelected = !!(selectedObj && (selectedObj.type === 'gltf' || (selectedObj.type as string) === 'fbx'));

  return (
    <header
      role="toolbar"
      aria-label="Top Toolbar"
      className="min-h-12 py-1.5 gap-1.5 flex-wrap shrink-0 bg-[#111318] border-b border-zinc-800/80 flex items-center px-2 justify-between z-[70] select-none backdrop-blur-md shadow-xs text-xs"
    >
      {/* LEFT SECTION: Brand, File Menu, History, and Workspace Modes */}
      <div className="flex items-center gap-1.5">
        {/* Brand / Version Badge */}
        <div className="hidden min-[1180px]:flex items-center gap-2 px-2 py-1">
          <div className="w-2 h-2 rounded-full bg-teal-400 shadow-[0_0_8px_#2dd4bf88]" />
          <span className="font-extrabold text-[11px] tracking-wider text-white font-mono uppercase">
            STELLAR <span className="text-teal-400">ENGINE</span>
          </span>
        </div>

        {/* File & History Pill Group */}
        <div className="flex items-center bg-zinc-900/80 p-0.5 border border-zinc-800/80 rounded-lg shadow-xs text-zinc-300">
          {/* File Project Menu Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsProjectMenuOpen(!isProjectMenuOpen)}
              className={`px-2.5 py-1 rounded-md transition-all flex items-center gap-1.5 text-xs font-semibold cursor-pointer ${
                isProjectMenuOpen
                  ? 'text-white bg-blue-600/20 border border-blue-500/30 shadow-[0_0_8px_rgba(59,130,246,0.2)]'
                  : 'text-zinc-200 hover:text-white hover:bg-zinc-800/70 border border-transparent'
              }`}
            >
              <FolderOpen size={13} className={isProjectMenuOpen ? 'text-blue-400' : 'text-zinc-400'} />
              <span>File</span>
              <ChevronDown
                size={11}
                className={`transition-transform duration-200 ${isProjectMenuOpen ? 'rotate-180 text-blue-400' : 'text-zinc-500'}`}
              />
            </button>

            {isProjectMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsProjectMenuOpen(false)} />
                <div className="absolute top-full left-0 mt-2 w-48 bg-zinc-950/95 backdrop-blur-xl border border-zinc-800 rounded-xl shadow-2xl py-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150">
                  <button
                    onClick={() => {
                      void switchProject();
                      setIsProjectMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-zinc-900/90 flex items-center gap-2.5 transition-colors text-zinc-200 hover:text-white text-xs font-medium cursor-pointer"
                  >
                    <FilePlus size={14} className="text-zinc-400" /> New Project
                  </button>
                  <button
                    onClick={() => { void switchProject(undefined, undefined, true); setIsProjectMenuOpen(false); }}
                    className="w-full text-left px-3 py-1.5 hover:bg-zinc-900 flex items-center gap-2 text-zinc-200 text-xs"
                  >
                    <Undo2 size={14} /> Restore Previous Project
                  </button>
                  {backups.length > 1 && (
                    <details className="text-xs text-zinc-300">
                      <summary className="cursor-pointer px-3 py-1.5 hover:bg-zinc-900">Recovery history</summary>
                      {backups.map(entry => (
                        <button key={entry.id} className="block w-full px-4 py-1.5 text-left hover:bg-zinc-900"
                          onClick={() => { void switchProject(undefined, undefined, entry.id); setIsProjectMenuOpen(false); }}>
                          <span className="block truncate" title={entry.name}>{entry.name}</span>
                          <span className="text-[10px] text-zinc-400">{entry.writtenAt ? new Date(entry.writtenAt).toLocaleString() : 'Earlier backup'}</span>
                        </button>
                      ))}
                    </details>
                  )}
                  <button
                    onClick={() => {
                      saveProject();
                      setIsProjectMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-zinc-900/90 flex items-center gap-2.5 transition-colors text-zinc-200 hover:text-white text-xs font-medium cursor-pointer"
                  >
                    <Save size={14} className="text-zinc-400" /> Save Project
                  </button>
                  <button
                    onClick={() => {
                      saveProjectAs();
                      setIsProjectMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-zinc-900/90 flex items-center gap-2.5 transition-colors text-zinc-200 hover:text-white text-xs font-medium cursor-pointer"
                  >
                    <SaveAll size={14} className="text-zinc-400" /> Save Project As...
                  </button>
                  <label className="w-full text-left px-3 py-1.5 hover:bg-zinc-900/90 flex items-center gap-2.5 transition-colors text-zinc-200 hover:text-white text-xs font-medium cursor-pointer">
                    <FolderOpen size={14} className="text-zinc-400" /> Load Project
                    <input
                      type="file"
                      accept=".stellar,.json"
                      className="hidden"
                      onChange={(e) => {
                        handleLoad(e);
                        setIsProjectMenuOpen(false);
                      }}
                    />
                  </label>
                  <div className="border-t border-zinc-800/80 my-1" />
                  <button
                    onClick={() => {
                      handleExport();
                      setIsProjectMenuOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-zinc-900/90 flex items-center gap-2.5 transition-colors text-zinc-200 hover:text-white text-xs font-medium cursor-pointer"
                  >
                    <Download size={14} className="text-blue-400" /> Export GLTF
                  </button>
                </div>
              </>
            )}
          </div>

          <div className="h-4 w-px bg-zinc-800 mx-1" />

          {/* History Undo / Redo */}
          <button
            onClick={() => undo()}
            disabled={pastStates.length === 0}
            className={`p-1.5 rounded-md transition-colors ${
              pastStates.length === 0
                ? 'opacity-25 cursor-not-allowed text-zinc-500'
                : 'text-zinc-300 hover:text-white hover:bg-zinc-800/70 cursor-pointer active:scale-95'
            }`}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 size={13} />
          </button>
          <button
            onClick={() => redo()}
            disabled={futureStates.length === 0}
            className={`p-1.5 rounded-md transition-colors ${
              futureStates.length === 0
                ? 'opacity-25 cursor-not-allowed text-zinc-500'
                : 'text-zinc-300 hover:text-white hover:bg-zinc-800/70 cursor-pointer active:scale-95'
            }`}
            title="Redo (Ctrl+Y)"
          >
            <Redo2 size={13} />
          </button>
        </div>

        <EditorMenus />

        {/* Editor Modes Segmented Button Group */}
        <div className="flex items-center bg-zinc-900/80 p-0.5 border border-zinc-800/80 rounded-lg shadow-xs gap-0.5">
          {([
            { id: 'level', label: 'Build', icon: Grid },
            { id: 'animation', label: 'Animate', icon: Film },
            { id: 'logic', label: 'Gameplay', icon: Target },
          ] as const).map((mode) => {
            const isActive = workspaceMode === mode.id;
            const Icon = mode.icon;

            let isDisabled = isPlaying;
            let title = `Switch to ${mode.label} Workspace`;
            if (isPlaying) {
              title = 'Cannot switch workspace while simulating physics';
            } else if (mode.id === 'animation' && !isCharacterSelected && workspaceMode !== 'animation') {
              title = 'Open Animation Suite (Select a character to load bone tree)';
            }

            return (
              <button
                key={mode.id}
                aria-label={mode.label}
                aria-pressed={isActive}
                onClick={() => setWorkspaceMode(mode.id)}
                disabled={isDisabled}
                className={`flex items-center gap-1.5 px-2 py-1 text-[10px] font-bold tracking-wider rounded-md transition-all duration-150 cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-[0_0_12px_rgba(59,130,246,0.35)] border border-blue-400/40'
                    : 'text-zinc-300 hover:text-white hover:bg-zinc-800/60 border border-transparent disabled:opacity-25 disabled:cursor-not-allowed disabled:hover:bg-transparent disabled:hover:text-zinc-500'
                }`}
                title={title}
              >
                <Icon size={12} className={isActive ? 'text-white' : 'text-zinc-400'} />
                <span className="hidden min-[1280px]:inline">{mode.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MIDDLE SECTION: Tool Dropdowns [Insert] & [Effects] */}
      <div className="flex items-center gap-2">
        <div className="flex items-center bg-zinc-900/80 p-0.5 border border-zinc-800/80 rounded-lg shadow-xs gap-1">
          {/* Insert Dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setIsInsertMenuOpen(!isInsertMenuOpen);
                setIsEffectsMenuOpen(false);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                isInsertMenuOpen
                  ? 'bg-blue-600/20 text-white border border-blue-500/30 shadow-[0_0_8px_rgba(59,130,246,0.2)]'
                  : 'text-zinc-200 hover:text-white hover:bg-zinc-800/70 border border-transparent'
              }`}
            >
              <Plus size={13} className="text-blue-400" />
              <span>Insert</span>
              <ChevronDown
                size={11}
                className={`text-zinc-400 transition-transform duration-200 ${isInsertMenuOpen ? 'rotate-180 text-blue-400' : ''}`}
              />
            </button>

            {isInsertMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsInsertMenuOpen(false)} />
                <div className="absolute top-full left-1/2 -translate-x-1/2 mt-2 w-60 rounded-xl bg-zinc-950/95 backdrop-blur-xl border border-zinc-800 shadow-2xl p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-100 max-h-[85vh] overflow-y-auto flex flex-col gap-1">
                  {/* Category 1: 3D Primitives */}
                  <div>
                    <button
                      onClick={() => setIsPrimitivesExpanded(!isPrimitivesExpanded)}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-zinc-900/70 transition-colors text-left group cursor-pointer"
                    >
                      <span className="text-[9px] font-bold tracking-wider text-zinc-400 uppercase group-hover:text-zinc-200">
                        3D Primitives
                      </span>
                      <ChevronDown
                        size={12}
                        className={`text-zinc-500 transition-transform duration-200 ${isPrimitivesExpanded ? '' : '-rotate-90'}`}
                      />
                    </button>

                    <div
                      className={`space-y-0.5 mt-0.5 transition-all duration-200 pr-1 ${
                        isPrimitivesExpanded ? 'max-h-64 opacity-100 overflow-y-auto' : 'max-h-0 opacity-0 overflow-hidden pointer-events-none'
                      }`}
                    >
                      <button
                        onClick={() => {
                          addPrimitive('box');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Box size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Cube</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('sphere');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Circle size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Sphere</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('cylinder');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Cylinder size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Cylinder</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('plane');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Square size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Plane</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('groundPlane');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <LayoutTemplate size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Ground Plane</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('wall');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Grid size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Wall</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('floor');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Layers size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Floor</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('ceiling');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Layers
                          size={14}
                          className="text-zinc-400 group-hover:text-blue-400 transition-colors"
                          style={{ transform: 'rotate(180deg)' }}
                        />
                        <span>Ceiling</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('pyramid');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Triangle size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Pyramid</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('cone');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Triangle size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors rotate-180" />
                        <span>Cone</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('roundedCube');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Box size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Rounded Block</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('torus');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <div className="w-3.5 h-3.5 border-2 border-zinc-400 rounded-full group-hover:border-blue-400 transition-colors flex items-center justify-center">
                          <div className="w-1 h-1 border border-zinc-400 group-hover:border-blue-400 rounded-full" />
                        </div>
                        <span>Torus</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('frame');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5 text-zinc-400 group-hover:text-blue-400 transition-colors">
                          <rect x="3" y="3" width="18" height="18" rx="2" />
                          <rect x="8" y="8" width="8" height="8" rx="1" />
                        </svg>
                        <span>Frame (Vertical)</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('horizontalFrame');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5 text-zinc-400 group-hover:text-blue-400 transition-colors rotate-90">
                          <rect x="3" y="3" width="18" height="18" rx="2" />
                          <rect x="8" y="8" width="8" height="8" rx="1" />
                        </svg>
                        <span>Frame (Horizontal)</span>
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-zinc-800/80 my-0.5" />

                  {/* Category 2: Advanced Generator Shapes */}
                  <div>
                    <button
                      onClick={() => setIsAdvancedExpanded(!isAdvancedExpanded)}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-zinc-900/70 transition-colors text-left group cursor-pointer"
                    >
                      <span className="text-[9px] font-bold tracking-wider text-zinc-400 uppercase group-hover:text-zinc-200">
                        Procedural Shapes
                      </span>
                      <ChevronDown
                        size={12}
                        className={`text-zinc-500 transition-transform duration-200 ${isAdvancedExpanded ? '' : '-rotate-90'}`}
                      />
                    </button>

                    <div
                      className={`space-y-0.5 mt-0.5 transition-all duration-200 pr-1 ${
                        isAdvancedExpanded ? 'max-h-80 opacity-100 overflow-y-auto' : 'max-h-0 opacity-0 overflow-hidden pointer-events-none'
                      }`}
                    >
                      <button
                        onClick={() => {
                          addPrimitive('teardrop');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Droplets size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Teardrop / Egg</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('wingBlade');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Wind size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Wing Blade / Fin</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('curvedHorn');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Flame size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Curved Horn / Claw</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('taperedTorso');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Bone size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Tapered Torso</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('forearm');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Bone size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors rotate-90" />
                        <span>Forearm / Limb</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('halfSphere');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5 text-zinc-400 group-hover:text-blue-400 transition-colors">
                          <path d="M2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12H2Z" />
                          <ellipse cx="12" cy="12" rx="10" ry="3" />
                        </svg>
                        <span>Half Sphere</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('star');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Star size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Star</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('crescentMoon');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Moon size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Crescent Moon</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('wedge');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Triangle size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors rotate-90" />
                        <span>Wedge</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('doorway');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <DoorOpen size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                        <span>Doorway Cutout</span>
                      </button>
                    </div>
                  </div>

                  <div className="border-t border-zinc-800/80 my-0.5" />

                  {/* Category 3: Utilities & Logic */}
                  <div>
                    <button
                      onClick={() => setIsUtilitiesExpanded(!isUtilitiesExpanded)}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-zinc-900/70 transition-colors text-left group cursor-pointer"
                    >
                      <span className="text-[9px] font-bold tracking-wider text-zinc-400 uppercase group-hover:text-zinc-200">
                        Utilities & Lights
                      </span>
                      <ChevronDown
                        size={12}
                        className={`text-zinc-500 transition-transform duration-200 ${isUtilitiesExpanded ? '' : '-rotate-90'}`}
                      />
                    </button>

                    <div
                      className={`space-y-0.5 mt-0.5 transition-all duration-200 pr-1 ${
                        isUtilitiesExpanded ? 'max-h-36 opacity-100 overflow-y-auto' : 'max-h-0 opacity-0 overflow-hidden pointer-events-none'
                      }`}
                    >
                      <button
                        onClick={() => {
                          addPrimitive('light');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Lightbulb size={14} className="text-zinc-400 group-hover:text-yellow-400 transition-colors" />
                        <span>Light Source</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('group');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <FolderPlus size={14} className="text-zinc-400 group-hover:text-amber-400 transition-colors" />
                        <span>Empty Group</span>
                      </button>
                      <button
                        onClick={() => {
                          addPrimitive('motor6d');
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Bone size={14} className="text-zinc-400 group-hover:text-cyan-400 transition-colors" />
                        <span>Motor6D Rig Joint</span>
                      </button>
                      <button
                        onClick={() => {
                          addScript();
                          setIsInsertMenuOpen(false);
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                      >
                        <Code2 size={14} className="text-zinc-400 group-hover:text-yellow-400 transition-colors" />
                        <span>Script</span>
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Effects Dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setIsEffectsMenuOpen(!isEffectsMenuOpen);
                setIsInsertMenuOpen(false);
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                isEffectsMenuOpen
                  ? 'bg-blue-600/20 text-white border border-blue-500/30 shadow-[0_0_8px_rgba(59,130,246,0.2)]'
                  : 'text-zinc-200 hover:text-white hover:bg-zinc-800/70 border border-transparent'
              }`}
            >
              <Sparkles size={13} className="text-indigo-400" />
              <span>Effects</span>
              <ChevronDown
                size={11}
                className={`text-zinc-400 transition-transform duration-200 ${isEffectsMenuOpen ? 'rotate-180 text-indigo-400' : ''}`}
              />
            </button>

            {isEffectsMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsEffectsMenuOpen(false)} />
                <div className="absolute top-full right-0 min-[1024px]:right-auto min-[1024px]:left-1/2 min-[1024px]:-translate-x-1/2 mt-2 w-54 max-h-[85vh] overflow-y-auto rounded-xl bg-zinc-950/95 backdrop-blur-xl border border-zinc-800 shadow-2xl p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-100 flex flex-col gap-1">
                  <div className="px-2.5 py-1 text-[9px] font-bold tracking-wider text-zinc-400 uppercase">
                    Particle Emitters
                  </div>

                  <div className="space-y-0.5">
                    <button
                      onClick={() => {
                        addPrimitive('fire');
                        setIsEffectsMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                    >
                      <Flame size={14} className="text-zinc-400 group-hover:text-orange-400 transition-colors" />
                      <span>Fire Effect</span>
                    </button>

                    <button
                      onClick={() => {
                        addPrimitive('tornado');
                        setIsEffectsMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                    >
                      <Wind size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                      <span>Tornado Effect</span>
                    </button>

                    <button
                      onClick={() => {
                        addPrimitive('smoke');
                        setIsEffectsMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                    >
                      <Wind size={14} className="text-zinc-400 group-hover:text-zinc-200 transition-colors" />
                      <span>Smoke / Steam</span>
                    </button>

                    <button
                      onClick={() => {
                        addPrimitive('water');
                        setIsEffectsMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                    >
                      <Droplets size={14} className="text-zinc-400 group-hover:text-blue-400 transition-colors" />
                      <span>Water / Liquid</span>
                    </button>

                    <button
                      onClick={() => {
                        addPrimitive('sparks');
                        setIsEffectsMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                    >
                      <Zap size={14} className="text-zinc-400 group-hover:text-yellow-400 transition-colors" />
                      <span>Electrical Sparks</span>
                    </button>

                    <button
                      onClick={() => {
                        const state = useStore.getState();
                        const existingDebris = state.objects.filter((o) => o.type === 'debris_emitter');
                        const newDebrisEmitter = {
                          id: `debris_${Date.now()}`,
                          name: `Debris Emitter ${existingDebris.length + 1}`,
                          type: 'debris_emitter' as const,
                          position: [0, 5, 0] as [number, number, number],
                          rotation: [0, 0, 0] as [number, number, number],
                          scale: [1, 1, 1] as [number, number, number],
                          debrisProps: {
                            bounds: [20, 10, 20] as [number, number, number],
                            assetId: null,
                            count: 120,
                            speed: 1.0,
                            spawnRate: 30,
                            velocity: [0, -0.5, 0] as [number, number, number],
                            particleShape: 'rocks',
                            color: '#808080',
                          },
                        };
                        state.addObject(newDebrisEmitter);
                        state.selectObject(newDebrisEmitter.id);
                        setIsEffectsMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-md text-xs text-zinc-300 hover:bg-zinc-900 hover:text-white transition-colors group text-left cursor-pointer"
                    >
                      <BoxSelect size={14} className="text-zinc-400 group-hover:text-amber-400 transition-colors" />
                      <span>Debris Volume</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT SECTION: Transforms, Viewport Toggles, Utilities & SIMULATE */}
      <div className="flex items-center gap-2.5">
        {/* Transform Mode Segmented Group */}
        <div className="flex items-center bg-zinc-900/80 border border-zinc-800/80 rounded-lg p-0.5 shadow-xs">
          <button
            onClick={() => setTransformMode('select')}
            className={`p-1.5 transition-all duration-150 cursor-pointer rounded-md ${
              transformMode === 'select'
                ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-[0_0_8px_rgba(59,130,246,0.2)]'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60 border border-transparent'
            }`}
            title="Select (1)"
          >
            <MousePointer size={13} />
          </button>
          <button
            onClick={() => setTransformMode('translate')}
            className={`p-1.5 transition-all duration-150 cursor-pointer rounded-md ${
              transformMode === 'translate'
                ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-[0_0_8px_rgba(59,130,246,0.2)]'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60 border border-transparent'
            }`}
            title="Translate (2)"
          >
            <Move size={13} />
          </button>
          <button
            onClick={() => setTransformMode('rotate')}
            className={`p-1.5 transition-all duration-150 cursor-pointer rounded-md ${
              transformMode === 'rotate'
                ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-[0_0_8px_rgba(59,130,246,0.2)]'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60 border border-transparent'
            }`}
            title="Rotate (3)"
          >
            <RotateCcw size={13} />
          </button>
          <button
            onClick={() => setTransformMode('scale')}
            className={`p-1.5 transition-all duration-150 cursor-pointer rounded-md ${
              transformMode === 'scale'
                ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30 shadow-[0_0_8px_rgba(59,130,246,0.2)]'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60 border border-transparent'
            }`}
            title="Scale (4)"
          >
            <Scaling size={13} />
          </button>
        </div>

        {/* Snapping */}
        <div className="flex items-center bg-zinc-900/80 border border-zinc-800/80 rounded-lg p-0.5 shadow-xs">
          <button
            onClick={toggleSnapGrid}
            className={`p-1.5 transition-colors cursor-pointer rounded-md ${
              snapGrid ? 'text-blue-400 bg-blue-500/10' : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
            }`}
            title="Toggle Snap Increment" aria-pressed={snapGrid}
          >
            <Magnet size={13} />
          </button>

          {/* Snap Value Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsSnapMenuOpen(!isSnapMenuOpen)}
              className="flex items-center gap-0.5 px-1.5 py-1 text-[10px] font-mono font-bold text-zinc-200 hover:text-white hover:bg-zinc-800/70 rounded-md transition-colors cursor-pointer"
              title="Position Snap Grid"
            >
              <span>{snapGrid ? snapValue.toFixed(1) + 'u' : 'Off'}</span>
              <ChevronDown size={10} className="text-zinc-500" />
            </button>

            {isSnapMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsSnapMenuOpen(false)} />
                <div className="absolute top-full right-0 mt-2 w-28 bg-zinc-950/95 backdrop-blur-xl border border-zinc-800 rounded-xl shadow-2xl p-1 z-50">
                  {[0.1, 0.5, 1.0, 5.0].map((val) => (
                    <button
                      key={val}
                      onClick={() => {
                        setSnapValue(val);
                        if (!snapGrid) toggleSnapGrid();
                        setIsSnapMenuOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 hover:bg-zinc-900 flex items-center justify-between transition-colors rounded-lg text-xs font-mono text-zinc-300 hover:text-white cursor-pointer ${
                        snapValue === val && snapGrid ? 'text-blue-400 bg-blue-500/10 font-bold' : ''
                      }`}
                    >
                      <span>{val.toFixed(1)}u</span>
                      {snapValue === val && snapGrid && <span className="w-1.5 h-1.5 bg-blue-400 rounded-full" />}
                    </button>
                  ))}
                  <div className="border-t border-zinc-800 my-1" />
                  <button
                    onClick={() => {
                      toggleSnapGrid();
                      setIsSnapMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-zinc-900 flex items-center transition-colors rounded-lg text-zinc-400 hover:text-white text-xs cursor-pointer"
                  >
                    {snapGrid ? 'Turn Off' : 'Turn On'}
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Rotation Snap Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsRotSnapMenuOpen(!isRotSnapMenuOpen)}
              className="flex items-center gap-0.5 px-1.5 py-1 text-[10px] font-mono font-bold text-zinc-200 hover:text-white hover:bg-zinc-800/70 rounded-md transition-colors cursor-pointer"
              title="Rotation Snap Angle"
            >
              <span className={snapGrid ? '' : 'text-zinc-500'}>{rotationSnapAngle}°</span>
              <ChevronDown size={10} className="text-zinc-500" />
            </button>

            {isRotSnapMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsRotSnapMenuOpen(false)} />
                <div className="absolute top-full right-0 mt-2 w-28 bg-zinc-950/95 backdrop-blur-xl border border-zinc-800 rounded-xl shadow-2xl p-1 z-50">
                  {[15, 30, 45, 90].map((val) => (
                    <button
                      key={val}
                      onClick={() => {
                        setRotationSnapAngle(val);
                        if (!snapGrid) toggleSnapGrid();
                        setIsRotSnapMenuOpen(false);
                      }}
                      className={`w-full text-left px-2.5 py-1.5 hover:bg-zinc-900 flex items-center justify-between transition-colors rounded-lg text-xs font-mono text-zinc-300 hover:text-white cursor-pointer ${
                        rotationSnapAngle === val && snapGrid ? 'text-blue-400 bg-blue-500/10 font-bold' : ''
                      }`}
                    >
                      <span>{val}°</span>
                      {rotationSnapAngle === val && snapGrid && <span className="w-1.5 h-1.5 bg-blue-400 rounded-full" />}
                    </button>
                  ))}
                  <div className="border-t border-zinc-800 my-1" />
                  <button
                    onClick={() => {
                      toggleSnapGrid();
                      setIsRotSnapMenuOpen(false);
                    }}
                    className="w-full text-left px-2.5 py-1.5 hover:bg-zinc-900 flex items-center transition-colors rounded-lg text-zinc-400 hover:text-white text-xs cursor-pointer"
                  >
                    {snapGrid ? 'Turn Off' : 'Turn On'}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Physics Simulator Playback Controls with Vibrant Accent Highlight */}
        <div className="flex items-center">
          {!isPlaying ? (
            <button
              onClick={togglePlay}
              className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all duration-200 cursor-pointer bg-teal-400 hover:bg-teal-300 text-zinc-950 border border-teal-300/50 active:scale-95"
              aria-label="Simulate"
              title="Start Physics & Logic Simulation"
            >
              <Play size={13} className="fill-current" />
              <span className="tracking-wider max-[1099px]:hidden">SIMULATE</span>
            </button>
          ) : (
            <div className="flex items-center bg-zinc-900/90 border border-emerald-500/40 rounded-lg p-0.5 shadow-[0_0_15px_rgba(16,185,129,0.2)]">
              <button
                onClick={togglePlay}
                className="flex items-center gap-1.5 px-3 py-1 text-xs font-bold rounded-md bg-emerald-500/20 text-emerald-300 cursor-pointer hover:bg-emerald-500/30 transition-colors"
                title="Simulation Active (Click to restart)"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="tracking-wider font-mono">LIVE</span>
              </button>
              <button
                onClick={togglePause}
                className={`p-1.5 transition-all cursor-pointer rounded-md ml-0.5 ${
                  isPaused
                    ? 'text-amber-300 bg-amber-500/20 border border-amber-500/30'
                    : 'text-zinc-300 hover:bg-zinc-800 hover:text-white'
                }`}
                title={isPaused ? 'Resume Simulation (P)' : 'Pause Simulation (P)'}
              >
                {isPaused ? <Play size={12} className="fill-current" /> : <Pause size={12} />}
              </button>
              <button
                onClick={stopPlay}
                className="p-1.5 transition-all cursor-pointer rounded-md ml-0.5 text-zinc-400 hover:bg-zinc-800 hover:text-red-400"
                title="Stop Simulation"
              >
                <Square size={12} className="fill-current" />
              </button>
            </div>
          )}
        </div>
      </div>

      <EnginePreferencesModal />
    </header>
  );
}

function EnginePreferencesModal() {
  const isPreferencesModalOpen = useStore((s) => s.isPreferencesModalOpen);
  const setPreferencesModalOpen = useStore((s) => s.setPreferencesModalOpen);
  const prefs = useStore((s) => s.enginePreferences);
  const updatePrefs = useStore((s) => s.updateEnginePreferences);
  const spatialPartitioningEnabled = useStore((s) => s.spatialPartitioningEnabled);
  const spatialStructureType = useStore((s) => s.spatialStructureType);
  const setSpatialStructureType = useStore((s) => s.setSpatialStructureType);
  const frustumCullingEnabled = useStore((s) => s.frustumCullingEnabled);
  const toggleFrustumCulling = useStore((s) => s.toggleFrustumCulling);

  const [isFineTuneOpen, setIsFineTuneOpen] = React.useState(prefs.graphicsQuality === 'custom');
  const metrics = usePerformanceMetrics(isPreferencesModalOpen);
  const hardwareProfile = React.useMemo(() => detectHardwareProfile(), []);

  if (!isPreferencesModalOpen) return null;

  const currentQuality = prefs.graphicsQuality ?? 'balanced';

  const selectPreset = (preset: 'performance' | 'balanced' | 'cinematic' | 'custom') => {
    if (preset === 'performance') {
      updatePrefs({
        graphicsQuality: 'performance',
        renderScale: 0.75,
        shadowQuality: 'low',
        godRaysEnabled: false,
      });
    } else if (preset === 'balanced') {
      updatePrefs({
        graphicsQuality: 'balanced',
        renderScale: 1.0,
        shadowQuality: 'medium',
        godRaysEnabled: true,
      });
    } else if (preset === 'cinematic') {
      updatePrefs({
        graphicsQuality: 'cinematic',
        renderScale: 1.25,
        shadowQuality: 'high',
        godRaysEnabled: true,
      });
    } else if (preset === 'custom') {
      updatePrefs({ graphicsQuality: 'custom' });
      setIsFineTuneOpen(true);
    }
  };

  const presetDescriptions: Record<string, string> = {
    performance: '⚡ Max framerate: 0.75x render scale, fast 1K shadows, sun shafts off.',
    balanced: '🌤️ Optimal balance: 1.0x native viewport, 2K shadows, ambient god rays.',
    cinematic: '🎨 High fidelity: 1.25x crisp supersampling, 4K sharp shadows, volumetric rays.',
    custom: '⚙️ User-defined fine-tuning with custom resolution, shadow, and ray settings.',
  };

  const modalContent = (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-[99999] flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200 select-none">
      <div className="bg-zinc-950/95 backdrop-blur-xl border border-zinc-800 w-full max-w-md max-h-[88vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col min-h-0 my-auto transform scale-100 animate-in zoom-in-95 duration-200">
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between bg-zinc-900/50 shrink-0">
          <div className="flex items-center gap-2">
            <Settings size={16} className="text-blue-400" />
            <h2 className="text-white text-sm font-bold tracking-wide">Engine Preferences & Quality</h2>
          </div>
          <button
            onClick={() => setPreferencesModalOpen(false)}
            className="text-zinc-400 hover:text-white text-lg font-mono p-1 rounded-md transition-colors cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 flex flex-col gap-4 text-xs font-mono overflow-y-auto flex-1 min-h-0 text-zinc-300 custom-scrollbar-thin">
          {/* Hardware notice banner */}
          <div className="text-[11px] text-zinc-400 leading-relaxed bg-zinc-900/40 p-2.5 rounded-lg border border-zinc-800/80 flex items-center gap-2">
            <span className="text-sm shrink-0">⚙️</span>
            <span>Settings are saved locally to this device/GPU. World parameters remain in scene files.</span>
          </div>

          {/* Master Quality Tier Segmented Bar */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-zinc-200 font-semibold text-xs tracking-wider uppercase">Quality Preset</span>
              <span className="text-[11px] text-blue-400 font-bold uppercase tracking-wider">
                {currentQuality}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 p-1 bg-zinc-900/90 rounded-xl border border-zinc-800">
              <button
                type="button"
                onClick={() => selectPreset('performance')}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  currentQuality === 'performance'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 font-bold'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/70'
                }`}
              >
                <span className="text-xs mb-0.5">⚡</span>
                <span className="truncate">Speed</span>
              </button>

              <button
                type="button"
                onClick={() => selectPreset('balanced')}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  currentQuality === 'balanced'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 font-bold'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/70'
                }`}
              >
                <span className="text-xs mb-0.5">🌤️</span>
                <span className="truncate">Balanced</span>
              </button>

              <button
                type="button"
                onClick={() => selectPreset('cinematic')}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  currentQuality === 'cinematic' || currentQuality === 'ultra'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 font-bold'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/70'
                }`}
              >
                <span className="text-xs mb-0.5">🎨</span>
                <span className="truncate">Cinematic</span>
              </button>

              <button
                type="button"
                onClick={() => selectPreset('custom')}
                className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  currentQuality === 'custom'
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/25 font-bold'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/70'
                }`}
              >
                <span className="text-xs mb-0.5">⚙️</span>
                <span className="truncate">Custom</span>
              </button>
            </div>

            {/* Micro description of active preset */}
            <div className="text-[11px] text-zinc-400 bg-zinc-900/50 px-3 py-1.5 rounded-lg border border-zinc-800/60 leading-relaxed">
              {presetDescriptions[currentQuality] ?? presetDescriptions.balanced}
            </div>
          </div>

          {/* Collapsible Fine-Tune Graphics Drawer */}
          <div className="border border-zinc-800 rounded-xl overflow-hidden bg-zinc-900/30 flex flex-col shrink-0">
            <button
              type="button"
              onClick={() => setIsFineTuneOpen(!isFineTuneOpen)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-zinc-900/60 transition-colors cursor-pointer shrink-0"
            >
              <div className="flex items-center gap-2">
                <Sliders size={13} className="text-blue-400" />
                <span className="text-white font-semibold text-xs">Fine-Tune Graphics</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-zinc-400 bg-zinc-800/80 px-2 py-0.5 rounded font-mono">
                  {prefs.aiUpscalingEnabled ? 'Scaled' : `${prefs.renderScale ?? 1.0}x`} • {prefs.shadowQuality?.toUpperCase() || 'MED'}
                </span>
                <ChevronDown
                  size={14}
                  className={`text-zinc-400 transition-transform duration-200 ${
                    isFineTuneOpen ? 'rotate-180 text-white' : ''
                  }`}
                />
              </div>
            </button>

            {isFineTuneOpen && (
              <div className="p-3.5 border-t border-zinc-800/80 flex flex-col gap-3.5 bg-zinc-950/40 animate-in fade-in duration-150 max-h-[380px] sm:max-h-[440px] overflow-y-auto overscroll-contain custom-scrollbar-thin pr-2">
                {/* Render scaling and sharpening */}
                <div className="flex flex-col gap-2.5 bg-zinc-900/70 p-3 rounded-xl border border-zinc-800/80">
                  <div className="flex items-center justify-between">
                    <div className="flex flex-col pr-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-white font-semibold text-xs">Render Scaling & Sharpening</span>
                        <span className="text-[9px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 px-1.5 py-0.2 rounded font-mono font-bold tracking-wider">
                          Spatial
                        </span>
                      </div>
                      <span className="text-[10px] text-zinc-400 mt-0.5 leading-snug">
                        Render at lower resolution and sharpen edges. Fine detail may soften.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={Boolean(prefs.aiUpscalingEnabled)}
                      onChange={(e) =>
                        updatePrefs({
                          aiUpscalingEnabled: e.target.checked,
                          graphicsQuality: 'custom',
                        })
                      }
                      className="w-4 h-4 rounded border-zinc-800 bg-zinc-900 text-indigo-500 accent-indigo-500 cursor-pointer shrink-0"
                    />
                  </div>

                  {prefs.aiUpscalingEnabled && (
                    <div className="flex flex-col gap-2.5 pt-2.5 border-t border-zinc-800/60 animate-in fade-in duration-150">
                      {/* Detected Hardware Profile Badge */}
                      <div className="flex items-center justify-between bg-zinc-950/70 px-2.5 py-1.5 rounded-lg border border-zinc-800/70 text-[10.5px]">
                        <div className="flex items-center gap-1.5 text-zinc-300 truncate max-w-[210px]">
                          <Cpu size={12} className="text-indigo-400 shrink-0" />
                          <span className="truncate font-mono">{hardwareProfile.gpuName}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 font-mono text-[10px]">
                          <span className="text-zinc-500">Tier:</span>
                          <span
                            className={`font-bold ${
                              hardwareProfile.tier === 'high'
                                ? 'text-emerald-400'
                                : hardwareProfile.tier === 'medium'
                                ? 'text-amber-400'
                                : 'text-sky-400'
                            }`}
                          >
                            {hardwareProfile.tier.toUpperCase()}
                          </span>
                          <span className="text-emerald-400 font-semibold bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20">
                            {Math.round(getEffectiveScaleFactor(prefs.aiUpscalingMode || 'auto', hardwareProfile) * 100)}% scale
                          </span>
                        </div>
                      </div>

                      {/* Upscaling Mode Selector */}
                      <div className="flex flex-col gap-1.5">
                        <label className="text-zinc-300 font-medium text-[11px] flex items-center justify-between">
                          <span>Render Scale Mode</span>
                          <span className="text-[10px] text-indigo-400 font-mono font-bold uppercase">
                            {prefs.aiUpscalingMode || 'auto'}
                          </span>
                        </label>
                        <div className="grid grid-cols-4 gap-1">
                          {[
                            { id: 'auto', label: 'Auto', desc: 'Hardware Tuned' },
                            { id: 'quality', label: 'Quality', desc: '0.85x Buffer' },
                            { id: 'balanced', label: 'Balanced', desc: '0.75x Buffer' },
                            { id: 'performance', label: 'Speed', desc: '0.67x Buffer' },
                          ].map((mode) => {
                            const isSelected = (prefs.aiUpscalingMode || 'auto') === mode.id;
                            return (
                              <button
                                key={mode.id}
                                aria-pressed={isSelected}
                                type="button"
                                onClick={() =>
                                  updatePrefs({
                                    aiUpscalingMode: mode.id as any,
                                    graphicsQuality: 'custom',
                                  })
                                }
                                className={`px-2 py-1.5 rounded-lg border text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                                  isSelected
                                    ? 'bg-indigo-600/30 border-indigo-500/80 text-white shadow-sm'
                                    : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60'
                                }`}
                              >
                                <span className="text-[11px] font-bold leading-none">{mode.label}</span>
                                <span className="text-[9px] opacity-70 font-mono mt-0.5 leading-none">{mode.desc}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Contrast-Adaptive Sharpening Slider */}
                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-zinc-300 font-medium">Sharpness</span>
                          <span className="text-zinc-400 font-mono text-[10px]">
                            {Math.round((prefs.aiUpscalingSharpness ?? 0.65) * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="1"
                          step="0.05"
                          value={prefs.aiUpscalingSharpness ?? 0.65}
                          onChange={(e) =>
                            updatePrefs({
                              aiUpscalingSharpness: parseFloat(e.target.value),
                              graphicsQuality: 'custom',
                            })
                          }
                          className="w-full accent-indigo-500 cursor-pointer h-1.5 bg-zinc-800 rounded-lg appearance-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Viewport Render Scale / Resolution */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-zinc-200 font-semibold flex items-center justify-between text-xs">
                    <span>Viewport Render Scale</span>
                    <span className="text-[10px] text-blue-400 font-bold">{prefs.renderScale ?? 1.0}x</span>
                  </label>
                  <select
                    className="bg-zinc-900 border border-zinc-800 text-white px-2.5 py-1.5 rounded-lg font-mono text-xs focus:border-blue-500 outline-none cursor-pointer"
                    value={prefs.renderScale ?? 1.0}
                    onChange={(e) =>
                      updatePrefs({
                        renderScale: parseFloat(e.target.value) as any,
                        graphicsQuality: 'custom',
                      })
                    }
                  >
                    <option value="0.75">⚡ Low (0.75x Resolution) - Max Performance</option>
                    <option value="1">🌤️ Native (1.0x Resolution) - Standard Viewport</option>
                    <option value="1.25">🎨 High (1.25x Resolution) - Crisp Detail</option>
                    <option value="1.5">🎬 Ultra (1.5x Resolution) - Supersampling</option>
                  </select>
                </div>

                {/* Shadow Map Resolution */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-zinc-200 font-semibold text-xs flex items-center justify-between">
                    <span>Shadow Map Resolution</span>
                    <span className="text-[10px] text-blue-400 font-bold uppercase">{prefs.shadowQuality}</span>
                  </label>
                  <select
                    className="bg-zinc-900 border border-zinc-800 text-white px-2.5 py-1.5 rounded-lg font-mono text-xs focus:border-blue-500 outline-none cursor-pointer"
                    value={prefs.shadowQuality}
                    onChange={(e) =>
                      updatePrefs({
                        shadowQuality: e.target.value as any,
                        graphicsQuality: 'custom',
                      })
                    }
                  >
                    <option value="low">Low (1024x1024 Shadow Maps)</option>
                    <option value="medium">Medium (2048x2048 Shadow Maps)</option>
                    <option value="high">High (4096x4096 Shadow Maps)</option>
                    <option value="ultra">Ultra (8192x8192 Cascaded Shadows)</option>
                  </select>
                </div>

                {/* Sun Shafts Toggle */}
                <div className="flex items-center justify-between bg-zinc-900/60 p-2.5 rounded-lg border border-zinc-800/80">
                  <div className="flex flex-col">
                    <span className="text-white font-medium text-xs">Screen-Space Sun Shafts</span>
                    <span className="text-[10px] text-zinc-400">Atmospheric god rays through clouds</span>
                  </div>
                  <input
                    type="checkbox"
                    checked={prefs.godRaysEnabled}
                    onChange={(e) =>
                      updatePrefs({
                        godRaysEnabled: e.target.checked,
                        graphicsQuality: 'custom',
                      })
                    }
                    className="w-4 h-4 rounded border-zinc-800 bg-zinc-900 text-blue-500 accent-blue-500 cursor-pointer shrink-0 ml-2"
                  />
                </div>

                {/* Spatial Partitioning Algorithm Override (Power Users) */}
                <div className="flex items-center justify-between pt-2 border-t border-zinc-800/60">
                  <div className="flex flex-col">
                    <span className="text-white font-medium text-xs">Spatial Structure Override</span>
                    <span className="text-[10px] text-zinc-400">Underlying hierarchical partitioning tree</span>
                  </div>
                  <select
                    className="bg-zinc-900 border border-zinc-800 text-white px-2 py-1 rounded font-mono text-[11px] focus:border-blue-500 outline-none cursor-pointer"
                    value={spatialStructureType}
                    onChange={(e) => setSpatialStructureType(e.target.value as 'octree' | 'bvh')}
                  >
                    <option value="octree">🌳 Loose Octree (Dynamic)</option>
                    <option value="bvh">📦 Binary BVH (Centroid)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Smart Scene Culling & Spatial Acceleration (Automated) */}
          <div className="flex items-center justify-between bg-zinc-900/50 p-3 rounded-xl border border-zinc-800 hover:border-zinc-700/80 transition-colors">
            <div className="flex flex-col pr-3">
              <div className="flex items-center gap-2">
                <span className="text-white font-semibold text-xs">Smart Scene Culling</span>
                <span className="text-[9px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-1.5 py-0.2 rounded font-mono font-bold tracking-wide">
                  AUTO
                </span>
              </div>
              <span className="text-[11px] text-zinc-400 mt-0.5 leading-snug">
                Automatically culls off-screen meshes to maximize viewport framerate
              </span>
            </div>
            <input
              type="checkbox"
              checked={frustumCullingEnabled && spatialPartitioningEnabled}
              onChange={toggleFrustumCulling}
              className="w-4 h-4 rounded border-zinc-800 bg-zinc-900 text-blue-500 accent-blue-500 cursor-pointer shrink-0"
            />
          </div>

          {/* System & Workflow Section */}
          <div className="flex flex-col gap-2 pt-1 border-t border-zinc-800/80">
            <span className="text-[10px] font-bold text-zinc-400 tracking-wider uppercase">System & Diagnostics</span>

            {/* Top-Left Performance HUD Toggle */}
            <div className="flex items-center justify-between bg-zinc-900/50 p-2.5 rounded-xl border border-zinc-800 hover:border-zinc-700/80 transition-colors">
              <div className="flex flex-col pr-3">
                <span className="text-white font-medium text-xs">Performance Monitor HUD</span>
                <span className="text-[10px] text-zinc-400 mt-0.5">Real-time WebGL frame-delta & FPS overlay</span>
              </div>
              <input
                type="checkbox"
                checked={prefs.showFpsCounter}
                onChange={(e) => updatePrefs({ showFpsCounter: e.target.checked })}
                className="w-4 h-4 rounded border-zinc-800 bg-zinc-900 text-blue-500 accent-blue-500 cursor-pointer shrink-0"
              />
            </div>

            {/* Autosave Recovery Prompt on Startup */}
            <div className="flex items-center justify-between bg-zinc-900/50 p-2.5 rounded-xl border border-zinc-800 hover:border-zinc-700/80 transition-colors">
              <div className="flex flex-col pr-3">
                <span className="text-white font-medium text-xs">Session Recovery Prompt</span>
                <span className="text-[10px] text-zinc-400 mt-0.5">Prompt to restore autosaved scene on startup</span>
              </div>
              <input
                type="checkbox"
                checked={prefs.promptSessionRecovery ?? true}
                onChange={(e) => updatePrefs({ promptSessionRecovery: e.target.checked })}
                className="w-4 h-4 rounded border-zinc-800 bg-zinc-900 text-blue-500 accent-blue-500 cursor-pointer shrink-0"
              />
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 bg-zinc-900/70 border-t border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="text-[11px] text-zinc-400 font-mono">
              Active: <span className="text-blue-400 font-bold uppercase">{currentQuality}</span>
            </span>

            <div className="h-3 w-px bg-zinc-800" />

            {/* Contextual FPS Benchmark Pill */}
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[10.5px] font-mono transition-all select-none ${
                metrics.status === 'optimal'
                  ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30 shadow-[0_0_8px_rgba(16,185,129,0.12)]'
                  : metrics.status === 'moderate'
                  ? 'bg-amber-500/10 text-amber-300 border-amber-500/30 shadow-[0_0_8px_rgba(245,158,11,0.12)]'
                  : 'bg-rose-500/10 text-rose-300 border-rose-500/30 shadow-[0_0_8px_rgba(244,63,94,0.12)]'
              }`}
              title={`Real-time Viewport Benchmark: ${metrics.frameTime}ms frame time (${metrics.fps} FPS) • ~${metrics.gpuLoad}% frame budget`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  metrics.status === 'optimal'
                    ? 'bg-emerald-400 animate-pulse'
                    : metrics.status === 'moderate'
                    ? 'bg-amber-400'
                    : 'bg-rose-400 animate-ping'
                }`}
              />
              <span className="font-semibold">{metrics.frameTime}ms</span>
              <span className="opacity-40">•</span>
              <span className="font-bold">{metrics.fps} FPS</span>
              {metrics.memoryMB && (
                <>
                  <span className="opacity-30">|</span>
                  <span className="opacity-75 text-[9.5px]">{metrics.memoryMB}MB</span>
                </>
              )}
            </div>
          </div>

          <button
            onClick={() => setPreferencesModalOpen(false)}
            className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-5 py-1.5 rounded-lg text-xs transition-all shadow-md active:scale-95 cursor-pointer"
          >
            Apply & Close
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}

export default React.memo(TopBar);
