export const compiledScripts = new Map<string, Function>();
export const failedScripts = new Set<string>();

export function clearCompiledScripts(): void {
  compiledScripts.clear();
  failedScripts.clear();
}
