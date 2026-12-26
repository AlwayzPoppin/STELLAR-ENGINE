import React, { useState } from 'react';
import { Box, ChevronRight } from 'lucide-react';

type SectionProps = {
  title: string;
  icon: typeof Box;
  colorClass?: string;
  defaultExpanded?: boolean;
  children: React.ReactNode;
};

export const Section = ({ title, icon: Icon, colorClass = 'text-zinc-400', defaultExpanded = true, children }: SectionProps) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  React.useEffect(() => {
    const handleGlobalToggle = (e: Event) => {
      const customEvent = e as CustomEvent<boolean>;
      setExpanded(customEvent.detail);
    };
    window.addEventListener('stellar-inspector-expand-all', handleGlobalToggle);
    return () => {
      window.removeEventListener('stellar-inspector-expand-all', handleGlobalToggle);
    };
  }, []);

  return (
    <div className="bg-zinc-900/40 border border-zinc-800/80 hover:border-zinc-700/80 rounded-xl overflow-hidden shrink-0 backdrop-blur-sm transition-all shadow-xs">
      <button type="button" aria-expanded={expanded}
        className="flex w-full items-center justify-between px-3 py-2 text-left bg-zinc-900/60 hover:bg-zinc-800/60 focus-visible:ring-inset focus-visible:ring-2 focus-visible:ring-teal-400 cursor-pointer group"
        onClick={() => setExpanded(!expanded)}>
        <span className="flex items-center gap-2 text-zinc-200 group-hover:text-white text-xs font-semibold">
          <Icon size={14} className={colorClass} />{title}
        </span>
        <ChevronRight size={14} className={expanded ? 'rotate-90 text-teal-400' : 'text-zinc-500'} />
      </button>
      {expanded && <div className="p-3 space-y-3 border-t border-zinc-800 bg-zinc-950/20">{children}</div>}
    </div>
  );
};

export function CollapsedSection(props: React.ComponentProps<typeof Section>) {
  return <Section {...props} defaultExpanded={false} />;
}

export function SectionActions() {
  return <div className="flex justify-end gap-3 text-[11px] text-zinc-400">
    {[true, false].map(expand => <button key={String(expand)} type="button"
      className="cursor-pointer hover:text-teal-300"
      onClick={() => window.dispatchEvent(new CustomEvent('stellar-inspector-expand-all', { detail: expand }))}>
      {expand ? 'Expand All' : 'Collapse All'}
    </button>)}
  </div>;
}
