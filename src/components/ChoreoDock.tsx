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
  Upload,
  X,
  Flag,
  Image as ImageIcon,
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
  computeInterlockingCrossThrough,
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
  type PassThroughZone,
  type RandomChoreoOptions,
  type SnakePresetId,
} from '../utils/formations';
import {
  classifySoundFamily,
  clusterPerformersInPlace,
  computeCustomSoundZones,
  computeSectionWaveTiming,
  computeSoundLayoutPreset,
  DEFAULT_ZONE_ASSIGNMENTS,
  FIELD_ZONE_LABELS,
  SOUND_FAMILIES,
  SOUND_LAYOUT_PRESETS,
  type CustomZoneAssignment,
  type FieldZoneId,
  type GatherShapeId,
  type InstrumentSortStyle,
  type SectionWaveMode,
  type SoundFamilyId,
  type SoundLayoutPresetId,
  type ZoneSpacingMode,
  type ZoneSubShape,
} from '../utils/acousticStaging';
import { martsaGuard } from '../utils/martsaGuard';
import { SavedChoreoLibraryCard } from './SavedChoreoLibraryCard';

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
    props,
    addProp,
    flagImageUrl,
    setFlagImageUrl,
    backdropImageUrl,
    setBackdropImageUrl,
    instruments,
    sets,
    activeSetId,
    selectedPerformerIds,
    venue,
    setPerformersTiming,
    setPerformersAction,
    gatherOptions,
    gatherMoveStyle,
    setGatherOptions,
    setGatherMoveStyle,
    gatherSelectedAt,
    isPickingGatherSpot,
    setIsPickingGatherSpot,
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
    applyFollowTrailCurve,
    applySnakePassThrough,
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
  const [groupByInstrument, setGroupByInstrument] = useState(true);
  const [sortStyle, setSortStyle] = useState<InstrumentSortStyle>('front-to-back');
  const [zoneAssignments, setZoneAssignments] = useState<Record<SoundFamilyId, CustomZoneAssignment>>(
    () => ({ ...DEFAULT_ZONE_ASSIGNMENTS })
  );
  const [zoneSpacing, setZoneSpacing] = useState<ZoneSpacingMode>('normal');
  const [passZone, setPassZone] = useState<PassThroughZone>('center');
  const [passReverse, setPassReverse] = useState(false);

  const instMap = useMemo(() => new Map(instruments.map((i) => [i.id, i])), [instruments]);
  const activeSet = useMemo(
    () => sets.find((s) => s.id === activeSetId) ?? sets[0],
    [sets, activeSetId]
  );

  // Count players in each acoustic voice family for the Whiteboard Field Zone Mapper
  const familyCounts = useMemo(() => {
    const counts: Record<SoundFamilyId, number> = {
      'lead-brass': 0,
      'mid-brass': 0,
      'low-brass': 0,
      woodwinds: 0,
      percussion: 0,
      guard: 0,
    };
    for (const p of performers) {
      if (p.isStationary) continue;
      counts[classifySoundFamily(p, instMap)]++;
    }
    return counts;
  }, [performers, instMap]);

  // Snake playback state
  const [snakeSlide, setSnakeSlide] = useState(0);
  const [isPlayingSnake, setIsPlayingSnake] = useState(false);
  const snakeSlideRef = useRef(0);

  const [randomOpts, setRandomOpts] = useState<RandomChoreoOptions>({
    groupBySection: true,
    symmetrical: true,
    frameGuard: true,
  });

  const flagFileRef = useRef<HTMLInputElement>(null);
  const backdropFileRef = useRef<HTMLInputElement>(null);

  const handleUploadStageArt = (file: File, kind: 'flag' | 'backdrop') => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const maxSide = kind === 'backdrop' ? 1024 : 512;
        const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        const outUrl = ctx ? (ctx.drawImage(img, 0, 0, w, h), c.toDataURL('image/png')) : src;
        if (kind === 'flag') {
          setFlagImageUrl(outUrl);
          martsaGuard.notify({
            tag: 'FLAG DESIGN APPLIED',
            title: 'Updated Color Guard silk flags in 3D',
            tone: 'success',
          });
        } else {
          setBackdropImageUrl(outUrl);
          const hasBackdrop = props.some(
            (pr) => pr.type === 'backdrop' || pr.type === 'banner' || pr.label.toLowerCase().includes('backdrop')
          );
          if (!hasBackdrop) {
            addProp('backdrop', 'Show Backdrop');
          }
          martsaGuard.notify({
            tag: 'BACKDROP APPLIED',
            title: 'Updated 3D Competition Backdrop wall',
            description: hasBackdrop
              ? 'Applied your artwork to the Backdrop prop.'
              : 'Auto-placed a 3D Backfield Backdrop wall with your artwork!',
            tone: 'success',
          });
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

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
      clusterByInstrument: groupByInstrument,
      sortStyle,
      instMap,
    });
    previewFormation(
      updates,
      `${label}${groupByInstrument ? ' (Grouped by Sound)' : ' Formation'}`
    );
  };

  const handleSoundLayout = (presetId: SoundLayoutPresetId, label: string) => {
    setIsPlayingSnake(false);
    setSnakePath([]);
    const updates = computeSoundLayoutPreset(presetId, targetPerformers, instMap, venue);
    if (updates.length === 0) return;
    applyFormation(updates, `Sound Layout: ${label}`);
    martsaGuard.notify({
      tag: 'SOUND LAYOUT',
      title: `Applied "${label}"`,
      description: 'Same instruments clustered into balanced acoustic zones.',
      tone: 'success',
      actionLabel: 'Undo',
      onAction: () => useBandStore.getState().undo(),
    });
  };

  const handleClusterInPlace = () => {
    const updates = clusterPerformersInPlace(targetPerformers, instMap, sortStyle);
    if (updates.length === 0) return;
    applyFormation(updates, `Clustered Same Instruments (${sortStyle})`);
    martsaGuard.notify({
      tag: 'CLUSTERED IN PLACE',
      title: `Grouped ${updates.length} players by instrument`,
      description: 'Kept every dot of your shape — only swapped who stands where!',
      tone: 'success',
      actionLabel: 'Undo',
      onAction: () => useBandStore.getState().undo(),
    });
  };

  const handleApplyCustomZones = () => {
    const updates = computeCustomSoundZones(
      targetPerformers,
      instMap,
      zoneAssignments,
      zoneSpacing,
      venue
    );
    if (updates.length === 0) return;
    applyFormation(updates, 'Custom Field Sound Zones');
    martsaGuard.notify({
      tag: 'SOUND ZONES APPLIED',
      title: `Placed ${updates.length} players into custom zones`,
      tone: 'success',
      actionLabel: 'Undo',
      onAction: () => useBandStore.getState().undo(),
    });
  };

  const handleSectionWave = (mode: SectionWaveMode, label: string) => {
    const counts = activeSet?.counts || 16;
    const timingMap = computeSectionWaveTiming(targetPerformers, instMap, mode, counts, venue);
    const buckets = new Map<number, string[]>();
    for (const [id, cfg] of timingMap.entries()) {
      const sf = cfg.startFrac ?? 0;
      const list = buckets.get(sf) ?? [];
      list.push(id);
      buckets.set(sf, list);
    }
    for (const [startFrac, ids] of buckets.entries()) {
      setPerformersTiming(ids, { startFrac, endFrac: 1 });
    }
    martsaGuard.notify({
      tag: 'SECTION WAVE',
      title: `Applied "${label}" timing`,
      description: 'Preview on 03 Timeline or 04 Player POV to watch sections enter in waves!',
      tone: 'info',
    });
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
    // Connect everyone directly into Follow Trail along this exact curve!
    applyFollowTrailCurve(
      targetPerformers.map((p) => p.id),
      pts,
      label
    );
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

            {/* Group Same Instruments Switch (applies to all 14 shapes + Cluster In Place!) */}
            <div
              className="p-2.5 rounded-2xl border space-y-2"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold">Group Same Instruments</span>
                <button
                  type="button"
                  onClick={() => setGroupByInstrument((v) => !v)}
                  className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: groupByInstrument ? '#10b981' : 'var(--bg-panel)',
                    color: groupByInstrument ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {groupByInstrument ? 'ON' : 'OFF'}
                </button>
              </div>
              {groupByInstrument && (
                <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setSortStyle('front-to-back')}
                    className="py-1 rounded-lg border cursor-pointer"
                    style={{
                      backgroundColor: sortStyle === 'front-to-back' ? 'var(--accent-color)' : 'var(--bg-panel)',
                      borderColor: sortStyle === 'front-to-back' ? 'var(--accent-color)' : 'var(--border-color)',
                      color: sortStyle === 'front-to-back' ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    Front → Back
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortStyle('left-to-right')}
                    className="py-1 rounded-lg border cursor-pointer"
                    style={{
                      backgroundColor: sortStyle === 'left-to-right' ? 'var(--accent-color)' : 'var(--bg-panel)',
                      borderColor: sortStyle === 'left-to-right' ? 'var(--accent-color)' : 'var(--border-color)',
                      color: sortStyle === 'left-to-right' ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    Left → Right
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={handleClusterInPlace}
                disabled={targetPerformers.length < 2}
                title="Keep your current formation's exact dots — just swap players so same instruments stand together!"
                className="btn-tactile w-full py-1.5 px-2.5 rounded-xl border text-[11px] font-extrabold cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                Cluster Same Instruments Here
              </button>
            </div>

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

            {/* 1-Click Musical Moment Cards (Formation + Facing + 3D Body Visuals in ONE click!) */}
            <div
              className="p-2.5 rounded-2xl border space-y-2"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono-meta text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  ★ Musical Moments (1-Click)
                </span>
                <span className="text-[9px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Shape + Cues
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={targetPerformers.length === 0}
                  onClick={() => {
                    const updates = computeFormationPreset(
                      'arc',
                      targetPerformers,
                      venue,
                      {
                        clusterByInstrument: true,
                        instMap,
                        sortStyle: 'front-to-back',
                      }
                    );
                    previewFormation(updates, '★ Musical Impact Hit (Arc + Visuals)');
                    const brassWinds = targetPerformers
                      .filter((p) => {
                        const c = instMap.get(p.instrumentId)?.category;
                        return c === 'brass' || c === 'woodwinds';
                      })
                      .map((p) => p.id);
                    const guard = targetPerformers
                      .filter((p) => instMap.get(p.instrumentId)?.category === 'colorguard')
                      .map((p) => p.id);
                    const maj = targetPerformers
                      .filter((p) => instMap.get(p.instrumentId)?.category === 'majorettes')
                      .map((p) => p.id);
                    if (brassWinds.length > 0) setPerformersAction(brassWinds, 'Horns Up');
                    if (guard.length > 0) setPerformersAction(guard, 'Flag Toss');
                    if (maj.length > 0) setPerformersAction(maj, 'Baton Twirl');
                  }}
                  title="Expand into an acoustic power arc with Horns Up, Flag Toss & Baton Twirl!"
                  className="btn-tactile px-2 py-1.5 rounded-xl border text-left cursor-pointer disabled:opacity-40 hover:border-amber-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="text-[10.5px] font-extrabold leading-tight">★ Impact Hit</div>
                  <div className="text-[9px] opacity-65 truncate">Arc + Horns/Flags</div>
                </button>

                <button
                  type="button"
                  disabled={targetPerformers.length === 0}
                  onClick={() => {
                    const updates = computeSoundLayoutPreset('percussion-corner', targetPerformers, instMap, venue);
                    applyFormation(updates, '🥁 Drum Break Corner Feature');
                    const perc = targetPerformers
                      .filter((p) => instMap.get(p.instrumentId)?.category === 'percussion')
                      .map((p) => p.id);
                    const rest = targetPerformers
                      .filter((p) => instMap.get(p.instrumentId)?.category !== 'percussion')
                      .map((p) => p.id);
                    if (perc.length > 0) setPerformersAction(perc, 'High Step');
                    if (rest.length > 0) setPerformersAction(rest, 'Hold');
                  }}
                  title="Las Piñas style: Battery breaks out front-right while hornline frames behind!"
                  className="btn-tactile px-2 py-1.5 rounded-xl border text-left cursor-pointer disabled:opacity-40 hover:border-amber-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="text-[10.5px] font-extrabold leading-tight">🥁 Drum Break</div>
                  <div className="text-[9px] opacity-65 truncate">Battery front box</div>
                </button>

                <button
                  type="button"
                  disabled={targetPerformers.length === 0}
                  onClick={() => {
                    const byY = [...targetPerformers].sort((a, b) => b.y - a.y);
                    const third = Math.max(1, Math.ceil(byY.length / 3));
                    const front = byY.slice(0, third).map((p) => p.id);
                    const mid = byY.slice(third, third * 2).map((p) => p.id);
                    const back = byY.slice(third * 2).map((p) => p.id);
                    if (front.length > 0) setPerformersAction(front, 'Kneel');
                    if (mid.length > 0) setPerformersAction(mid, 'Body Sway');
                    if (back.length > 0) setPerformersAction(back, 'Horns Up');
                    martsaGuard.notify({
                      tag: 'STREET DANCE DROP',
                      title: 'Layered Kneel + Body Sway + Horns Up',
                      description: 'Front rank kneeling, mid ranks swaying, back ranks projecting high!',
                      tone: 'success',
                    });
                  }}
                  title="Mariners' Polytechnic / JSU style: Front rank kneels, mid ranks sway, back ranks horns up!"
                  className="btn-tactile px-2 py-1.5 rounded-xl border text-left cursor-pointer disabled:opacity-40 hover:border-amber-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="text-[10.5px] font-extrabold leading-tight">🕺 Dance Drop</div>
                  <div className="text-[9px] opacity-65 truncate">Kneel + Sway wave</div>
                </button>

                <button
                  type="button"
                  disabled={targetPerformers.length < 2}
                  onClick={() => {
                    const updates = computeInterlockingCrossThrough(targetPerformers, venue);
                    previewFormation(updates, '⚡ Interlocking Cross-Through (Left ↔ Right)');
                  }}
                  title="Texas Aggie style: Left & Right halves march straight through each other on staggered zero-collision lanes!"
                  className="btn-tactile px-2 py-1.5 rounded-xl border text-left cursor-pointer disabled:opacity-40 hover:border-sky-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  <div className="text-[10.5px] font-extrabold leading-tight">⚡ Cross-Thru</div>
                  <div className="text-[9px] opacity-65 truncate">Zero-bump swap</div>
                </button>
              </div>
            </div>

            {/* Ready-Made Band Sound Layouts (1-Click Acoustic Staging!) */}
            <div
              className="p-2.5 rounded-2xl border space-y-2"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="font-mono-meta text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Band Sound Layouts ({SOUND_LAYOUT_PRESETS.length})
                </span>
                <span className="text-[9px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  1-Click
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SOUND_LAYOUT_PRESETS.map((sl) => (
                  <button
                    key={sl.id}
                    type="button"
                    onClick={() => handleSoundLayout(sl.id, sl.label)}
                    title={sl.shortHint}
                    className="btn-tactile px-2 py-1.5 rounded-xl border text-left cursor-pointer hover:border-emerald-500 transition-colors"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    <div className="text-[10.5px] font-extrabold truncate">{sl.label}</div>
                    <div
                      className="text-[9px] truncate mt-0.5"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {sl.shortHint}
                    </div>
                  </button>
                ))}
              </div>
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

            {/* 3. SNAKE PASS-THROUGH TUNNEL (March THROUGH a placed Snake Curve in any zone!) */}
            <div
              className="p-2.5 rounded-2xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400"
                >
                  Snake Pass-Through
                </span>
                <button
                  type="button"
                  onClick={() => setPassReverse((r) => !r)}
                  title="Swap Entry and Exit direction of the snake tunnel"
                  className="px-1.5 py-0.5 rounded border text-[9.5px] font-bold cursor-pointer"
                  style={{
                    backgroundColor: passReverse ? 'var(--accent-color)' : 'var(--bg-panel)',
                    borderColor: 'var(--border-color)',
                    color: passReverse ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  ⇄ {passReverse ? 'Reversed' : 'Normal'}
                </button>
              </div>
              <p className="text-[10.5px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                Place a snake curve in a zone — players stream right THROUGH the curve like a ribbon:
              </p>
              <div className="grid grid-cols-5 gap-1 text-[9.5px] font-bold">
                {(['center', 'front', 'back', 'left', 'right'] as PassThroughZone[]).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setPassZone(z)}
                    className="py-1 rounded-md border capitalize cursor-pointer"
                    style={{
                      backgroundColor: passZone === z ? 'var(--accent-color)' : 'var(--bg-panel)',
                      borderColor: passZone === z ? 'var(--accent-color)' : 'var(--border-color)',
                      color: passZone === z ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {z}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {SNAKE_PRESETS.map((sp) => (
                  <button
                    key={`pass_${sp.id}`}
                    type="button"
                    disabled={targetPerformers.length < 2}
                    onClick={() =>
                      applySnakePassThrough(
                        targetPerformers.map((p) => p.id),
                        sp.id,
                        passZone,
                        sp.label,
                        passReverse
                      )
                    }
                    className="btn-tactile py-1.5 px-2 rounded-xl border text-[10.5px] font-bold cursor-pointer disabled:opacity-35 hover:border-amber-500"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-strong)',
                    }}
                  >
                    {sp.label} Pass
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

        {/* === TAB 4: GATHER BUILDER, ZONE MAPPER, TRANSFORM, MANEUVERS & FACING === */}
        {tab === 'tools' && (
          <div className="space-y-3">
            {/* Custom Gather Group Builder (Shape, Cols/Rows, Spacing, Shortest Path & 1-Click Spot!) */}
            <div
              className="p-2.5 rounded-2xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: '#10b981',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Gather Group ({selectedPerformerIds.length > 0 ? `${selectedPerformerIds.length} Sel` : 'Select Players'})
                </span>
                <span className="text-[9px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Shortest Path
                </span>
              </div>

              {/* Gather Shape Selector */}
              <div className="grid grid-cols-3 gap-1 text-[10px] font-bold">
                {(
                  [
                    { id: 'block', label: 'Block' },
                    { id: 'line', label: 'Line' },
                    { id: 'arc', label: 'Arc' },
                    { id: 'wedge', label: 'Wedge' },
                    { id: 'circle', label: 'Circle' },
                    { id: 'diamond', label: 'Diamond' },
                  ] as Array<{ id: GatherShapeId; label: string }>
                ).map((sh) => {
                  const active = (gatherOptions.shape ?? 'block') === sh.id;
                  return (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => setGatherOptions({ shape: sh.id })}
                      className="py-1 rounded-lg border cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                        borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                        color: active ? '#ffffff' : 'var(--text-primary)',
                      }}
                    >
                      {sh.label}
                    </button>
                  );
                })}
              </div>

              {/* Exact Columns & Rows Controls (for Block / Line / Arc / Wedge) */}
              <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                <label className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                  <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>Cols</span>
                  <input
                    type="number"
                    min={0}
                    max={24}
                    value={gatherOptions.columns ?? 0}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(24, Number(e.target.value) || 0));
                      setGatherOptions({ columns: v, rows: v > 0 ? 0 : gatherOptions.rows });
                    }}
                    title="0 = Auto balanced columns"
                    className="w-10 text-right font-mono-meta font-extrabold bg-transparent outline-none"
                  />
                </label>
                <label className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                  <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>Rows</span>
                  <input
                    type="number"
                    min={0}
                    max={16}
                    value={gatherOptions.rows ?? 0}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(16, Number(e.target.value) || 0));
                      setGatherOptions({ rows: v, columns: v > 0 ? 0 : gatherOptions.columns });
                    }}
                    title="0 = Auto balanced rows"
                    className="w-10 text-right font-mono-meta font-extrabold bg-transparent outline-none"
                  />
                </label>
              </div>

              {/* Spacing Slider */}
              <label className="block text-[10px]">
                <div className="flex justify-between font-semibold mb-0.5">
                  <span style={{ color: 'var(--text-secondary)' }}>Spacing</span>
                  <span className="font-mono-meta">{(gatherOptions.spacing ?? 3).toFixed(1)} {venue.unitLabel}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={6}
                  step={0.5}
                  value={gatherOptions.spacing ?? 3}
                  onChange={(e) => setGatherOptions({ spacing: Number(e.target.value) })}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </label>

              {/* Travel Path & Instrument Grouping Toggles */}
              <div className="space-y-1 text-[10px] font-semibold">
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Shortest Path (Zero Crossings)</span>
                  <input
                    type="checkbox"
                    checked={gatherOptions.shortestPath !== false}
                    onChange={(e) => setGatherOptions({ shortestPath: e.target.checked })}
                    className="w-3.5 h-3.5 accent-emerald-500 cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between cursor-pointer">
                  <span>Keep Same Instruments Together</span>
                  <input
                    type="checkbox"
                    checked={gatherOptions.keepInstrumentsTogether !== false}
                    onChange={(e) => setGatherOptions({ keepInstrumentsTogether: e.target.checked })}
                    className="w-3.5 h-3.5 accent-emerald-500 cursor-pointer"
                  />
                </label>
              </div>

              {/* Travel Movement Style */}
              <div className="grid grid-cols-4 gap-1 text-[9.5px] font-bold">
                {(
                  [
                    { id: 'straight', label: 'Straight' },
                    { id: 'systematic', label: '90°' },
                    { id: 'arc', label: 'Arc' },
                    { id: 'ripple', label: 'Ripple' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setGatherMoveStyle(st.id)}
                    className="py-1 rounded-md border cursor-pointer"
                    style={{
                      backgroundColor: gatherMoveStyle === st.id ? '#0284c7' : 'var(--bg-panel)',
                      borderColor: gatherMoveStyle === st.id ? '#0284c7' : 'var(--border-color)',
                      color: gatherMoveStyle === st.id ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {/* 1-Click Gather Destinations */}
              <div className="grid grid-cols-3 gap-1 pt-0.5">
                {(
                  [
                    { id: 'back', label: '↑ Back' },
                    { id: 'center', label: '◎ Center' },
                    { id: 'front', label: '↓ Front' },
                    { id: 'left', label: '← Left' },
                    { id: 'right', label: '→ Right' },
                  ] as const
                ).map((spot) => (
                  <button
                    key={spot.id}
                    type="button"
                    disabled={selectedPerformerIds.length === 0}
                    onClick={() => gatherSelectedAt(spot.id)}
                    className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer disabled:opacity-35 hover:border-emerald-500"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    {spot.label}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={selectedPerformerIds.length === 0}
                  onClick={() => setIsPickingGatherSpot(!isPickingGatherSpot)}
                  className="btn-tactile py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer disabled:opacity-35"
                  style={{
                    backgroundColor: isPickingGatherSpot ? '#10b981' : 'var(--accent-color)',
                    borderColor: isPickingGatherSpot ? '#059669' : 'var(--accent-color)',
                    color: '#ffffff',
                  }}
                >
                  {isPickingGatherSpot ? 'Cancel' : '📍 Pick'}
                </button>
              </div>
            </div>

            {/* Saved Signature Moves Library */}
            <SavedChoreoLibraryCard />

            {/* Whiteboard Field Sound Zone Mapper (Pick Where Each Instrument Group Goes!) */}
            <div
              className="p-2.5 rounded-2xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="font-mono-meta text-[10px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Pick Where Each Group Goes
                </span>
                <div className="flex items-center gap-0.5 text-[9px] font-bold">
                  {(['tight', 'normal', 'wide'] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setZoneSpacing(sp)}
                      className="px-1.5 py-0.5 rounded capitalize cursor-pointer"
                      style={{
                        backgroundColor: zoneSpacing === sp ? 'var(--accent-color)' : 'transparent',
                        color: zoneSpacing === sp ? '#ffffff' : 'var(--text-secondary)',
                      }}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                {SOUND_FAMILIES.filter((f) => familyCounts[f.id] > 0).map((fam) => {
                  const cfg = zoneAssignments[fam.id];
                  return (
                    <div
                      key={fam.id}
                      className="p-1.5 rounded-xl border flex items-center justify-between gap-1.5 text-[10px]"
                      style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: fam.color }}
                        />
                        <span className="font-extrabold truncate">
                          {fam.shortLabel} ({familyCounts[fam.id]})
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <select
                          value={cfg.zone}
                          onChange={(e) =>
                            setZoneAssignments((prev) => ({
                              ...prev,
                              [fam.id]: { ...prev[fam.id], zone: e.target.value as FieldZoneId },
                            }))
                          }
                          title={`Field zone for ${fam.shortLabel}`}
                          className="px-1.5 py-0.5 rounded border text-[10px] font-bold bg-transparent outline-none cursor-pointer"
                          style={{ borderColor: 'var(--border-color)' }}
                        >
                          {(Object.keys(FIELD_ZONE_LABELS) as FieldZoneId[]).map((z) => (
                            <option
                              key={z}
                              value={z}
                              style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                            >
                              {FIELD_ZONE_LABELS[z]}
                            </option>
                          ))}
                        </select>
                        <select
                          value={cfg.subShape}
                          onChange={(e) =>
                            setZoneAssignments((prev) => ({
                              ...prev,
                              [fam.id]: { ...prev[fam.id], subShape: e.target.value as ZoneSubShape },
                            }))
                          }
                          title={`Mini-shape for ${fam.shortLabel}`}
                          className="px-1 py-0.5 rounded border text-[10px] font-semibold bg-transparent outline-none cursor-pointer"
                          style={{ borderColor: 'var(--border-color)' }}
                        >
                          {(['block', 'arc', 'line', 'wedge'] as const).map((sh) => (
                            <option
                              key={sh}
                              value={sh}
                              style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                            >
                              {sh[0].toUpperCase() + sh.slice(1)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleApplyCustomZones}
                disabled={targetPerformers.length === 0}
                className="btn-tactile w-full py-1.5 rounded-xl text-[11px] font-extrabold cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
              >
                Apply Group Zones
              </button>
            </div>

            {/* Wave by Section Choreography Timing */}
            <div
              className="p-2.5 rounded-2xl border space-y-1.5"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div
                className="font-mono-meta text-[10px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-secondary)' }}
              >
                Wave Move by Section
              </div>
              <div className="grid grid-cols-3 gap-1 text-[10px] font-extrabold">
                <button
                  type="button"
                  onClick={() => handleSectionWave('melody-first', 'Melody → Harmony → Bass')}
                  title="Lead melody moves first, followed by harmony, bass, and guard in waves"
                  className="btn-tactile py-1.5 px-1 rounded-lg border cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Melody 1st
                </button>
                <button
                  type="button"
                  onClick={() => handleSectionWave('drums-first', 'Drums → Brass → Winds')}
                  title="Percussion moves first, driving Brass and Woodwinds behind them"
                  className="btn-tactile py-1.5 px-1 rounded-lg border cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Drums 1st
                </button>
                <button
                  type="button"
                  onClick={() => handleSectionWave('center-out', 'Center 50 → Outward')}
                  title="Center 50-yard sections move first, outer wings follow"
                  className="btn-tactile py-1.5 px-1 rounded-lg border cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Center Out
                </button>
              </div>
            </div>

            {/* Stage Visual Designs: Separate Color Guard Flag Silk & 3D Backdrop Wall Uploads */}
            <div
              className="p-2.5 rounded-2xl border space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <div className="font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Stage Designs (Flags &amp; Backdrop)
              </div>

              <input
                ref={flagFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadStageArt(f, 'flag');
                  e.target.value = '';
                }}
              />
              <input
                ref={backdropFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadStageArt(f, 'backdrop');
                  e.target.value = '';
                }}
              />

              {/* 1. Color Guard Flag Silk Design */}
              <div
                className="flex items-center gap-2 p-1.5 rounded-xl border"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
              >
                <div
                  className="w-9 h-7 rounded-md border overflow-hidden flex items-center justify-center shrink-0"
                  style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
                >
                  {flagImageUrl ? (
                    <img src={flagImageUrl} alt="Flag Design" className="w-full h-full object-cover" />
                  ) : (
                    <Flag className="w-3.5 h-3.5 text-purple-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-extrabold leading-tight truncate">Color Guard Flags</div>
                  <div className="text-[9px] truncate" style={{ color: 'var(--text-secondary)' }}>
                    {flagImageUrl ? 'Custom silk active' : 'Custom silk artwork'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => flagFileRef.current?.click()}
                  className="px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:border-[#E5482B] shrink-0"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
                >
                  <Upload className="w-3 h-3" />
                  <span>{flagImageUrl ? 'Edit' : 'Upload'}</span>
                </button>
                {flagImageUrl && (
                  <button
                    type="button"
                    onClick={() => setFlagImageUrl(undefined)}
                    title="Reset Color Guard flags to solid color"
                    className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* 2. Competition Backdrop Wall Design */}
              <div
                className="flex items-center gap-2 p-1.5 rounded-xl border"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
              >
                <div
                  className="w-9 h-7 rounded-md border overflow-hidden flex items-center justify-center shrink-0"
                  style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
                >
                  {backdropImageUrl ? (
                    <img src={backdropImageUrl} alt="Backdrop Design" className="w-full h-full object-cover" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 text-sky-500" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] font-extrabold leading-tight truncate">Show Backdrop</div>
                  <div className="text-[9px] truncate" style={{ color: 'var(--text-secondary)' }}>
                    {backdropImageUrl ? '3D wall art active' : 'Backfield wall banner'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => backdropFileRef.current?.click()}
                  className="px-2 py-1 rounded-lg border text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:border-[#E5482B] shrink-0"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
                >
                  <Upload className="w-3 h-3" />
                  <span>{backdropImageUrl ? 'Edit' : 'Upload'}</span>
                </button>
                {backdropImageUrl && (
                  <button
                    type="button"
                    onClick={() => setBackdropImageUrl(undefined)}
                    title="Remove Backdrop artwork"
                    className="p-1 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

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
