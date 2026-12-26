import { useEffect } from 'react';
import { useStore, type EngineState } from '../store/useStore';
import { CAMERA_KEYS, editorCameraActive, isTyping } from '../utils/keyboard';

// Continuous input is read directly by the frame loop, never persisted in the project.
export const editorKeys = { w:false, a:false, s:false, d:false, q:false, e:false, shift:false };
export const playerKeys = { w:false, a:false, s:false, d:false, q:false, c:false, space:false, shift:false };
const aliases: Record<string,string> = { arrowup:'w', arrowdown:'s', arrowleft:'a', arrowright:'d', ' ':'space' };
type LocalContext = 'menu' | 'timeline' | 'modal';
const handlers = new Map<LocalContext, Set<(event: KeyboardEvent) => void>>();

export function registerShortcutContext(context: LocalContext, handler: (event: KeyboardEvent) => void) {
  const set = handlers.get(context) ?? new Set();
  handlers.set(context, set);
  set.add(handler);
  if (context !== 'timeline') clearInput();
  return () => { set.delete(handler); };
}

const held = new Map<string, string>();
function clearInput() {
  held.clear();
  for (const keys of [editorKeys, playerKeys]) {
    for (const key of Object.keys(keys)) keys[key as keyof typeof keys] = false;
  }
}

function changed(a: EngineState, b: EngineState) {
  return a.isPlaying !== b.isPlaying || a.isPaused !== b.isPaused || a.sceneId !== b.sceneId ||
    a.workspaceMode !== b.workspaceMode || a.activeScriptId !== b.activeScriptId ||
    a.showRecoveryModal !== b.showRecoveryModal || a.contextMenu !== b.contextMenu ||
    a.isPreferencesModalOpen !== b.isPreferencesModalOpen || a.isPickingAsset !== b.isPickingAsset;
}

function release(e: KeyboardEvent) {
  const code = e.code || e.key.toLowerCase();
  const action = held.get(code);
  held.delete(code);
  if (!action || [...held.values()].includes(action)) return;
  if (Object.hasOwn(editorKeys, action)) editorKeys[action as keyof typeof editorKeys] = false;
  if (Object.hasOwn(playerKeys, action)) playerKeys[action as keyof typeof playerKeys] = false;
}

function press(e: KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing || isTyping(e)) { clearInput(); return; }
  const s = useStore.getState();
  const key = e.key.toLowerCase();
  const ctrl = e.ctrlKey || e.metaKey;
  const modified = ctrl || e.altKey;
  const consume = () => { e.preventDefault(); e.stopImmediatePropagation(); };
  for (const context of ['modal','menu'] as const) {
    const handler = Array.from(handlers.get(context) ?? []).pop();
    if (handler) {
      if (!e.repeat || key.startsWith('arrow')) handler(e);
      return;
    }
  }
  if (!s.hasHydrated || s.showRecoveryModal || s.contextMenu || s.isPickingAsset) return;
  if (s.isPreferencesModalOpen) {
    if (key === 'escape') { consume(); s.setPreferencesModalOpen(false); }
    return;
  }
  if (s.isPlaying && !modified && (key === 'p' || key === 'escape')) {
    consume();
    if (!e.repeat) s.togglePause();
    return;
  }
  if (s.isPaused || (!s.isPlaying && !editorCameraActive(s))) return;
  const action = s.isPlaying ? aliases[key] ?? key : key;
  const keys = s.isPlaying ? playerKeys : editorKeys;
  if (Object.hasOwn(keys, action)) {
    if (!s.isPlaying && CAMERA_KEYS.has(key)) consume();
    if (modified) return;
    if (s.isPlaying && action !== 'shift') consume();
    if (e.repeat) return;
    held.set(e.code || key, action);
    keys[action as keyof typeof keys] = true;
    if (!s.isPlaying && CAMERA_KEYS.has(key)) window.dispatchEvent(new Event('editor_camera_move'));
    return;
  }
  if (s.isPlaying || e.altKey || e.repeat) return;
  if (ctrl && (key === 'z' || key === 'y')) {
    consume();
    if (key === 'y' || e.shiftKey) s.redo(); else s.undo();
    return;
  }
  if (!ctrl && key === 'f') { consume(); window.dispatchEvent(new Event('focus_camera')); return; }
  if (!ctrl && e.shiftKey && key === 'h') { consume(); s.toggleOverlays(); return; }
  if (!ctrl && ['1','2','3','4'].includes(key)) {
    consume();
    s.setTransformMode((['select','translate','rotate','scale'] as const)[Number(key)-1]);
    return;
  }
  if (s.workspaceMode === 'animation') {
    if (!ctrl && (key === 'i' || key === 'delete')) {
      const handler = Array.from(handlers.get('timeline') ?? []).pop();
      if (handler) { consume(); handler(e); }
    }
    return;
  }
  if (s.workspaceMode !== 'level') return;
  if (!ctrl && key === 'p') {
    consume(); s.setActiveTool(s.activeTool === 'foliage' ? 'select' : 'foliage'); return;
  }
  const ids = s.selectedIds;
  if (ids.some(id => ['lighting_settings','player_settings','world_settings','gameplay_settings'].includes(id))) return;
  const single = ids.length === 1 && s.objects.find(o => o.id === ids[0]);
  if (key === 'delete' && ids.length) { consume(); ids.forEach(id => s.deleteObject(id)); }
  else if (key === 'f2' && single) { consume(); s.setRenamingId(single.id); }
  else if (ctrl && e.shiftKey && key === 'j' && single) { consume(); s.duplicateObject(single.id); }
  else if (ctrl && key === 'g' && ids.length) { consume(); s.groupSelected(); }
  else if (ctrl && key === 'c' && single) { consume(); s.copyObject(single); }
  else if (ctrl && key === 'v') { consume(); s.pasteObject(ids[0] || 'workspace'); }
}

export function useEditorKeyboard() {
  useEffect(() => {
    const off = useStore.subscribe((next, prev) => { if (changed(next, prev)) clearInput(); });
    window.addEventListener('keydown', press, true);
    window.addEventListener('keyup', release, true);
    window.addEventListener('blur', clearInput);
    window.addEventListener('focusin', clearInput);
    document.addEventListener('visibilitychange', clearInput);
    return () => {
      off();
      clearInput();
      window.removeEventListener('keydown', press, true);
      window.removeEventListener('keyup', release, true);
      window.removeEventListener('blur', clearInput);
      window.removeEventListener('focusin', clearInput);
      document.removeEventListener('visibilitychange', clearInput);
    };
  }, []);
}
