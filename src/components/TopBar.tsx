import React, { useState } from 'react';
import { Moon, Sun, SlidersHorizontal, X, HelpCircle, FolderOpen } from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { DrillsManagerModal } from './DrillsManagerModal';
import { JiggyMartsaDrumIcon } from './JiggyIcons';
import { MiniFieldPreview } from './MiniFieldPreview';
import { MiniUniformPreview } from './MiniUniformPreview';
import {
  DEFAULT_VENUES,
  FIELD_THEMES,
  UI_THEMES,
  UNIFORM_PRESETS,
  VENUE_LABELS,
} from '../data/themes';
import type { FieldThemeId, StudioStep, UIThemeId, VenueType } from '../types/band';

const STEPS: Array<{ id: StudioStep; num: string; label: string }> = [
  { id: 'roster', num: '01', label: 'Roster' },
  { id: 'stage', num: '02', label: 'Stage' },
  { id: 'timeline', num: '03', label: 'Timeline' },
  { id: 'pov', num: '04', label: 'Player POV' },
];

export const TopBar: React.FC = () => {
  const {
    activeStep,
    setActiveStep,
    performers,
    props,
    sets,
    savedDrills,
    venue,
    setVenueType,
    setCustomVenueSize,
    updateVenueMarkers,
    uniformColors,
    setUniformColors,
    uiTheme,
    setUITheme,
    toggleDarkLight,
    schoolColors,
    setSchoolColors,
    fieldTheme,
    setFieldTheme,
  } = useBandStore();

  const [showSettings, setShowSettings] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showDrillsModal, setShowDrillsModal] = useState(false);
  const isDark = UI_THEMES[uiTheme]?.isDark ?? false;
  const markers = venue.markers ?? DEFAULT_VENUES[venue.type].markers;

  return (
    <>
      <header className="h-16 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 select-none">
        {/* Left: Larga-style Ticket Stub Brand Badge + Monospace Counter */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setActiveStep('stage')}
            className="group flex items-center gap-2 pl-2.5 pr-3.5 py-1.5 rounded-xl cursor-pointer transition-transform active:scale-95 shrink-0 shadow-xs"
            style={{
              backgroundColor: 'var(--border-strong)',
              color: isDark ? '#09090b' : '#ffffff',
            }}
          >
            <JiggyMartsaDrumIcon size={19} className="shrink-0 group-hover:scale-110 transition-transform" />
            <span className="font-extrabold tracking-tight text-sm">Martsa!</span>
          </button>

          <button
            onClick={() => setShowDrillsModal(true)}
            title="New, Save, Load, Archive, or Delete Band Drills"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer hover:opacity-85 shrink-0"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <FolderOpen className="w-3.5 h-3.5 text-amber-500" />
            <span>Drills</span>
            {savedDrills.length > 0 && (
              <span
                className="font-mono-meta text-[10px] px-1.5 rounded-full"
                style={{ backgroundColor: 'var(--bg-card)' }}
              >
                {savedDrills.length}
              </span>
            )}
          </button>

          <span
            className="hidden xl:inline-block font-mono-meta text-[11px] tracking-wider uppercase"
            style={{ color: 'var(--text-secondary)' }}
          >
            {String(performers.length).padStart(2, '0')} PLAYERS / {String(props.length).padStart(2, '0')} PROPS
          </span>
        </div>

        {/* Center: Clean Numbered Step Pills (01 Roster, 02 Stage, 03 Timeline, 04 Player POV) */}
        <nav className="flex items-center gap-1.5 overflow-x-auto py-1">
          {STEPS.map((step) => {
            const active = activeStep === step.id;
            return (
              <button
                key={step.id}
                onClick={() => setActiveStep(step.id)}
                className="px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap border"
                style={{
                  backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                  color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                  borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                }}
              >
                <span className="font-mono-meta mr-1.5 opacity-75">{step.num}</span>
                {step.label}
                {step.id === 'timeline' && sets.length > 0 && (
                  <span
                    className="ml-1.5 font-mono-meta text-[10px] px-1.5 py-0.2 rounded-full"
                    style={{
                      backgroundColor: active ? 'rgba(255,255,255,0.22)' : 'var(--bg-card)',
                    }}
                  >
                    {sets.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Quick Guide (?) + Dark/Light Pill + Venue & Themes Pill */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowGuide(true)}
            title="15-Second Quick Guide"
            className="flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold border cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
            aria-label="Quick Guide"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            onClick={toggleDarkLight}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
          </button>

          <button
            onClick={() => setShowSettings(true)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Venue &amp; Theme</span>
          </button>
        </div>
      </header>

      {/* 15-Second Quick Guide Modal */}
      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border-2 shadow-2xl overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              boxShadow: '6px 8px 0px 0px var(--border-strong)',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div>
                <div className="font-mono-meta text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
                  15-SECOND QUICK GUIDE
                </div>
                <h2 className="font-extrabold text-base">How Martsa! Works</h2>
              </div>
              <button
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-xs leading-relaxed">
              <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                <div className="font-extrabold text-sm mb-0.5">01 · Roster — Build Your Band</div>
                Pick a starter size or dial in exact counts for Brass, Woodwinds, Percussion, Color Guard, Majorettes, Props Crew, and Stage Props.
              </div>
              <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                <div className="font-extrabold text-sm mb-0.5">02 · Stage — Active-Set Choreography</div>
                Whatever Set is highlighted at the bottom (<strong>Set 1 · Opening</strong>, <strong>Set 2</strong>...) auto-saves every move! Click <strong>+ Add Set 2</strong>, move players (or right-click to assign Actions &amp; <strong>Systematic 90°</strong>), and hit <strong>▶</strong> to preview the transition!
              </div>
              <div className="p-3 rounded-2xl border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                <div className="font-extrabold text-sm mb-0.5">03 · Timeline &amp; 04 · Player POV</div>
                Stitch all Sets with music &amp; timers in Timeline, then let every student tap their avatar in Player POV to see their exact spot &amp; next to-dos!
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clean Venue & Theme Modal */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          onClick={() => setShowSettings(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl border-2 shadow-2xl overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 border-b flex items-center justify-between"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div>
                <div className="font-mono-meta text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
                  STUDIO PREFERENCES
                </div>
                <h2 className="font-bold text-base">Venue, Surface &amp; Theme</h2>
              </div>
              <button
                onClick={() => setShowSettings(false)}
                className="p-1.5 rounded-full border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Venue Type */}
              <div>
                <h3 className="font-mono-meta text-[11px] uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
                  01 · Venue Layout
                </h3>
                <div
                  className="p-3.5 rounded-2xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <MiniFieldPreview
                    venue={venue}
                    fieldTheme={fieldTheme}
                    height={120}
                    label={`VENUE · ${VENUE_LABELS[venue.type]} (${venue.width} × ${venue.height} ${venue.unitLabel})`}
                  />
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(VENUE_LABELS) as VenueType[]).map((vType) => {
                      const active = venue.type === vType;
                      return (
                        <button
                          key={vType}
                          onClick={() => setVenueType(vType)}
                          className="px-3.5 py-1.5 rounded-full text-xs font-medium border cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                            color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                            borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                          }}
                        >
                          {VENUE_LABELS[vType]}
                        </button>
                      );
                    })}
                  </div>

                {venue.type === 'custom' && (
                  <div className="mt-3 grid grid-cols-3 gap-2.5 p-3 rounded-2xl border" style={{ borderColor: 'var(--border-color)' }}>
                    <label className="text-xs">
                      <span className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Width</span>
                      <input
                        type="number"
                        min={20}
                        max={300}
                        value={venue.width}
                        onChange={(e) => setCustomVenueSize(Number(e.target.value), venue.height, venue.unitLabel)}
                        className="w-full px-2.5 py-1 rounded-lg border bg-transparent"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                    </label>
                    <label className="text-xs">
                      <span className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Depth</span>
                      <input
                        type="number"
                        min={20}
                        max={200}
                        value={venue.height}
                        onChange={(e) => setCustomVenueSize(venue.width, Number(e.target.value), venue.unitLabel)}
                        className="w-full px-2.5 py-1 rounded-lg border bg-transparent"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                    </label>
                    <label className="text-xs">
                      <span className="block mb-1" style={{ color: 'var(--text-secondary)' }}>Unit</span>
                      <select
                        value={venue.unitLabel}
                        onChange={(e) => setCustomVenueSize(venue.width, venue.height, e.target.value)}
                        className="w-full px-2 py-1 rounded-lg border"
                        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                      >
                        <option value="steps">Steps</option>
                        <option value="yds">Yards</option>
                        <option value="ft">Feet</option>
                        <option value="m">Meters</option>
                      </select>
                    </label>
                  </div>
                )}
                </div>
              </div>

              {/* Field & Court Markers (Clean, Beginner-Friendly Layout!) */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-mono-meta text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                    02 · Court &amp; Field Markers
                  </h3>
                  <button
                    onClick={() =>
                      updateVenueMarkers({
                        ...DEFAULT_VENUES[venue.type].markers,
                        frontMarkerMax: 50,
                        sideMarkerMax: 45,
                        sideMarkerStep: 5,
                      })
                    }
                    className="px-2.5 py-0.5 rounded-full border text-[10px] font-bold cursor-pointer hover:opacity-80"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    ↺ Reset Markers
                  </button>
                </div>

                <div
                  className="p-3.5 rounded-2xl border space-y-3.5"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  {/* Live 2.5D Preview right inside the 02 Markers card (scrolls naturally!) */}
                  <MiniFieldPreview
                    venue={venue}
                    fieldTheme={fieldTheme}
                    height={140}
                    label={`LIVE PREVIEW · ${VENUE_LABELS[venue.type]} · ${FIELD_THEMES[fieldTheme]?.name ?? ''}`}
                  />

                  {/* 1. Simple On/Off Marker Layer Toggles */}
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['showNumbers', 'Front Numbers'],
                        ['showMidMarkers', 'Mid-Markers (15/25/35/45)'],
                        ['showSideMarkers', 'Side Markers'],
                        ['showGrid', 'Grid Lines'],
                        ['showHashes', 'Hash Marks'],
                        ['showCenterMark', 'Center Mark'],
                      ] as const
                    ).map(([key, label]) => {
                      const on = markers[key] ?? false;
                      return (
                        <button
                          key={key}
                          onClick={() => updateVenueMarkers({ [key]: !on })}
                          className="px-3 py-1 rounded-full text-[11px] font-semibold border cursor-pointer"
                          style={{
                            backgroundColor: on ? 'var(--accent-color)' : 'var(--bg-panel)',
                            color: on ? 'var(--accent-text)' : 'var(--text-secondary)',
                            borderColor: on ? 'var(--accent-color)' : 'var(--border-color)',
                          }}
                        >
                          {on ? '✓ ' : ''}{label}
                        </button>
                      );
                    })}
                  </div>

                  {/* 2. Front Marker Max (shown when Front Numbers or Mid-Markers is ON) */}
                  {(markers.showNumbers || markers.showMidMarkers) && (
                    <div className="space-y-1.5 pt-2.5 border-t text-xs" style={{ borderColor: 'var(--border-color)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                          Front Marker Max (Center)
                        </span>
                        <span className="font-mono-meta text-[10px] font-bold text-emerald-500">
                          10 · 20 … {markers.frontMarkerMax ?? 50} … 20 · 10
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[30, 40, 50, 60, 80, 100].map((val) => {
                          const active = (markers.frontMarkerMax ?? 50) === val;
                          return (
                            <button
                              key={val}
                              onClick={() =>
                                updateVenueMarkers({
                                  frontMarkerMax: val,
                                  markerCount: Math.max(1, Math.min(21, Math.round(val / 10) * 2 - 1)),
                                })
                              }
                              className="px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer"
                              style={{
                                backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                                color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                                borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                              }}
                            >
                              {val}
                            </button>
                          );
                        })}
                        <input
                          type="number"
                          min={20}
                          max={100}
                          step={10}
                          value={markers.frontMarkerMax ?? 50}
                          onChange={(e) => {
                            const val = Math.max(20, Math.min(100, Number(e.target.value) || 50));
                            updateVenueMarkers({
                              frontMarkerMax: val,
                              markerCount: Math.max(1, Math.min(21, Math.round(val / 10) * 2 - 1)),
                            });
                          }}
                          className="w-16 px-2 py-1 rounded-full border bg-transparent text-xs font-bold text-center ml-auto"
                          style={{ borderColor: 'var(--border-color)' }}
                        />
                      </div>

                      {/* Front Marker Placement relative to 0 Sideline */}
                      <div className="pt-1.5 space-y-1">
                        <span className="text-[10px] font-bold block" style={{ color: 'var(--text-secondary)' }}>
                          Front Marker Placement (Relative to 0 Sideline)
                        </span>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              ['inside', 'Inside Field'],
                              ['on-zero', 'On 0 Line'],
                              ['outside', 'Outside 0 Line'],
                            ] as const
                          ).map(([posId, posLabel]) => {
                            const active = (markers.frontMarkerPosition ?? 'inside') === posId;
                            return (
                              <button
                                key={posId}
                                onClick={() => updateVenueMarkers({ frontMarkerPosition: posId })}
                                className="py-1 px-2 rounded-full border text-[11px] font-bold cursor-pointer"
                                style={{
                                  backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                                  color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                                  borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                                }}
                              >
                                {posLabel}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 3. Side Marker Max (shown when Side Markers is ON) */}
                  {markers.showSideMarkers && (
                    <div className="space-y-1.5 pt-2.5 border-t text-xs" style={{ borderColor: 'var(--border-color)' }}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                          Side Marker Max (Steps by 5)
                        </span>
                        <span className="font-mono-meta text-[10px] font-bold text-sky-500">
                          {markers.sideMarkerMax ?? 45} · {Math.max(0, (markers.sideMarkerMax ?? 45) - 5)} · {Math.max(0, (markers.sideMarkerMax ?? 45) - 10)} · {Math.max(0, (markers.sideMarkerMax ?? 45) - 15)} … 0
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[30, 45, 60, 80, 100].map((val) => {
                          const active = (markers.sideMarkerMax ?? 45) === val;
                          return (
                            <button
                              key={val}
                              onClick={() =>
                                updateVenueMarkers({ sideMarkerMax: val, sideMarkerStep: 5 })
                              }
                              className="px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer"
                              style={{
                                backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                                color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                                borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                              }}
                            >
                              {val}
                            </button>
                          );
                        })}
                        <input
                          type="number"
                          min={15}
                          max={100}
                          step={5}
                          value={markers.sideMarkerMax ?? 45}
                          onChange={(e) =>
                            updateVenueMarkers({
                              sideMarkerMax: Math.max(15, Math.min(100, Number(e.target.value) || 45)),
                              sideMarkerStep: 5,
                            })
                          }
                          className="w-16 px-2 py-1 rounded-full border bg-transparent text-xs font-bold text-center ml-auto"
                          style={{ borderColor: 'var(--border-color)' }}
                        />
                      </div>
                    </div>
                  )}

                  {/* 4. Mid-Marker Color (shown when Mid-Markers is ON) */}
                  {markers.showMidMarkers && (
                    <label
                      className="flex items-center justify-between gap-2 pt-2.5 border-t text-xs"
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      <span className="text-[10px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                        Mid-Marker Color (15/25/35/45)
                      </span>
                      <input
                        type="color"
                        value={markers.midMarkerColor || '#facc15'}
                        onChange={(e) => updateVenueMarkers({ midMarkerColor: e.target.value })}
                        className="w-16 h-6 rounded-lg cursor-pointer bg-transparent border p-0.5"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Uniform Color Customizer */}
              <div>
                <h3 className="font-mono-meta text-[11px] uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
                  03 · Band Uniform &amp; Flag Colors
                </h3>
                <div
                  className="p-3.5 rounded-2xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  {/* Live 2.5D Marching Band Uniform & Flag Preview */}
                  <MiniUniformPreview uniformColors={uniformColors} fieldTheme={fieldTheme} />

                  <div className="flex flex-wrap gap-1.5">
                    {UNIFORM_PRESETS.map((preset) => (
                      <button
                        key={preset.name}
                        onClick={() =>
                          setUniformColors({
                            jacket: preset.jacket,
                            trousers: preset.trousers,
                            bib: preset.bib,
                            plume: preset.plume,
                            flag: preset.flag,
                          })
                        }
                        className="px-2.5 py-1 rounded-full border text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-panel)',
                          borderColor: 'var(--border-color)',
                        }}
                      >
                        <span className="w-2.5 h-2.5 rounded-full border" style={{ backgroundColor: preset.jacket }} />
                        <span className="w-2.5 h-2.5 rounded-full border" style={{ backgroundColor: preset.plume }} />
                        <span>{preset.name}</span>
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-5 gap-2 text-center text-[10px] font-semibold">
                    {(
                      [
                        ['jacket', 'Jacket'],
                        ['trousers', 'Pants'],
                        ['bib', 'Bib'],
                        ['plume', 'Plume'],
                        ['flag', 'Flags'],
                      ] as const
                    ).map(([key, label]) => (
                      <label key={key} className="flex flex-col items-center gap-1 cursor-pointer">
                        <input
                          type="color"
                          value={uniformColors[key]}
                          onChange={(e) => setUniformColors({ [key]: e.target.value })}
                          className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                        />
                        <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Field Surface */}
              <div>
                <h3 className="font-mono-meta text-[11px] uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
                  04 · Field Surface
                </h3>
                <div
                  className="p-3.5 rounded-2xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  <MiniFieldPreview
                    venue={venue}
                    fieldTheme={fieldTheme}
                    height={118}
                    label={`SURFACE · ${FIELD_THEMES[fieldTheme]?.name ?? ''}`}
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {(Object.keys(FIELD_THEMES) as FieldThemeId[]).map((id) => {
                      const f = FIELD_THEMES[id];
                      const active = fieldTheme === id;
                      return (
                        <button
                          key={id}
                          onClick={() => setFieldTheme(id)}
                          className="p-2.5 rounded-2xl border flex items-center gap-2 text-left cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-panel)',
                            borderColor: active ? 'var(--border-strong)' : 'var(--border-color)',
                            borderWidth: active ? 2 : 1,
                          }}
                        >
                          <span
                            className="w-5 h-5 rounded-full border shrink-0"
                            style={{ backgroundColor: f.surface, borderColor: f.lineMajor }}
                          />
                          <span className="text-xs font-medium">{f.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* App Theme */}
              <div>
                <h3 className="font-mono-meta text-[11px] uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
                  05 · Studio Theme
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(Object.keys(UI_THEMES) as UIThemeId[]).map((id) => {
                    const t = UI_THEMES[id];
                    const active = uiTheme === id;
                    return (
                      <button
                        key={id}
                        onClick={() => setUITheme(id)}
                        className="p-3 rounded-2xl border text-left cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: active ? 'var(--border-strong)' : 'var(--border-color)',
                          borderWidth: active ? 2 : 1,
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-3.5 h-3.5 rounded-full border" style={{ backgroundColor: t.bgApp, borderColor: t.border }} />
                          <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: id === 'custom-school' ? schoolColors.primary : t.accent }} />
                          <span className="text-xs font-semibold">{t.name}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {uiTheme === 'custom-school' && (
                  <div className="mt-3 p-3 rounded-2xl border flex items-center justify-between" style={{ borderColor: 'var(--border-color)' }}>
                    <span className="text-xs font-medium">School Brand Color</span>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-1.5 text-xs">
                        <span>Primary</span>
                        <input
                          type="color"
                          value={schoolColors.primary}
                          onChange={(e) => setSchoolColors({ primary: e.target.value })}
                          className="w-7 h-7 rounded cursor-pointer bg-transparent"
                        />
                      </label>
                      <label className="flex items-center gap-1.5 text-xs">
                        <span>Accent</span>
                        <input
                          type="color"
                          value={schoolColors.accent}
                          onChange={(e) => setSchoolColors({ accent: e.target.value })}
                          className="w-7 h-7 rounded cursor-pointer bg-transparent"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Band Drills Library Manager (New / Load / Archive / Delete with Warning Cards) */}
      <DrillsManagerModal
        open={showDrillsModal}
        onClose={() => setShowDrillsModal(false)}
      />
    </>
  );
};
