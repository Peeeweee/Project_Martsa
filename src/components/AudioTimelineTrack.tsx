import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Music, Flag, Scissors, Upload, X, RotateCcw, PlayCircle, Tv, Sparkles, Trash2 } from 'lucide-react';
import type { DrillSet } from '../types/band';
import {
  addSharedBeatMarker,
  clearSharedBeatMarkers,
  clearSharedShowAudio,
  formatAudioClock,
  getSharedShowAudio,
  loadSharedYouTubeAudio,
  removeSharedBeatMarker,
  setSharedAudioOffset,
  subscribeSharedShowAudio,
  toggleYouTubeVideoVisible,
} from '../utils/showAudio';
import { martsaGuard } from '../utils/martsaGuard';
import { useBandStore } from '../store/useBandStore';

interface AudioTimelineTrackProps {
  sets: DrillSet[];
  totalDuration: number;
  currentTime: number;
  activeSetIdx: number;
  onSeek: (timeSec: number) => void;
  onUpdateSetDuration: (setId: string, nextDurationSeconds: number) => void;
  onUploadMusicClick: () => void;
  /** Compact height when docked inside 02 Stage so the 3D field stays maximized */
  compact?: boolean;
}

/**
 * CapCut-style Audio Waveform & Beat-Timing Track for 03 Timeline:
 * - Renders the live decoded audio waveform
 * - Click/drag anywhere to scrub the 3D show + audio together
 * - Drag vertical Set boundary handles right on top of the waveform to time formations to musical hits
 * - Drop yellow Beat Cut markers (+ Mark Beat) & adjust Audio Start Offset (Trim In)
 */
