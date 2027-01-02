import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, FileText, Scissors, LayoutGrid } from 'lucide-react';
import QRCode from 'qrcode';
import { useBandStore } from '../store/useBandStore';
import { FIELD_THEMES } from '../data/themes';
import { formatMarchingCoordinate } from '../utils/coordinates';
import { computePerformerStride } from '../utils/formations';
import { getPerformerParadeRankFile } from '../utils/paradeFormations';
import type { NodeShape } from '../types/band';

interface Props {
  open: boolean;
  onClose: () => void;
}

type PacketMode = 'both' | 'setup' | 'charts' | 'cards';

/** Renders a distinct section-shaped marcher icon + facing pointer for crisp PDF drill charts! */
function renderMarcherShapeSvg(
  shape: NodeShape,
  x: number,
  y: number,
  r: number,
  fill: string,
  stroke: string
) {
  if (shape === 'diamond') {
    const pts = `${x},${y - r * 1.15} ${x + r * 1.15},${y} ${x},${y + r * 1.15} ${x - r * 1.15},${y}`;
    return <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={0.28} />;
  }
  if (shape === 'square' || shape === 'box') {
    return (
      <rect
        x={x - r * 0.92}
        y={y - r * 0.92}
        width={r * 1.84}
        height={r * 1.84}
        rx={0.28}
        fill={fill}
        stroke={stroke}
        strokeWidth={0.28}
      />
    );
  }
  if (shape === 'triangle') {
    const pts = `${x},${y - r * 1.18} ${x + r * 1.08},${y + r * 0.9} ${x - r * 1.08},${y + r * 0.9}`;
    return <polygon points={pts} fill={fill} stroke={stroke} strokeWidth={0.28} />;
  }
  if (shape === 'star') {
    const pts: string[] = [];
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r * 1.28 : r * 0.56;
      pts.push(`${(x + Math.cos(ang) * rad).toFixed(2)},${(y + Math.sin(ang) * rad).toFixed(2)}`);
    }
    return <polygon points={pts.join(' ')} fill={fill} stroke={stroke} strokeWidth={0.24} />;
  }
  if (shape === 'shield' || shape === 'hexagon') {
    const pts: string[] = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3 - Math.PI / 6;
      pts.push(`${(x + Math.cos(ang) * r * 1.1).toFixed(2)},${(y + Math.sin(ang) * r * 1.1).toFixed(2)}`);
    }
    return <polygon points={pts.join(' ')} fill={fill} stroke={stroke} strokeWidth={0.28} />;
  }
  return <circle cx={x} cy={y} r={r} fill={fill} stroke={stroke} strokeWidth={0.28} />;
}

/**
 * Print-ready Master Director Binder & Cut-Out Student Coordinate Cards (Save as PDF via Print).
 * Portaled directly to `document.body` so `@media print` hides `#root` completely —
 * giving a crisp, multi-page PDF with full green field turf, yard numbers, mid/side markers,
 * band crest, section-shaped marcher icons with facing arrows, and 2x2 cut-out Student QR cards!
 */
