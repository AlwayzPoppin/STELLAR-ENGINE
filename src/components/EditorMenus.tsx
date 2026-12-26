import { registerShortcutContext } from '../hooks/useEditorKeyboard';
import React from 'react';
import { Activity, Boxes, Brush, Check, ChevronDown, Combine, Copy, Crop, Eye, EyeOff,
  FolderMinus, FolderPlus, Grid, Layers, Lock, Mountain, Network, Scissors, Settings,
  Target, Trash2, Unlock, ArrowDownToLine, type LucideIcon } from 'lucide-react';
import { useStore } from '../store/useStore';

export default function EditorMenus() {
  const [open, setOpen] = React.useState<'Tools' | 'View' | null>(null);
  const root = React.useRef<HTMLDivElement>(null);
  const s = useStore();
  const selected = s.objects.find(o => o.id === s.selectedIds[0]);
  const editable = !s.isPlaying && s.workspaceMode === 'level';
  const valid = editable && selected && !s.selectedIds.includes('world_settings');
  const multiple = valid && s.selectedIds.length > 1;
  const painting = s.activeTool === 'foliage' || s.activeTool === 'TerrainBrush';
  const monitor = s.enginePreferences.showFpsCounter;

  React.useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      root.current?.querySelector<HTMLButtonElement>('[aria-expanded="true"]')?.focus();
      setOpen(null);
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    const off = registerShortcutContext('menu', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      off();
    };
  }, [open]);

  function action(Icon: LucideIcon, label: string, run: () => void, checked?: boolean,
    hint?: string, disabled = false, title?: string) {
    return (
      <button type="button" title={title} disabled={disabled} aria-pressed={checked}
        onClick={() => { setOpen(null); run(); }}
        className="w-full flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-xs text-zinc-200 hover:bg-white/10 focus-visible:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
        <Icon size={14} className={checked ? 'text-teal-300' : 'text-zinc-400'} />
        <span className="flex-1">{label}</span>
        {hint && <span className="text-[10px] text-zinc-400 font-mono">{hint}</span>}
        {checked && <Check size={14} className="text-teal-300" />}
      </button>
    );
  }

  const divider = <div className="border-t border-white/10 my-1" />;
  return <div ref={root} className="relative flex items-center">
    {(['Tools', 'View'] as const).map(name =>
      <button type="button" key={name} aria-expanded={open === name}
        onClick={() => setOpen(open === name ? null : name)}
        className={`flex gap-1 items-center rounded-md px-2 py-1.5 font-medium cursor-pointer hover:bg-white/10 ${open === name || (name === 'Tools' && painting) ? 'text-teal-300 bg-teal-400/10' : 'text-zinc-200'}`}>
        {name}<ChevronDown size={11} />
      </button>)}
    {open && <div role="group" aria-label={open + ' commands'}
      className="absolute top-full left-0 mt-2 w-60 p-1.5 rounded-xl border border-zinc-700/80 bg-[#15171c] shadow-2xl z-50 max-h-[calc(100dvh-7rem)] overflow-y-auto">
      {open === 'Tools' ? <>
        {action(Brush, 'Foliage Painter', () => s.setActiveTool(s.activeTool === 'foliage' ? 'select' : 'foliage'), s.activeTool === 'foliage', 'P', !editable)}
        {action(Mountain, 'Terrain Sculpt', () => s.setActiveTool('select'), s.activeTool === 'TerrainBrush',
          s.activeTool === 'TerrainBrush' ? 'Exit' : 'Unavailable', s.activeTool !== 'TerrainBrush')}
        {divider}
        {valid ? <>
          {action(ArrowDownToLine, 'Snap to Ground', s.snapSelectedToGround)}
          {action(selected.visible === false ? Eye : EyeOff, selected.visible === false ? 'Show Object' : 'Hide Object',
            () => s.updateObject(selected.id, { visible: selected.visible === false }))}
          {action(selected.locked ? Unlock : Lock, selected.locked ? 'Unlock Transformation' : 'Lock Transformation',
            () => s.updateObject(selected.id, { locked: !selected.locked }))}
          {action(Copy, 'Duplicate Selected', () => s.selectedIds.forEach(id => s.duplicateObject(id)))}
          {action(Trash2, 'Delete Selected', () => s.selectedIds.forEach(id => s.deleteObject(id)))}
          {s.objects.some(o => s.selectedIds.includes(o.id) && (o.type === 'group' || o.type === 'csg')) && action(FolderMinus, 'Ungroup Selected', s.ungroupSelected)}
          {multiple && <>
            {divider}
            {action(FolderPlus, 'Group Selected', s.groupSelected)}
            {action(Combine, 'Union', () => s.csgOperation('addition'))}
            {action(Scissors, 'Subtract', () => s.csgOperation('subtraction'))}
            {action(Crop, 'Intersect', () => s.csgOperation('intersection'))}
          </>}
        </> : <p className="px-2.5 py-2 text-zinc-400 text-xs">{editable ? 'Select objects for editing tools.' : 'Editing tools are available in Level Design.'}</p>}
      </> : <>
        <div className="flex gap-1 p-1">
          {['Top','Front','Side'].map(view =>
            <button type="button" key={view} disabled={s.isPlaying}
              className="flex-1 bg-white/5 hover:bg-white/10 rounded-md py-1.5 text-zinc-200 disabled:opacity-40 cursor-pointer"
              onClick={() => {
                setOpen(null);
                window.dispatchEvent(new CustomEvent('snap_camera', { detail: { view: view.toLowerCase() } }));
              }}>{view}</button>)}
        </div>
        {action(Target, 'Focus Selection', () => window.dispatchEvent(new Event('focus_camera')), undefined, 'F', s.isPlaying || !selected)}
        {divider}
        {action(Grid, 'Scene Grid', s.toggleGrid, s.showGrid)}
        {action(Layers, 'Wireframe', s.toggleWireframeMode, s.wireframeMode)}
        {action(Eye, 'Selection Overlays', s.toggleOverlays, s.showOverlays, 'Shift+H')}
        {action(Boxes, 'Physics Colliders', s.togglePhysicsDebug, s.showPhysicsDebug)}
        {action(Network, 'Spatial Partitioning', s.toggleSpatialDebug, s.showSpatialDebug)}
        {divider}
        {action(Activity, 'Performance Monitor', () => s.updateEnginePreferences({ showFpsCounter: !monitor }), monitor)}
        {action(Settings, 'Engine Preferences', () => s.setPreferencesModalOpen(true), undefined, undefined, false, 'Engine Preferences & Rendering Quality')}
      </>}
    </div>}
  </div>;
}