export const AudioTimelineTrack: React.FC<AudioTimelineTrackProps> = ({
  sets,
  totalDuration,
  currentTime,
  activeSetIdx,
  onSeek,
  onUpdateSetDuration,
  onUploadMusicClick,
  compact = false,
}) => {
  const [audioSnap, setAudioSnap] = useState(() => ({ ...getSharedShowAudio() }));
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [draggingSetIdx, setDraggingSetIdx] = useState<number | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [beatFlash, setBeatFlash] = useState<string | null>(null);
  const currentTimeRef = useRef(currentTime);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    const sync = () => setAudioSnap({ ...getSharedShowAudio() });
    sync();
    return subscribeSharedShowAudio(sync);
  }, []);

  const hasAudioLoaded = Boolean((audioSnap.audio || audioSnap.youtubeVideoId) && audioSnap.fileName);

  const dropBeatMarkerNow = useCallback(() => {
    const t = Number(currentTimeRef.current.toFixed(2));
    addSharedBeatMarker(t);
    setBeatFlash(`Marked ${formatAudioClock(t)}`);
    useBandStore.getState().saveCurrentDrillToLibrary(false);
  }, []);

  useEffect(() => {
    if (!beatFlash) return;
    const timer = window.setTimeout(() => setBeatFlash(null), 1400);
    return () => window.clearTimeout(timer);
  }, [beatFlash]);

  // Global CapCut-style shortcut: press "M" while playing or scrubbing to drop a Beat Marker!
  useEffect(() => {
    if (!hasAudioLoaded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        dropBeatMarkerNow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasAudioLoaded, dropBeatMarkerNow]);

  if (!hasAudioLoaded) return null;

  const handleLoadYouTubePrompt = async () => {
    const url = await martsaGuard.prompt({
      tag: 'YOUTUBE AUDIO LINK',
      title: 'Sync YouTube Track to This Drill',
      description: 'Paste any youtube.com or youtu.be link to sync with your CapCut audio waveform.',
      placeholder: 'https://youtu.be/...',
      defaultValue: audioSnap.youtubeUrl || '',
      tone: 'info',
      confirmLabel: 'Load YouTube Link',
    });
    if (!url) return;
    const ok = loadSharedYouTubeAudio(url, undefined, sets);
    if (!ok) {
      martsaGuard.notify({
        tag: 'INVALID LINK',
        title: 'Could not read that YouTube URL',
        description: 'Paste a valid youtube.com or youtu.be link.',
        tone: 'danger',
      });
      return;
    }
    useBandStore.getState().saveCurrentDrillToLibrary(false);
    martsaGuard.notify({
      tag: 'AUDIO LINKED',
      title: 'YouTube track synced to this drill',
      tone: 'success',
    });
  };

  const safeTotal = Math.max(1, totalDuration);

  // Compute each Set's start & end timestamps in show seconds
  const setBounds: Array<{ set: DrillSet; idx: number; start: number; end: number }> = [];
  let cursor = 0;
  sets.forEach((s, idx) => {
    const dur =
      idx === 0
        ? Math.max(0, s.holdSeconds ?? 0)
        : Math.max(0.5, s.durationSeconds) + Math.max(0, s.holdSeconds ?? 0);
    setBounds.push({ set: s, idx, start: cursor, end: cursor + dur });
    cursor += dur;
  });

  const clientXToTime = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Number((frac * safeTotal).toFixed(2));
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingSetIdx !== null) return;
    setIsScrubbing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    onSeek(clientXToTime(e.clientX));
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingSetIdx !== null) {
      const bound = setBounds[draggingSetIdx];
      if (!bound || draggingSetIdx === 0) return;
      const targetEnd = clientXToTime(e.clientX);
      const hold = Math.max(0, bound.set.holdSeconds ?? 0);
      const nextDur = Math.max(1, Math.min(45, Number((targetEnd - bound.start - hold).toFixed(1))));
      onUpdateSetDuration(bound.set.id, nextDur);
      return;
    }
    if (isScrubbing) {
      onSeek(clientXToTime(e.clientX));
    }
  };

  const handleTrackPointerUp = () => {
    setIsScrubbing(false);
    setDraggingSetIdx(null);
  };

  // Snap the active Set's end boundary directly to the current playhead timestamp!
  const handleSnapActiveSetToPlayhead = () => {
    const targetIdx = Math.max(1, activeSetIdx);
    const bound = setBounds[targetIdx];
    if (!bound) return;
    const hold = Math.max(0, bound.set.holdSeconds ?? 0);
    const nextDur = Math.max(1, Math.min(45, Number((currentTime - bound.start - hold).toFixed(1))));
    if (nextDur >= 1) {
      onUpdateSetDuration(bound.set.id, nextDur);
    }
  };

  // Snap ALL Sets (Set 2..N) cleanly onto your sorted yellow Beat Markers!
  const handleSnapAllSetsToBeats = () => {
    const sorted = [...audioSnap.beatMarkers].sort((a, b) => a - b);
    if (sorted.length === 0 || sets.length < 2) return;
    let prevEnd = Math.max(0, sets[0]?.holdSeconds ?? 0);
    let snappedCount = 0;
    for (let i = 1; i < sets.length; i++) {
      const marker = sorted[i - 1];
      if (marker === undefined) break;
      const hold = Math.max(0, sets[i].holdSeconds ?? 0);
      const nextDur = Math.max(1, Math.min(60, Number((marker - prevEnd - hold).toFixed(1))));
      onUpdateSetDuration(sets[i].id, nextDur);
      prevEnd = prevEnd + nextDur + hold;
      snappedCount++;
    }
    if (snappedCount > 0) {
      martsaGuard.notify({
        tag: 'BEAT SYNC',
        title: `Snapped ${snappedCount} ${snappedCount === 1 ? 'Set' : 'Sets'} to your beat markers`,
        description: 'Each Set duration & count now lands right on your musical hits.',
        tone: 'success',
      });
    }
  };

  const peaks =
    audioSnap.peaks.length > 0
      ? audioSnap.peaks
      : Array.from({ length: 180 }, (_, i) =>
          0.25 + 0.55 * Math.abs(Math.sin(i * 0.25) * Math.cos(i * 0.08))
        );

  const playheadPct = Math.max(0, Math.min(100, (currentTime / safeTotal) * 100));

  return (
    <div
      className="rounded-xl border p-2.5 space-y-2 select-none"
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border-strong)',
      }}
    >
      {/* CapCut-style Audio Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md font-extrabold bg-sky-500/15 text-sky-600 dark:text-sky-400 shrink-0">
            <Music className="w-3.5 h-3.5" />
            <span>AUDIO TRACK</span>
          </span>
          <span className="font-bold truncate max-w-[230px]" title={audioSnap.fileName ?? undefined}>
            {audioSnap.fileName}
          </span>
          {audioSnap.youtubeVideoId && (
            <span className="font-mono-meta text-[9px] px-1.5 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-400 font-bold shrink-0">
              YOUTUBE SYNC
            </span>
          )}
        </div>

        {/* CapCut Beat & Trim Controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={dropBeatMarkerNow}
            title="Drop a yellow CapCut beat marker at the current playhead (Shortcut: press M)"
            className="btn-tactile px-2 py-0.5 rounded-md border text-[10px] font-extrabold flex items-center gap-1.5 cursor-pointer bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40"
          >
            <Flag className="w-3 h-3" />
            <span>{beatFlash ?? 'Mark Beat'}</span>
            <kbd className="px-1 py-0 rounded bg-amber-500/20 font-mono-meta text-[9px] leading-tight">M</kbd>
          </button>

          {audioSnap.beatMarkers.length > 0 && sets.length > 1 && (
            <button
              type="button"
              onClick={handleSnapAllSetsToBeats}
              title="Automatically calculate exact counts & seconds so Sets land right on your marked beats"
              className="btn-tactile px-2 py-0.5 rounded-md border text-[10px] font-extrabold flex items-center gap-1 cursor-pointer bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/40"
            >
              <Sparkles className="w-3 h-3" />
              <span>Snap Sets ({Math.min(audioSnap.beatMarkers.length, sets.length - 1)})</span>
            </button>
          )}

          {audioSnap.beatMarkers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearSharedBeatMarkers();
                useBandStore.getState().saveCurrentDrillToLibrary(false);
              }}
              title="Clear all yellow beat markers"
              className="p-1 rounded-md border text-amber-600 dark:text-amber-400 hover:bg-amber-500/15 cursor-pointer"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}

          <button
            type="button"
            onClick={handleSnapActiveSetToPlayhead}
            disabled={activeSetIdx === 0}
            title="Stretch or trim the active Set so it lands right on the current playhead beat"
            className="btn-tactile px-2 py-0.5 rounded-md border text-[10px] font-extrabold flex items-center gap-1 cursor-pointer disabled:opacity-40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/40"
          >
            <Scissors className="w-3 h-3" />
            <span>Snap Set {activeSetIdx + 1} Here</span>
          </button>

          {/* Audio Start Offset (Trim In) */}
          <div
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-md border font-mono-meta text-[10px]"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
            title="Shift where the music starts relative to Set 1 (useful if your MP3 has intro silence)"
          >
            <span style={{ color: 'var(--text-secondary)' }}>Offset</span>
            <button
              type="button"
              onClick={() => setSharedAudioOffset(audioSnap.offsetSeconds - 0.5)}
              className="px-1 font-extrabold hover:text-sky-500 cursor-pointer"
            >
              −
            </button>
            <span className="font-bold min-w-[34px] text-center">
              {audioSnap.offsetSeconds >= 0 ? `+${audioSnap.offsetSeconds}s` : `${audioSnap.offsetSeconds}s`}
            </span>
            <button
              type="button"
              onClick={() => setSharedAudioOffset(audioSnap.offsetSeconds + 0.5)}
              className="px-1 font-extrabold hover:text-sky-500 cursor-pointer"
            >
              +
            </button>
            {audioSnap.offsetSeconds !== 0 && (
              <button
                type="button"
                onClick={() => setSharedAudioOffset(0)}
                title="Reset audio offset to 0s"
                className="p-0.5 hover:text-rose-500 cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
              </button>
            )}
          </div>

          {audioSnap.youtubeVideoId && (
            <button
              type="button"
              onClick={() => toggleYouTubeVideoVisible()}
              title={audioSnap.youtubeVideoVisible ? 'Hide YouTube video window' : 'Show YouTube video window'}
              className="px-2 py-0.5 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
              style={{
                backgroundColor: audioSnap.youtubeVideoVisible ? 'rgba(239,68,68,0.16)' : 'var(--bg-panel)',
                borderColor: audioSnap.youtubeVideoVisible ? 'rgba(239,68,68,0.5)' : 'var(--border-color)',
                color: audioSnap.youtubeVideoVisible ? '#ef4444' : 'var(--text-primary)',
              }}
            >
              <Tv className="w-3 h-3" />
              <span>{audioSnap.youtubeVideoVisible ? 'Hide Video' : 'Video'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleLoadYouTubePrompt}
            title="Paste any YouTube song URL to sync with this timeline"
            className="px-2 py-0.5 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-85"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
          >
            <PlayCircle className="w-3 h-3 text-red-500" />
            <span>YouTube URL</span>
          </button>

          <button
            type="button"
            onClick={onUploadMusicClick}
            title="Open Show Audio Studio to upload MP3/WAV, paste a YouTube/audio link, or switch rehearsal tracks"
            className="px-2 py-0.5 rounded-md border text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-85"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
          >
            <Upload className="w-3 h-3 text-sky-500" />
            <span>Change Music</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              const ok = await martsaGuard.confirm({
                tag: 'REMOVE AUDIO',
                title: 'Remove music track from this drill?',
                description: `Disconnects "${audioSnap.fileName}" from this drill's timeline.`,
                tone: 'warning',
                confirmLabel: 'Remove Music',
              });
              if (!ok) return;
              clearSharedShowAudio();
              useBandStore.getState().saveCurrentDrillToLibrary(false);
              martsaGuard.notify({
                tag: 'AUDIO REMOVED',
                title: 'Cleared music from this drill',
                tone: 'warning',
              });
            }}
            title="Remove music track"
            className="p-1 rounded-md border text-rose-500 hover:bg-rose-500/10 cursor-pointer"
            style={{ borderColor: 'var(--border-color)' }}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Show clear alert right on the track if a YouTube video disabled embedding */}
      {audioSnap.youtubeError && (
        <div className="px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold flex items-center justify-between gap-2">
          <span>{audioSnap.youtubeError}</span>
          <button
            type="button"
            onClick={onUploadMusicClick}
            className="px-2 py-0.5 rounded bg-amber-500 text-black font-extrabold cursor-pointer shrink-0"
          >
            Switch Music
          </button>
        </div>
      )}

      {/* Interactive CapCut Waveform Lane + Draggable Set Dividers + Yellow Beat Markers */}
      <div
        ref={trackRef}
        onPointerDown={handleTrackPointerDown}
        onPointerMove={handleTrackPointerMove}
        onPointerUp={handleTrackPointerUp}
        onPointerCancel={handleTrackPointerUp}
        className={`relative rounded-lg overflow-hidden border cursor-pointer ${compact ? 'h-10' : 'h-14'}`}
        style={{
          backgroundColor: '#0b1220',
          borderColor: 'rgba(56, 189, 248, 0.32)',
        }}
      >
        {/* Waveform Bars */}
        <div className="absolute inset-0 flex items-center gap-[1px] px-0.5 pointer-events-none">
          {peaks.map((amp, i) => {
            const barPct = (i / peaks.length) * 100;
            const played = barPct <= playheadPct;
            return (
              <div
                key={i}
                className="flex-1 rounded-full transition-colors duration-75"
                style={{
                  height: `${Math.max(12, Math.round(amp * 86))}%`,
                  backgroundColor: played ? '#38bdf8' : 'rgba(148, 163, 184, 0.42)',
                }}
              />
            );
          })}
        </div>

        {/* Draggable Set Boundary Dividers overlaid on the waveform */}
        {setBounds.map((b) => {
          if (b.idx === 0 || b.end >= safeTotal - 0.1) return null;
          const pct = Math.max(0, Math.min(100, (b.end / safeTotal) * 100));
          const isDragging = draggingSetIdx === b.idx;
          return (
            <div
              key={b.set.id}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingSetIdx(b.idx);
                trackRef.current?.setPointerCapture(e.pointerId);
              }}
              title={`Drag to adjust Set ${b.idx + 1} (${b.set.name}) end time (${formatAudioClock(b.end)})`}
              className="absolute top-0 bottom-0 w-2 -ml-1 z-10 cursor-ew-resize group flex items-center justify-center"
              style={{ left: `${pct}%` }}
            >
              <div
                className={`h-full w-[1.5px] transition-colors ${
                  isDragging
                    ? 'bg-emerald-400 w-[2.5px]'
                    : 'bg-white/35 group-hover:bg-emerald-400'
                }`}
              />
              {sets.length <= 16 && (
                <span className="absolute top-0.5 left-1 text-[8px] font-mono-meta font-bold text-white/75 pointer-events-none">
                  S{b.idx + 1}
                </span>
              )}
            </div>
          );
        })}

        {/* Yellow CapCut Beat Cut Markers */}
        {audioSnap.beatMarkers.map((t) => {
          const pct = Math.max(0, Math.min(100, (t / safeTotal) * 100));
          return (
            <button
              key={t}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSeek(t);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                removeSharedBeatMarker(t);
              }}
              title={`Beat Marker at ${formatAudioClock(t)} — Click to jump, Right-click to remove`}
              className="absolute bottom-1 -ml-1.5 z-20 w-3 h-3 rotate-45 bg-amber-400 border border-amber-950 shadow cursor-pointer hover:scale-125 transition-transform"
              style={{ left: `${pct}%` }}
            />
          );
        })}

        {/* Crisp White CapCut Playhead */}
        <div
          className="absolute top-0 bottom-0 w-[2px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.9)] z-25 pointer-events-none"
          style={{ left: `${playheadPct}%` }}
        >
          <div className="w-2.5 h-2.5 -ml-[4px] bg-white rounded-b-sm" />
        </div>
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono-meta" style={{ color: 'var(--text-secondary)' }}>
        <span>Press M while playing to drop Beat Markers · Drag dividers or click Snap Sets to sync music</span>
        <span>
          {formatAudioClock(currentTime)} / {formatAudioClock(safeTotal)}
          {audioSnap.beatMarkers.length > 0 ? ` · ${audioSnap.beatMarkers.length} Beats` : ''}
        </span>
      </div>
    </div>
  );
};
