import { useStore } from '../../store/useStore';
import { Eye } from 'lucide-react';

import { Section } from './Section';

export function DebugProperties() {
  const showPhysicsDebug = useStore(s => s.showPhysicsDebug);
  const togglePhysicsDebug = useStore(s => s.togglePhysicsDebug);
  const showEmitters = useStore(s => s.showEmitters);
  const toggleEmitters = useStore(s => s.toggleEmitters);
  const wireframeMode = useStore(s => s.wireframeMode);
  const toggleWireframeMode = useStore(s => s.toggleWireframeMode);
  return (
    <Section defaultExpanded={false} title="Visibility & Debug" icon={Eye} colorClass="text-blue-500">
      <div className="space-y-2">
        <div className="grid grid-cols-[120px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary">Physics Debugger</span>
          <button
            onClick={() => togglePhysicsDebug()}
            className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors w-16 text-center ${showPhysicsDebug ? 'bg-blue-500/20 text-blue-500 border border-blue-500/50' : 'bg-bg-deep text-text-secondary border border-border'}`}
          >
            {showPhysicsDebug ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="grid grid-cols-[120px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary">Emitters & Lights</span>
          <button
            onClick={() => toggleEmitters()}
            className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors w-16 text-center ${showEmitters ? 'bg-blue-500/20 text-blue-500 border border-blue-500/50' : 'bg-bg-deep text-text-secondary border border-border'}`}
          >
            {showEmitters ? 'ON' : 'OFF'}
          </button>
        </div>

        <div className="grid grid-cols-[120px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary">Wireframe Mode</span>
          <button
            onClick={() => toggleWireframeMode()}
            className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors w-16 text-center ${wireframeMode ? 'bg-blue-500/20 text-blue-500 border border-blue-500/50' : 'bg-bg-deep text-text-secondary border border-border'}`}
          >
            {wireframeMode ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    </Section>
  );
}
