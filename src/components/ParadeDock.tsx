import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Flag,
  Footprints,
  ListOrdered,
  Wrench,
  Undo2,
  Redo2,
  Upload,
  X,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { SECTION_COLORS, SECTION_LABELS } from '../data/instruments';
import { PARADE_FORMATIONS, sortPerformersForParade } from '../utils/paradeFormations';
import { martsaGuard } from '../utils/martsaGuard';
import { SavedChoreoLibraryCard } from './SavedChoreoLibraryCard';
import type { ParadeFormationId, ParadeStreetWidth, SectionCategory } from '../types/band';

/**
 * Dedicated Swiss-editorial Left Studio Dock for Street Parade Mode (`drillMode === 'parade'`).
 * Focused 100% on practical, low-fatigue forward-marching street choreography:
 * - Street Width, Files Wide (4/6/8), Rank Spacing, & Pace/Fatigue Meter
 * - 7 Low-Fatigue Parade Formations & 90° Corner Wheel Turns
 * - Front → Back Parade Section Order (1-click Up/Down)
 */
export const ParadeDock: React.FC = () => {
  const {
    performers,
    instruments,
    sets,
    activeSetId,
    duplicateSet,
    updateSet,
    setInstrumentCount,
    updatePerformer,
    selectedPerformerIds,
    paradeConfig,
    updateParadeConfig,
    applyParadeFormation,
    setPerformersAction,
    movePerformers,
    straightenSelectedLine,
    startFollowTrailByMode,
    startFollowTrail,
    pushHistorySnapshot,
    undo,
    redo,
    historyPast,
    historyFuture,
    flagImageUrl,
    setFlagImageUrl,
  } = useBandStore();

  const [collapsed, setCollapsed] = useState(true);
  const [activeTab, setActiveTab] = useState<'moves' | 'order' | 'tools'>('moves');
  const [routeKm, setRouteKm] = useState<1 | 2 | 3>(2);
  const flagFileRef = useRef<HTMLInputElement>(null);
  const bannerFileRef = useRef<HTMLInputElement>(null);

  // Live Parade Block Length & Route Endurance Calculator!
  const filesWide = Math.max(1, Math.min(24, paradeConfig.filesWide || 6));
  const totalRanks = Math.max(1, Math.ceil(performers.length / filesWide));
  const rankStepM =
    paradeConfig.rankSpacing === 'tight' ? 2.55 : paradeConfig.rankSpacing === 'relaxed' ? 3.85 : 3.1;
  const blockLengthM = Math.max(0, Math.round((totalRanks - 1) * rankStepM));
  // Authentic 8-to-5 stride = 0.5715 meters per beat
  const metersPerMin = (paradeConfig.cadenceBpm || 120) * 0.5715;
  const estRouteMin = Math.max(1, Math.round((routeKm * 1000) / Math.max(1, metersPerMin)));
  const restEveryMin = paradeConfig.cadenceBpm >= 126 ? 10 : paradeConfig.cadenceBpm >= 120 ? 15 : 20;
  const activeSet = sets.find((s) => s.id === activeSetId) ?? sets[0];
  const bannerInst = instruments.find((i) => i.id.toLowerCase().includes('banner'));
  const bannerBearerCount = bannerInst
    ? performers.filter((p) => p.instrumentId === bannerInst.id).length
    : 0;

  const appendRouteBlock = (spec: {
    name: string;
    formation: ParadeFormationId;
    counts: number;
    audioMode: 'cadence' | 'rolloff' | 'song' | 'showstop';
    notes: string;
    filesOverride?: number;
    judgesStand?: 'none' | 'right' | 'left';
  }) => {
    const baseId = activeSet?.id ?? sets[sets.length - 1]?.id;
    const created = baseId ? duplicateSet(baseId) : null;
    const targetId = created?.id ?? activeSet?.id;
    if (spec.filesOverride) {
      updateParadeConfig({ filesWide: spec.filesOverride }, false);
    }
    if (spec.judgesStand) {
      updateParadeConfig({ judgesStand: spec.judgesStand }, false);
    }
    applyParadeFormation(spec.formation);
    if (targetId) {
      const bpm = paradeConfig.cadenceBpm || 120;
      const durationSeconds = Number(((spec.counts / Math.max(60, bpm)) * 60).toFixed(1));
      updateSet(targetId, {
        name: `Seg ${sets.length + (created ? 1 : 0)} · ${spec.name}`,
        counts: spec.counts,
        bpm,
        durationSeconds,
        paradeAudioMode: spec.audioMode,
        notes: spec.notes,
      });
    }
    martsaGuard.notify({
      tag: 'ROUTE SEGMENT ADDED',
      title: `${spec.name} (${spec.counts} cts)`,
      description: spec.notes,
      tone: 'success',
    });
  };

  const quickAddPlayers = (instId: string, delta: number, label: string) => {
    const cur = performers.filter((p) => p.instrumentId === instId).length;
    setInstrumentCount(instId, cur + delta);
    martsaGuard.notify({
      tag: 'AUTO-REFLOWED BLOCK',
      title: `Added +${delta} ${label} to their instrument rank`,
      description: 'Parade Block reflowed cleanly with 0 spacing overlaps.',
      tone: 'success',
    });
  };

  const handleUploadFlag = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      setFlagImageUrl(String(reader.result));
      martsaGuard.notify({
        tag: 'PARADE FLAGS',
        title: 'Applied custom Color Guard Flag silk design',
        tone: 'success',
      });
    };
    reader.readAsDataURL(file);
  };

  const applyAllFacing = (angle: number, label: string) => {
    if (performers.length === 0) return;
    pushHistorySnapshot();
    movePerformers(performers.map((p) => ({ id: p.id, x: p.x, y: p.y, facingAngle: angle })));
    martsaGuard.notify({ tag: 'PARADE FACING', title: `Band facing: ${label}`, tone: 'info' });
  };

  const paceLabel =
    paradeConfig.cadenceBpm <= 118
      ? { text: 'Relaxed Fiesta', color: '#10b981' }
      : paradeConfig.cadenceBpm <= 124
      ? { text: 'Standard Parade', color: '#0ea5e9' }
      : { text: 'Brisk DLC Pace', color: '#f59e0b' };

  const moveSection = (index: number, delta: -1 | 1) => {
    const next = [...paradeConfig.sectionOrder];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    const tmp = next[index];
    next[index] = next[target];
    next[target] = tmp;
    updateParadeConfig({ sectionOrder: next });
  };

  if (collapsed) {
    const railItems: Array<{ id: 'moves' | 'order' | 'tools'; label: string; icon: React.ReactNode }> = [
      { id: 'moves', label: 'Moves', icon: <Footprints className="w-3.5 h-3.5" /> },
      { id: 'order', label: 'Order', icon: <ListOrdered className="w-3.5 h-3.5" /> },
      { id: 'tools', label: 'Tools', icon: <Wrench className="w-3.5 h-3.5" /> },
    ];
    return (
      <div
        className="absolute top-3 left-3 z-20 w-[48px] rounded-md border p-1 flex flex-col gap-1 shadow-md select-none"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        {railItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveTab(item.id);
              setCollapsed(false);
            }}
            title={`Open Street Parade · ${item.label}`}
            className="py-1.5 px-1 rounded text-[9px] font-mono-meta font-bold uppercase flex flex-col items-center gap-0.5 cursor-pointer hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition-colors"
            style={{ color: 'var(--text-secondary)' }}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>
    );
  }

  return (
    <aside
      className="absolute top-3 left-3 bottom-14 z-20 w-[252px] rounded-md border flex flex-col overflow-hidden shadow-xl select-none"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Header */}
      <div
        className="px-3.5 py-2.5 border-b border-l-[3px] flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: 'var(--border-color)', borderLeftColor: '#f59e0b' }}
      >
        <div className="min-w-0">
          <div className="font-mono-meta text-[9px] font-extrabold uppercase tracking-widest text-amber-600 dark:text-amber-400">
            STREET PARADE STUDIO
          </div>
          <div className="text-xs font-extrabold truncate">
            {performers.length} Marchers · {paradeConfig.filesWide} Files Wide
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title="Collapse Parade Studio"
          className="p-1 rounded-lg border cursor-pointer hover:opacity-75"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Mode Tabs: Street Moves · Block Order · Tools */}
      <div
        className="grid grid-cols-3 gap-1 p-2 border-b shrink-0"
        style={{ borderColor: 'var(--border-color)' }}
      >
        {(
          [
            { id: 'moves', label: 'Moves' },
            { id: 'order', label: 'Order' },
            { id: 'tools', label: 'Tools' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className="py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer transition-colors"
            style={{
              backgroundColor: activeTab === t.id ? '#f59e0b' : 'var(--bg-card)',
              color: activeTab === t.id ? '#09090b' : 'var(--text-secondary)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Pace & Fatigue Meter */}
        <div
          className="p-2.5 rounded-xl border space-y-2"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="font-mono-meta text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              MARCHING PACE
            </span>
            <span
              className="font-mono-meta text-[9px] font-extrabold px-1.5 py-0.5 rounded"
              style={{ backgroundColor: `${paceLabel.color}22`, color: paceLabel.color }}
            >
              {paceLabel.text}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {[
              { bpm: 116, tag: '116' },
              { bpm: 120, tag: '120' },
              { bpm: 128, tag: '128' },
            ].map((p) => (
              <button
                key={p.bpm}
                type="button"
                onClick={() => updateParadeConfig({ cadenceBpm: p.bpm }, false)}
                className="py-1 rounded-lg border text-[10px] font-extrabold cursor-pointer"
                style={{
                  backgroundColor: paradeConfig.cadenceBpm === p.bpm ? 'var(--accent-color)' : 'var(--bg-panel)',
                  color: paradeConfig.cadenceBpm === p.bpm ? '#ffffff' : 'var(--text-primary)',
                  borderColor: paradeConfig.cadenceBpm === p.bpm ? 'var(--accent-color)' : 'var(--border-color)',
                }}
              >
                {p.tag} BPM
              </button>
            ))}
          </div>

          {/* Exact Live Tempo Stepper (always reflects custom BPMs like 124 BPM Sinulog!) */}
          <div className="flex items-center justify-between gap-1.5 pt-0.5">
            <span className="font-mono-meta text-[9px] uppercase font-bold" style={{ color: 'var(--text-secondary)' }}>
              Active Tempo
            </span>
            <div className="inline-flex items-center gap-1 rounded-md border px-1 py-0.5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
              <button
                type="button"
                onClick={() => updateParadeConfig({ cadenceBpm: Math.max(80, paradeConfig.cadenceBpm - 2) }, false)}
                className="px-1 text-[10px] font-black cursor-pointer hover:text-amber-500"
              >
                −
              </button>
              <span className="font-mono-meta text-[10px] font-extrabold tabular-nums text-amber-600 dark:text-amber-400 min-w-[46px] text-center">
                {paradeConfig.cadenceBpm} BPM
              </span>
              <button
                type="button"
                onClick={() => updateParadeConfig({ cadenceBpm: Math.min(160, paradeConfig.cadenceBpm + 2) }, false)}
                className="px-1 text-[10px] font-black cursor-pointer hover:text-amber-500"
              >
                +
              </button>
            </div>
          </div>

          {/* Parade Route Sequence Builder — 1-Click Real Street Itinerary */}
          <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-color)' }}>
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono-meta text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                + ROUTE SEQUENCE BUILDER
              </span>
              <span className="font-mono-meta text-[8.5px] opacity-65">Adds Segment</span>
            </div>
            <div className="grid grid-cols-2 gap-1 text-[9.5px] font-bold">
              {(
                [
                  {
                    label: 'Cadence Ave',
                    name: 'Cadence Avenue',
                    formation: 'parade-block' as ParadeFormationId,
                    counts: 32,
                    audioMode: 'cadence' as const,
                    notes: 'Drums-only street cadence — Brass rest chops, hold 8-to-5!',
                  },
                  {
                    label: '4-File Bridge',
                    name: 'Narrow Bridge (4 Files)',
                    formation: 'parade-block' as ParadeFormationId,
                    counts: 24,
                    audioMode: 'cadence' as const,
                    filesOverride: 4,
                    notes: 'Compress to 4 files to clear parked cars / narrow bridge.',
                  },
                  {
                    label: '90° Col Left',
                    name: '90° Col Left Turn',
                    formation: 'corner-turn-left' as ParadeFormationId,
                    counts: 24,
                    audioMode: 'cadence' as const,
                    notes: 'Inside file half-steps; outside wing sweeps full 8-to-5.',
                  },
                  {
                    label: 'Judges Review',
                    name: 'Judges Stand Salute',
                    formation: 'review-salute-right' as ParadeFormationId,
                    counts: 32,
                    audioMode: 'song' as const,
                    judgesStand: 'right' as const,
                    notes: 'Eyes Right + Horns Up passing Judges Stand — full parade song!',
                  },
                  {
                    label: 'Plaza Showstop',
                    name: 'Plaza Street Showstop',
                    formation: 'street-spread' as ParadeFormationId,
                    counts: 32,
                    audioMode: 'showstop' as const,
                    notes: 'Curb-to-curb showcase spread — high-energy crowd feature!',
                  },
                  {
                    label: 'Countermarch',
                    name: 'Return Countermarch',
                    formation: 'countermarch-return' as ParadeFormationId,
                    counts: 32,
                    audioMode: 'rolloff' as const,
                    notes: '4-count drum roll-off into 180° inside-out street return.',
                  },
                ]
              ).map((blk) => (
                <button
                  key={blk.name}
                  type="button"
                  onClick={() => appendRouteBlock(blk)}
                  className="py-1.5 px-2 rounded-md border text-left cursor-pointer hover:border-emerald-500 transition-colors truncate"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  title={blk.notes}
                >
                  {blk.label}
                </button>
              ))}
            </div>

            {/* Pro Street Sequences: Animated 8->4->8 Pinch-Point & Timed Front-to-Back Rank Ripple */}
            <div className="grid grid-cols-2 gap-1 pt-0.5 text-[9.5px] font-extrabold">
              <button
                type="button"
                onClick={() => {
                  const origFiles = Math.max(6, paradeConfig.filesWide || 8);
                  updateParadeConfig({ showPinchPoint: true }, false);
                  appendRouteBlock({
                    name: `Compress → 4 Files`,
                    formation: 'parade-block',
                    counts: 16,
                    audioMode: 'cadence',
                    filesOverride: 4,
                    notes: 'Outer files fold cleanly behind inner files to pass street pinch-point.',
                  });
                  appendRouteBlock({
                    name: `Re-Expand → ${origFiles} Files`,
                    formation: 'parade-block',
                    counts: 16,
                    audioMode: 'song',
                    filesOverride: origFiles,
                    notes: `Clear of obstacle — pop cleanly back out to ${origFiles} files wide!`,
                  });
                }}
                className="py-1.5 px-2 rounded-md border border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400 cursor-pointer hover:bg-sky-500 hover:text-white transition-colors truncate"
                title="Creates a 2-segment animated sequence: Compress to 4 Files past barriers, then Re-Expand to full width!"
              >
                8→4→8 Pinch
              </button>
              <button
                type="button"
                onClick={() => {
                  if (performers.length === 0) return;
                  pushHistorySnapshot();
                  const instMap = new Map(instruments.map((i) => [i.id, i]));
                  const ordered = sortPerformersForParade(performers, instMap, paradeConfig);
                  const fw = Math.max(1, paradeConfig.filesWide || 6);
                  ordered.forEach((p, idx) => {
                    const rank = Math.floor(idx / fw);
                    const cat = instMap.get(p.instrumentId)?.category;
                    const cue =
                      cat === 'colorguard'
                        ? 'Flag Toss'
                        : cat === 'majorettes'
                        ? 'Baton Twirl'
                        : 'Horns Up';
                    const totalR = Math.max(1, Math.ceil(ordered.length / fw));
                    updatePerformer(p.id, {
                      currentAction: cue,
                      currentTiming: {
                        ...(p.currentTiming ?? {}),
                        startFrac: Number(Math.min(0.75, (rank / totalR) * 0.7).toFixed(2)),
                      },
                    });
                  });
                  martsaGuard.notify({
                    tag: 'RANK RIPPLE CASCADE',
                    title: `Front → Back 2-Count Ripple (${Math.ceil(ordered.length / fw)} Ranks)`,
                    description: 'Rank 1 pops on Count 1, Rank 2 on Count 3, Rank 3 on Count 5…',
                    tone: 'success',
                  });
                }}
                className="py-1.5 px-2 rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 cursor-pointer hover:bg-amber-500 hover:text-black transition-colors truncate"
                title="Staggers Horns Up / Flag Toss / Baton Twirl every 2 counts from Front Rank to Back Rank!"
              >
                Rank Ripple
              </button>
            </div>

            {/* Active Segment Audio Mode Tag (Cadence / Roll-Off / Song / Showstop) */}
            {activeSet && (
              <div className="pt-1.5 space-y-1">
                <div className="flex items-center justify-between font-mono-meta text-[8.5px]">
                  <span className="uppercase font-bold opacity-70">Active Segment Audio</span>
                  <span className="font-bold text-amber-500 truncate max-w-[110px]">{activeSet.name}</span>
                </div>
                <div className="grid grid-cols-4 gap-1 text-[9px] font-mono-meta font-extrabold uppercase">
                  {(
                    [
                      { id: 'cadence', label: 'Cadence' },
                      { id: 'rolloff', label: 'Roll-Off' },
                      { id: 'song', label: 'Song' },
                      { id: 'showstop', label: 'Stop' },
                    ] as const
                  ).map((mode) => {
                    const active = (activeSet.paradeAudioMode ?? 'song') === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => updateSet(activeSet.id, { paradeAudioMode: mode.id })}
                        className="py-1 rounded-md border cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? '#f59e0b' : 'var(--bg-panel)',
                          color: active ? '#09090b' : 'var(--text-secondary)',
                          borderColor: active ? '#f59e0b' : 'var(--border-color)',
                        }}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Parade Route Endurance & Block Length Calculator */}
          <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-color)' }}>
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono-meta text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                ROUTE ENDURANCE
              </span>
              <div className="inline-flex rounded border p-0.5 text-[9px] font-mono-meta font-bold" style={{ borderColor: 'var(--border-color)' }}>
                {([1, 2, 3] as const).map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => setRouteKm(km)}
                    className="px-1.5 py-0 rounded cursor-pointer"
                    style={{
                      backgroundColor: routeKm === km ? '#f59e0b' : 'transparent',
                      color: routeKm === km ? '#09090b' : 'var(--text-secondary)',
                    }}
                  >
                    {km}km
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-1 text-center font-mono-meta">
              <div className="py-1 px-1 rounded border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                <div className="text-[10px] font-extrabold">{blockLengthM}m</div>
                <div className="text-[8px] opacity-65">{totalRanks} Ranks</div>
              </div>
              <div className="py-1 px-1 rounded border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                <div className="text-[10px] font-extrabold">~{estRouteMin}m</div>
                <div className="text-[8px] opacity-65">{routeKm}km Time</div>
              </div>
              <div className="py-1 px-1 rounded border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                <div className="text-[10px] font-extrabold">{restEveryMin}m</div>
                <div className="text-[8px] opacity-65">Water Rest</div>
              </div>
            </div>
          </div>

          {/* 3D Street Landmarks: Judges' Reviewing Stand + Crosswalk */}
          <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-color)' }}>
            <span className="font-mono-meta text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              3D STREET LANDMARKS
            </span>
            <div className="grid grid-cols-3 gap-1 text-[9.5px] font-bold">
              {(
                [
                  { id: 'none', label: 'No Stand' },
                  { id: 'right', label: 'Judges R' },
                  { id: 'left', label: 'Judges L' },
                ] as const
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => updateParadeConfig({ judgesStand: st.id }, false)}
                  className="py-1 rounded-lg border cursor-pointer"
                  style={{
                    backgroundColor: (paradeConfig.judgesStand ?? 'none') === st.id ? '#f59e0b' : 'var(--bg-panel)',
                    color: (paradeConfig.judgesStand ?? 'none') === st.id ? '#09090b' : 'var(--text-secondary)',
                    borderColor: (paradeConfig.judgesStand ?? 'none') === st.id ? '#d97706' : 'var(--border-color)',
                  }}
                >
                  {st.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() =>
                  updateParadeConfig({ showCrosswalk: !paradeConfig.showCrosswalk }, false)
                }
                className="py-1 rounded-lg border text-[9.5px] font-bold cursor-pointer"
                style={{
                  backgroundColor: paradeConfig.showCrosswalk ? '#0ea5e9' : 'var(--bg-panel)',
                  color: paradeConfig.showCrosswalk ? '#ffffff' : 'var(--text-secondary)',
                  borderColor: paradeConfig.showCrosswalk ? '#0284c7' : 'var(--border-color)',
                }}
              >
                {paradeConfig.showCrosswalk ? '✓ Crosswalk' : '+ Crosswalk'}
              </button>
              <button
                type="button"
                onClick={() =>
                  updateParadeConfig({ showPinchPoint: !paradeConfig.showPinchPoint }, false)
                }
                className="py-1 rounded-lg border text-[9.5px] font-bold cursor-pointer"
                style={{
                  backgroundColor: paradeConfig.showPinchPoint ? '#f97316' : 'var(--bg-panel)',
                  color: paradeConfig.showPinchPoint ? '#ffffff' : 'var(--text-secondary)',
                  borderColor: paradeConfig.showPinchPoint ? '#ea580c' : 'var(--border-color)',
                }}
              >
                {paradeConfig.showPinchPoint ? '✓ Pinch-Point' : '+ Pinch-Point'}
              </button>
            </div>

            {paradeConfig.showPinchPoint && (
              <button
                type="button"
                onClick={() =>
                  updateParadeConfig({ filesWide: paradeConfig.filesWide > 4 ? 4 : 8 })
                }
                className="w-full py-1 rounded-lg border text-[9.5px] font-extrabold cursor-pointer bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40"
              >
                {paradeConfig.filesWide > 4
                  ? `Compress ${paradeConfig.filesWide} → 4 Files for Bridge`
                  : 'Re-Expand 4 → 8 Files After Bridge'}
              </button>
            )}

            {/* 3D Lead Escort Vehicle (Banner Jeep / Fiesta Float / Sound Truck) */}
            <div className="pt-1 space-y-1">
              <span className="font-mono-meta text-[8.5px] font-bold uppercase tracking-wider block" style={{ color: 'var(--text-secondary)' }}>
                LEAD ESCORT VEHICLE
              </span>
              <div className="grid grid-cols-4 gap-1 text-[9px] font-bold">
                {(
                  [
                    { id: 'none', label: 'None' },
                    { id: 'banner-jeep', label: 'Jeep' },
                    { id: 'fiesta-float', label: 'Float' },
                    { id: 'sound-truck', label: 'Sound' },
                  ] as const
                ).map((veh) => {
                  const active = (paradeConfig.leadVehicle ?? 'none') === veh.id;
                  return (
                    <button
                      key={veh.id}
                      type="button"
                      onClick={() => updateParadeConfig({ leadVehicle: veh.id }, false)}
                      className="py-1 rounded-lg border cursor-pointer"
                      style={{
                        backgroundColor: active ? '#E5482B' : 'var(--bg-panel)',
                        color: active ? '#ffffff' : 'var(--text-secondary)',
                        borderColor: active ? '#b91c1c' : 'var(--border-color)',
                      }}
                    >
                      {veh.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {activeTab === 'moves' ? (
          <>
            {/* Curb-Safe Forward-Moving Parade Street Snake (S-Weave · DNA Braid · Slalom) */}
            <div
              className="p-2.5 rounded-lg border border-l-[3px] space-y-1.5"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
                borderLeftColor: '#0891b2',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono-meta text-[9px] font-extrabold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                  PARADE STREET SNAKE
                </span>
                <span className="font-mono-meta text-[8.5px] opacity-65">Curb-Safe</span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-[9.5px] font-extrabold">
                {(
                  [
                    { id: 'street-serpentine', label: 'S-Weave', title: 'Forward-moving street S-curve between left & right curbs' },
                    { id: 'dna-braid', label: 'DNA Braid', title: 'Twin ribbon cross-weave (Mariners Polytechnic style)' },
                    { id: 'street-slalom', label: 'Slalom', title: 'Weave cleanly around a mid-road obstacle & re-align' },
                  ] as const
                ).map((sn) => (
                  <button
                    key={sn.id}
                    type="button"
                    title={sn.title}
                    onClick={() => {
                      applyParadeFormation(sn.id, `Street Snake: ${sn.label}`);
                      martsaGuard.notify({
                        tag: 'PARADE SNAKE',
                        title: sn.label,
                        description: 'Curb-safe forward street weave applied cleanly!',
                        tone: 'success',
                      });
                    }}
                    className="py-1.5 px-1 rounded-md border cursor-pointer hover:border-cyan-500 transition-colors"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                  >
                    {sn.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Low-Fatigue Forward-Marching Parade Formations + Systematic Return */}
            <div className="space-y-1.5">
              <div className="font-mono-meta text-[9.5px] font-bold uppercase tracking-wider px-0.5" style={{ color: 'var(--text-secondary)' }}>
                LOW-FATIGUE STREET FORMATIONS
              </div>
              {PARADE_FORMATIONS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    applyParadeFormation(f.id, f.label);
                    martsaGuard.notify({
                      tag: 'PARADE FORMATION',
                      title: f.label,
                      description: `Fatigue: ${f.fatigue} — all marchers aligned for forward parade flow.`,
                      tone: 'success',
                    });
                  }}
                  className="btn-tactile w-full p-2.5 rounded-xl border text-left cursor-pointer space-y-1 hover:border-amber-500 transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[11px] font-extrabold leading-tight">{f.label}</span>
                    <span
                      className="font-mono-meta text-[8.5px] font-extrabold px-1.5 py-0.5 rounded shrink-0"
                      style={{ backgroundColor: `${f.fatigueColor}20`, color: f.fatigueColor }}
                    >
                      {f.fatigue}
                    </span>
                  </div>
                  <p className="text-[10px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                    {f.shortDesc}
                  </p>
                </button>
              ))}
            </div>
          </>
        ) : activeTab === 'order' ? (
          <>
            {/* Street Width Selector */}
            <div
              className="p-2.5 rounded-xl border space-y-1.5"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <span className="font-mono-meta text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                ROAD WIDTH
              </span>
              <div className="grid grid-cols-3 gap-1">
                {(['narrow', 'standard', 'boulevard'] as ParadeStreetWidth[]).map((sw) => (
                  <button
                    key={sw}
                    type="button"
                    onClick={() => updateParadeConfig({ streetWidth: sw })}
                    className="py-1 rounded-lg border text-[10px] font-bold cursor-pointer"
                    style={{
                      backgroundColor: paradeConfig.streetWidth === sw ? '#f59e0b' : 'var(--bg-panel)',
                      color: paradeConfig.streetWidth === sw ? '#09090b' : 'var(--text-primary)',
                      borderColor: paradeConfig.streetWidth === sw ? '#f59e0b' : 'var(--border-color)',
                    }}
                  >
                    {sw === 'narrow' ? '2-Lane' : sw === 'standard' ? '4-Lane' : 'Blvd'}
                  </button>
                ))}
              </div>
            </div>

            {/* Front -> Back Parade Block Order */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="font-mono-meta text-[9.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  PARADE ORDER (FRONT → BACK)
                </span>
                <Flag className="w-3 h-3 text-amber-500" />
              </div>
              <div className="space-y-1">
                {paradeConfig.sectionOrder.map((cat: SectionCategory, idx: number) => (
                  <div
                    key={cat}
                    className="px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-meta text-[10px] font-bold opacity-55 w-4">
                        {idx + 1}.
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: SECTION_COLORS[cat] }}
                      />
                      <span className="text-[11px] font-bold truncate">{SECTION_LABELS[cat]}</span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                        title="Move section closer to Front of Parade"
                      >
                        <ChevronUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === paradeConfig.sectionOrder.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 disabled:opacity-25 cursor-pointer"
                        title="Move section closer to Back of Parade"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Essential Parade Tools: Follow Trail on Road, Straighten Lines, Facing, Cues & Flag Design */}
            <div
              className="p-2.5 rounded-xl border space-y-1.5"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <span className="font-mono-meta text-[9px] font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                FOLLOW TRAIL &amp; ALIGN LINES
              </span>
              <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => startFollowTrailByMode('row')}
                  className="py-1.5 rounded-lg border cursor-pointer hover:border-cyan-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Follow Rank
                </button>
                <button
                  type="button"
                  onClick={() => startFollowTrailByMode('col')}
                  className="py-1.5 rounded-lg border cursor-pointer hover:border-cyan-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Follow File
                </button>
                <button
                  type="button"
                  disabled={selectedPerformerIds.length < 2}
                  onClick={() => startFollowTrail(selectedPerformerIds)}
                  className="py-1.5 rounded-lg border cursor-pointer disabled:opacity-35 hover:border-cyan-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Trail Selected ({selectedPerformerIds.length})
                </button>
                <button
                  type="button"
                  disabled={selectedPerformerIds.length < 2}
                  onClick={() => straightenSelectedLine('row')}
                  className="py-1.5 rounded-lg border cursor-pointer disabled:opacity-35 hover:border-cyan-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Straighten Line
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={historyPast.length === 0}
                onClick={() => undo()}
                className="py-1.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-35"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo</span>
              </button>
              <button
                type="button"
                disabled={historyFuture.length === 0}
                onClick={() => redo()}
                className="py-1.5 rounded-lg border text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer disabled:opacity-35"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span>Redo</span>
              </button>
            </div>

            {/* Band Facing Controls */}
            <div
              className="p-2.5 rounded-xl border space-y-1.5"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <span className="font-mono-meta text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                CORPS FACING DIRECTION
              </span>
              <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => applyAllFacing(0, 'Forward March →')}
                  className="py-1.5 rounded-lg border cursor-pointer hover:border-amber-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Forward →
                </button>
                <button
                  type="button"
                  onClick={() => applyAllFacing(Math.PI / 2, 'Eyes Right ↓')}
                  className="py-1.5 rounded-lg border cursor-pointer hover:border-amber-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Eyes Right ↓
                </button>
                <button
                  type="button"
                  onClick={() => applyAllFacing(-Math.PI / 2, 'Eyes Left ↑')}
                  className="py-1.5 rounded-lg border cursor-pointer hover:border-amber-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  Eyes Left ↑
                </button>
                <button
                  type="button"
                  onClick={() => applyAllFacing(Math.PI, 'About Face ←')}
                  className="py-1.5 rounded-lg border cursor-pointer hover:border-amber-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  About Face ←
                </button>
              </div>
            </div>

            {/* Saved Signature Moves Library */}
            <SavedChoreoLibraryCard />

            {/* Street Dance & 3D Visual Cues (Mariners' Polytechnic / JSU / DLC inspired!) */}
            <div
              className="p-2.5 rounded-xl border space-y-1.5"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <span className="font-mono-meta text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                STREET DANCE &amp; 3D VISUAL CUES
              </span>
              <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
                {[
                  'Salute Right',
                  'Salute Left',
                  'Body Sway',
                  '180° Flash',
                  'Rank Dip',
                  'Kneel',
                  'Horns Up',
                  'Flag Toss',
                  'Baton Twirl',
                  '360° Spin',
                ].map((cue) => (
                  <button
                    key={cue}
                    type="button"
                    onClick={() => {
                      setPerformersAction(performers.map((p) => p.id), cue);
                      martsaGuard.notify({ tag: 'STREET DANCE CUE', title: `Applied "${cue}"`, tone: 'success' });
                    }}
                    className="py-1.5 rounded-lg border cursor-pointer hover:border-amber-500"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    {cue}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const instMap = new Map(instruments.map((i) => [i.id, i]));
                  const ordered = sortPerformersForParade(performers, instMap, paradeConfig);
                  const fWide = Math.max(1, Math.min(24, Math.round(paradeConfig.filesWide || 6)));
                  const frontRankIds = ordered.slice(0, fWide).map((p) => p.id);
                  const backIds = ordered.slice(fWide).map((p) => p.id);
                  if (frontRankIds.length > 0) setPerformersAction(frontRankIds, 'Kneel');
                  if (backIds.length > 0) setPerformersAction(backIds, 'Horns Up');
                  martsaGuard.notify({
                    tag: 'STREET DANCE HIT',
                    title: 'Front Rank Kneel + Back Ranks Horns Up',
                    description: `Rank 1 (${frontRankIds.length} marchers) kneeling while back ranks project high!`,
                    tone: 'success',
                  });
                }}
                className="w-full py-1.5 rounded-lg border text-[10px] font-extrabold cursor-pointer bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40 hover:bg-amber-500/25"
              >
                ★ Front Rank Kneel + Back Horns Up
              </button>
              <button
                type="button"
                onClick={() => setPerformersAction(performers.map((p) => p.id), undefined)}
                className="w-full py-1 rounded-lg border text-[10px] font-bold cursor-pointer opacity-75 hover:opacity-100"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
              >
                Clear Visual Cues
              </button>
            </div>

            {/* Customizable 3D Horizontal Band Banner (Text, Image Art, Width & Height!) */}
            <div
              className="p-2.5 rounded-lg border border-l-[3px] space-y-2"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
                borderLeftColor: '#E5482B',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono-meta text-[9px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  3D BAND BANNER
                </span>
                <span className="font-mono-meta text-[8.5px] opacity-65">
                  {bannerBearerCount >= 2 ? `${bannerBearerCount} Bearers ✓` : 'Needs 2+ Bearers'}
                </span>
              </div>

              {bannerInst && bannerBearerCount < 2 && (
                <button
                  type="button"
                  onClick={() => {
                    setInstrumentCount(bannerInst.id, 2);
                    martsaGuard.notify({
                      tag: 'BANNER BEARERS ADDED',
                      title: 'Added 2 Parade Banner Bearers to Rank 1',
                      description: 'Your 3D Horizontal Band Banner is now live at the front of the parade!',
                      tone: 'success',
                    });
                  }}
                  className="w-full py-1.5 px-2 rounded-md border border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[10px] font-extrabold cursor-pointer hover:bg-amber-500 hover:text-black transition-colors"
                >
                  + Add 2 Banner Bearers to Front Rank
                </button>
              )}

              <input
                type="text"
                value={paradeConfig.bannerText ?? ''}
                onChange={(e) => updateParadeConfig({ bannerText: e.target.value }, false)}
                placeholder="Custom banner text (e.g. LAS PIÑAS BAND)"
                className="w-full px-2 py-1 rounded-md border text-[10.5px] font-bold outline-none"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />

              <input
                ref={bannerFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') {
                      updateParadeConfig({ bannerImageUrl: reader.result }, false);
                      martsaGuard.notify({ tag: 'BANNER ART', title: 'Applied custom 3D banner art', tone: 'success' });
                    }
                  };
                  reader.readAsDataURL(f);
                  e.target.value = '';
                }}
              />

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => bannerFileRef.current?.click()}
                  className="flex-1 py-1 px-2 rounded-md border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer hover:border-[#E5482B]"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  <Upload className="w-3 h-3" />
                  <span>{paradeConfig.bannerImageUrl ? 'Change Art' : 'Upload Banner Art'}</span>
                </button>
                {paradeConfig.bannerImageUrl && (
                  <button
                    type="button"
                    onClick={() => updateParadeConfig({ bannerImageUrl: undefined }, false)}
                    title="Clear custom banner art"
                    className="p-1 rounded-md border text-rose-500 cursor-pointer"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <label className="space-y-0.5">
                  <div className="flex items-center justify-between font-mono-meta text-[8.5px]">
                    <span className="opacity-70">WIDTH</span>
                    <span className="font-bold">{Math.round((paradeConfig.bannerWidthScale ?? 1) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={2.0}
                    step={0.1}
                    value={paradeConfig.bannerWidthScale ?? 1}
                    onChange={(e) => updateParadeConfig({ bannerWidthScale: Number(e.target.value) }, false)}
                    className="w-full accent-[#E5482B] cursor-pointer"
                  />
                </label>
                <label className="space-y-0.5">
                  <div className="flex items-center justify-between font-mono-meta text-[8.5px]">
                    <span className="opacity-70">HEIGHT</span>
                    <span className="font-bold">{Math.round((paradeConfig.bannerHeightScale ?? 1) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.8}
                    step={0.1}
                    value={paradeConfig.bannerHeightScale ?? 1}
                    onChange={(e) => updateParadeConfig({ bannerHeightScale: Number(e.target.value) }, false)}
                    className="w-full accent-[#E5482B] cursor-pointer"
                  />
                </label>
              </div>
            </div>

            {/* Quick Inline Add Players (Auto-Reflows into Parade Block without leaving 02!) */}
            <div
              className="p-2.5 rounded-xl border space-y-1.5"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono-meta text-[9px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  + QUICK ADD TO BLOCK
                </span>
                <span className="font-mono-meta text-[8.5px] opacity-60">Auto-Reflow</span>
              </div>
              <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
                {[
                  { id: 'trumpet', label: '+2 Trumpets' },
                  { id: 'snare', label: '+2 Snares' },
                  { id: 'alto_sax', label: '+2 Alto Sax' },
                  { id: 'color_guard', label: '+2 Guard' },
                ]
                  .filter((q) => instruments.some((ins) => ins.id === q.id))
                  .map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => quickAddPlayers(q.id, 2, q.label.replace('+2 ', ''))}
                      className="py-1.5 rounded-md border cursor-pointer hover:border-emerald-500 transition-colors"
                      style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                    >
                      {q.label}
                    </button>
                  ))}
              </div>
            </div>

            {/* Color Guard Flag Design Upload */}
            <div
              className="p-2.5 rounded-xl border space-y-1.5"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <span className="font-mono-meta text-[9px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                PARADE FLAG SILK DESIGN
              </span>
              <input
                ref={flagFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadFlag(f);
                  e.target.value = '';
                }}
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => flagFileRef.current?.click()}
                  className="flex-1 py-1.5 px-2 rounded-lg border text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer hover:border-amber-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  <Upload className="w-3 h-3" />
                  <span>{flagImageUrl ? 'Change Flag Art' : 'Upload Flag Art'}</span>
                </button>
                {flagImageUrl && (
                  <button
                    type="button"
                    onClick={() => setFlagImageUrl(undefined)}
                    title="Reset Flag Silk"
                    className="p-1.5 rounded-lg border text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
