import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  FlipHorizontal2,
  RotateCw,
  RotateCcw,
  AlignHorizontalJustifyCenter,
  AlignVerticalJustifyCenter,
  Maximize2,
  Minimize2,
  Type,
  Trash2,
  Play,
  Pause,
  ArrowLeftRight,
  Compass,
  RotateCcw as ResetIcon,
  Copy,
  ClipboardPaste,
  Columns2,
} from 'lucide-react';
import {
  JiggyDiceIcon,
  JiggySelectIcon,
  JiggyShapesIcon,
  JiggySnakeIcon,
  JiggyToolsIcon,
} from './JiggyIcons';
import { useBandStore } from '../store/useBandStore';
import {
  computeBandFacing,
  computeCountermarch,
  computeFollowTheLeader,
  computeFormationPreset,
  computeGateTurn,
  computeRandomChoreo,
  computeSnakeFormation,
  computeTextFormation,
  flipPerformers,
  generateSnakePresetPath,
  rotatePerformers,
  scalePerformersSpacing,
  transformPerformers,
  type BandFacingMode,
  type FormationPresetId,
  type RandomChoreoOptions,
  type SnakePresetId,
} from '../utils/formations';

type DockTab = 'shapes' | 'snake' | 'random' | 'tools';

const PRESET_CARDS: Array<{ id: FormationPresetId; label: string; icon: string }> = [
  { id: 'block', label: 'Block', icon: '⊞' },
  { id: 'arc', label: 'Arc', icon: '⌒' },
  { id: 'circle', label: 'Circle', icon: '○' },
  { id: 'v-shape', label: 'V-Wedge', icon: '∨' },
  { id: 'diamond', label: 'Diamond', icon: '◇' },
  { id: 'diagonal', label: 'Diagonal', icon: '╱' },
  { id: 'company-front', label: 'Front Line', icon: '━' },
  { id: 'star', label: '5-Star', icon: '★' },
  { id: 'heart', label: 'Heart', icon: '♥' },
  { id: 'spiral', label: 'Spiral', icon: '◎' },
  { id: 'x-cross', label: 'X-Cross', icon: '✕' },
  { id: 'crown', label: 'Crown', icon: '♛' },
  { id: 'crescent', label: 'Crescent', icon: '☾' },
  { id: 'infinity', label: 'Infinity', icon: '∞' },
];

const SNAKE_PRESETS: Array<{ id: SnakePresetId; label: string }> = [
  { id: 's-curve', label: 'S-Curve' },
  { id: 'spiral-coil', label: 'Spiral Coil' },
  { id: 'figure-8', label: 'Figure-8' },
  { id: 'zigzag', label: 'Zig-Zag' },
];

const BAND_FACING_OPTIONS: Array<{ mode: BandFacingMode; label: string }> = [
  { mode: 'front', label: 'Front ↓' },
  { mode: 'back', label: 'Back ↑' },
  { mode: 'left', label: 'Left ←' },
  { mode: 'right', label: 'Right →' },
  { mode: 'center', label: 'Center ◎' },
  { mode: 'outward', label: 'Outward ✳' },
];

