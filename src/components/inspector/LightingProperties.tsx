import { useStore } from '../../store/useStore';
import { Sun } from 'lucide-react';

import type { SceneObject } from '../../store/types';
import { Section } from './Section';

export function LightingProperties({ selectedObj }: { selectedObj: SceneObject }) {
  const updateObject = useStore(s => s.updateObject);
  return (
    <Section title={
      selectedObj.lightProps.lightType === 'spot' ? 'Spot Light' :
      selectedObj.lightProps.lightType === 'directional' ? 'Directional Light' :
      'Point Light'
    } icon={Sun} colorClass="text-yellow-500">
      <div className="grid grid-cols-[80px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Type</span>
        <select
          className="w-full bg-bg-deep border border-border text-text-primary px-2 py-1 rounded-[4px] text-[11px] focus:border-accent focus:outline-none transition-all"
          value={selectedObj.lightProps.lightType || 'point'}
          onChange={(e) =>
            updateObject(selectedObj.id, {
              lightProps: { ...selectedObj.lightProps!, lightType: e.target.value as any },
            })
          }
        >
          <option value="point">Point Light</option>
          <option value="spot">Spot Light</option>
          <option value="directional">Directional Light</option>
        </select>
      </div>

      <div className="grid grid-cols-[80px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Color</span>
        <div className="flex items-center gap-2">
          <div className="relative w-full h-7 rounded border border-border overflow-hidden">
            <input
              type="color"
              value={selectedObj.lightProps.color}
              onChange={(e) =>
                updateObject(selectedObj.id, {
                  lightProps: { ...selectedObj.lightProps!, color: e.target.value },
                })
              }
              className="absolute -inset-2 w-12 h-12 cursor-pointer appearance-none"
            />
          </div>
          <span className="font-mono text-[10px] text-text-primary bg-bg-deep px-1.5 py-1 rounded border border-border">
            {selectedObj.lightProps.color}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[80px_1fr] items-center gap-2">
        <span className="text-[11px] text-text-secondary">Intensity</span>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min="0"
            max="20"
            step="0.5"
            value={selectedObj.lightProps?.intensity ?? 1.0}
            onChange={(e) =>
              updateObject(selectedObj.id, {
                lightProps: { ...selectedObj.lightProps!, intensity: parseFloat(e.target.value) },
              })
            }
            className="w-full accent-yellow-500"
          />
          <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
            {(selectedObj.lightProps?.intensity ?? 1.0).toFixed(1)}
          </span>
        </div>
      </div>

      {/* Radius — only for Point & Spot (directional has infinite range) */}
      {(selectedObj.lightProps.lightType !== 'directional') && (
        <div className="grid grid-cols-[80px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary">Radius</span>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min="0"
              max="50"
              step="1"
              value={selectedObj.lightProps?.distance ?? 10}
              onChange={(e) =>
                updateObject(selectedObj.id, {
                  lightProps: { ...selectedObj.lightProps!, distance: parseFloat(e.target.value) },
                })
              }
              className="w-full accent-yellow-500"
            />
            <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
              {(selectedObj.lightProps?.distance ?? 10).toFixed(0)}
            </span>
          </div>
        </div>
      )}

      {/* Angle — Spot only */}
      {selectedObj.lightProps.lightType === 'spot' && (
        <div className="grid grid-cols-[80px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary">Angle</span>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min="0.05"
              max="1.57"
              step="0.01"
              value={selectedObj.lightProps.angle ?? 0.5}
              onChange={(e) =>
                updateObject(selectedObj.id, {
                  lightProps: { ...selectedObj.lightProps!, angle: parseFloat(e.target.value) },
                })
              }
              className="w-full accent-yellow-500"
            />
            <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
              {Math.round((selectedObj.lightProps.angle ?? 0.5) * (180 / Math.PI))}°
            </span>
          </div>
        </div>
      )}

      {/* Penumbra — Spot only */}
      {selectedObj.lightProps.lightType === 'spot' && (
        <div className="grid grid-cols-[80px_1fr] items-center gap-2">
          <span className="text-[11px] text-text-secondary">Penumbra</span>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={selectedObj.lightProps.penumbra ?? 0.5}
              onChange={(e) =>
                updateObject(selectedObj.id, {
                  lightProps: { ...selectedObj.lightProps!, penumbra: parseFloat(e.target.value) },
                })
              }
              className="w-full accent-yellow-500"
            />
            <span className="w-8 font-mono text-[10px] text-text-primary text-right bg-bg-deep px-1 py-0.5 rounded border border-border">
              {(selectedObj.lightProps.penumbra ?? 0.5).toFixed(2)}
            </span>
          </div>
        </div>
      )}
    </Section>
  );
}
