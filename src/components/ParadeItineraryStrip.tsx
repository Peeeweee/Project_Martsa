import React from 'react';
import { Route, ArrowRight } from 'lucide-react';
import { useBandStore } from '../store/useBandStore';

const AUDIO_BADGE: Record<string, { icon: string; color: string }> = {
  cadence: { icon: '🥁', color: '#0ea5e9' },
  rolloff: { icon: '⚡', color: '#f59e0b' },
  song: { icon: '🎺', color: '#10b981' },
  showstop: { icon: '🕺', color: '#ec4899' },
};

/**
 * Slim Swiss-architectural Street Parade Itinerary Strip.
 * Shows every Parade Segment as connected street blocks with audio mode tags,
 * estimated meters marched (at authentic 8-to-5 = 0.5715m/beat), and 1-click jump!
 */
export const ParadeItineraryStrip: React.FC<{
  onSelectSet?: (setIndex: number, setId: string) => void;
}> = ({ onSelectSet }) => {
  const { drillMode, sets, activeSetId, selectActiveSet, paradeConfig } = useBandStore();

  if (drillMode !== 'parade' || sets.length === 0) return null;

  const totalCounts = sets.reduce((acc, s, idx) => acc + (idx === 0 ? 16 : s.counts || 16), 0);
  const estMeters = Math.round(totalCounts * 0.5715);
  const totalSec = sets.reduce(
    (acc, s, idx) => acc + (idx === 0 ? s.holdSeconds || 2 : (s.durationSeconds || 8) + (s.holdSeconds || 0)),
    0
  );

  return (
    <div
      className="px-3 py-1 border-b flex items-center gap-2 overflow-x-auto shrink-0 select-none"
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border-color)',
        color: 'var(--text-primary)',
      }}
    >
      <div className="flex items-center gap-1.5 shrink-0 pr-2 border-r" style={{ borderColor: 'var(--border-color)' }}>
        <Route className="w-3.5 h-3.5 text-amber-500" />
        <span className="font-mono-meta text-[9.5px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
          ROUTE ITINERARY
        </span>
        <span className="font-mono-meta text-[9.5px] font-bold opacity-70">
          · ~{estMeters}m · {Math.round(totalSec)}s · {paradeConfig.filesWide} Files
        </span>
      </div>

      <div className="flex items-center gap-1 min-w-0">
        {sets.map((s, idx) => {
          const active = s.id === activeSetId;
          const meta = AUDIO_BADGE[s.paradeAudioMode ?? 'song'] ?? AUDIO_BADGE.song;
          return (
            <React.Fragment key={s.id}>
              <button
                type="button"
                onClick={() => {
                  selectActiveSet(s.id);
                  onSelectSet?.(idx, s.id);
                }}
                className="px-2 py-0.5 rounded-md border text-[10px] font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors shrink-0"
                style={{
                  backgroundColor: active ? 'var(--bg-panel)' : 'transparent',
                  borderColor: active ? meta.color : 'var(--border-color)',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
                title={`${s.name} (${s.counts} cts · ${s.bpm} BPM)`}
              >
                <span>{meta.icon}</span>
                <span className="max-w-[140px] truncate">{s.name}</span>
                <span className="font-mono-meta text-[8.5px] opacity-60">{s.counts}c</span>
              </button>
              {idx < sets.length - 1 && <ArrowRight className="w-2.5 h-2.5 opacity-35 shrink-0" />}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
