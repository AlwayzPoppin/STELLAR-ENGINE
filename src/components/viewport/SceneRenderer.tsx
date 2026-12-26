import { lazy, Suspense } from 'react';
import { useStore } from '../../store/useStore';
import { SceneNode } from './SceneObject';
import type { SimulationBodies } from './Simulation';

const Simulation = lazy(() => import('./Simulation'));

export function SceneRenderer({ setOrbitEnabled }: { setOrbitEnabled: (enabled: boolean) => void }) {
  const objects = useStore(s => s.objects);
  const selectedIds = useStore(s => s.selectedIds);
  const isPlaying = useStore(s => s.isPlaying);
  const rootObjects = objects.filter(o => !o.parentId && o.id !== 'asset_vault');
  const renderScene = (bodies?: SimulationBodies) => (
    <group name="export_scene">
      {rootObjects.map((obj) => (
        <SceneNode
          key={obj.id}
          obj={obj}
          isSelected={selectedIds.includes(obj.id)}
          setOrbitEnabled={setOrbitEnabled}
          bodies={bodies}
        />
      ))}
    </group>
  );

  // Keep the editor scene visible while the first simulation loads and initializes Rapier.
  if (!isPlaying) return renderScene();
  return (
    <Suspense fallback={renderScene()}>
      <Simulation>{renderScene}</Simulation>
    </Suspense>
  );
}
