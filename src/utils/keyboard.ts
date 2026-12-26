export const CAMERA_KEYS = new Set(['w', 'a', 's', 'd', 'q', 'e']);

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || Boolean(target.closest(
    'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], .monaco-editor',
  ));
}

export function isTyping(event?: KeyboardEvent): boolean {
  return isEditableTarget(document.activeElement) || Boolean(event && (
    isEditableTarget(event.target) || event.composedPath().some(isEditableTarget)
  ));
}

export function editorCameraActive(state: {
  isPlaying: boolean; activeScriptId: string | null; workspaceMode: string;
  showRecoveryModal: boolean; isPreferencesModalOpen?: boolean; contextMenu?: unknown;
}): boolean {
  return !state.isPlaying && state.activeScriptId === null && state.workspaceMode !== 'logic'
    && !state.showRecoveryModal && !state.isPreferencesModalOpen && !state.contextMenu;
}