export const DirectorPacketModal: React.FC<Props> = ({ open, onClose }) => {
  const {
    showName,
    bandName,
    bandLogoUrl,
    drillMode,
    paradeConfig,
    sets,
    performers,
    props,
    instruments,
    venue,
    fieldTheme,
  } = useBandStore();
  const [packetMode, setPacketMode] = useState<PacketMode>('both');
  const [qrMap, setQrMap] = useState<Record<string, string>>({});

  const instMap = useMemo(() => new Map(instruments.map((i) => [i.id, i])), [instruments]);
  const perfMetaMap = useMemo(() => new Map(performers.map((p) => [p.id, p])), [performers]);

  // Toggle body print-isolation class while modal is open
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('martsa-print-active');
    return () => {
      document.body.classList.remove('martsa-print-active');
    };
  }, [open]);

  // Generate offline scannable QR codes for every student's personal 04 Player POV link
  useEffect(() => {
    if (!open || (packetMode !== 'cards' && packetMode !== 'both')) return;
    let cancelled = false;
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://martsa.app';

    Promise.all(
      performers.map(async (p) => {
        const url = `${origin}/?pov=${encodeURIComponent(p.code)}`;
        try {
          const dataUrl = await QRCode.toDataURL(url, {
            width: 112,
            margin: 1,
            color: { dark: '#09090b', light: '#ffffff' },
          });
          return [p.id, dataUrl] as const;
        } catch {
          return [p.id, ''] as const;
        }
      })
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<string, string> = {};
      for (const [id, dataUrl] of entries) {
        if (dataUrl) next[id] = dataUrl;
      }
      setQrMap(next);
    });

    return () => {
      cancelled = true;
    };
  }, [open, packetMode, performers]);

  // Chunk students into pages of 4 (clean 2x2 cut-out pocket card sheets!)
  const studentPages = useMemo(() => {
    const pages: Array<typeof performers> = [];
    for (let i = 0; i < performers.length; i += 4) {
      pages.push(performers.slice(i, i + 4));
    }
    return pages;
  }, [performers]);

  if (!open) return null;

  const showSetup = packetMode === 'both' || packetMode === 'setup';
  const showCharts = packetMode === 'both' || packetMode === 'charts';
  const showCards = packetMode === 'both' || packetMode === 'cards';
  const theme = FIELD_THEMES[fieldTheme] ?? FIELD_THEMES['turf-green'];
  const markers = venue.markers;

  // Precompute yard marker coordinates for the SVG chart
  const frontMax = Math.max(20, Math.min(100, markers?.frontMarkerMax ?? 50));
  const markerCount = Math.max(1, Math.min(21, Math.round(frontMax / 10) * 2 - 1));
  const startX = venue.type === 'football' ? 10 : 0;
  const endX = venue.type === 'football' ? venue.width - 10 : venue.width;
  const playableW = endX - startX;
  const intervals = markerCount + 1;
  const centerIdx = Math.ceil(markerCount / 2);

  const stripeCount = Math.max(8, Math.round(venue.width / 5));
  const stripeW = venue.width / stripeCount;

  const modalContent = (
    <div
      className="martsa-print-portal fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs print:static print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden print:max-w-none print:max-h-none print:border-0 print:shadow-none print:rounded-none"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar (hidden when printing) */}
        <div
          className="px-4 sm:px-5 py-3 border-b flex items-start justify-between gap-2 shrink-0 print:hidden"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5 flex-1 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <FileText className="w-5 h-5 text-emerald-500 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold truncate">
                  {drillMode === 'parade'
                    ? 'Parade Director Packet & Student QR Cards'
                    : 'Director Binder & Cut-Out Student QR Cards'}
                </h2>
                <p className="font-mono-meta text-[10px] truncate" style={{ color: 'var(--text-secondary)' }}>
                  {bandName ? `${bandName} · ` : ''}
                  {showName} · {sets.length} {drillMode === 'parade' ? 'Segments' : 'Sets'} · {performers.length} Marchers
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Print Mode Switcher */}
              <div
                className="inline-flex rounded-lg border p-0.5 text-[10px] font-bold"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                {(
                  [
                    { id: 'both', label: 'Full Binder', icon: LayoutGrid },
                    { id: 'setup', label: 'Setup Sheet', icon: FileText },
                    { id: 'charts', label: drillMode === 'parade' ? 'Route Charts' : 'Set Charts', icon: FileText },
                    { id: 'cards', label: 'Student QR Cards', icon: Scissors },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = packetMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPacketMode(tab.id)}
                      className="px-2.5 py-1 rounded-md flex items-center gap-1 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-color)' : 'transparent',
                        color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                      }}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => window.print()}
                className="btn-tactile px-3.5 py-1.5 rounded-lg border text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: '#10b981',
                  borderColor: '#065f46',
                  color: '#ffffff',
                }}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Save PDF</span>
              </button>
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80 shrink-0"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Printable Pages */}
        <div className="p-5 overflow-y-auto space-y-8 print:p-3 print:space-y-4 print:overflow-visible">
          {/* === PART 0: 1-PAGE FIELD GRID & CONE SETUP SHEET (FOR GROUND / PROPS CREW!) === */}
          {showSetup && (
            <section
              className="rounded-xl border p-5 space-y-4 print:rounded-none print:border-zinc-300"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-strong)',
                breakAfter: showCharts || showCards ? 'page' : 'auto',
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-color)' }}>
                <div>
                  <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-widest text-amber-600 dark:text-amber-400">
                    GROUND CREW &amp; PROPS · FIELD / CONE SETUP SHEET
                  </div>
                  <h3 className="font-display text-lg font-black mt-0.5">
                    {bandName ? `${bandName} — ` : ''}{showName}
                  </h3>
                </div>
                <div className="font-mono-meta text-[10px] font-bold text-right" style={{ color: 'var(--text-secondary)' }}>
                  <div>Mode: {drillMode === 'parade' ? 'STREET PARADE' : 'SHOWDOWN / FIELD'}</div>
                  <div>{performers.length} Total Marchers · {sets.length} {drillMode === 'parade' ? 'Segments' : 'Sets'}</div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-lg border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                  <div className="font-mono-meta text-[9px] uppercase opacity-65">Playable Area</div>
                  <div className="font-extrabold text-sm mt-0.5">{venue.width} × {venue.height} {venue.unitLabel}</div>
                </div>
                <div className="p-3 rounded-lg border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                  <div className="font-mono-meta text-[9px] uppercase opacity-65">Front Markers / Cones</div>
                  <div className="font-extrabold text-sm mt-0.5">
                    {drillMode === 'parade'
                      ? `${paradeConfig.filesWide} Files Wide · ${paradeConfig.cadenceBpm} BPM`
                      : `Every ${markers?.gridStep ?? 5} ${venue.unitLabel} (${markers?.markerStyle ?? 'painted'})`}
                  </div>
                </div>
                <div className="p-3 rounded-lg border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                  <div className="font-mono-meta text-[9px] uppercase opacity-65">Front Pit Apron</div>
                  <div className="font-extrabold text-sm mt-0.5">
                    {(venue.extraSpace?.front ?? 0) > 0 ? `+${venue.extraSpace?.front} ${venue.unitLabel} forward` : 'None'}
                  </div>
                </div>
                <div className="p-3 rounded-lg border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                  <div className="font-mono-meta text-[9px] uppercase opacity-65">Back Backdrop Zone</div>
                  <div className="font-extrabold text-sm mt-0.5">
                    {(venue.extraSpace?.back ?? 0) > 0 ? `+${venue.extraSpace?.back} ${venue.unitLabel} rear` : 'None'}
                  </div>
                </div>
              </div>

              {/* Section Headcount Breakdown for Equipment / Props Crew */}
              <div className="space-y-1.5">
                <div className="font-mono-meta text-[9.5px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  SECTION HEADCOUNT &amp; EQUIPMENT CHECKLIST
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {Array.from(
                    performers.reduce((acc, p) => {
                      const name = instMap.get(p.instrumentId)?.name ?? p.instrumentId;
                      acc.set(name, (acc.get(name) ?? 0) + 1);
                      return acc;
                    }, new Map<string, number>())
                  ).map(([instName, cnt]) => (
                    <div
                      key={instName}
                      className="px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2"
                      style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                    >
                      <span className="truncate font-semibold">{instName}</span>
                      <span className="font-mono-meta font-extrabold shrink-0">{cnt}</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* === PART 1: OVERHEAD SET CHARTS (1 PAGE PER SET) === */}
          {showCharts &&
            sets.map((set, sIdx) => {
              const prevSet = sIdx > 0 ? sets[sIdx - 1] : null;
              const prevMap = prevSet
                ? new Map(prevSet.performers.map((p) => [p.id, p]))
                : null;
              const propSnapMap = new Map(set.props.map((pr) => [pr.id, pr]));

              return (
                <section
                  key={set.id}
                  className="rounded-xl border p-5 space-y-4 print:break-after-page print:border-zinc-300 print:rounded-none print:bg-white"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                  }}
                >
                  {/* Page Header */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"
                    style={{ borderColor: 'var(--border-color)' }}
                  >
                    <div className="flex items-center gap-3">
                      {bandLogoUrl && (
                        <img
                          src={bandLogoUrl}
                          alt="Band Logo"
                          className="w-9 h-9 object-contain rounded border p-0.5 bg-white"
                          style={{ borderColor: 'var(--border-color)' }}
                        />
                      )}
                      <div>
                        <div
                          className="font-mono-meta text-[10px] font-bold uppercase tracking-wider"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {bandName ? `${bandName} · ` : ''}
                          {showName} · CHART {sIdx + 1} OF {sets.length}
                        </div>
                        <h3 className="text-lg font-extrabold">{set.name}</h3>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono-meta">
                      <span
                        className="px-2.5 py-1 rounded-md border font-bold"
                        style={{ borderColor: 'var(--border-color)' }}
                      >
                        {sIdx === 0
                          ? `Opening Hold · ${set.holdSeconds}s`
                          : `${set.counts} Counts · ${set.durationSeconds}s @ ${set.bpm} BPM`}
                      </span>
                      <span
                        className="px-2.5 py-1 rounded-md border font-bold uppercase"
                        style={{ borderColor: 'var(--border-color)' }}
                      >
                        {set.transitionStyle}
                      </span>
                    </div>
                  </div>

                  {set.notes && (
                    <div
                      className="px-3 py-2 rounded-lg border text-xs"
                      style={{
                        borderColor: 'var(--border-color)',
                        backgroundColor: 'var(--bg-panel)',
                      }}
                    >
                      <strong>Director Note:</strong> {set.notes}
                    </div>
                  )}

                  {/* Rich Full-Color Print-Safe SVG Field Diagram (Turf Stripes + Yard/Mid/Side Markers + Section Icons!) */}
                  <div
                    className="w-full rounded-lg overflow-hidden border"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <svg
                      viewBox={`-9 -5 ${venue.width + 18} ${venue.height + 10}`}
                      className="w-full h-64 block"
                      preserveAspectRatio="xMidYMid meet"
                    >
                      {drillMode === 'parade' ? (
                        <>
                          {/* Street Parade Dark Asphalt Surface + Concrete Curbs + Yellow Dashed Centerline */}
                          <rect x={-9} y={-5} width={venue.width + 18} height={venue.height + 10} fill="#0f172a" />
                          <rect x={0} y={0} width={venue.width} height={venue.height} fill="#1e222b" />
                          <rect x={0} y={0} width={venue.width} height={venue.height * 0.09} fill="#334155" />
                          <rect x={0} y={venue.height * 0.91} width={venue.width} height={venue.height * 0.09} fill="#334155" />
                          <line x1={0} y1={venue.height * 0.09} x2={venue.width} y2={venue.height * 0.09} stroke="#e2e8f0" strokeWidth={0.45} />
                          <line x1={0} y1={venue.height * 0.91} x2={venue.width} y2={venue.height * 0.91} stroke="#e2e8f0" strokeWidth={0.45} />
                          <line
                            x1={0}
                            y1={venue.height / 2}
                            x2={venue.width}
                            y2={venue.height / 2}
                            stroke="#facc15"
                            strokeWidth={0.6}
                            strokeDasharray="3.2,2.4"
                          />
                          {bandLogoUrl && (
                            <image
                              href={bandLogoUrl}
                              x={venue.width / 2 - 5}
                              y={venue.height / 2 - 5}
                              width={10}
                              height={10}
                              opacity={0.28}
                              preserveAspectRatio="xMidYMid meet"
                            />
                          )}
                          <text
                            x={venue.width / 2}
                            y={-1.4}
                            textAnchor="middle"
                            fontSize={2.1}
                            fontWeight={800}
                            fill="#94a3b8"
                            fontFamily="ui-monospace, SFMono-Regular, monospace"
                          >
                            LEFT CURB · SPECTATORS
                          </text>
                          <text
                            x={venue.width / 2}
                            y={venue.height + 2.8}
                            textAnchor="middle"
                            fontSize={2.1}
                            fontWeight={800}
                            fill="#f59e0b"
                            fontFamily="ui-monospace, SFMono-Regular, monospace"
                          >
                            RIGHT CURB · MARCH DIRECTION →
                          </text>
                        </>
                      ) : (
                        <>
                          {/* Outer Apron (SVG rect so browsers NEVER strip it when printing!) */}
                          <rect
                            x={-5}
                            y={-4}
                            width={venue.width + 10}
                            height={venue.height + 8}
                            fill={theme.outsideBg}
                          />

                          {/* Alternating Mowed Field Turf Stripes */}
                          {Array.from({ length: stripeCount }, (_, i) => (
                            <rect
                              key={`stripe-${i}`}
                              x={i * stripeW}
                              y={0}
                              width={stripeW + 0.08}
                              height={venue.height}
                              fill={i % 2 === 0 ? theme.surface : theme.surfaceAlt}
                            />
                          ))}

                          {/* Football Endzone Tint */}
                          {venue.type === 'football' && (
                            <>
                              <rect x={0} y={0} width={10} height={venue.height} fill="rgba(0,0,0,0.18)" />
                              <rect
                                x={venue.width - 10}
                                y={0}
                                width={10}
                                height={venue.height}
                                fill="rgba(0,0,0,0.18)"
                              />
                            </>
                          )}

                          {/* Band Logo Watermark on 50-yd Center */}
                          {bandLogoUrl && (
                            <image
                              href={bandLogoUrl}
                              x={venue.width / 2 - 7}
                              y={venue.height / 2 - 7}
                              width={14}
                              height={14}
                              opacity={0.35}
                              preserveAspectRatio="xMidYMid meet"
                            />
                          )}

                          {/* Vertical Yard Lines (every 5 yds) */}
                          {Array.from(
                            { length: Math.floor(venue.width / 5) + 1 },
                            (_, i) => i * 5
                          ).map((xVal) => (
                            <line
                              key={`vx-${xVal}`}
                              x1={xVal}
                              y1={0}
                              x2={xVal}
                              y2={venue.height}
                              stroke={
                                xVal % 10 === 0
                                  ? 'rgba(255,255,255,0.68)'
                                  : 'rgba(250,204,21,0.38)'
                              }
                              strokeWidth={xVal % 10 === 0 ? 0.32 : 0.18}
                              strokeDasharray={xVal % 10 === 0 ? undefined : '1,1'}
                            />
                          ))}

                          {/* Horizontal Grid & Hashes */}
                          <line
                            x1={0}
                            y1={venue.height * 0.35}
                            x2={venue.width}
                            y2={venue.height * 0.35}
                            stroke="rgba(255,255,255,0.52)"
                            strokeWidth={0.28}
                            strokeDasharray="1.4,1.4"
                          />
                          <line
                            x1={0}
                            y1={venue.height * 0.65}
                            x2={venue.width}
                            y2={venue.height * 0.65}
                            stroke="rgba(255,255,255,0.52)"
                            strokeWidth={0.28}
                            strokeDasharray="1.4,1.4"
                          />

                          {/* Center 50 Cross */}
                          <line
                            x1={venue.width / 2 - 1.5}
                            y1={venue.height / 2}
                            x2={venue.width / 2 + 1.5}
                            y2={venue.height / 2}
                            stroke="#ffffff"
                            strokeWidth={0.35}
                          />
                          <line
                            x1={venue.width / 2}
                            y1={venue.height / 2 - 1.5}
                            x2={venue.width / 2}
                            y2={venue.height / 2 + 1.5}
                            stroke="#ffffff"
                            strokeWidth={0.35}
                          />

                          {/* Crisp Outer Sideline Border */}
                          <rect
                            x={0}
                            y={0}
                            width={venue.width}
                            height={venue.height}
                            fill="none"
                            stroke="rgba(255,255,255,0.9)"
                            strokeWidth={0.42}
                          />

                          {/* Front & Back Yard Numbers (10 20 30 40 50 40 30 20 10) */}
                          {markers?.showNumbers !== false &&
                            Array.from({ length: markerCount }, (_, idx) => {
                              const i = idx + 1;
                              const wx = startX + (playableW * i) / intervals;
                              const val = Math.max(5, frontMax - Math.abs(i - centerIdx) * 10);
                              const isCenter = i === centerIdx;
                              return (
                                <g key={`yn-${i}`}>
                                  <text
                                    x={wx}
                                    y={venue.height - 2.2}
                                    textAnchor="middle"
                                    fontSize={2.6}
                                    fontWeight={900}
                                    fill={isCenter ? '#fb923c' : '#ffffff'}
                                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                                  >
                                    {val}
                                  </text>
                                  <text
                                    x={wx}
                                    y={3.4}
                                    textAnchor="middle"
                                    fontSize={2.4}
                                    fontWeight={900}
                                    fill={isCenter ? '#fb923c' : 'rgba(255,255,255,0.85)'}
                                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                                  >
                                    {val}
                                  </text>
                                </g>
                              );
                            })}
                        </>
                      )}

                      {/* Mid-Yard Markers (15, 25, 35, 45) — Showdown only */}
                      {drillMode !== 'parade' && markers?.showMidMarkers &&
                        Array.from({ length: markerCount - 1 }, (_, idx) => {
                          const i = idx + 1;
                          const wx1 = startX + (playableW * i) / intervals;
                          const wx2 = startX + (playableW * (i + 1)) / intervals;
                          const midWx = (wx1 + wx2) / 2;
                          const v1 = Math.max(5, frontMax - Math.abs(i - centerIdx) * 10);
                          const v2 = Math.max(5, frontMax - Math.abs(i + 1 - centerIdx) * 10);
                          const midVal = Math.round((v1 + v2) / 2);
                          return (
                            <text
                              key={`mid-${i}`}
                              x={midWx}
                              y={venue.height - 4.8}
                              textAnchor="middle"
                              fontSize={1.8}
                              fontWeight={800}
                              fill={markers.midMarkerColor || '#facc15'}
                              fontFamily="ui-monospace, SFMono-Regular, monospace"
                            >
                              {midVal}
                            </text>
                          );
                        })}

                      {/* Side Edge Markers (5..45) */}
                      {markers?.showSideMarkers && (() => {
                        const sMax = Math.max(5, markers.sideMarkerMax || 45);
                        const sStep = Math.max(1, markers.sideMarkerStep || 5);
                        const stepsCount = Math.floor(sMax / sStep);
                        return Array.from({ length: stepsCount }, (_, idx) => {
                          const val = (idx + 1) * sStep;
                          const wy = venue.height - (val / sMax) * venue.height;
                          return (
                            <g key={`side-${val}`}>
                              <text
                                x={-2.2}
                                y={wy + 0.6}
                                textAnchor="middle"
                                fontSize={1.9}
                                fontWeight={800}
                                fill="rgba(255,255,255,0.85)"
                                fontFamily="ui-monospace, SFMono-Regular, monospace"
                              >
                                {val}
                              </text>
                              <text
                                x={venue.width + 2.2}
                                y={wy + 0.6}
                                textAnchor="middle"
                                fontSize={1.9}
                                fontWeight={800}
                                fill="rgba(255,255,255,0.85)"
                                fontFamily="ui-monospace, SFMono-Regular, monospace"
                              >
                                {val}
                              </text>
                            </g>
                          );
                        });
                      })()}

                      {/* Stage Props (Podiums, Backdrops, Arches) */}
                      {props.map((pr) => {
                        const snap = propSnapMap.get(pr.id);
                        const px = snap?.x ?? pr.x;
                        const py = snap?.y ?? pr.y;
                        return (
                          <g key={pr.id}>
                            <rect
                              x={px - pr.width / 2}
                              y={py - pr.height / 2}
                              width={pr.width}
                              height={pr.height}
                              rx={0.5}
                              fill={pr.color || '#38bdf8'}
                              fillOpacity={0.55}
                              stroke="#ffffff"
                              strokeWidth={0.3}
                            />
                            <text
                              x={px}
                              y={py + 0.6}
                              textAnchor="middle"
                              fontSize={1.5}
                              fontWeight={800}
                              fill="#ffffff"
                            >
                              {pr.label}
                            </text>
                          </g>
                        );
                      })}

                      {/* Upgraded Section-Shaped Marcher Icons + Facing Pointers + Crisp Label Pills */}
                      {set.performers.map((sp) => {
                        const meta = perfMetaMap.get(sp.id);
                        const inst = meta ? instMap.get(meta.instrumentId) : undefined;
                        const dotColor = inst?.defaultColor ?? '#f59e0b';
                        const shape: NodeShape = inst?.shape ?? 'circle';
                        const isAbs = Boolean(meta?.isAbsent);
                        const code = meta?.code ?? '';
                        const ang = sp.facingAngle ?? Math.PI / 2;
                        const fx = sp.x + Math.cos(ang) * 1.65;
                        const fy = sp.y + Math.sin(ang) * 1.65;

                        if (isAbs) {
                          return (
                            <g key={sp.id}>
                              <circle
                                cx={sp.x}
                                cy={sp.y}
                                r={1.25}
                                fill="rgba(15,23,42,0.55)"
                                stroke="#f59e0b"
                                strokeWidth={0.34}
                                strokeDasharray="0.65,0.45"
                              />
                              <line
                                x1={sp.x - 0.55}
                                y1={sp.y - 0.55}
                                x2={sp.x + 0.55}
                                y2={sp.y + 0.55}
                                stroke="#f59e0b"
                                strokeWidth={0.32}
                              />
                              <line
                                x1={sp.x + 0.55}
                                y1={sp.y - 0.55}
                                x2={sp.x - 0.55}
                                y2={sp.y + 0.55}
                                stroke="#f59e0b"
                                strokeWidth={0.32}
                              />
                              <text
                                x={sp.x}
                                y={sp.y - 1.65}
                                textAnchor="middle"
                                fontSize={1.55}
                                fontWeight={800}
                                fill="#fde68a"
                                fontFamily="ui-monospace, SFMono-Regular, monospace"
                              >
                                {code}
                              </text>
                            </g>
                          );
                        }

                        const pillW = Math.max(3.2, code.length * 1.05 + 1.1);
                        return (
                          <g key={sp.id}>
                            {/* Subtle facing pointer tick */}
                            <line
                              x1={sp.x}
                              y1={sp.y}
                              x2={fx}
                              y2={fy}
                              stroke="rgba(255,255,255,0.85)"
                              strokeWidth={0.32}
                              strokeLinecap="round"
                            />
                            {/* Section-specific shape badge */}
                            {renderMarcherShapeSvg(shape, sp.x, sp.y, 1.12, dotColor, '#ffffff')}
                            {/* Dark crisp code pill so text stays razor-sharp in PDF */}
                            <rect
                              x={sp.x - pillW / 2}
                              y={sp.y - 3.05}
                              width={pillW}
                              height={1.65}
                              rx={0.45}
                              fill="rgba(9, 10, 14, 0.82)"
                            />
                            <text
                              x={sp.x}
                              y={sp.y - 1.85}
                              textAnchor="middle"
                              fontSize={1.32}
                              fontWeight={800}
                              fill="#ffffff"
                              fontFamily="ui-monospace, SFMono-Regular, monospace"
                            >
                              {code}
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>

                  {/* Coordinate Sheet Roster Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr
                          className="border-b font-mono-meta text-[10px] uppercase"
                          style={{
                            borderColor: 'var(--border-color)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <th className="py-1.5 pr-2">Code</th>
                          <th className="py-1.5 pr-2">Student</th>
                          <th className="py-1.5 pr-2">Instrument</th>
                          <th className="py-1.5 pr-2">
                            {drillMode === 'parade'
                              ? 'Parade Spot (Rank · File · Guide)'
                              : 'Field Coordinate (8-to-5 Steps)'}
                          </th>
                          <th className="py-1.5 pr-2">Stride</th>
                          <th className="py-1.5">Action / Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {set.performers.map((sp) => {
                          const meta = perfMetaMap.get(sp.id);
                          if (!meta) return null;
                          const inst = instMap.get(meta.instrumentId);
                          const coord = formatMarchingCoordinate(sp.x, sp.y, venue);
                          const paradeSpot =
                            drillMode === 'parade'
                              ? getPerformerParadeRankFile(meta.id, performers, instMap, paradeConfig)
                              : null;
                          const stride = prevMap
                            ? computePerformerStride(
                                {
                                  ...meta,
                                  x: sp.x,
                                  y: sp.y,
                                  currentMoveStyle: sp.moveStyle,
                                  currentWaypoints: sp.waypoints,
                                  currentTiming: sp.timing,
                                },
                                prevMap.get(sp.id),
                                set.counts || 16
                              )
                            : null;

                          const timingNotes: string[] = [];
                          if (meta.isAbsent) timingNotes.push('ABSENT HOLE');
                          if (sp.action) timingNotes.push(sp.action);
                          if (sp.timing?.skipSet) timingNotes.push('SKIP → Rejoin');
                          if ((sp.timing?.loopCount ?? 1) > 1)
                            timingNotes.push(`Loop ${sp.timing!.loopCount}x`);
                          if (sp.timing?.lockHornFacing) timingNotes.push('Slide Lock');
                          if ((sp.waypoints?.length ?? 0) > 0)
                            timingNotes.push(`${sp.waypoints!.length + 1} Moves`);

                          return (
                            <tr
                              key={sp.id}
                              className="border-b last:border-b-0"
                              style={{ borderColor: 'var(--border-color)' }}
                            >
                              <td className="py-1.5 pr-2 font-mono-meta font-extrabold">
                                {meta.code}
                              </td>
                              <td className="py-1.5 pr-2">{meta.name || '—'}</td>
                              <td
                                className="py-1.5 pr-2"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                {inst?.name ?? meta.instrumentId}
                              </td>
                              <td className="py-1.5 pr-2 font-semibold">
                                {paradeSpot
                                  ? `Rank ${paradeSpot.rank}/${paradeSpot.totalRanks} · File ${paradeSpot.file}/${paradeSpot.filesWide} · Guide: ${paradeSpot.guideCode ?? 'FRONT'}`
                                  : coord.shortSummary}
                              </td>
                              <td className="py-1.5 pr-2 font-mono-meta text-[11px]">
                                {sIdx === 0 ? 'Opening' : stride?.label ?? 'Hold'}
                              </td>
                              <td className="py-1.5 text-[11px]">
                                {timingNotes.length > 0 ? timingNotes.join(' · ') : '—'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}

          {/* === PART 2: CUT-OUT STUDENT POCKET COORDINATE CARDS (2x2 PER PAGE WITH PERSONAL QR!) === */}
          {showCards &&
            studentPages.map((group, pageIdx) => (
              <section
                key={`cards-page-${pageIdx}`}
                className="space-y-3 print:break-after-page"
              >
                <div
                  className="flex items-center justify-between font-mono-meta text-[10px] uppercase tracking-wider px-1 print:mb-2"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <span className="flex items-center gap-1.5">
                    <Scissors className="w-3 h-3" />
                    <span>
                      CUT-OUT STUDENT POCKET COORDINATE CARDS · PAGE {pageIdx + 1} OF{' '}
                      {studentPages.length}
                    </span>
                  </span>
                  <span>SCAN QR FOR LIVE 3D PLAYER POV</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 print:grid-cols-2 print:gap-3">
                  {group.map((student) => {
                    const inst = instMap.get(student.instrumentId);
                    const qrSrc = qrMap[student.id];

                    return (
                      <article
                        key={student.id}
                        className="rounded-lg border-2 border-dashed p-3.5 space-y-2.5 break-inside-avoid print:bg-white"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-strong)',
                        }}
                      >
                        {/* Student Card Header + Personal QR Code */}
                        <div
                          className="flex items-start justify-between gap-2.5 pb-2 border-b"
                          style={{ borderColor: 'var(--border-color)' }}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="px-1.5 py-0.5 rounded font-mono-meta text-[10px] font-extrabold text-white"
                                style={{ backgroundColor: inst?.defaultColor ?? '#E5482B' }}
                              >
                                {student.code}
                              </span>
                              <span
                                className="font-mono-meta text-[9px] uppercase tracking-wider truncate"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                {inst?.name ?? student.instrumentId}
                              </span>
                            </div>
                            <h4 className="font-display text-sm font-extrabold truncate mt-0.5">
                              {student.name || `Marcher ${student.code}`}
                            </h4>
                            <div
                              className="font-mono-meta text-[9px] truncate"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {bandName ? `${bandName} · ` : ''}
                              {showName}
                            </div>
                          </div>

                          {qrSrc && (
                            <div className="shrink-0 text-center">
                              <img
                                src={qrSrc}
                                alt={`QR for ${student.code}`}
                                className="w-16 h-16 rounded border bg-white p-0.5"
                                style={{ borderColor: 'var(--border-color)' }}
                              />
                              <div className="font-mono-meta text-[7.5px] font-bold uppercase tracking-wider mt-0.5 opacity-70">
                                3D POV
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Compact Set-by-Set Pocket Dot Sheet */}
                        <table className="w-full text-left border-collapse text-[10px]">
                          <thead>
                            <tr
                              className="border-b font-mono-meta text-[8.5px] uppercase"
                              style={{
                                borderColor: 'var(--border-color)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              <th className="py-1 pr-1.5">Set</th>
                              <th className="py-1 pr-1.5">Cts</th>
                              <th className="py-1 pr-1.5">
                                {drillMode === 'parade' ? 'Parade Rank & Guide' : 'Your Spot (8-to-5)'}
                              </th>
                              <th className="py-1">Cue</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sets.map((s, idx) => {
                              const snap = s.performers.find((sp) => sp.id === student.id);
                              if (!snap) return null;
                              const coord = formatMarchingCoordinate(snap.x, snap.y, venue);
                              const pf =
                                drillMode === 'parade'
                                  ? getPerformerParadeRankFile(student.id, performers, instMap, paradeConfig)
                                  : null;
                              return (
                                <tr
                                  key={s.id}
                                  className="border-b last:border-b-0"
                                  style={{ borderColor: 'var(--border-color)' }}
                                >
                                  <td className="py-1 pr-1.5 font-mono-meta font-extrabold whitespace-nowrap">
                                    S{idx + 1}
                                  </td>
                                  <td className="py-1 pr-1.5 font-mono-meta whitespace-nowrap">
                                    {idx === 0 ? 'Hold' : s.counts}
                                  </td>
                                  <td className="py-1 pr-1.5 font-semibold leading-tight">
                                    {pf
                                      ? `R${pf.rank} · F${pf.file} (Guide: ${pf.guideCode ?? 'LEAD'})`
                                      : coord.shortSummary}
                                  </td>
                                  <td className="py-1 font-mono-meta text-[9px] truncate max-w-[70px]">
                                    {snap.action || '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </article>
                    );
                  })}
                </div>
              </section>
            ))}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
