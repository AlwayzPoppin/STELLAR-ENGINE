const modes: Record<string, string> = {
  lua: 'lua', js: 'javascript', ts: 'typescript', py: 'python', json: 'json', txt: 'plaintext'
};
export function scriptMode(script: { name: string; scriptLanguage?: string }) {
  return script.scriptLanguage || modes[script.name.split('.').pop()?.toLowerCase() || ''];
}

export function usesLuaRunner(script: { name: string; scriptLanguage?: string }) {
  // Older scene scripts can have .js names despite containing Lua.
  if (script.scriptLanguage) return script.scriptLanguage === 'lua';
  return !['typescript', 'python', 'json', 'plaintext'].includes(scriptMode(script));
}
