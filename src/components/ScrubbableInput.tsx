import React, { useRef, useState, useEffect } from 'react';
import { useStore } from '../store/useStore';

interface ScrubbableInputProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  precision?: number;
}

export function computeScrubValue(
  startValue: number,
  deltaX: number,
  step: number = 0.1,
  precision: number = 2
): number {
  const newValue = startValue + deltaX * step;
  const factor = Math.pow(10, precision);
  return Math.round(newValue * factor) / factor;
}

export const ScrubbableInput = ({ label, value, onChange, step = 0.1, precision = 2 }: ScrubbableInputProps) => {
  const [isDragging, setIsDragging] = useState(false);
  const startXRef = useRef(0);
  const startValueRef = useRef(0);
  const lastValueRef = useRef(value);
  const initialValueRef = useRef(value);
  // Snapshot of objects array before the scrub begins (for revert-and-commit)
  const initialObjectsRef = useRef<any>(null);

  const handlePointerDown = (e: React.PointerEvent) => {
    // Capture pointer so pointermove and pointerup are delivered even if dragged outside window/iframes
    try {
      (e.target as HTMLElement)?.setPointerCapture?.(e.pointerId);
    } catch {}

    // Save snapshot of tracked state BEFORE pausing
    const state = useStore.getState();
    initialObjectsRef.current = state.objects;

    useStore.temporal.getState().pause();
    setIsDragging(true);
    startXRef.current = e.clientX;
    startValueRef.current = value;
    lastValueRef.current = value;
    initialValueRef.current = value;
    document.body.style.cursor = 'ew-resize';
    e.preventDefault(); // Prevent text selection
  };

  useEffect(() => {
    if (!isDragging) return;

    const handlePointerMove = (e: PointerEvent | MouseEvent) => {
      const deltaX = e.clientX - startXRef.current;
      const roundedValue = computeScrubValue(startValueRef.current, deltaX, step, precision);
      lastValueRef.current = roundedValue;
      onChange(roundedValue);
    };

    const handlePointerUp = () => {
      setIsDragging(false);
      document.body.style.cursor = 'default';

      const finalValue = lastValueRef.current;
      const initialValue = initialValueRef.current;

      if (finalValue !== initialValue && initialObjectsRef.current) {
        // 1. Revert to initial value while still paused (not tracked)
        onChange(initialValue);

        // 2. Resume tracking
        useStore.temporal.getState().resume();

        // 3. Commit the final value (this creates exactly one undo entry: initial → final)
        onChange(finalValue);
      } else {
        // No change, just resume
        useStore.temporal.getState().resume();
      }

      initialObjectsRef.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('blur', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('blur', handlePointerUp);
      document.body.style.cursor = 'default';
    };
  }, [isDragging, onChange, step, precision]);

  const getLabelColor = () => {
    if (isDragging) return 'text-blue-400 drop-shadow-[0_0_6px_rgba(59,130,246,0.7)]';
    switch (label.toUpperCase()) {
      case 'X':
        return 'text-rose-400 group-hover:text-rose-300';
      case 'Y':
        return 'text-emerald-400 group-hover:text-emerald-300';
      case 'Z':
        return 'text-sky-400 group-hover:text-sky-300';
      case 'W':
        return 'text-amber-400 group-hover:text-amber-300';
      default:
        return 'text-zinc-400 group-hover:text-zinc-200';
    }
  };

  return (
    <div className="relative flex-1 group">
      <span
        className={`absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] font-bold font-mono select-none transition-all cursor-ew-resize px-0.5 py-0.5 rounded ${getLabelColor()}`}
        onPointerDown={handlePointerDown}
        onMouseDown={handlePointerDown as any}
        title={`Drag horizontally to adjust ${label}`}
      >
        {label}
      </span>
      <input
        type="number"
        className={`w-full bg-zinc-900/90 hover:bg-zinc-900 text-zinc-100 pl-5 pr-1.5 py-1 rounded-md text-right font-mono text-[11px] border transition-all duration-150 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/50 ${
          isDragging
            ? 'border-blue-500/80 bg-blue-950/20 text-blue-100 shadow-[0_0_8px_rgba(59,130,246,0.25)]'
            : 'border-zinc-800/90 hover:border-zinc-700'
        }`}
        value={value}
        step={step}
        onChange={(e) => {
          const val = parseFloat(e.target.value);
          if (!isNaN(val)) onChange(val);
        }}
      />
    </div>
  );
};
