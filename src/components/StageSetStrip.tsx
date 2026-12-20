import React, { useMemo } from 'react';
import {
  Play,
  Square,
  Trash2,
  CheckCircle2,
  Flag,
  Plus,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { detectMidTransitionOverlaps } from '../utils/transitions';

interface Props {
  previewingPairIdx: number | null;
  onPreviewTransition: (fromIdx: number, toIdx: number) => void;
  onStopPreview: () => void;
  onAddNextSet: () => void;
}

/**
 * Clean, beginner-friendly Sets Strip at the bottom of 02 Stage:
 * Set 1 · Opening  →  Set 2 ✓  →  Set 3  [ + Add Set 4 ]
 * Plus one clear "Preview Walk" button for the active Set (no confusing dropdowns in between!).
 */
export const StageSetStrip: React.FC<Props> = ({
  previewingPairIdx,
  onPreviewTransition,
  onStopPreview,
  onAddNextSet,
}) => {
  const { sets, activeSetId, performers, selectActiveSet, deleteSet } = useBandStore();

  const activeIdx = useMemo(() => {
    const idx = sets.findIndex((s) => s.id === activeSetId);
    return idx >= 0 ? idx : 0;
  }, [sets, activeSetId]);

  // Check which Sets (index >= 1) have 100% of players moved/accounted for vs. previous Set
  const completedSetIds = useMemo(() => {
    const done = new Set<string>();
    for (let i = 1; i < sets.length; i++) {
      const prev = sets[i - 1];
      const cur = sets[i];
      if (cur.performers.length === 0) continue;
      const prevMap = new Map(prev.performers.map((p) => [p.id, p]));
      const allDone = cur.performers.every((p) => {
        const old = prevMap.get(p.id);
        if (!old) return true;
        return (
          Math.hypot(p.x - old.x, p.y - old.y) > 0.35 ||
          Math.abs(p.facingAngle - old.facingAngle) > 0.1 ||
          (p.action ?? '') !== (old.action ?? '')
        );
      });
      if (allDone) done.add(cur.id);
    }
    return done;
  }, [sets]);

  // Check mid-walk crossings ONLY for the currently active Set (if Set 2+)
  const activeTransitionOverlaps = useMemo(() => {
    if (activeIdx <= 0 || !sets[activeIdx - 1] || !sets[activeIdx]) return 0;
    return detectMidTransitionOverlaps(
      performers,
      sets[activeIdx - 1],
      sets[activeIdx],
      sets[activeIdx].transitionStyle
    ).length;
  }, [activeIdx, sets, performers]);

  const isPlayingActive = activeIdx > 0 && previewingPairIdx === activeIdx - 1;

  return (
    <div
      className="px-4 py-2 border-t flex items-center justify-between gap-3 shrink-0 select-none"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-color)',
      }}
    >
      {/* Left: Simple Clean Chain of Sets (Set 1 -> Set 2 -> Set 3 -> + Add Set) */}
      <div className="flex items-center gap-1.5 overflow-x-auto min-w-0">
        <span
          className="font-mono-meta text-[10px] font-bold uppercase tracking-wider shrink-0 mr-1"
          style={{ color: 'var(--text-secondary)' }}
        >
          SETS ({sets.length})
        </span>

        {sets.map((s, idx) => {
          const isOpening = idx === 0;
          const isActive = s.id === activeSetId;
          const isSetDone = completedSetIds.has(s.id);

          return (
            <React.Fragment key={s.id}>
              {idx > 0 && (
                <ArrowRight
                  className="w-3.5 h-3.5 shrink-0 opacity-40"
                  style={{ color: 'var(--text-secondary)' }}
                />
              )}

              <div
                className="flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-xl border-2 shrink-0 transition-all"
                style={{
                  backgroundColor: isActive ? 'var(--accent-color)' : 'var(--bg-card)',
                  color: isActive ? 'var(--accent-text)' : 'var(--text-primary)',
                  borderColor: isActive ? 'var(--border-strong)' : 'var(--border-color)',
                }}
              >
                {isActive && (
                  <span
                    className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
                    title="Currently Editing (Auto-Saved)"
                  />
                )}
                {isOpening && !isActive && <Flag className="w-3 h-3 shrink-0 opacity-75" />}
                <button
                  onClick={() => selectActiveSet(s.id)}
                  title={`Click to view & edit ${s.name}`}
                  className="text-xs font-bold cursor-pointer hover:underline whitespace-nowrap"
                >
                  {s.name}
                </button>
                {isSetDone && (
                  <span title={`All players done for ${s.name}`}>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  </span>
                )}
                {!isOpening && (
                  <button
                    onClick={() => deleteSet(s.id)}
                    title={`Delete ${s.name}`}
                    className="p-0.5 rounded-full hover:bg-red-500/20 text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </React.Fragment>
          );
        })}

        <button
          onClick={onAddNextSet}
          className="btn-tactile ml-1.5 px-3 py-1 rounded-full text-xs font-extrabold border flex items-center gap-1 cursor-pointer shrink-0"
          style={{
            backgroundColor: '#10b981',
            borderColor: '#065f46',
            color: '#ffffff',
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Set {sets.length + 1}</span>
        </button>
      </div>

      {/* Right: Single Clear "Preview Walk" Button for the Active Set (Set 2+) */}
      {activeIdx > 0 && (
        <div className="flex items-center gap-2 shrink-0">
          {activeTransitionOverlaps > 0 && (
            <span
              title={`${activeTransitionOverlaps} spots where players cross paths while walking into ${sets[activeIdx].name}`}
              className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/12 text-red-500 border border-red-500/30"
            >
              <AlertTriangle className="w-3 h-3" />
              {activeTransitionOverlaps} Crossings
            </span>
          )}
          <button
            onClick={() =>
              isPlayingActive
                ? onStopPreview()
                : onPreviewTransition(activeIdx - 1, activeIdx)
            }
            className="btn-tactile px-3 py-1 rounded-full border-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: isPlayingActive ? '#ef4444' : 'var(--bg-card)',
              borderColor: isPlayingActive ? '#991b1b' : 'var(--border-strong)',
              color: isPlayingActive ? '#ffffff' : 'var(--text-primary)',
            }}
          >
            {isPlayingActive ? (
              <>
                <Square className="w-3 h-3" />
                <span>Stop Preview</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3" />
                <span>
                  Preview {sets[activeIdx - 1].name.replace(' · Opening', '')} → {sets[activeIdx].name}
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
};
