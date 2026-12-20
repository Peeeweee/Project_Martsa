import React from 'react';
import { useBandStore } from '../store/useBandStore';
import { MARKER_PRESETS, type MarkerPresetId } from '../data/drillMeta';
import { MiniFieldPreview } from './MiniFieldPreview';
import type { VenueMarkersConfig } from '../types/band';

interface Props {
  preset: MarkerPresetId;
  onPresetChange: (preset: MarkerPresetId) => void;
  customMarkers: Partial<VenueMarkersConfig>;
  onCustomMarkersChange: (patch: Partial<VenueMarkersConfig>) => void;
}

/**
 * Reusable Field Markers Style Picker with 4 instant presets + a full
 * "Custom Preference" mode so users can toggle exact markers, mid-marker color,
 * and side marker range (e.g. 0–45) right when creating or editing a drill!
 */
export const MarkerStylePicker: React.FC<Props> = ({
  preset,
  onPresetChange,
  customMarkers,
  onCustomMarkersChange,
}) => {
  const { venue, fieldTheme } = useBandStore();

  const showNumbers = customMarkers.showNumbers ?? true;
  const showMidMarkers = customMarkers.showMidMarkers ?? true;
  const showSideMarkers = customMarkers.showSideMarkers ?? true;
  const showHashes = customMarkers.showHashes ?? true;
  const showGrid = customMarkers.showGrid ?? true;
  const midColor = customMarkers.midMarkerColor ?? '#facc15';
  const frontMax = customMarkers.frontMarkerMax ?? 50;
  const frontPos = customMarkers.frontMarkerPosition ?? 'inside';
  const sideMax = customMarkers.sideMarkerMax ?? 45;
  const sideStep = 5;

  const activeMarkersOverride: Partial<VenueMarkersConfig> =
    preset === 'custom'
      ? {
          showNumbers,
          showMidMarkers,
          showSideMarkers,
          showHashes,
          showGrid,
          midMarkerColor: midColor,
          frontMarkerMax: frontMax,
          frontMarkerPosition: frontPos,
          markerCount: Math.max(1, Math.min(21, Math.round(frontMax / 10) * 2 - 1)),
          sideMarkerMax: sideMax,
          sideMarkerStep: sideStep,
        }
      : MARKER_PRESETS.find((m) => m.id === preset)?.patch ?? {};

  return (
    <div className="space-y-2">
      <span className="text-xs font-bold block">Field Markers Style</span>

      {/* Live 2.5D Markers Preview */}
      <MiniFieldPreview
        venue={venue}
        fieldTheme={fieldTheme}
        markersOverride={activeMarkersOverride}
        height={128}
        label={`PREVIEW · ${MARKER_PRESETS.find((m) => m.id === preset)?.label ?? 'Custom'}`}
      />
      <div className="grid grid-cols-2 gap-1.5">
        {MARKER_PRESETS.map((mp) => {
          const active = preset === mp.id;
          return (
            <button
              key={mp.id}
              type="button"
              onClick={() => onPresetChange(mp.id)}
              className={`p-2 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                mp.id === 'custom' ? 'col-span-2' : ''
              }`}
              style={{
                backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-card)',
                color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                borderColor: active ? 'var(--border-strong)' : 'var(--border-color)',
              }}
            >
              <div className="truncate">{mp.label}</div>
              <div className="text-[10px] opacity-75 font-normal truncate">{mp.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Custom User Preference Controls */}
      {preset === 'custom' && (
        <div
          className="p-3 rounded-2xl border space-y-2.5"
          style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
        >
          <div className="text-[10px] font-mono-meta font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            CUSTOM MARKER PREFERENCES
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['showNumbers', 'Yard 10–50', showNumbers],
                ['showMidMarkers', 'Mid 15/25/35/45', showMidMarkers],
                ['showSideMarkers', 'Side Markers', showSideMarkers],
                ['showHashes', 'Hashes', showHashes],
                ['showGrid', 'Grid Lines', showGrid],
              ] as Array<[keyof VenueMarkersConfig, string, boolean]>
            ).map(([key, label, on]) => (
              <button
                key={key}
                type="button"
                onClick={() => onCustomMarkersChange({ ...customMarkers, [key]: !on })}
                className="px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer transition-colors"
                style={{
                  backgroundColor: on ? '#0284c7' : 'var(--bg-panel)',
                  borderColor: on ? '#0369a1' : 'var(--border-color)',
                  color: on ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {on ? '✓ ' : ''}
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 pt-1 border-t text-[11px]" style={{ borderColor: 'var(--border-color)' }}>
            {/* Beginner-Friendly Front Marker Center Max Picker (10 · 20 … Max … 20 · 10) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                  Front Marker Max (Center)
                </span>
                <span className="font-mono-meta text-[10px] font-bold text-emerald-500">
                  10 · 20 … {frontMax} … 20 · 10
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[30, 40, 50, 60, 80, 100].map((val) => {
                  const active = frontMax === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        onCustomMarkersChange({
                          ...customMarkers,
                          frontMarkerMax: val,
                          markerCount: Math.max(1, Math.min(21, Math.round(val / 10) * 2 - 1)),
                        })
                      }
                      className="px-2.5 py-1 rounded-full border text-[11px] font-extrabold cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                        color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                        borderColor: active ? 'var(--border-strong)' : 'var(--border-color)',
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
                  value={frontMax}
                  onChange={(e) => {
                    const clamped = Math.max(20, Math.min(100, Number(e.target.value) || 50));
                    onCustomMarkersChange({
                      ...customMarkers,
                      frontMarkerMax: clamped,
                      markerCount: Math.max(1, Math.min(21, Math.round(clamped / 10) * 2 - 1)),
                    });
                  }}
                  title="Pick center max for front markers (auto steps by 10)"
                  className="w-16 px-2 py-1 rounded-full border bg-transparent font-bold text-center outline-none ml-auto"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              </div>
            </div>

            {/* Front Marker Placement (Inside Field / On 0 Line / Outside 0 Line) */}
            <div className="space-y-1">
              <span className="font-bold text-[10px] block" style={{ color: 'var(--text-secondary)' }}>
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
                  const active = frontPos === posId;
                  return (
                    <button
                      key={posId}
                      type="button"
                      onClick={() =>
                        onCustomMarkersChange({
                          ...customMarkers,
                          frontMarkerPosition: posId,
                        })
                      }
                      className="py-1 px-2 rounded-full border text-[10.5px] font-bold cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                        color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                        borderColor: active ? 'var(--border-strong)' : 'var(--border-color)',
                      }}
                    >
                      {posLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Beginner-Friendly Max Side Marker Picker (auto steps by 5!) */}
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                  Side Marker Max
                </span>
                <span className="font-mono-meta text-[10px] font-bold text-sky-500">
                  {sideMax} · {Math.max(0, sideMax - 5)} · {Math.max(0, sideMax - 10)} · {Math.max(0, sideMax - 15)} … 0
                </span>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {[30, 45, 60, 80, 100].map((val) => {
                  const active = sideMax === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() =>
                        onCustomMarkersChange({
                          ...customMarkers,
                          sideMarkerMax: val,
                          sideMarkerStep: 5,
                        })
                      }
                      className="px-2.5 py-1 rounded-full border text-[11px] font-extrabold cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-panel)',
                        color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                        borderColor: active ? 'var(--border-strong)' : 'var(--border-color)',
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
                  value={sideMax}
                  onChange={(e) => {
                    const clamped = Math.max(15, Math.min(100, Number(e.target.value) || 45));
                    onCustomMarkersChange({
                      ...customMarkers,
                      sideMarkerMax: clamped,
                      sideMarkerStep: 5,
                    });
                  }}
                  title="Pick any maximum side marker (steps by 5 automatically)"
                  className="w-16 px-2 py-1 rounded-full border bg-transparent font-bold text-center outline-none ml-auto"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              </div>
            </div>

            {/* Mid-Marker Color */}
            <label className="flex items-center justify-between gap-2 pt-0.5">
              <span className="font-bold text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                Mid-Marker Color (15/25/35/45)
              </span>
              <input
                type="color"
                value={midColor}
                onChange={(e) =>
                  onCustomMarkersChange({ ...customMarkers, midMarkerColor: e.target.value })
                }
                className="w-16 h-6 rounded-lg border cursor-pointer bg-transparent p-0.5"
                style={{ borderColor: 'var(--border-color)' }}
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
