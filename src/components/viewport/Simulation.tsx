import { attachPhysics } from '../../agents/physicsProbe';
import { useLayoutEffect, useMemo, type ReactNode } from 'react';
import { PHYSICS_TIME_STEP, resolveWorldGravity } from '../../physics/worldGravity';
import { useRapier, useAfterPhysicsStep, Physics, RigidBody, CuboidCollider, BallCollider, CapsuleCollider } from '@react-three/rapier';
import { useStore } from '../../store/useStore';
import { PlayerController } from './PlayerController';

const bodies = { RigidBody, CuboidCollider, BallCollider, CapsuleCollider };
export type SimulationBodies = typeof bodies;

function RuntimeProbe() {
  const runId = useStore(s => s.simulationRun?.id);
  const { rigidBodyStates } = useRapier();
  const probe = useMemo(() => ({ runId: runId ?? '', bodies: rigidBodyStates, steps: 0 }), [runId, rigidBodyStates]);
  useLayoutEffect(() => attachPhysics(probe), [probe]);
  useAfterPhysicsStep(() => { probe.steps++; });
  return null;
}

export default function Simulation({ children }: { children: (components: SimulationBodies) => ReactNode }) {
  const isPaused = useStore(s => s.isPaused);
  const gravity = useStore(s => s.environment.gravity);
  const showPhysicsDebug = useStore((state) => state.showPhysicsDebug);
  return (
    <Physics paused={isPaused} debug={showPhysicsDebug} gravity={[0, resolveWorldGravity(gravity), 0]} timeStep={PHYSICS_TIME_STEP} lengthUnit={1}>
      {import.meta.env.DEV && <RuntimeProbe />}
      {children(bodies)}
      <PlayerController />
    </Physics>
  );
}
