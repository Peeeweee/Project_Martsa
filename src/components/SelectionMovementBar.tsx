import React, { useState } from 'react';
import {
  Play,
  Square,
  Sparkles,
  X,
  RotateCcw,
  Plus,
  CornerUpLeft,
  Clock,
  Repeat,
  FastForward,
  Star,
  UserX,
  Pin,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import type { TransitionStyle } from '../types/band';
import {
  bendPerformersIntoCurve,
  equalizePerformerIntervals,
  type PerformerStrideMetric,
} from '../utils/formations';

interface Props {
  isPreviewingSelection: boolean;
  hasPreviousSet: boolean;
  activeSetCounts?: number;
  selectedWorstStride?: PerformerStrideMetric | null;
  selectedMovedCount: number;
  onPreviewSelectionMove: () => void;
  onStopPreview: () => void;
}

const MOVE_STYLES: Array<{
  id: TransitionStyle;
  label: string;
  hint: string;
}> = [
  { id: 'straight', label: 'Straight', hint: 'Direct shortest path' },
  { id: 'systematic', label: 'Systematic 90°', hint: 'March straight, crisp 90° turn' },
  { id: 'arc', label: 'Curved Arc', hint: 'Graceful sweeping arc' },
  { id: 'snake', label: 'Snake', hint: 'Winding S-wave flow' },
  { id: 'ripple', label: 'Ripple', hint: 'Wave peel-off one by one' },
  { id: 'pinwheel', label: 'Pinwheel', hint: 'Rotate around center' },
];

const QUICK_ACTIONS = [
  '',
  'Horns Up',
  'Flag Toss',
  'Baton Twirl',
  'Kneel',
  '360° Spin',
  'Jazz Run',
  'Mark Time',
  'Hold',
];

/**
 * Beginner-friendly floating command bar that appears right above the bottom toolbar
 * whenever you select or drag players — giving instant 1-click control over HOW they
 * travel to their next spot + live "Preview Move" playback!
 */
export const SelectionMovementBar: React.FC<Props> = ({
  isPreviewingSelection,
  hasPreviousSet,
  activeSetCounts = 16,
  selectedWorstStride = null,
  selectedMovedCount,
  onPreviewSelectionMove,
  onStopPreview,
}) => {
  const {
    performers,
    sets,
    activeSetId,
    venue,
    selectedPerformerIds,
    updatePerformer,
    straightenSelectedLine,
    gatherSelectedAt,
    isPickingGatherSpot,
    setIsPickingGatherSpot,
    setPerformersMoveStyle,
    setPerformersAction,
    setPerformersTiming,
    togglePerformersAbsent,
    togglePerformersStationary,
    placeStationaryPerformersInZone,
    arrangePitSectionLayout,
    createCustomSquad,
    addWaypointForPerformers,
    popLastWaypointForPerformers,
    resetPerformersToLastSet,
    movePerformers,
    pushHistorySnapshot,
    clearSelection,
  } = useBandStore();

  const [showTimingPopover, setShowTimingPopover] = useState(false);
  const [showSculptPopover, setShowSculptPopover] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showSquadInput, setShowSquadInput] = useState(false);
  const [squadName, setSquadName] = useState('');

  if (selectedPerformerIds.length === 0) return null;

  const selectedSet = new Set(selectedPerformerIds);
  const selectedList = performers.filter((p) => selectedSet.has(p.id));
  if (selectedList.length === 0) return null;

  // Detect shared movement style & action across selection
  const firstStyle = selectedList[0].currentMoveStyle ?? 'straight';
  const allSameStyle = selectedList.every(
    (p) => (p.currentMoveStyle ?? 'straight') === firstStyle
  );
  const firstAction = selectedList[0].currentAction ?? '';
  const allSameAction = selectedList.every(
    (p) => (p.currentAction ?? '') === firstAction
  );
  const maxWaypoints = selectedList.reduce(
    (max, p) => Math.max(max, p.currentWaypoints?.length ?? 0),
    0
  );

  // Current shared timing summary from first selected player
  const t0 = selectedList[0].currentTiming;
  const startFrac = t0?.startFrac ?? 0;
  const endFrac = t0?.endFrac ?? 1;
  const loopCount = t0?.loopCount ?? 1;
  const loopMode = t0?.loopMode ?? 'ping-pong';
  const isSkipped = Boolean(t0?.skipSet);
  const isSlideLocked = Boolean(t0?.lockHornFacing);
  const hasCustomTiming =
    isSkipped || isSlideLocked || loopCount > 1 || startFrac > 0.01 || endFrac < 0.99;

  const startCount = Math.max(1, Math.round(startFrac * activeSetCounts) + 1);
  const endCount = Math.max(startCount, Math.round(endFrac * activeSetCounts));

  const timingLabel = isSkipped
    ? 'Skip → Rejoin'
    : loopCount > 1
    ? `Loop ${loopCount}x`
    : startFrac > 0.01 || endFrac < 0.99
    ? `Cts ${startCount}–${endCount}${endFrac < 0.99 ? ' · Hold' : ''}`
    : isSlideLocked
    ? 'Slide / Crab Lock'
    : 'Timing / Loop / Skip';

  const allAbsent = selectedList.every((p) => p.isAbsent);
  const allStationary = selectedList.every((p) => p.isStationary);

  if (!expanded) {
    return (
      <div
        className="glass-panel spring-pop absolute bottom-16 left-1/2 -translate-x-1/2 z-30 rounded-full px-2.5 py-1 flex items-center gap-1.5 select-none max-w-[92%]"
        style={{ color: 'var(--text-primary)' }}
      >
        <span
          className="px-2 py-0.5 rounded-full font-mono-meta text-[10px] font-extrabold shrink-0"
          style={{
            backgroundColor: 'var(--accent-color)',
            color: 'var(--accent-text)',
          }}
        >
          {selectedList.length} {selectedList.length === 1 ? 'Player' : 'Players'}
        </span>

        {hasPreviousSet && selectedWorstStride && (
          <span
            className="hidden sm:inline px-1.5 py-0.5 rounded-full font-mono-meta text-[10px] font-bold shrink-0"
            style={{
              color:
                selectedWorstStride.severity === 'impossible'
                  ? '#f43f5e'
                  : selectedWorstStride.severity === 'fast'
                  ? '#f59e0b'
                  : '#10b981',
            }}
          >
            {selectedWorstStride.label}
          </span>
        )}

        <select
          value={allSameStyle ? firstStyle : 'straight'}
          onChange={(e) => setPerformersMoveStyle(selectedPerformerIds, e.target.value as TransitionStyle)}
          title="Movement style for selected players"
          className="px-2 py-0.5 rounded-full border text-[11px] font-bold bg-transparent outline-none cursor-pointer"
          style={{ borderColor: 'var(--border-color)' }}
        >
          {MOVE_STYLES.map((st) => (
            <option key={st.id} value={st.id} style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}>
              {st.label}
            </option>
          ))}
        </select>

        {hasPreviousSet && selectedMovedCount > 0 && (
          <>
            <div
              className="inline-flex items-center rounded-full border p-0.5 text-[10px] font-extrabold shrink-0"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              title="Bend the selected players' travel path cleanly Left or Right around a prop or drumline"
            >
              {(
                [
                  { dir: -1, label: 'Arc ↺' },
                  { dir: 1, label: 'Arc ↻' },
                ] as const
              ).map((arc) => (
                <button
                  key={arc.label}
                  type="button"
                  onClick={() => {
                    const curIdx = sets.findIndex((s) => s.id === activeSetId);
                    if (curIdx <= 0) return;
                    const prevMap = new Map(sets[curIdx - 1].performers.map((p) => [p.id, p]));
                    pushHistorySnapshot();
                    selectedList.forEach((p) => {
                      const prev = prevMap.get(p.id);
                      if (!prev) return;
                      const dx = p.x - prev.x;
                      const dy = p.y - prev.y;
                      const dist = Math.hypot(dx, dy);
                      if (dist < 0.8) return;
                      const nx = (-dy / dist) * arc.dir;
                      const ny = (dx / dist) * arc.dir;
                      const bow = Math.min(6.5, Math.max(3.2, dist * 0.28));
                      const midX = Math.max(2, Math.min(venue.width - 2, Number(((prev.x + p.x) / 2 + nx * bow).toFixed(2))));
                      const midY = Math.max(2, Math.min(venue.height - 2, Number(((prev.y + p.y) / 2 + ny * bow).toFixed(2))));
                      updatePerformer(p.id, {
                        currentMoveStyle: 'arc',
                        currentWaypoints: [{ x: midX, y: midY, moveStyle: 'arc' }],
                      });
                    });
                  }}
                  className="px-1.5 py-0.5 rounded-full hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 cursor-pointer"
                >
                  {arc.label}
                </button>
              ))}
            </div>
            <button
              onClick={onPreviewSelectionMove}
              className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white cursor-pointer hover:opacity-90 shrink-0"
            >
              ▶ Preview
            </button>
          </>
        )}

        {selectedList.length >= 2 && (
          <button
            type="button"
            onClick={() => setIsPickingGatherSpot(!isPickingGatherSpot)}
            title="Click any spot on the field to gather all selected players there as one group!"
            className="px-2 py-0.5 rounded-full border text-[10px] font-extrabold cursor-pointer transition-colors shrink-0"
            style={{
              backgroundColor: isPickingGatherSpot ? '#10b981' : 'var(--bg-card)',
              borderColor: isPickingGatherSpot ? '#059669' : 'var(--border-color)',
              color: isPickingGatherSpot ? '#ffffff' : '#10b981',
            }}
          >
            {isPickingGatherSpot ? 'Click Field…' : '📍 Gather'}
          </button>
        )}

        <button
          onClick={() => setExpanded(true)}
          title="Expand all Move, Action, Equalize, Loop, Pit & Squad controls"
          className="px-2 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer hover:opacity-80 shrink-0"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
        >
          More ▴
        </button>

        <button
          onClick={clearSelection}
          title="Deselect (Esc)"
          className="p-0.5 rounded-full opacity-60 hover:opacity-100 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      className="glass-panel spring-pop absolute bottom-16 left-1/2 -translate-x-1/2 z-30 max-w-[min(94%,740px)] rounded-2xl px-3 py-2 flex flex-wrap items-center justify-center gap-1.5 select-none"
      style={{
        color: 'var(--text-primary)',
      }}
    >
      <button
        onClick={() => setExpanded(false)}
        title="Collapse to compact 1-row bar so you can see the full field"
        className="px-2 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer hover:opacity-80"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
      >
        Compact ▾
      </button>
      {selectedList.length >= 2 && (
        <div
          className="flex items-center rounded-full border p-0.5 text-[10px] font-extrabold shrink-0"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
        >
          <button
            type="button"
            onClick={() => gatherSelectedAt('back')}
            className="px-1.5 py-0.5 rounded-full hover:bg-emerald-500/20 cursor-pointer"
          >
            Gather Back
          </button>
          <button
            type="button"
            onClick={() => gatherSelectedAt('front')}
            className="px-1.5 py-0.5 rounded-full hover:bg-emerald-500/20 cursor-pointer"
          >
            Front
          </button>
          <span className="w-px h-3 mx-0.5" style={{ backgroundColor: 'var(--border-color)' }} />
          <button
            type="button"
            onClick={() => straightenSelectedLine('row')}
            className="px-1.5 py-0.5 rounded-full hover:bg-sky-500/20 cursor-pointer"
          >
            — Row
          </button>
          <button
            type="button"
            onClick={() => straightenSelectedLine('col')}
            className="px-1.5 py-0.5 rounded-full hover:bg-sky-500/20 cursor-pointer"
          >
            | Col
          </button>
          <button
            type="button"
            onClick={() => straightenSelectedLine('auto')}
            className="px-1.5 py-0.5 rounded-full hover:bg-sky-500/20 cursor-pointer"
          >
            ⟋ Line
          </button>
        </div>
      )}
      {/* Count Badge */}
      <div className="flex items-center gap-1.5 pr-1">
        <span
          className="px-2 py-0.5 rounded-full font-mono-meta text-[11px] font-extrabold"
          style={{
            backgroundColor: 'var(--accent-color)',
            color: 'var(--accent-text)',
          }}
        >
          {selectedList.length} {selectedList.length === 1 ? 'Player' : 'Players'}
        </span>
        <span className="hidden xl:inline text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
          Move style:
        </span>
        {hasPreviousSet && selectedWorstStride && (
          <span
            title={
              selectedWorstStride.severity === 'impossible'
                ? `Too fast (${selectedWorstStride.distanceYds} yds in ${activeSetCounts} counts)! Needs ~${selectedWorstStride.recommendedCounts} counts for a standard 8-to-5 stride.`
                : `Marching step size: ${selectedWorstStride.distanceYds} yds over ${activeSetCounts} counts (${selectedWorstStride.label})`
            }
            className="px-2 py-0.5 rounded-full font-mono-meta text-[10px] font-extrabold border whitespace-nowrap"
            style={{
              backgroundColor:
                selectedWorstStride.severity === 'impossible'
                  ? 'rgba(244, 63, 94, 0.16)'
                  : selectedWorstStride.severity === 'fast'
                  ? 'rgba(245, 158, 11, 0.16)'
                  : 'rgba(16, 185, 129, 0.14)',
              borderColor:
                selectedWorstStride.severity === 'impossible'
                  ? 'rgba(244, 63, 94, 0.45)'
                  : selectedWorstStride.severity === 'fast'
                  ? 'rgba(245, 158, 11, 0.45)'
                  : 'rgba(16, 185, 129, 0.4)',
              color:
                selectedWorstStride.severity === 'impossible'
                  ? '#f43f5e'
                  : selectedWorstStride.severity === 'fast'
                  ? '#d97706'
                  : '#059669',
            }}
          >
            {selectedWorstStride.severity === 'impossible'
              ? `⚠ ${selectedWorstStride.label} (~${selectedWorstStride.recommendedCounts}ct)`
              : selectedWorstStride.label}
          </span>
        )}
      </div>

      {/* 6 Clear 1-Click Movement Style Pills */}
      <div
        className="flex items-center gap-1 p-0.5 rounded-full border"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
      >
        {MOVE_STYLES.map((st) => {
          const active = allSameStyle && firstStyle === st.id;
          return (
            <button
              key={st.id}
              onClick={() => setPerformersMoveStyle(selectedPerformerIds, st.id)}
              title={st.hint}
              className="px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: active
                  ? st.id === 'systematic'
                    ? '#0284c7'
                    : 'var(--accent-color)'
                  : 'transparent',
                color: active ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              {st.label}
            </button>
          );
        })}
      </div>

      {/* 1-Click Flip L-Turn Order when Systematic 90° is active (Back/Front First vs Left/Right First!) */}
      {firstStyle === 'systematic' && (() => {
        const isXFirst = selectedList[0]?.currentTiming?.systematicOrder === 'x-first';
        return (
          <button
            onClick={() =>
              setPerformersTiming(selectedPerformerIds, {
                systematicOrder: isXFirst ? undefined : 'x-first',
              })
            }
            title="Flip the 90° L-turn corner: switch between Back/Front first or Left/Right first!"
            className="px-2.5 py-1 rounded-full text-[11px] font-extrabold border transition-colors cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: isXFirst ? 'rgba(14, 165, 233, 0.16)' : 'var(--bg-card)',
              borderColor: isXFirst ? '#0284c7' : 'var(--border-strong)',
              color: isXFirst ? '#0284c7' : 'var(--text-primary)',
            }}
          >
            {isXFirst ? '↔ Side → ↕ Back/Front' : '↕ Back/Front → ↔ Side'}
          </button>
        );
      })()}

      {/* Quick Action / Cue Selector */}
      {selectedList.length >= 2 && (
        <div className="relative">
          <button
            onClick={() => {
              setShowSculptPopover((v) => !v);
              setShowTimingPopover(false);
            }}
            title="Pyware Fast-Edit: 1-Click Equalize Intervals (Even / 2-Step / 4-Step) or Curve/Bend this line!"
            className="px-2.5 py-1 rounded-full border text-[11px] font-extrabold cursor-pointer whitespace-nowrap hover:opacity-85"
            style={{
              backgroundColor: showSculptPopover ? 'var(--accent-color)' : 'var(--bg-card)',
              color: showSculptPopover ? 'var(--accent-text)' : 'var(--text-primary)',
              borderColor: 'var(--border-strong)',
            }}
          >
            📐 Equalize / Curve
          </button>

          {showSculptPopover && (
            <div
              className="absolute bottom-10 left-1/2 -translate-x-1/2 w-64 rounded-2xl border-2 p-3 shadow-2xl space-y-2.5 z-50"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-sky-500">
                FAST EDIT · {selectedList.length} PLAYERS
              </div>

              <div className="space-y-1">
                <div className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                  Equalize Spacing Intervals
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['even', 'Even'],
                      ['2-step', '2-Step'],
                      ['4-step', '4-Step'],
                    ] as const
                  ).map(([mode, lbl]) => (
                    <button
                      key={mode}
                      onClick={() => {
                        pushHistorySnapshot();
                        movePerformers(equalizePerformerIntervals(selectedList, mode, venue));
                      }}
                      className="px-2 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-strong)',
                      }}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {selectedList.length >= 3 && (
                <div className="space-y-1 pt-1.5 border-t" style={{ borderColor: 'var(--border-color)' }}>
                  <div className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                    Bend / Curve Line (Endpoints Pinned)
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      onClick={() => {
                        pushHistorySnapshot();
                        movePerformers(bendPerformersIntoCurve(selectedList, -5, venue));
                      }}
                      className="px-2 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer hover:opacity-85"
                      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                    >
                      ◠ Bow Up
                    </button>
                    <button
                      onClick={() => {
                        pushHistorySnapshot();
                        movePerformers(equalizePerformerIntervals(selectedList, 'even', venue));
                      }}
                      className="px-2 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer hover:opacity-85"
                      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                    >
                      — Flat
                    </button>
                    <button
                      onClick={() => {
                        pushHistorySnapshot();
                        movePerformers(bendPerformersIntoCurve(selectedList, 5, venue));
                      }}
                      className="px-2 py-1.5 rounded-xl border text-[11px] font-bold cursor-pointer hover:opacity-85"
                      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                    >
                      ◡ Bow Down
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Quick Action / Cue Selector */}
      <label
        className="flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
        title="Assign a choreography action/cue to these players"
      >
        <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
        <select
          value={allSameAction ? firstAction : ''}
          onChange={(e) =>
            setPerformersAction(selectedPerformerIds, e.target.value || undefined)
          }
          className="bg-transparent outline-none cursor-pointer text-[11px] font-bold"
          style={{ color: 'var(--text-primary)' }}
        >
          {QUICK_ACTIONS.map((act) => (
            <option
              key={act || 'none'}
              value={act}
              style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
            >
              {act ? `Cue: ${act}` : 'No Action'}
            </option>
          ))}
        </select>
      </label>

      {/* Per-Group Timing, Loop & Skip-to-Rejoin Popover Trigger (Set 2+) */}
      {hasPreviousSet && (
        <div className="relative">
          <button
            onClick={() => setShowTimingPopover((v) => !v)}
            title="Give these players independent timing (Early + Hold, Wait + Late), Loop 2x–4x, or Skip this Set to rejoin later!"
            className="px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
            style={{
              backgroundColor: isSkipped
                ? '#7c3aed'
                : hasCustomTiming
                ? '#0284c7'
                : 'var(--bg-card)',
              borderColor: isSkipped
                ? '#6d28d9'
                : hasCustomTiming
                ? '#0369a1'
                : 'var(--border-color)',
              color: hasCustomTiming ? '#ffffff' : 'var(--text-primary)',
            }}
          >
            {isSkipped ? (
              <FastForward className="w-3 h-3" />
            ) : loopCount > 1 ? (
              <Repeat className="w-3 h-3" />
            ) : (
              <Clock className="w-3 h-3 text-sky-500" />
            )}
            <span>{timingLabel}</span>
          </button>

          {showTimingPopover && (
            <div
              className="absolute bottom-10 left-1/2 -translate-x-1/2 w-[310px] rounded-2xl border-2 p-3.5 shadow-2xl z-50 text-left space-y-3"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-strong)',
                boxShadow: '4px 5px 0px 0px rgba(0,0,0,0.28)',
                color: 'var(--text-primary)',
              }}
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-mono-meta text-[10px] uppercase tracking-wider font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                    INDEPENDENT CHOREO · {selectedList.length} {selectedList.length === 1 ? 'PLAYER' : 'PLAYERS'}
                  </div>
                  <div className="text-xs font-bold">Timing, Loop & Skip-to-Rejoin</div>
                </div>
                <button
                  onClick={() => setShowTimingPopover(false)}
                  className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* 1. Skip This Set (Multi-Set Rejoin!) */}
              <div
                className="p-2.5 rounded-xl border space-y-1.5"
                style={{
                  backgroundColor: isSkipped ? 'rgba(124, 58, 237, 0.14)' : 'var(--bg-card)',
                  borderColor: isSkipped ? '#8b5cf6' : 'var(--border-color)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
                    <FastForward className="w-3.5 h-3.5 text-purple-500" />
                    <span>Skip This Set (Rejoin Later)</span>
                  </div>
                  <button
                    onClick={() =>
                      setPerformersTiming(selectedPerformerIds, { skipSet: !isSkipped })
                    }
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: isSkipped ? '#7c3aed' : 'var(--bg-panel)',
                      color: isSkipped ? '#ffffff' : 'var(--text-secondary)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    {isSkipped ? 'SKIPPING ✓' : 'OFF'}
                  </button>
                </div>
                <p className="text-[10px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  Main band changes formation here while these players glide smoothly toward the next Set where they meet back up!
                </p>
              </div>

              {/* 2. When to Move Inside This Set (Early + Hold vs Wait + Late) */}
              {!isSkipped && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                      <span>WHEN TO MOVE ({activeSetCounts} COUNTS)</span>
                      <span className="font-mono-meta text-sky-500">
                        Cts {startCount}–{endCount}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { label: 'Full Set (Glide)', s: 0, e: 1 },
                        { label: 'Early + Hold', s: 0, e: 0.5 },
                        { label: 'Wait + Move Late', s: 0.5, e: 1 },
                        { label: 'Quick Burst + Hold', s: 0, e: 0.25 },
                      ].map((preset) => {
                        const active =
                          Math.abs(startFrac - preset.s) < 0.02 &&
                          Math.abs(endFrac - preset.e) < 0.02;
                        return (
                          <button
                            key={preset.label}
                            onClick={() =>
                              setPerformersTiming(selectedPerformerIds, {
                                startFrac: preset.s,
                                endFrac: preset.e,
                              })
                            }
                            className="px-2 py-1.5 rounded-lg border text-[10px] font-bold cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active ? '#0284c7' : 'var(--bg-card)',
                              borderColor: active ? '#0369a1' : 'var(--border-color)',
                              color: active ? '#ffffff' : 'var(--text-primary)',
                            }}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Fine-tune Start & End sliders */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <label className="text-[10px] font-semibold space-y-0.5">
                        <span style={{ color: 'var(--text-secondary)' }}>Start: Ct {startCount}</span>
                        <input
                          type="range"
                          min={0}
                          max={0.85}
                          step={0.05}
                          value={startFrac}
                          onChange={(ev) => {
                            const val = parseFloat(ev.target.value);
                            setPerformersTiming(selectedPerformerIds, {
                              startFrac: val,
                              endFrac: Math.max(endFrac, val + 0.1),
                            });
                          }}
                          className="w-full accent-sky-500"
                        />
                      </label>
                      <label className="text-[10px] font-semibold space-y-0.5">
                        <span style={{ color: 'var(--text-secondary)' }}>Finish: Ct {endCount}</span>
                        <input
                          type="range"
                          min={0.15}
                          max={1}
                          step={0.05}
                          value={endFrac}
                          onChange={(ev) => {
                            const val = parseFloat(ev.target.value);
                            setPerformersTiming(selectedPerformerIds, {
                              startFrac: Math.min(startFrac, val - 0.1),
                              endFrac: val,
                            });
                          }}
                          className="w-full accent-sky-500"
                        />
                      </label>
                    </div>
                    {endFrac < 0.99 && (
                      <div className="text-[10px] font-semibold text-emerald-500">
                        ✓ Arrives early &amp; Holds / Marks Time until the rest of the band catches up!
                      </div>
                    )}
                  </div>

                  {/* 3. Lock Horn Facing (Slide / Crab Step) */}
                  <div
                    className="p-2 rounded-xl border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: isSlideLocked ? 'rgba(20, 184, 166, 0.14)' : 'var(--bg-card)',
                      borderColor: isSlideLocked ? '#14b8a6' : 'var(--border-color)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold">
                        Lock Horn Facing (Slide / Crab)
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                        Legs march sideways while horns stay aimed at the audience!
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        setPerformersTiming(selectedPerformerIds, {
                          lockHornFacing: !isSlideLocked,
                        })
                      }
                      className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 cursor-pointer"
                      style={{
                        backgroundColor: isSlideLocked ? '#14b8a6' : 'var(--bg-panel)',
                        color: isSlideLocked ? '#09090b' : 'var(--text-secondary)',
                        border: '1px solid var(--border-color)',
                      }}
                    >
                      {isSlideLocked ? 'LOCKED ✓' : 'OFF'}
                    </button>
                  </div>

                  {/* 4. Loop / Repeat Choreo */}
                  <div className="space-y-1.5 pt-1 border-t" style={{ borderColor: 'var(--border-color)' }}>
                    <div className="flex items-center justify-between text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                      <span>LOOP / REPEAT PATH</span>
                      {loopCount > 1 && (
                        <button
                          onClick={() =>
                            setPerformersTiming(selectedPerformerIds, {
                              loopMode: loopMode === 'ping-pong' ? 'cycle' : 'ping-pong',
                            })
                          }
                          className="underline cursor-pointer text-sky-500"
                        >
                          {loopMode === 'ping-pong' ? 'Back & Forth' : 'Repeat Cycle'}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((cnt) => (
                        <button
                          key={cnt}
                          onClick={() =>
                            setPerformersTiming(selectedPerformerIds, { loopCount: cnt })
                          }
                          className="py-1 rounded-lg border text-[11px] font-extrabold cursor-pointer"
                          style={{
                            backgroundColor: loopCount === cnt ? '#06b6d4' : 'var(--bg-card)',
                            borderColor: loopCount === cnt ? '#0891b2' : 'var(--border-color)',
                            color: loopCount === cnt ? '#09090b' : 'var(--text-primary)',
                          }}
                        >
                          {cnt === 1 ? '1x' : `↻ ${cnt}x`}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {hasCustomTiming && (
                <button
                  onClick={() => setPerformersTiming(selectedPerformerIds, undefined)}
                  className="w-full py-1 rounded-lg border text-[10px] font-bold text-amber-500 border-amber-500/40 hover:bg-amber-500/10 cursor-pointer"
                >
                  Reset Timing to Normal Full Set
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Live Preview Move + 1-Click Uncheck/Reset Selected to Previous Set */}
      {hasPreviousSet &&
        (selectedMovedCount > 0 ? (
          <>
            <button
              onClick={isPreviewingSelection ? onStopPreview : onPreviewSelectionMove}
              title="Watch how these selected players travel from the previous Set to their new spot"
              className="btn-tactile px-3 py-1 rounded-full border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: isPreviewingSelection ? '#ef4444' : '#10b981',
                borderColor: isPreviewingSelection ? '#991b1b' : '#065f46',
                color: '#ffffff',
              }}
            >
              {isPreviewingSelection ? (
                <>
                  <Square className="w-3 h-3" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" />
                  <span>Preview {selectedMovedCount} Moved</span>
                </>
              )}
            </button>
            <button
              onClick={() => addWaypointForPerformers(selectedPerformerIds)}
              title="Pin current spot as a Waypoint so you can drag a 2nd, 3rd, or 4th move in this exact same Set!"
              className="px-2.5 py-1 rounded-full border text-[11px] font-bold text-sky-600 dark:text-sky-400 border-sky-500/40 hover:bg-sky-500/15 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3 h-3" />
              <span>{maxWaypoints > 0 ? `+ Move ${maxWaypoints + 2}` : '+ Next Move'}</span>
            </button>
            {maxWaypoints > 0 && (
              <button
                onClick={() => popLastWaypointForPerformers(selectedPerformerIds)}
                title={`Undo the last chained move (${maxWaypoints + 1} moves recorded in this Set)`}
                className="px-2.5 py-1 rounded-full border text-[11px] font-bold text-purple-600 dark:text-purple-400 border-purple-500/40 hover:bg-purple-500/15 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <CornerUpLeft className="w-3 h-3" />
                <span>Undo Leg ({maxWaypoints + 1})</span>
              </button>
            )}
            <button
              onClick={() => resetPerformersToLastSet(selectedPerformerIds)}
              title="Uncheck & reset these selected players back to their previous Set spots"
              className="px-2.5 py-1 rounded-full border text-[11px] font-bold text-amber-600 dark:text-amber-400 border-amber-500/40 hover:bg-amber-500/15 flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Uncheck / Reset</span>
            </button>
          </>
        ) : (
          <span
            className="px-3 py-1 rounded-full border text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35 whitespace-nowrap"
            title="Move these players to a new spot first (drag them or click a Shape) so they have a destination to animate to!"
          >
            Drag these {selectedList.length} (or pick a Shape) first!
          </span>
        ))}

      {/* Save Current Selection as Reusable Named Squad (1-click chip + Timeline Lane!) */}
      {showSquadInput ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (squadName.trim()) {
              createCustomSquad(squadName.trim(), selectedPerformerIds);
              setSquadName('');
              setShowSquadInput(false);
            }
          }}
          className="flex items-center gap-1 px-2 py-0.5 rounded-full border"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: '#f59e0b' }}
        >
          <Star className="w-3 h-3 text-amber-500 shrink-0" />
          <input
            type="text"
            autoFocus
            value={squadName}
            onChange={(e) => setSquadName(e.target.value)}
            placeholder="e.g. Trumpet Trio"
            className="w-28 bg-transparent outline-none text-[11px] font-bold"
            style={{ color: 'var(--text-primary)' }}
          />
          <button
            type="submit"
            className="px-2 py-0.5 rounded-full bg-amber-500 text-black text-[10px] font-extrabold cursor-pointer"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setShowSquadInput(false)}
            className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </form>
      ) : (
        <button
          onClick={() => setShowSquadInput(true)}
          title="Save these selected players as a reusable Named Squad (gets its own 1-click chip on Stage + dedicated lane in Timeline!)"
          className="px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap hover:bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/35"
        >
          <Star className="w-3 h-3" />
          <span>Save Squad</span>
        </button>
      )}

      {/* Stationary Front Pit Lock (keeps Marimba / Table Lyre / Drumset fixed during whole-band shapes!) */}
      <button
        onClick={() => togglePerformersStationary(selectedPerformerIds)}
        title="Stationary Lock: keeps these players fixed in place so they cannot be accidentally dragged or moved by whole-band shapes!"
        className="px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
        style={{
          backgroundColor: allStationary ? '#06b6d4' : 'transparent',
          borderColor: allStationary ? '#0e7490' : 'var(--border-color)',
          color: allStationary ? '#09090b' : 'var(--text-secondary)',
        }}
      >
        <Pin className="w-3 h-3" />
        <span>{allStationary ? '🔒 Locked ✓' : 'Lock / Pit'}</span>
      </button>

      {/* Quick Stationary Zone Placement (Front Pit / Back Stage / Left / Right) when locked! */}
      {allStationary && (
        <div
          className="flex items-center gap-0.5 p-0.5 rounded-full border text-[10px] font-bold"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: '#06b6d4' }}
          title="Move these stationary instruments to Front Pit, Back Stage, Left Wing, or Right Wing"
        >
          {(
            [
              ['front', 'Front Pit'],
              ['back', 'Back'],
              ['left', 'L'],
              ['right', 'R'],
            ] as const
          ).map(([z, lbl]) => {
            const active = (selectedList[0]?.stationaryZone ?? 'front') === z;
            return (
              <button
                key={z}
                onClick={() => placeStationaryPerformersInZone(selectedPerformerIds, z)}
                className="px-2 py-0.5 rounded-full cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? '#06b6d4' : 'transparent',
                  color: active ? '#09090b' : 'var(--text-secondary)',
                }}
              >
                {lbl}
              </button>
            );
          })}
          <span className="w-px h-3 mx-0.5" style={{ backgroundColor: 'var(--border-color)' }} />
          <select
            defaultValue=""
            onChange={(e) => {
              const val = e.target.value as '1-row' | '2-row' | 'arc' | '2-row-arc' | 'split-aisle' | '';
              if (!val) return;
              const z = selectedList[0]?.stationaryZone === 'back' ? 'back' : 'front';
              arrangePitSectionLayout(val, z, 'normal');
              e.target.value = '';
            }}
            className="bg-transparent outline-none cursor-pointer px-1 text-[10px] font-extrabold text-cyan-500"
            title="Apply a 1-click Pit Section arrangement to all stationary Pit instruments!"
          >
            <option value="" disabled style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}>
              Pit Layout ▾
            </option>
            <option value="1-row" style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}>
              1-Row Straight
            </option>
            <option value="2-row" style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}>
              2-Row Parallel
            </option>
            <option value="arc" style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}>
              Curved Arc
            </option>
            <option value="2-row-arc" style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}>
              2-Row Arc (DLC)
            </option>
            <option value="split-aisle" style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}>
              Split Center Aisle
            </option>
          </select>
        </div>
      )}

      {/* Rehearsal Attendance: Mark Absent (Hole) / Present Toggle */}
      <button
        onClick={() => togglePerformersAbsent(selectedPerformerIds)}
        title="Rehearsal Attendance: mark absent today so they show as a dashed HOLE on stage without deleting their drill!"
        className="px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
        style={{
          backgroundColor: allAbsent ? '#f59e0b' : 'transparent',
          borderColor: allAbsent ? '#b45309' : 'var(--border-color)',
          color: allAbsent ? '#09090b' : 'var(--text-secondary)',
        }}
      >
        <UserX className="w-3 h-3" />
        <span>{allAbsent ? 'Absent Hole ✓' : 'Absent'}</span>
      </button>

      {/* Deselect */}
      <button
        onClick={clearSelection}
        title="Clear selection (Esc)"
        className="p-1 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
        aria-label="Clear selection"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
