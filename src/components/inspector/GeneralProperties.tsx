import { useStore } from '../../store/useStore';
import { isSunObject, isMoonObject } from '../../utils/celestialCycle';
import { Hash } from 'lucide-react';

import type { SceneObject } from '../../store/types';
import { Section } from './Section';

export function GeneralProperties({ selectedObj, isStarterPlayer }: { selectedObj: SceneObject; isStarterPlayer: boolean }) {
  const updateObject = useStore(s => s.updateObject);
  return (
    <Section title="General" defaultExpanded={!isStarterPlayer && !isSunObject(selectedObj) && !isMoonObject(selectedObj)} icon={Hash} colorClass="text-zinc-400">
      <div className="grid grid-cols-[60px_1fr] items-center gap-2">
        <span className="text-[11px] text-zinc-400 font-medium">Name</span>
        <input
          type="text" aria-label="Object name"
          className="w-full bg-zinc-900 hover:bg-zinc-900/90 border border-zinc-800 text-zinc-100 px-2.5 py-1.5 rounded-lg text-[11px] font-mono focus:border-blue-500 focus:ring-1 focus:ring-blue-500/40 focus:outline-none transition-all shadow-inner"
          value={selectedObj.name}
          onChange={(e) => updateObject(selectedObj.id, { name: e.target.value })}
        />
      </div>
      {!isSunObject(selectedObj) && !isMoonObject(selectedObj) && (
        <div className="grid grid-cols-2 gap-2 text-xs text-zinc-300">
          <label className="flex items-center gap-2"><input type="checkbox" checked={selectedObj.visible !== false}
            onChange={e => updateObject(selectedObj.id, {visible: e.target.checked})} />Visible</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!selectedObj.locked}
            onChange={e => updateObject(selectedObj.id, {locked: e.target.checked})} />Locked</label>
        </div>
      )}
      {selectedObj.csgMode && (
        <div className="grid grid-cols-[60px_1fr] items-center gap-2 mt-2">
          <span className="text-[11px] text-zinc-400 font-medium">CSG Mode</span>
          <select
            className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 px-2 py-1.5 rounded-lg text-[11px] focus:border-blue-500 focus:outline-none transition-all"
            value={selectedObj.csgMode}
            onChange={(e) => updateObject(selectedObj.id, { csgMode: e.target.value as any })}
          >
            <option value="base">Base</option>
            <option value="addition">Addition (+)</option>
            <option value="subtraction">Subtraction (-)</option>
            <option value="intersection">Intersection (∩)</option>
          </select>
        </div>
      )}
    </Section>
  );
}
