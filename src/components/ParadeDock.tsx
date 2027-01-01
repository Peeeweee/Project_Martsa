import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Flag,
  Footprints,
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
import type { ParadeStreetWidth, SectionCategory } from '../types/band';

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

  const [collapsed, setCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<'moves' | 'order' | 'tools'>('moves');
  const [routeKm, setRouteKm] = useState<1 | 2 | 3>(2);
  const flagFileRef = useRef<HTMLInputElement>(null);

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
    return (
      <div
        className="glass-panel absolute top-3 left-3 z-20 rounded-2xl p-1.5 flex flex-col gap-1 shadow-xl select-none"
        style={{ color: 'var(--text-primary)' }}
      >
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title="Open Street Parade Studio"
          className="px-2.5 py-2 rounded-xl text-[10px] font-extrabold flex flex-col items-center gap-1 cursor-pointer bg-amber-500 text-black"
        >
          <Footprints className="w-4 h-4" />
          <span>Parade</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      className="glass-panel absolute top-3 left-3 bottom-16 z-20 w-[268px] rounded-2xl flex flex-col overflow-hidden shadow-xl select-none"
      style={{ color: 'var(--text-primary)' }}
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
