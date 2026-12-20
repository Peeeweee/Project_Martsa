import React from 'react';
import { Printer, X, FileText } from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { formatMarchingCoordinate } from '../utils/coordinates';
import { computePerformerStride } from '../utils/formations';

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * Print-ready Master Director Drill Packet (Save as PDF via browser Print).
 * Renders one crisp page per Set with a top-down SVG field chart + full
 * real marching band yard-line & hash coordinate roster table!
 */
export const DirectorPacketModal: React.FC<Props> = ({ open, onClose }) => {
  const { showName, sets, performers, instruments, venue } = useBandStore();

  if (!open) return null;

  const instMap = new Map(instruments.map((i) => [i.id, i]));
  const perfMetaMap = new Map(performers.map((p) => [p.id, p]));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs print:static print:p-0 print:bg-white"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] rounded-3xl border-2 shadow-2xl flex flex-col overflow-hidden print:max-h-none print:border-0 print:shadow-none print:rounded-none"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Action Bar (hidden when printing) */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0 print:hidden"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 text-emerald-500" />
            <div>
              <h2 className="text-base font-extrabold">Master Director Drill Packet (PDF)</h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                {showName} · {sets.length} Sets · {performers.length} Performers · Real 8-to-5 Coordinates
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="btn-tactile px-4 py-2 rounded-full border-2 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: '#10b981',
                borderColor: '#065f46',
                color: '#ffffff',
              }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save as PDF</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-full border cursor-pointer hover:opacity-80"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Printable Pages */}
        <div className="p-5 overflow-y-auto space-y-8 print:p-2 print:overflow-visible">
          {sets.map((set, sIdx) => {
            const prevSet = sIdx > 0 ? sets[sIdx - 1] : null;
            const prevMap = prevSet
              ? new Map(prevSet.performers.map((p) => [p.id, p]))
              : null;

            return (
              <section
                key={set.id}
                className="rounded-2xl border-2 p-5 space-y-4 print:break-after-page print:border-zinc-300"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                }}
              >
                {/* Page Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border-color)' }}>
                  <div>
                    <div className="font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                      {showName} · CHART {sIdx + 1} OF {sets.length}
                    </div>
                    <h3 className="text-lg font-extrabold">{set.name}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-meta">
                    <span className="px-2.5 py-1 rounded-full border font-bold" style={{ borderColor: 'var(--border-color)' }}>
                      {sIdx === 0 ? 'Opening Hold' : `${set.counts} Counts · ${set.durationSeconds}s @ ${set.bpm} BPM`}
                    </span>
                    <span className="px-2.5 py-1 rounded-full border font-bold uppercase" style={{ borderColor: 'var(--border-color)' }}>
                      {set.transitionStyle}
                    </span>
                  </div>
                </div>

                {set.notes && (
                  <div className="px-3 py-2 rounded-xl border text-xs" style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-panel)' }}>
                    <strong>Director Note:</strong> {set.notes}
                  </div>
                )}

                {/* Crisp Top-Down SVG Field Diagram */}
                <div className="w-full rounded-xl overflow-hidden border" style={{ borderColor: 'var(--border-color)' }}>
                  <svg
                    viewBox={`0 0 ${venue.width} ${venue.height}`}
                    className="w-full h-56 block bg-[#14532d]"
                    preserveAspectRatio="xMidYMid meet"
                  >
                    {/* Yard Lines */}
                    {Array.from({ length: Math.floor(venue.width / 5) + 1 }, (_, i) => i * 5).map((xVal) => (
                      <line
                        key={xVal}
                        x1={xVal}
                        y1={0}
                        x2={xVal}
                        y2={venue.height}
                        stroke={xVal % 10 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(250,204,21,0.3)'}
                        strokeWidth={xVal % 10 === 0 ? 0.35 : 0.2}
                        strokeDasharray={xVal % 10 === 0 ? undefined : '1,1'}
                      />
                    ))}
                    {/* Hashes */}
                    <line
                      x1={0}
                      y1={venue.height * 0.35}
                      x2={venue.width}
                      y2={venue.height * 0.35}
                      stroke="rgba(255,255,255,0.35)"
                      strokeWidth={0.25}
                      strokeDasharray="1.5,1.5"
                    />
                    <line
                      x1={0}
                      y1={venue.height * 0.65}
                      x2={venue.width}
                      y2={venue.height * 0.65}
                      stroke="rgba(255,255,255,0.35)"
                      strokeWidth={0.25}
                      strokeDasharray="1.5,1.5"
                    />
                    {/* Performers */}
                    {set.performers.map((sp) => {
                      const meta = perfMetaMap.get(sp.id);
                      const inst = meta ? instMap.get(meta.instrumentId) : undefined;
                      const dotColor = inst?.defaultColor ?? '#f59e0b';
                      return (
                        <g key={sp.id}>
                          <circle
                            cx={sp.x}
                            cy={sp.y}
                            r={1.15}
                            fill={dotColor}
                            stroke="#ffffff"
                            strokeWidth={0.25}
                          />
                          <text
                            x={sp.x}
                            y={sp.y - 1.5}
                            textAnchor="middle"
                            fontSize={1.65}
                            fontWeight={700}
                            fill="#ffffff"
                          >
                            {meta?.code ?? ''}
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
                      <tr className="border-b font-mono-meta text-[10px] uppercase" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                        <th className="py-1.5 pr-2">Code</th>
                        <th className="py-1.5 pr-2">Student</th>
                        <th className="py-1.5 pr-2">Instrument</th>
                        <th className="py-1.5 pr-2">Field Coordinate (8-to-5 Steps)</th>
                        <th className="py-1.5 pr-2">Stride</th>
                        <th className="py-1.5">Action / Timing</th>
                      </tr>
                    </thead>
                    <tbody>
                      {set.performers.map((sp) => {
                        const meta = perfMetaMap.get(sp.id);
                        if (!meta) return null;
                        const inst = instMap.get(meta.instrumentId);
                        const coord = formatMarchingCoordinate(sp.x, sp.y, venue);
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
                        if (sp.action) timingNotes.push(sp.action);
                        if (sp.timing?.skipSet) timingNotes.push('SKIP → Rejoin');
                        if ((sp.timing?.loopCount ?? 1) > 1) timingNotes.push(`Loop ${sp.timing!.loopCount}x`);
                        if (sp.timing?.lockHornFacing) timingNotes.push('Slide Lock');
                        if ((sp.waypoints?.length ?? 0) > 0) timingNotes.push(`${sp.waypoints!.length + 1} Moves`);

                        return (
                          <tr key={sp.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-color)' }}>
                            <td className="py-1.5 pr-2 font-mono-meta font-extrabold">{meta.code}</td>
                            <td className="py-1.5 pr-2">{meta.name || '—'}</td>
                            <td className="py-1.5 pr-2" style={{ color: 'var(--text-secondary)' }}>
                              {inst?.name ?? meta.instrumentId}
                            </td>
                            <td className="py-1.5 pr-2 font-semibold">{coord.shortSummary}</td>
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
        </div>
      </div>
    </div>
  );
};
