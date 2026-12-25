import React from 'react';
import { Users, Play, FolderOpen } from 'lucide-react';
import { useBandStore } from '../store/useBandStore';

interface EmptyDrillCardProps {
  /** Which view is showing this notice ('stage' | 'timeline' | 'pov') */
  context: 'stage' | 'timeline' | 'pov';
  /** 'floating' = crisp top-right mini card beside the field; 'sidebar' = docked beside the POV field */
  placement?: 'floating' | 'sidebar';
}

export const EmptyDrillCard: React.FC<EmptyDrillCardProps> = ({
  context,
  placement = 'floating',
}) => {
  const setActiveStep = useBandStore((s) => s.setActiveStep);
  const loadTenMinuteExampleShow = useBandStore((s) => s.loadTenMinuteExampleShow);

  const heading =
    context === 'pov'
      ? 'No Players in This Drill Yet'
      : context === 'timeline'
      ? 'Empty Timeline — No Drill Yet'
      : 'Empty Field — No Players Yet';

  const body =
    context === 'pov'
      ? 'Player POV needs at least one marcher on the field. Add your band in 01 Roster or load a 10-Min Demo Show to preview.'
      : context === 'timeline'
      ? 'There are no players or formations to play back yet. Build your band in 01 Roster or load a 10-Min Demo Show.'
      : 'This field is currently empty. Add instruments in 01 Roster or load a ready-made 10-Min Demo Show to start staging.';

  const cardInner = (
    <div
      className="w-72 rounded-xl border p-4 shadow-lg space-y-3 select-none"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text-primary)',
      }}
    >
      <div className="flex items-start gap-2.5">
        <div
          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-color)',
            color: 'var(--accent-color)',
          }}
        >
          <FolderOpen className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="font-mono-meta text-[9px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Empty Drill
          </div>
          <h3 className="text-xs font-extrabold leading-snug mt-0.5">{heading}</h3>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        {body}
      </p>

      <div className="flex flex-col gap-1.5 pt-0.5">
        <button
          type="button"
          onClick={() => setActiveStep('roster')}
          className="btn-tactile w-full px-3 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
        >
          <Users className="w-3.5 h-3.5" />
          <span>Add Players in 01 Roster →</span>
        </button>
        <button
          type="button"
          onClick={() => loadTenMinuteExampleShow('demo-persis-showdown-10m')}
          className="btn-tactile w-full px-3 py-1.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:opacity-85"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <Play className="w-3.5 h-3.5 text-emerald-500" />
          <span>Load 10-Min Demo Show</span>
        </button>
      </div>
    </div>
  );

  if (placement === 'sidebar') {
    return (
      <div
        className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l p-4 flex items-center justify-center"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-color)',
        }}
      >
        {cardInner}
      </div>
    );
  }

  return (
    <div className="absolute top-3.5 right-3.5 z-30">
      {cardInner}
    </div>
  );
};
