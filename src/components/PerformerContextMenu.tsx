import React, { useState } from 'react';
import {
  Compass,
  RotateCcw,
  Sparkles,
  Spline,
  Users,
  CheckCircle2,
  Clock,
  X,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { computeBandFacing, type BandFacingMode } from '../utils/formations';
import type { Performer, TransitionStyle } from '../types/band';

interface Props {
  x: number;
  y: number;
  targetPerformers: Performer[];
  /** Specific performer directly under the right-click cursor (used for Set as Head / Tail) */
  clickedPerformerId?: string;
  movedIds: Set<string>;
  onClose: () => void;
}

const QUICK_ACTIONS = [
  'Horns Up',
  'Flag Toss',
  'Jazz Run',
  'Mark Time',
  '360° Spin',
  'Hold',
];

const MOVE_STYLES: Array<{ id: TransitionStyle | 'default'; label: string }> = [
  { id: 'default', label: 'Set Default' },
  { id: 'straight', label: 'Straight' },
  { id: 'systematic', label: 'Systematic 90°' },
  { id: 'arc', label: 'Arc' },
  { id: 'snake', label: 'Snake' },
  { id: 'ripple', label: 'Ripple' },
  { id: 'pinwheel', label: 'Pinwheel' },
];

/**
 * Compact, focused Right-Click Menu for single OR multi-player control:
 * Actions/Cues, Move Style (Systematic 90°, Arc, etc.), Facing, Quick Select & Reset.
 */
export const PerformerContextMenu: React.FC<Props> = ({
  x,
  y,
  targetPerformers,
  clickedPerformerId,
  movedIds,
  onClose,
}) => {
  const {
    instruments,
    performers,
    venue,
    followTrailIds,
    setFollowTrailHead,
    setFollowTrailTail,
    finishFollowTrail,
    setPerformersAction,
    setPerformersMoveStyle,
    resetPerformersToLastSet,
    selectByInstrument,
    setSelectedPerformers,
    clearSelection,
    updatePerformer,
    applyFormation,
  } = useBandStore();

  const [customAction, setCustomAction] = useState(
    targetPerformers.length === 1 ? targetPerformers[0].currentAction ?? '' : ''
  );

  if (targetPerformers.length === 0) return null;

  const targetIds = targetPerformers.map((p) => p.id);
  const isMulti = targetPerformers.length > 1;
  const single = !isMulti ? targetPerformers[0] : null;
  const inst = single ? instruments.find((i) => i.id === single.instrumentId) : null;
  const movedCount = targetPerformers.filter((p) => movedIds.has(p.id)).length;

  // Compact height so menu NEVER clips off the bottom of the screen
  const menuW = 272;
  const menuH = 410;
  const left = Math.max(12, Math.min(window.innerWidth - menuW - 12, x));
  const top = Math.max(12, Math.min(window.innerHeight - menuH - 16, y));

  const handleSelectSameRow = () => {
    if (!single) return;
    const ids = performers
      .filter((p) => Math.abs(p.y - single.y) <= 2.6)
      .map((p) => p.id);
    setSelectedPerformers(ids);
    onClose();
  };

  const handleSelectSameCol = () => {
    if (!single) return;
    const ids = performers
      .filter((p) => Math.abs(p.x - single.x) <= 2.6)
      .map((p) => p.id);
    setSelectedPerformers(ids);
    onClose();
  };

  const handleGroupFacing = (mode: BandFacingMode, label: string) => {
    const updates = computeBandFacing(mode, targetPerformers, venue);
    applyFormation(updates, `Face ${label}`);
    onClose();
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50"
        onClick={onClose}
        onContextMenu={(e) => {
          e.preventDefault();
          onClose();
        }}
      />

      <div
        className="fixed z-50 w-[272px] rounded-2xl border-2 shadow-2xl overflow-hidden select-none text-xs"
        style={{
          left,
          top,
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
          boxShadow: '5px 6px 0px 0px rgba(0,0,0,0.28)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
        >
          <div className="min-w-0">
            <div className="font-extrabold truncate flex items-center gap-1.5">
              {isMulti && <Users className="w-3.5 h-3.5 shrink-0" />}
              <span>
                {single
                  ? `${single.code}${single.name ? ` · ${single.name}` : ''}`
                  : `${targetPerformers.length} Players Selected`}
              </span>
            </div>
            <div className="flex items-center gap-1 text-[10px] font-semibold mt-0.5">
              {movedCount === targetPerformers.length ? (
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Moved from previous set
                </span>
              ) : movedCount === 0 ? (
                <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Still at previous set spot
                </span>
              ) : (
                <span style={{ color: 'var(--text-secondary)' }}>
                  {movedCount} moved · {targetPerformers.length - movedCount} waiting
                </span>
              )}
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-black/10 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-3 space-y-2.5 max-h-[345px] overflow-y-auto">
          {/* 0. Direct Right-Click Snake / Follow Trail HEAD & TAIL Selector! */}
          {(() => {
            const focusPerf =
              (clickedPerformerId ? performers.find((p) => p.id === clickedPerformerId) : null) ??
              single;
            if (!focusPerf || focusPerf.isStationary) return null;
            return (
              <div
                className="p-2 rounded-xl border space-y-1.5"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: '#06b6d4' }}
              >
                <div className="font-mono-meta text-[9.5px] font-extrabold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                  Snake / Follow Trail ({focusPerf.name || focusPerf.code})
                </div>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setFollowTrailHead(focusPerf.id);
                      onClose();
                    }}
                    className="btn-tactile py-1 px-2 rounded-lg border text-[10px] font-extrabold cursor-pointer bg-cyan-600 text-white border-cyan-700"
                  >
                    Set as HEAD
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFollowTrailTail(focusPerf.id);
                      onClose();
                    }}
                    className="btn-tactile py-1 px-2 rounded-lg border text-[10px] font-extrabold cursor-pointer bg-amber-500 text-black border-amber-600"
                  >
                    Set as TAIL
                  </button>
                </div>
                {followTrailIds.length >= 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      finishFollowTrail(true);
                      onClose();
                    }}
                    className="btn-tactile w-full py-1 px-2 rounded-lg text-[10px] font-extrabold cursor-pointer bg-emerald-600 text-white"
                  >
                    🔓 Stop Trail &amp; Next Formation (Next Set)
                  </button>
                )}
              </div>
            );
          })()}

          {/* 1. Action / Cue */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1 font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              <Sparkles className="w-3 h-3 text-amber-500" />
              {isMulti ? `Action for All ${targetPerformers.length}` : 'Action / Cue'}
            </div>
            <div className="flex flex-wrap gap-1">
              {QUICK_ACTIONS.map((act) => {
                const active = single?.currentAction === act;
                return (
                  <button
                    key={act}
                    onClick={() => {
                      setPerformersAction(targetIds, act);
                      onClose();
                    }}
                    className="px-2 py-0.5 rounded-full border text-[10px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-card)',
                      color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                      borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                    }}
                  >
                    {act}
                  </button>
                );
              })}
              <button
                onClick={() => {
                  setPerformersAction(targetIds, undefined);
                  onClose();
                }}
                className="px-2 py-0.5 rounded-full border text-[10px] font-semibold text-red-500 cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                Clear
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPerformersAction(targetIds, customAction.trim() || undefined);
                onClose();
              }}
              className="flex gap-1"
            >
              <input
                type="text"
                placeholder="Custom cue (e.g., Kneel ct 8)..."
                value={customAction}
                onChange={(e) => setCustomAction(e.target.value)}
                className="flex-1 px-2 py-1 rounded-lg border bg-transparent text-[11px] outline-none"
                style={{ borderColor: 'var(--border-color)' }}
              />
              <button
                type="submit"
                className="px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-color)', color: 'var(--accent-text)' }}
              >
                Set
              </button>
            </form>
          </div>

          {/* 2. Move Style */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1 font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              <Spline className="w-3 h-3 text-sky-500" />
              {isMulti ? 'Group Move Style' : 'Move Style'}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {MOVE_STYLES.map((st) => {
                const active = !isMulti && (single?.currentMoveStyle ?? 'default') === st.id;
                return (
                  <button
                    key={st.id}
                    onClick={() => {
                      setPerformersMoveStyle(targetIds, st.id === 'default' ? undefined : st.id);
                      onClose();
                    }}
                    className="py-1 px-1 rounded-lg border text-[10px] font-semibold cursor-pointer truncate"
                    style={{
                      backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-card)',
                      color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                      borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                    }}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Quick Select (Single Player) */}
          {single && (
            <div className="grid grid-cols-2 gap-1 pt-1 border-t" style={{ borderColor: 'var(--border-color)' }}>
              {inst && (
                <button
                  onClick={() => {
                    selectByInstrument(inst.id);
                    onClose();
                  }}
                  className="col-span-2 py-1 px-2 rounded-lg border text-[10px] font-semibold text-left truncate cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                >
                  Select All {inst.name}
                </button>
              )}
              <button
                onClick={handleSelectSameRow}
                className="py-1 px-2 rounded-lg border text-[10px] font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                Same Row
              </button>
              <button
                onClick={handleSelectSameCol}
                className="py-1 px-2 rounded-lg border text-[10px] font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                Same Col
              </button>
            </div>
          )}

          {/* 4. Facing & Reset */}
          <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-color)' }}>
            <div className="flex items-center gap-1 font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              <Compass className="w-3 h-3" />
              Facing &amp; Sync
            </div>
            <div className={`grid ${isMulti ? 'grid-cols-3' : 'grid-cols-4'} gap-1 text-[10px] font-semibold`}>
              {isMulti ? (
                (
                  [
                    ['front', 'Front ↓'],
                    ['back', 'Back ↑'],
                    ['left', 'Left ←'],
                    ['right', 'Right →'],
                    ['center', 'Center ◎'],
                    ['outward', 'Outward ✳'],
                  ] as Array<[BandFacingMode, string]>
                ).map(([mode, lbl]) => (
                  <button
                    key={mode}
                    onClick={() => handleGroupFacing(mode, lbl)}
                    className="py-1 rounded-lg border cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                  >
                    {lbl}
                  </button>
                ))
              ) : (
                [
                  ['Front', Math.PI / 2],
                  ['Back', -Math.PI / 2],
                  ['Left', Math.PI],
                  ['Right', 0],
                ].map(([lbl, ang]) => (
                  <button
                    key={lbl as string}
                    onClick={() => {
                      targetIds.forEach((id) =>
                        updatePerformer(id, { facingAngle: ang as number })
                      );
                      onClose();
                    }}
                    className="py-1 rounded-lg border cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                  >
                    {lbl}
                  </button>
                ))
              )}
            </div>

            <div className="flex gap-1.5">
              <button
                onClick={() => {
                  resetPerformersToLastSet(targetIds);
                  onClose();
                }}
                className="flex-1 py-1.5 px-2 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                <RotateCcw className="w-3 h-3" />
                Reset to Prev Set
              </button>
              {isMulti && (
                <button
                  onClick={() => {
                    clearSelection();
                    onClose();
                  }}
                  className="px-2.5 py-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                >
                  Deselect
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
