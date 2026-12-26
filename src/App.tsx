import React, { Suspense } from 'react';
import { useStore } from './store/useStore';
import { useAssetStore } from './store/useAssetStore';
import HierarchyPanel from './components/HierarchyPanel';
import InspectorPanel from './components/InspectorPanel';
import Viewport from './components/Viewport';
import TopBar from './components/TopBar';
import BottomPanel from './components/BottomPanel';
import ContextMenu from './components/ContextMenu';
import ViewportTabBar from './components/ViewportTabBar';
import { ErrorBoundary } from './components/ErrorBoundary';
const GameplayLogicEditor = React.lazy(() => import('./components/GameplayLogicEditor'));
const BoneHierarchy = React.lazy(() => import('./components/BoneHierarchy'));
const TimelinePanel = React.lazy(() => import('./components/TimelinePanel'));
const AnimationSidebar = React.lazy(() => import('./components/AnimationSidebar'));
import AutosaveRecoveryModal from './components/AutosaveRecoveryModal';
import StatusBar from './components/StatusBar';
import { useEditorKeyboard } from './hooks/useEditorKeyboard';

const animationLoading = <span role="status" className="p-3 text-xs text-zinc-400">Loading animation tools…</span>;

export default function App() {
  const isPlaying = useStore(s => s.isPlaying);
  const sidebarVisible = useStore((s) => s.sidebarVisible);
  const bottomPanelVisible = useStore((s) => s.bottomPanelVisible);
  const inspectorVisible = useStore((s) => s.inspectorVisible);
  const hasHydrated = useStore((s) => s.hasHydrated);
  const assetsHydrated = useAssetStore((s) => s.hasHydrated);
  const sceneId = useStore((s) => s.sceneId);
  const workspaceMode = useStore((s) => s.workspaceMode);
  const animationTargetId = useStore(s => s.animationTargetId);
  const isAnimationMode = workspaceMode === 'animation';
  const isLogicMode = workspaceMode === 'logic' && !isPlaying;
  const timelineHeight = useStore((s) => s.timelineHeight);

  const [sidebarWidth, setSidebarWidth] = React.useState(250);
  const [isDragging, setIsDragging] = React.useState(false);

  const handleMouseDown = React.useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const newWidth = moveEvent.clientX;
      const clampedWidth = Math.max(180, Math.min(450, newWidth));
      setSidebarWidth(clampedWidth);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  }, []);

  useEditorKeyboard();

  if (!hasHydrated || !assetsHydrated) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#0d0d11] relative select-none">
        {/* Glowing backdrop spheres */}
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-accent/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-violet-500/5 rounded-full blur-3xl pointer-events-none" />
        
        {/* Glass panel card */}
        <div className="bg-bg-panel/40 backdrop-blur-md border border-border/80 p-8 rounded-2xl flex flex-col items-center gap-4 shadow-2xl relative z-10 animate-pulse">
          <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
          <h2 className="text-white text-xs font-semibold tracking-widest uppercase mt-2">Hydrating Workspace</h2>
          <p className="text-text-secondary text-[10px] font-mono opacity-80">Loading previous session...</p>
        </div>
      </div>
    );
  }

  const bottomSpanClass = sidebarVisible && inspectorVisible
    ? 'lg:col-span-3'
    : sidebarVisible || inspectorVisible ? 'lg:col-span-2' : 'lg:col-span-1';


  const isBottomVisible = bottomPanelVisible || isAnimationMode;
  const rowsStyle = isBottomVisible
    ? `1fr ${timelineHeight}px`
    : '1fr 0px';

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-bg-deep text-text-primary font-sans">
      <TopBar />

      <main
        id="app-main-grid"
        className="flex-1 grid grid-cols-1 gap-px bg-border overflow-hidden lg:grid-cols-[auto_1fr_auto]"
        style={{
          gridTemplateColumns: sidebarVisible
            ? inspectorVisible
              ? `${sidebarWidth}px 1fr 300px`
              : `${sidebarWidth}px 1fr`
            : inspectorVisible
              ? '1fr 300px'
              : '1fr',
          gridTemplateRows: rowsStyle,
          transition: isDragging ? 'none' : 'grid-template-columns 300ms ease'
        }}
      >
        {/* Left Panel - Outliner / Bone Hierarchy */}
        {sidebarVisible && (
          <section
            className="relative bg-[#0d0f12] flex flex-col overflow-hidden hidden lg:flex border-r border-zinc-800/80"
            style={{ width: `${sidebarWidth}px` }}
          >
            {isAnimationMode ? <Suspense fallback={animationLoading}><BoneHierarchy /></Suspense> : <HierarchyPanel />}
            
            {/* Resizer Handle */}
            <div
              className={`absolute top-0 right-0 w-[6px] h-full cursor-col-resize z-50 transition-colors duration-200 ${
                isDragging ? 'bg-blue-500' : 'bg-transparent hover:bg-blue-500/50'
              }`}
              onMouseDown={handleMouseDown}
            />
          </section>
        )}

        {/* Center - Document Host (Viewport + Script Editor) */}
        <section className="flex flex-col overflow-hidden bg-[#111116]">
          {/* Scene and script documents */}
          <ViewportTabBar />

          {/* Document area — WebGL stays mounted via CSS hidden to preserve context */}
          <div className="flex-1 relative overflow-hidden">
            <div className={!isLogicMode ? 'block h-full relative' : 'hidden'}>
              <ErrorBoundary key={sceneId}>
                <Viewport />
              </ErrorBoundary>
            </div>
            <Suspense fallback={<div className="flex-1 flex items-center justify-center text-muted-foreground bg-[#1e1e1e]">Loading Editor...</div>}>
              {isLogicMode && (
                <GameplayLogicEditor />
              )}
            </Suspense>
          </div>
        </section>

        {/* Right Panel - Inspector / Animation Sidebar */}
        {inspectorVisible && (
          <section className="bg-[#0d0f12] flex flex-col overflow-hidden hidden lg:flex border-l border-zinc-800/80">
            {isAnimationMode ? <Suspense fallback={animationLoading}><AnimationSidebar key={animationTargetId} /></Suspense> : <InspectorPanel />}
          </section>
        )}

        {/* Bottom Panel - Content/Console or Timeline */}
        {isAnimationMode ? (
          <section className={`bg-[#0d0f12] flex flex-col overflow-hidden ${bottomSpanClass} border-t border-zinc-800/80`}>
            <Suspense fallback={animationLoading}><TimelinePanel key={animationTargetId} /></Suspense>
          </section>
        ) : bottomPanelVisible ? (
          <section className={`bg-[#0d0f12] col-span-1 flex flex-col overflow-hidden ${bottomSpanClass} border-t border-zinc-800/80`}>
            <BottomPanel />
          </section>
        ) : null}
      </main>

      <StatusBar />
      <ContextMenu />
      <AutosaveRecoveryModal />
    </div>
  );
}
