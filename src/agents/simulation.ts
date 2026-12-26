import { useStore } from '../store/useStore';
import { observeOutput } from '../store/useLogStore';
import { session as project } from '../store/project/storage';
import { resolveWorldGravity } from '../physics/worldGravity';
import { samplePhysics } from './physicsProbe';
import { simulationTools } from './protocol';

export type SimulationAccess = { control: boolean; diagnostics: boolean };
export type SimulationTool = keyof typeof simulationTools;

export function simulationSession(access: SimulationAccess) {
  let owned: string | undefined;
  let lastRun = useStore.getState().simulationRun?.id;
  const entries: { level: 'warn' | 'error'; message: string; timestamp: number }[] = [];
  const off = access.diagnostics
    ? observeOutput((level, message) => {
        const s = useStore.getState();
        if (level === 'log' || !s.isPlaying || !s.simulationRun) return;
        if (lastRun !== s.simulationRun.id) {
          lastRun = s.simulationRun.id;
          entries.length = 0;
        }
        entries.push({ level, message: message.slice(0, 800), timestamp: Date.now() });
        if (entries.length > 100) entries.shift();
      })
    : undefined;
  const watch = useStore.subscribe((s, old) => {
    if (s.simulationRun !== old.simulationRun && s.simulationRun) {
      lastRun = s.simulationRun.id;
      entries.length = 0;
    }
    if (!s.isPlaying) owned = undefined;
  });

  function status(objectId?: string, offset?: number) {
    const s = useStore.getState();
    const runId = s.isPlaying ? s.simulationRun?.id : undefined;
    const player = s.objects.find((o) => o.id === s.activePlayerId);
    const physics = runId ? samplePhysics(runId, objectId, offset) : null;
    return {
      state: !s.isPlaying ? 'stopped' : s.isPaused ? 'paused' : physics ? 'running' : 'starting',
      runId: runId ?? null,
      lastRunId: lastRun ?? null,
      owned: !!runId && owned === runId,
      player: player ? { id: player.id, health: player.health, animation: s.playerAnimationState } : null,
      gravity: resolveWorldGravity(s.environment.gravity),
      physics,
      diagnostics: access.diagnostics
        ? {
            errors: entries.filter((e) => e.level === 'error').length,
            warnings: entries.filter((e) => e.level === 'warn').length,
          }
        : undefined,
    };
  }

  function execute(tool: SimulationTool, input: unknown, checkEdit: (revision: number) => void) {
    const s = useStore.getState();
    if (tool === 'inspect_simulation') {
      const args = simulationTools.inspect_simulation.schema.parse(input);
      return status(args.objectId, args.offset);
    }
    if (tool === 'simulation_logs') {
      const args = simulationTools.simulation_logs.schema.parse(input);
      if (!access.diagnostics) throw Error('Pair with runtime diagnostics enabled.');
      if (args.runId !== lastRun) throw Error('Unknown or expired run.');
      return {
        runId: lastRun,
        entries: entries.filter((e) => !args.level || e.level === args.level).slice(-(args.limit ?? 30)),
      };
    }
    if (!access.control) throw Error('Pair with simulation control enabled.');
    if (tool === 'start_simulation') {
      if (s.isPlaying) throw Error('Simulation already active.');
      if (project.changingProject || !project.ready) throw Error('Wait for project loading to finish.');
      checkEdit(simulationTools.start_simulation.schema.parse(input).revision);
      s.startAgentSimulation();
      owned = useStore.getState().simulationRun?.id;
      return status();
    }
    const { runId } = simulationTools[tool].schema.parse(input);
    if (!s.isPlaying || owned !== runId || s.simulationRun?.id !== runId)
      throw Error('Stale or user-owned simulation.');
    if (tool === 'stop_simulation') s.stopPlay();
    else {
      const pause = tool === 'pause_simulation';
      if (s.isPaused === pause) throw Error(pause ? 'Already paused.' : 'Already running.');
      s.setPaused(pause);
    }
    return status();
  }
  return {
    execute,
    close() {
      off?.();
      watch();
      const s = useStore.getState();
      if (owned && s.simulationRun?.id === owned && s.simulationRun.preview) s.stopPlay();
      entries.length = 0;
    },
  };
}