export const ChoreoDock: React.FC = () => {
  const {
    performers,
    instruments,
    selectedPerformerIds,
    venue,
    isDrawingSnake,
    snakePath,
    snakeChainIds,
    snakeSpacing,
    snakeWidth,
    followTrailIds,
    lastChoreoLabel,
    copiedSpots,
    applyFormation,
    previewFormation,
    setIsDrawingSnake,
    setSnakePath,
    connectSnakeChain,
    reverseSnakeChain,
    clearSnakeChain,
    setSnakeSpacing,
    setSnakeWidth,
    startFollowTrail,
    startFollowTrailByMode,
    straightenSelectedLine,
    reverseFollowTrail,
    finishFollowTrail,
    cancelFollowTrail,
    copySelectedSpots,
    pasteCopiedSpots,
    mirrorCloneLeftToRight,
    selectSmartGroup,
  } = useBandStore();

  const [collapsed, setCollapsed] = useState(true);
  const [tab, setTab] = useState<DockTab>('shapes');
  const [spellText, setSpellText] = useState('MARTSA');
  const [formInPlace, setFormInPlace] = useState(true);

  // Snake playback state
  const [snakeSlide, setSnakeSlide] = useState(0);
  const [isPlayingSnake, setIsPlayingSnake] = useState(false);
  const snakeSlideRef = useRef(0);

  const [randomOpts, setRandomOpts] = useState<RandomChoreoOptions>({
    groupBySection: true,
    symmetrical: true,
    frameGuard: true,
  });

  const targetPerformers = useMemo(() => {
    // Whole-band shapes automatically protect Stationary Front Pit players (Marimba / Table Lyre)!
    if (selectedPerformerIds.length === 0) return performers.filter((p) => !p.isStationary);
    const selSet = new Set(selectedPerformerIds);
    return performers.filter((p) => selSet.has(p.id));
  }, [performers, selectedPerformerIds]);

  // Continuous smooth 60fps auto-slither loop when Play Snake is active
  useEffect(() => {
    if (!isPlayingSnake || snakePath.length < 2) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      snakeSlideRef.current = (snakeSlideRef.current + dt * 0.16) % 1;
      setSnakeSlide(snakeSlideRef.current);
      const state = useBandStore.getState();
      const targets =
        state.selectedPerformerIds.length > 0
          ? state.performers.filter((p) => state.selectedPerformerIds.includes(p.id))
          : state.performers;
      const updates = computeSnakeFormation(
        state.snakePath,
        targets,
        state.venue,
        snakeSlideRef.current
      );
      state.movePerformers(updates);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlayingSnake, snakePath.length]);

  const handlePreset = (id: FormationPresetId, label: string) => {
    setIsPlayingSnake(false);
    setSnakePath([]);
    const isSubset =
      selectedPerformerIds.length > 0 && selectedPerformerIds.length < performers.length;
    const updates = computeFormationPreset(id, targetPerformers, venue, {
      inPlace: isSubset && formInPlace,
    });
    previewFormation(updates, `${label} Formation`);
  };

  const handleGroupRotate = (angleDeg: number) => {
    const updates = rotatePerformers(targetPerformers, angleDeg, venue);
    applyFormation(updates, `Rotated ${angleDeg > 0 ? `+${angleDeg}°` : `${angleDeg}°`}`);
  };

  const handleGroupScale = (factor: number, label: string) => {
    const updates = scalePerformersSpacing(targetPerformers, factor, venue);
    applyFormation(updates, label);
  };

  const handleGroupFlip = (axis: 'horizontal' | 'vertical') => {
    const updates = flipPerformers(targetPerformers, axis, venue);
    applyFormation(updates, axis === 'horizontal' ? 'Flipped Left ↔ Right' : 'Flipped Front ↕ Back');
  };

  const handleGateTurn = (pivotSide: 'left' | 'right', angleDeg: number) => {
    const updates = computeGateTurn(targetPerformers, pivotSide, angleDeg, venue);
    if (updates.length === 0) return;
    previewFormation(
      updates,
      `Gate Turn ${pivotSide === 'left' ? 'Left Pivot' : 'Right Pivot'} (${angleDeg > 0 ? `+${angleDeg}°` : `${angleDeg}°`})`
    );
  };

  const handleCountermarch = () => {
    const updates = computeCountermarch(targetPerformers, venue);
    previewFormation(updates, 'Countermarch (180° Pass-Through)');
  };

  const handleFollowTheLeader = () => {
    const updates = computeFollowTheLeader(targetPerformers, venue);
    if (updates.length === 0) return;
    previewFormation(updates, 'Follow-the-Leader (FTL)');
  };

  const handleSpellText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!spellText.trim()) return;
    setIsPlayingSnake(false);
    setSnakePath([]);
    const updates = computeTextFormation(spellText, targetPerformers, venue);
    previewFormation(updates, `Text: "${spellText.trim().toUpperCase()}"`);
  };

  const handleSnakePreset = (id: SnakePresetId, label: string) => {
    setIsPlayingSnake(false);
    const pts = generateSnakePresetPath(id, venue);
    setSnakePath(pts);
    setSnakeSlide(0);
    snakeSlideRef.current = 0;
    setIsDrawingSnake(false);
    const updates = computeSnakeFormation(pts, targetPerformers, venue, 0);
    previewFormation(updates, `Snake: ${label}`);
  };

  const handleReverseSnake = () => {
    if (snakePath.length < 2) return;
    const reversed = [...snakePath].reverse();
    setSnakePath(reversed);
    const updates = computeSnakeFormation(reversed, targetPerformers, venue, snakeSlide);
    applyFormation(updates, 'Reversed Snake Path');
  };

  const handleResetSnake = () => {
    setIsPlayingSnake(false);
    setSnakeSlide(0);
    snakeSlideRef.current = 0;
    if (snakePath.length >= 2) {
      const updates = computeSnakeFormation(snakePath, targetPerformers, venue, 0);
      applyFormation(updates, 'Reset Snake Position');
    }
  };

  const handleDeleteSnake = () => {
    setIsPlayingSnake(false);
    setIsDrawingSnake(false);
    setSnakePath([]);
    setSnakeSlide(0);
    snakeSlideRef.current = 0;
  };

  const handleSlideSnake = (val: number) => {
    setIsPlayingSnake(false);
    setSnakeSlide(val);
    snakeSlideRef.current = val;
    if (snakePath.length < 2) return;
    const updates = computeSnakeFormation(snakePath, targetPerformers, venue, val);
    useBandStore.getState().movePerformers(updates);
  };

  const handleRandomPick = () => {
    setIsPlayingSnake(false);
    setSnakePath([]);
    const result = computeRandomChoreo(targetPerformers, instruments, venue, randomOpts);
    previewFormation(result.updates, result.title);
  };

  const handleBandFacing = (mode: BandFacingMode, label: string) => {
    const updates = computeBandFacing(mode, targetPerformers, venue);
    applyFormation(updates, `Band Facing: ${label}`);
  };

  const handleTransform = (
    mode: 'mirror-x' | 'rotate-cw' | 'rotate-ccw' | 'align-h' | 'align-v' | 'spread' | 'tighten',
    label: string
  ) => {
    const updates = transformPerformers(mode, targetPerformers, venue);
    applyFormation(updates, label);
  };

  if (collapsed) {
    return (
      <div
        className="glass-panel absolute top-4 left-4 z-30 p-1.5 rounded-2xl flex flex-col items-center gap-1 select-none"
        style={{ color: 'var(--text-primary)' }}
      >
        {(
          [
            { id: 'shapes', label: 'Shapes', icon: <JiggyShapesIcon size={17} /> },
            { id: 'snake', label: 'Snake', icon: <JiggySnakeIcon size={17} /> },
            { id: 'random', label: 'Random', icon: <JiggyDiceIcon size={17} /> },
            { id: 'tools', label: 'Tools', icon: <JiggyToolsIcon size={17} /> },
          ] as Array<{ id: DockTab; label: string; icon: React.ReactNode }>
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => {
              setTab(item.id);
              setCollapsed(false);
            }}
            title={`Open ${item.label}`}
            className="w-10 h-10 rounded-xl flex flex-col items-center justify-center gap-0.5 hover:bg-black/5 dark:hover:bg-white/10 transition-all cursor-pointer"
          >
            {item.icon}
            <span className="text-[8.5px] font-bold tracking-tight opacity-75">{item.label}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <div
      className="spring-pop glass-panel absolute top-4 left-4 z-30 w-72 max-h-[calc(100%-86px)] rounded-2xl flex flex-col overflow-hidden select-none"
      style={{
        color: 'var(--text-primary)',
      }}
    >
      {/* Header */}
      <div
        className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border-color)' }}
      >
        <div className="min-w-0">
          <div className="font-mono-meta text-[10px] font-bold uppercase tracking-wider truncate" style={{ color: 'var(--text-secondary)' }}>
            CHOREO STUDIO
          </div>
          <div className="text-[11px] font-semibold truncate">
            {selectedPerformerIds.length > 0
              ? `Editing ${selectedPerformerIds.length} Selected`
              : `All ${performers.length} Performers`}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setCollapsed(true)}
            title="Minimize Dock"
            className="p-1.5 rounded-full border cursor-pointer"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4 Clean Animated JiggyIcon Tabs */}
      <div
        className="grid grid-cols-4 p-1.5 gap-1 border-b"
        style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
      >
        {(
          [
            ['shapes', 'Shapes', JiggyShapesIcon],
            ['snake', 'Snake', JiggySnakeIcon],
            ['random', 'Random', JiggyDiceIcon],
            ['tools', 'Tools', JiggyToolsIcon],
          ] as Array<[DockTab, string, React.FC<{ size?: number }>]>
        ).map(([id, label, Icon]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => {
                setTab(id);
                if (id !== 'snake' && isDrawingSnake) setIsDrawingSnake(false);
              }}
              className="py-1.5 rounded-xl text-[10px] font-bold flex flex-col items-center gap-1 cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-color)' : 'transparent',
                color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="p-3.5 overflow-y-auto space-y-3">
        {/* === TAB 1: 14 FORMATIONS & SPELL TEXT === */}
        {tab === 'shapes' && (
          <>
            {/* Form In Place vs Center Field toggle when a subset of players is selected! */}
            {selectedPerformerIds.length > 0 && selectedPerformerIds.length < performers.length && (
              <div
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-[10px]"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>
                  Place shape:
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setFormInPlace(true)}
                    title="Build the shape right where these selected players are currently standing"
                    className="px-2 py-0.5 rounded-full font-extrabold cursor-pointer"
                    style={{
                      backgroundColor: formInPlace ? '#0284c7' : 'transparent',
                      color: formInPlace ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    In Place
                  </button>
                  <button
                    onClick={() => setFormInPlace(false)}
                    title="Center the shape in the middle of the field"
                    className="px-2 py-0.5 rounded-full font-extrabold cursor-pointer"
                    style={{
                      backgroundColor: !formInPlace ? 'var(--accent-color)' : 'transparent',
                      color: !formInPlace ? 'var(--accent-text)' : 'var(--text-secondary)',
                    }}
                  >
                    Center Field
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5">
              {PRESET_CARDS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handlePreset(p.id, p.label)}
                  className="btn-tactile px-2.5 py-2 rounded-2xl border text-left flex items-center gap-2 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <span className="text-sm leading-none w-4 text-center font-bold">
                    {p.icon}
                  </span>
                  <span className="text-[11px] font-bold truncate">{p.label}</span>
                </button>
              ))}
            </div>

            {/* Spell Text / School Initials */}
            <form
              onSubmit={handleSpellText}
              className="p-3 rounded-2xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="flex items-center gap-1.5 font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                <Type className="w-3 h-3" />
                Spell Word / Initials
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  maxLength={6}
                  value={spellText}
                  onChange={(e) => setSpellText(e.target.value.toUpperCase())}
                  placeholder="MARTSA"
                  className="w-full px-2.5 py-1.5 rounded-xl border bg-transparent text-xs font-bold uppercase outline-none"
                  style={{ borderColor: 'var(--border-color)' }}
                />
                <button
                  type="submit"
                  className="btn-tactile px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-color)',
                    color: 'var(--accent-text)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  Spell
                </button>
              </div>
            </form>
          </>
        )}

        {/* === TAB 2: FOLLOW TRAIL (EXACT S-PATH) + HEAD-TO-TAIL SNAKE CHAIN === */}
        {tab === 'snake' && (
          <div className="space-y-3">
            {/* NEW: True Follow-the-Leader ("Follow Trail") — Players STAY PUT & follow exact S-curve turns! */}
            <div
              className="p-2.5 rounded-2xl border-2 space-y-2"
              style={{
                backgroundColor:
                  followTrailIds.length >= 2 ? 'rgba(6, 182, 212, 0.12)' : 'var(--bg-card)',
                borderColor: followTrailIds.length >= 2 ? '#06b6d4' : 'var(--border-color)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                  {followTrailIds.length >= 2
                    ? `FOLLOW TRAIL (${followTrailIds.length})`
                    : 'FOLLOW TRAIL (EXACT S-PATH)'}
                </span>
                {followTrailIds.length >= 2 && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => finishFollowTrail()}
                      className="text-[10px] font-extrabold text-emerald-500 hover:underline cursor-pointer"
                    >
                      ✓ Apply
                    </button>
                    <button
                      onClick={() => cancelFollowTrail()}
                      className="text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                    >
                      Revert
                    </button>
                  </div>
                )}
              </div>

              <p className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                {followTrailIds.length >= 2
                  ? 'Drag the glowing cyan LEADER in an "S" or curve — everyone stays put and marches through the exact turns!'
                  : 'Players stay put in their current spots. Drag the Leader to draw an exact "S" and everyone follows through every turn:'}
              </p>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => startFollowTrailByMode('row')}
                  title="Connect the current Row into a Follow Trail without moving anyone until you drag the Leader"
                  className="btn-tactile py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: '#06b6d4' }}
                >
                  Connect Row
                </button>
                <button
                  onClick={() => startFollowTrailByMode('col')}
                  title="Connect the current Column into a Follow Trail without moving anyone until you drag the Leader"
                  className="btn-tactile py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: '#06b6d4' }}
                >
                  Connect Col
                </button>
                <button
                  onClick={() => startFollowTrail(selectedPerformerIds)}
                  disabled={selectedPerformerIds.length < 2}
                  className="btn-tactile py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer disabled:opacity-35"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  Selected ({selectedPerformerIds.length})
                </button>
                <button
                  onClick={() => startFollowTrail(targetPerformers.map((p) => p.id))}
                  disabled={targetPerformers.length < 2}
                  className="btn-tactile py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer disabled:opacity-35"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  Whole Band
                </button>
              </div>

              {/* Straighten Follow Trail into a crisp Row, Column, or Diagonal Line */}
              <div className="space-y-1 pt-1 border-t" style={{ borderColor: 'var(--border-color)' }}>
                <div className="font-mono-meta text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  Straighten Line ({followTrailIds.length >= 2 ? followTrailIds.length : selectedPerformerIds.length})
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    disabled={(followTrailIds.length >= 2 ? followTrailIds : selectedPerformerIds).length < 2}
                    onClick={() =>
                      straightenSelectedLine(
                        'row',
                        followTrailIds.length >= 2 ? followTrailIds : selectedPerformerIds
                      )
                    }
                    title="Straighten Follow Trail into a crisp horizontal Row"
                    className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer disabled:opacity-35 hover:border-cyan-500"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    — Row
                  </button>
                  <button
                    type="button"
                    disabled={(followTrailIds.length >= 2 ? followTrailIds : selectedPerformerIds).length < 2}
                    onClick={() =>
                      straightenSelectedLine(
                        'col',
                        followTrailIds.length >= 2 ? followTrailIds : selectedPerformerIds
                      )
                    }
                    title="Straighten Follow Trail into a crisp vertical Column"
                    className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer disabled:opacity-35 hover:border-cyan-500"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    | Col
                  </button>
                  <button
                    type="button"
                    disabled={(followTrailIds.length >= 2 ? followTrailIds : selectedPerformerIds).length < 2}
                    onClick={() =>
                      straightenSelectedLine(
                        'auto',
                        followTrailIds.length >= 2 ? followTrailIds : selectedPerformerIds
                      )
                    }
                    title="Straighten Follow Trail evenly along a diagonal/straight line"
                    className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer disabled:opacity-35 hover:border-cyan-500"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    ⟋ Line
                  </button>
                </div>
              </div>

              {followTrailIds.length >= 2 && (
                <div className="space-y-1.5">
                  <button
                    onClick={() => reverseFollowTrail()}
                    className="w-full py-1.5 rounded-xl border text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Swap Leader / Tail</span>
                  </button>
                  <button
                    onClick={() => finishFollowTrail(true)}
                    title="End the Follow Trail right here and start the next Set so every player can be assigned to their own drill!"
                    className="btn-tactile w-full py-1.5 px-2 rounded-xl text-[11px] font-extrabold cursor-pointer bg-emerald-600 text-white"
                  >
                    🔓 Stop Trail &amp; Free Band (Next Set)
                  </button>
                </div>
              )}
            </div>

            {/* 1. LIVE HEAD-TO-TAIL SNAKE CHAIN (Drag the Head & Everyone Follows!) */}
            <div
              className="p-3 rounded-2xl border space-y-2.5"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: snakeChainIds.length >= 2 ? '#10b981' : 'var(--border-color)',
              }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: snakeChainIds.length >= 2 ? '#10b981' : 'var(--text-secondary)' }}>
                  {snakeChainIds.length >= 2
                    ? `CONNECTED SNAKE (${snakeChainIds.length})`
                    : 'CONNECT HEAD → TAIL CHAIN'}
                </span>
                {snakeChainIds.length >= 2 && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => clearSnakeChain(false)}
                      title="Keep the new snake positions and disconnect"
                      className="text-[10px] font-extrabold text-emerald-500 hover:underline cursor-pointer"
                    >
                      ✓ Keep
                    </button>
                    <button
                      onClick={() => clearSnakeChain(true)}
                      title="Disconnect and return players back to their original spots"
                      className="text-[10px] font-bold text-red-500 hover:underline cursor-pointer"
                    >
                      Disconnect
                    </button>
                  </div>
                )}
              </div>

              <p className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                {snakeChainIds.length >= 2
                  ? 'Drag the green HEAD player anywhere on the field — the whole chain follows!'
                  : 'Connect players into a live chain, then drag the HEAD to steer the entire snake:'}
              </p>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => connectSnakeChain('row')}
                  className="btn-tactile py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  Connect Row
                </button>
                <button
                  onClick={() => connectSnakeChain('col')}
                  className="btn-tactile py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  Connect Col
                </button>
                <button
                  onClick={() => connectSnakeChain('selection')}
                  disabled={selectedPerformerIds.length < 2}
                  className="btn-tactile py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer disabled:opacity-35"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  Selected ({selectedPerformerIds.length})
                </button>
                <button
                  onClick={() => connectSnakeChain('all')}
                  className="btn-tactile py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  Whole Band
                </button>
              </div>

              {/* Straighten Connected Snake into a crisp Row, Column, or Diagonal Line */}
              <div className="space-y-1 pt-1 border-t" style={{ borderColor: 'var(--border-color)' }}>
                <div className="font-mono-meta text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  Straighten Snake ({snakeChainIds.length >= 2 ? snakeChainIds.length : selectedPerformerIds.length})
                </div>
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    disabled={(snakeChainIds.length >= 2 ? snakeChainIds : selectedPerformerIds).length < 2}
                    onClick={() =>
                      straightenSelectedLine(
                        'row',
                        snakeChainIds.length >= 2 ? snakeChainIds : selectedPerformerIds
                      )
                    }
                    title="Straighten Snake into a crisp horizontal Row"
                    className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer disabled:opacity-35 hover:border-emerald-500"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    — Row
                  </button>
                  <button
                    type="button"
                    disabled={(snakeChainIds.length >= 2 ? snakeChainIds : selectedPerformerIds).length < 2}
                    onClick={() =>
                      straightenSelectedLine(
                        'col',
                        snakeChainIds.length >= 2 ? snakeChainIds : selectedPerformerIds
                      )
                    }
                    title="Straighten Snake into a crisp vertical Column"
                    className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer disabled:opacity-35 hover:border-emerald-500"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    | Col
                  </button>
                  <button
                    type="button"
                    disabled={(snakeChainIds.length >= 2 ? snakeChainIds : selectedPerformerIds).length < 2}
                    onClick={() =>
                      straightenSelectedLine(
                        'auto',
                        snakeChainIds.length >= 2 ? snakeChainIds : selectedPerformerIds
                      )
                    }
                    title="Straighten Snake evenly along a diagonal/straight line"
                    className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer disabled:opacity-35 hover:border-emerald-500"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    ⟋ Line
                  </button>
                </div>
              </div>

              {/* Length (Spacing) & Width (Files Wide) Controls */}
              <div className="space-y-2 pt-1.5 border-t" style={{ borderColor: 'var(--border-color)' }}>
                <label className="block text-[11px]">
                  <div className="flex justify-between font-semibold mb-0.5">
                    <span>Length / Spacing</span>
                    <span className="font-mono-meta">{snakeSpacing.toFixed(1)} {venue.unitLabel}</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={8}
                    step={0.4}
                    value={snakeSpacing}
                    onChange={(e) => setSnakeSpacing(Number(e.target.value))}
                    className="w-full accent-[var(--accent-color)]"
                  />
                </label>

                <div>
                  <div className="flex justify-between text-[11px] font-semibold mb-1">
                    <span>Snake Width (Files)</span>
                    <span className="font-mono-meta">{snakeWidth} wide</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((w) => (
                      <button
                        key={w}
                        onClick={() => setSnakeWidth(w)}
                        className="py-1 rounded-lg border text-[11px] font-bold cursor-pointer"
                        style={{
                          backgroundColor: snakeWidth === w ? 'var(--accent-color)' : 'var(--bg-panel)',
                          color: snakeWidth === w ? 'var(--accent-text)' : 'var(--text-primary)',
                          borderColor: snakeWidth === w ? 'var(--border-strong)' : 'var(--border-color)',
                        }}
                      >
                        {w}x
                      </button>
                    ))}
                  </div>
                </div>

                {snakeChainIds.length >= 2 && (
                  <button
                    onClick={reverseSnakeChain}
                    className="w-full py-1.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Swap Head ↔ Tail
                  </button>
                )}
              </div>
            </div>

            {/* 2. Draw Custom Curve OR Instant Curves */}
            <button
              onClick={() => {
                setIsPlayingSnake(false);
                setIsDrawingSnake(!isDrawingSnake);
              }}
              className="btn-tactile w-full py-2 px-3 rounded-2xl border-2 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              style={{
                backgroundColor: isDrawingSnake ? '#facc15' : 'var(--accent-color)',
                color: isDrawingSnake ? '#09090b' : 'var(--accent-text)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <JiggySnakeIcon size={17} />
              <span>{isDrawingSnake ? 'Drawing... (Drag on Field)' : 'Draw Custom Path'}</span>
            </button>

            <div>
              <div className="font-mono-meta text-[10px] font-bold uppercase tracking-wider mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Quick Snake Curves
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SNAKE_PRESETS.map((sp) => (
                  <button
                    key={sp.id}
                    onClick={() => handleSnakePreset(sp.id, sp.label)}
                    className="btn-tactile py-2 px-2.5 rounded-xl border text-[11px] font-bold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>

            {snakePath.length >= 2 && (
              <div
                className="p-3 rounded-2xl border space-y-2.5"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                }}
              >
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setIsPlayingSnake((p) => !p)}
                    className="btn-tactile flex-1 py-1.5 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: isPlayingSnake ? '#10b981' : 'var(--accent-color)',
                      color: '#ffffff',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    {isPlayingSnake ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{isPlayingSnake ? 'Pause' : 'Slither Play'}</span>
                  </button>
                  <button
                    onClick={handleReverseSnake}
                    title="Reverse Snake Direction"
                    className="p-2 rounded-xl border cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
                    <span>Slide Along Path</span>
                    <span className="font-mono-meta">{Math.round(snakeSlide * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.99}
                    step={0.01}
                    value={snakeSlide}
                    onChange={(e) => handleSlideSnake(Number(e.target.value))}
                    className="w-full accent-[var(--accent-color)]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    onClick={handleResetSnake}
                    className="py-1.5 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    <ResetIcon className="w-3 h-3" />
                    Reset
                  </button>
                  <button
                    onClick={handleDeleteSnake}
                    className="py-1.5 rounded-xl border border-red-500/40 text-[11px] font-bold text-red-500 hover:bg-red-500/15 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete Line
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* === TAB 3: RANDOM CHOREO PICKER & SAVED CUSTOM CHOREOS === */}
        {tab === 'random' && (
          <div className="space-y-3">
            <div className="space-y-1.5">
              {(
                [
                  ['groupBySection', 'Keep Sections Grouped'],
                  ['symmetrical', 'Symmetrical Left ↔ Right'],
                  ['frameGuard', 'Frame Guard on Wings'],
                ] as Array<[keyof RandomChoreoOptions, string]>
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between p-2 rounded-xl border text-[11px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={randomOpts[key]}
                    onChange={(e) =>
                      setRandomOpts((prev) => ({ ...prev, [key]: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[var(--accent-color)] cursor-pointer"
                  />
                </label>
              ))}
            </div>

            <button
              onClick={handleRandomPick}
              className="btn-tactile w-full py-2.5 px-4 rounded-2xl border-2 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-color)',
                color: 'var(--accent-text)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <JiggyDiceIcon size={17} />
              <span>Pick Random Choreo!</span>
            </button>

            {lastChoreoLabel && (
              <div
                className="p-2 rounded-xl border text-[10px] text-center font-medium"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-secondary)',
                }}
              >
                Last: <strong style={{ color: 'var(--text-primary)' }}>{lastChoreoLabel}</strong>
              </div>
            )}
          </div>
        )}

        {/* === TAB 4: SMART ROW/COL SELECT, TRANSFORM, MANEUVERS & FACING === */}
        {tab === 'tools' && (
          <div className="space-y-3">
            {/* Group Transform Box: Rotate, Interval Spacing & Flip */}
            <div
              className="p-2.5 rounded-2xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Transform Group (Rotate · Spacing · Flip)
              </div>
              <div className="grid grid-cols-6 gap-1">
                {[-90, -45, -15, 15, 45, 90].map((deg) => (
                  <button
                    key={deg}
                    onClick={() => handleGroupRotate(deg)}
                    title={`Rotate selected group ${deg > 0 ? `+${deg}°` : `${deg}°`} in place`}
                    className="py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    {deg > 0 ? `+${deg}°` : `${deg}°`}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => handleGroupScale(0.85, 'Tightened Spacing (-15%)')}
                  className="py-1.5 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Tighter (−15%)
                </button>
                <button
                  onClick={() => handleGroupScale(1.18, 'Widened Spacing (+18%)')}
                  className="py-1.5 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Wider (+18%)
                </button>
                <button
                  onClick={() => handleGroupFlip('horizontal')}
                  className="py-1.5 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Flip In-Place ↔
                </button>
                <button
                  onClick={() => handleGroupFlip('vertical')}
                  className="py-1.5 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Flip In-Place ↕
                </button>
              </div>
            </div>

            {/* True Marching Band Maneuvers */}
            <div
              className="p-2.5 rounded-2xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Marching Band Maneuvers
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => handleGateTurn('left', -90)}
                  title="Pins the leftmost player and swings the whole line 90° like a gate!"
                  className="py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer hover:opacity-85"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  ↶ Gate Turn L
                </button>
                <button
                  onClick={() => handleGateTurn('right', 90)}
                  title="Pins the rightmost player and swings the whole line 90° like a gate!"
                  className="py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer hover:opacity-85"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  ↷ Gate Turn R
                </button>
                <button
                  onClick={handleCountermarch}
                  title="Reverses front-to-back ranks and flips facing 180° (classic marching countermarch)"
                  className="py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer hover:opacity-85"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  ⇅ Countermarch
                </button>
                <button
                  onClick={handleFollowTheLeader}
                  title="Lines selected players up single-file in the leader's exact footsteps (2-step spacing)"
                  className="py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer hover:opacity-85"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  ⇢ Follow Leader
                </button>
              </div>
            </div>

            {/* Smart Auto-Select Rows / Columns / Halves */}
            <div
              className="p-2.5 rounded-2xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="flex items-center gap-1.5 font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                <JiggySelectIcon size={14} />
                Auto-Select Rows &amp; Columns
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ['front-row', 'Front Row'],
                    ['back-row', 'Back Row'],
                    ['left-half', 'Left Half'],
                    ['right-half', 'Right Half'],
                    ['odd-col', 'Odd Cols'],
                    ['even-col', 'Even Cols'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    onClick={() => selectSmartGroup(mode)}
                    className="py-1.5 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Band Facing POV */}
            <div
              className="p-2.5 rounded-2xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="flex items-center gap-1.5 font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                <Compass className="w-3 h-3" />
                Change Band Facing POV
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {BAND_FACING_OPTIONS.map((opt) => (
                  <button
                    key={opt.mode}
                    onClick={() => handleBandFacing(opt.mode, opt.label)}
                    className="py-1.5 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Precision Transforms */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => handleTransform('mirror-x', 'Mirror Left ↔ Right')}
                className="btn-tactile col-span-2 p-2 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                Mirror Left ↔ Right
              </button>

              <button
                onClick={() => mirrorCloneLeftToRight()}
                title="Takes players on the left half of the field and mirrors their exact spots onto the right half"
                className="btn-tactile col-span-2 p-2 rounded-2xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent-color)',
                  color: 'var(--accent-text)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <Columns2 className="w-3.5 h-3.5" />
                Mirror-Clone Left → Right
              </button>

              <button
                onClick={() => copySelectedSpots()}
                title="Copy the relative shape/spacing of your selected performers"
                className="btn-tactile p-2 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
              <button
                onClick={() => pasteCopiedSpots()}
                disabled={copiedSpots.length === 0}
                title="Paste copied formation shape onto your current selection"
                className="btn-tactile p-2 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-35"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Paste
              </button>

              <button
                onClick={() => handleTransform('rotate-ccw', 'Rotate -15°')}
                className="btn-tactile p-2 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                -15°
              </button>
              <button
                onClick={() => handleTransform('rotate-cw', 'Rotate +15°')}
                className="btn-tactile p-2 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
              >
                <RotateCw className="w-3.5 h-3.5" />
                +15°
              </button>

              <button
                onClick={() => handleTransform('align-h', 'Align Horizontal')}
                className="btn-tactile p-2 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
              >
                <AlignHorizontalJustifyCenter className="w-3.5 h-3.5" />
                Align Row
              </button>
              <button
                onClick={() => handleTransform('align-v', 'Align Vertical')}
                className="btn-tactile p-2 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
              >
                <AlignVerticalJustifyCenter className="w-3.5 h-3.5" />
                Align Col
              </button>

              <button
                onClick={() => handleTransform('spread', 'Spread Spacing')}
                className="btn-tactile p-2 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                Spread
              </button>
              <button
                onClick={() => handleTransform('tighten', 'Tighten Spacing')}
                className="btn-tactile p-2 rounded-2xl border text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Tighten
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
