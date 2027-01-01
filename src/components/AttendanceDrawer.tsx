import React, { useEffect, useMemo, useState } from 'react';
import { X, Search, UserCheck, UserX, RotateCcw } from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { martsaGuard } from '../utils/martsaGuard';
import {
  subscribeLiveRehearsalReadiness,
  type LiveRehearsalState,
} from '../utils/rehearsalSync';

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * Clean Swiss-editorial Rehearsal Attendance & "Absent Hole" Drawer.
 * Mark any student absent in 1 tap — their spot turns into a glowing dashed
 * ABSENT HOLE marker on the 3D field so nearby marchers keep the gap open!
 */
export const AttendanceDrawer: React.FC<Props> = ({ open, onClose }) => {
  const { performers, instruments, sets, showName, activeDrillId, togglePerformersAbsent } =
    useBandStore();
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'absent'>('all');
  const [liveSync, setLiveSync] = useState<LiveRehearsalState>({
    presentByCode: {},
    masteredByKey: {},
    cloudConnected: false,
    lastSyncAt: 0,
  });

  useEffect(() => {
    if (!open) return;
    return subscribeLiveRehearsalReadiness(showName, activeDrillId, setLiveSync);
  }, [open, showName, activeDrillId]);

  const instMap = useMemo(
    () => new Map(instruments.map((i) => [i.id, i])),
    [instruments]
  );

  // Live Rehearsal Readiness % Dashboard (merges local + BroadcastChannel + Supabase Cloud QR check-ins!)
  const readiness = useMemo(() => {
    const totalSlots = Math.max(1, performers.length * Math.max(1, sets.length));
    let totalLearned = 0;
    let checkedInCount = 0;
    const bySec: Record<string, { label: string; color: string; learned: number; total: number }> = {};

    for (const p of performers) {
      if (liveSync.presentByCode[p.code] && !p.isAbsent) checkedInCount++;
      const inst = instMap.get(p.instrumentId);
      const secKey = inst?.category ?? 'brass';
      if (!bySec[secKey]) {
        bySec[secKey] = {
          label: secKey === 'colorguard' ? 'Color Guard' : secKey.charAt(0).toUpperCase() + secKey.slice(1),
          color: inst?.defaultColor ?? '#0ea5e9',
          learned: 0,
          total: 0,
        };
      }
      for (const s of sets) {
        bySec[secKey].total++;
        if (liveSync.masteredByKey[`${p.code}::${s.id}`]) {
          totalLearned++;
          bySec[secKey].learned++;
        }
      }
    }

    const overallPct = Math.round((totalLearned / totalSlots) * 100);
    const sections = Object.values(bySec)
      .filter((s) => s.total > 0)
      .map((s) => ({ ...s, pct: Math.round((s.learned / s.total) * 100) }))
      .sort((a, b) => b.pct - a.pct);

    return { overallPct, checkedInCount, sections };
  }, [performers, sets, instMap, liveSync]);

  const absentIds = useMemo(
    () => performers.filter((p) => p.isAbsent).map((p) => p.id),
    [performers]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return performers.filter((p) => {
      if (filterMode === 'absent' && !p.isAbsent) return false;
      if (!q) return true;
      const instName = instMap.get(p.instrumentId)?.name ?? '';
      return (
        p.code.toLowerCase().includes(q) ||
        (p.name ?? '').toLowerCase().includes(q) ||
        instName.toLowerCase().includes(q)
      );
    });
  }, [performers, filterMode, query, instMap]);

  if (!open) return null;

  const presentCount = performers.length - absentIds.length;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        className="w-full max-w-sm h-full border-l flex flex-col shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with 3px architectural left accent */}
        <div
          className="px-4 py-3.5 border-b border-l-[3px] flex items-center justify-between gap-2 shrink-0"
          style={{
            borderColor: 'var(--border-color)',
            borderLeftColor: absentIds.length > 0 ? '#f59e0b' : '#10b981',
          }}
        >
          <div>
            <div
              className="font-mono-meta text-[9px] font-extrabold uppercase tracking-widest"
              style={{ color: absentIds.length > 0 ? '#d97706' : '#059669' }}
            >
              REHEARSAL ATTENDANCE
            </div>
            <h2 className="font-display text-sm font-extrabold leading-tight mt-0.5">
              {presentCount} Present · {absentIds.length} Absent {absentIds.length === 1 ? 'Hole' : 'Holes'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border cursor-pointer hover:opacity-80"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Explainer + Live Rehearsal Readiness % Dashboard + Search + Filter */}
        <div
          className="px-4 py-3 border-b space-y-2.5 shrink-0"
          style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
        >
          {/* Live Rehearsal Readiness % Strip */}
          <div
            className="p-2.5 rounded-xl border space-y-2"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-meta text-[9px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                <span>REHEARSAL READINESS</span>
                <span
                  className="px-1.5 py-0 rounded text-[8px] font-extrabold"
                  style={{
                    backgroundColor: liveSync.cloudConnected
                      ? 'rgba(16, 185, 129, 0.16)'
                      : 'rgba(14, 165, 233, 0.14)',
                    color: liveSync.cloudConnected ? '#059669' : '#0284c7',
                  }}
                >
                  {liveSync.cloudConnected ? '● LIVE CLOUD' : '● LIVE LOCAL'}
                </span>
              </span>
              <span className="font-mono-meta text-[10px] font-extrabold">
                {readiness.overallPct}% Mastered · {readiness.checkedInCount} QR In
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-card)' }}>
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${Math.max(4, readiness.overallPct)}%`,
                  backgroundColor: readiness.overallPct >= 75 ? '#10b981' : readiness.overallPct >= 40 ? '#f59e0b' : '#0ea5e9',
                }}
              />
            </div>
            {readiness.sections.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {readiness.sections.slice(0, 5).map((sec) => (
                  <span
                    key={sec.label}
                    className="px-1.5 py-0.5 rounded border font-mono-meta text-[8.5px] font-bold flex items-center gap-1"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: sec.color }} />
                    <span>{sec.label}</span>
                    <span className="text-emerald-600 dark:text-emerald-400">{sec.pct}%</span>
                  </span>
                ))}
              </div>
            )}
          </div>

          <p className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
            Tap any absent student below to turn their spot into a dashed{' '}
            <strong className="text-amber-600 dark:text-amber-400">ABSENT HOLE</strong> on the 3D field so
            neighbors hold the gap open during practice.
          </p>

          <div
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
          >
            <Search className="w-3.5 h-3.5 shrink-0 opacity-60" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search code, student, or instrument..."
              className="flex-1 bg-transparent text-xs outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="opacity-60 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div
              className="inline-flex rounded-lg border p-0.5 text-[10px] font-bold"
              style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
            >
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className="px-2 py-0.5 rounded-md cursor-pointer"
                style={{
                  backgroundColor: filterMode === 'all' ? 'var(--accent-color)' : 'transparent',
                  color: filterMode === 'all' ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                All ({performers.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('absent')}
                className="px-2 py-0.5 rounded-md cursor-pointer"
                style={{
                  backgroundColor: filterMode === 'absent' ? '#f59e0b' : 'transparent',
                  color: filterMode === 'absent' ? '#09090b' : 'var(--text-secondary)',
                }}
              >
                Absent ({absentIds.length})
              </button>
            </div>

            {absentIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  togglePerformersAbsent(absentIds);
                  martsaGuard.notify({
                    tag: 'ATTENDANCE',
                    title: 'Marked all marchers Present',
                    tone: 'success',
                  });
                }}
                className="px-2 py-1 rounded-lg border text-[10px] font-extrabold flex items-center gap-1 cursor-pointer text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                style={{ borderColor: 'var(--border-color)' }}
              >
                <RotateCcw className="w-3 h-3" />
                <span>All Present</span>
              </button>
            )}
          </div>
        </div>

        {/* Performer List */}
        <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--border-color)' }}>
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs" style={{ color: 'var(--text-secondary)' }}>
              {filterMode === 'absent' ? 'Everyone is present on the field.' : 'No matching marchers.'}
            </div>
          ) : (
            filtered.map((p) => {
              const inst = instMap.get(p.instrumentId);
              const absent = Boolean(p.isAbsent);
              return (
                <div
                  key={p.id}
                  className="px-4 py-2 flex items-center justify-between gap-2 transition-colors"
                  style={{
                    backgroundColor: absent ? 'rgba(245, 158, 11, 0.08)' : 'transparent',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{
                        backgroundColor: absent ? '#f59e0b' : inst?.defaultColor ?? '#10b981',
                      }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono-meta text-xs font-extrabold">{p.code}</span>
                        <span className="text-xs font-semibold truncate">
                          {p.name || 'Unnamed Marcher'}
                        </span>
                      </div>
                      <div className="text-[10px] truncate" style={{ color: 'var(--text-secondary)' }}>
                        {inst?.name ?? p.instrumentId}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => togglePerformersAbsent([p.id])}
                    className="px-2.5 py-1 rounded-lg border text-[10px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                    style={{
                      backgroundColor: absent ? '#f59e0b' : 'var(--bg-card)',
                      borderColor: absent ? '#d97706' : 'var(--border-color)',
                      color: absent ? '#09090b' : 'var(--text-primary)',
                    }}
                  >
                    {absent ? <UserX className="w-3 h-3" /> : <UserCheck className="w-3 h-3 text-emerald-500" />}
                    <span>{absent ? 'Absent Hole' : 'Present'}</span>
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
