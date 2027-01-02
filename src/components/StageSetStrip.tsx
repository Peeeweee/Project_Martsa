import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Trash2,
  CheckCircle2,
  Flag,
  Plus,
  ArrowRight,
  AlertTriangle,
  Copy,
  ChevronLeft,
  ChevronRight,
  Pencil,
  X,
  Music,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { detectMidTransitionOverlaps } from '../utils/transitions';
import {
  clearSharedShowAudio,
  computeSetStartSeconds,
  formatAudioClock,
  getSharedAudioCurrentTime,
  getSharedShowAudio,
  hasActiveShowAudio,
  isSharedAudioPlaying,
  loadSharedShowAudio,
  pauseSharedAudio,
  playSharedAudio,
  seekSharedAudio,
  subscribeSharedShowAudio,
} from '../utils/showAudio';
import { AudioTimelineTrack } from './AudioTimelineTrack';
import { MusicStudioModal } from './MusicStudioModal';
import { martsaGuard } from '../utils/martsaGuard';
import type { DrillSet } from '../types/band';

interface Props {
  previewingPairIdx: number | null;
  onPreviewTransition: (fromIdx: number, toIdx: number) => void;
  onStopPreview: () => void;
  onAddNextSet: () => void;
}

/**
 * Clean, beginner-friendly Sets Strip at the bottom of 02 Stage:
 * Set 1 · Opening  →  Set 2 ✓  →  Set 3  [ + Add Set 4 ]
 * Plus one clear "Preview Walk" button for the active Set (no confusing dropdowns in between!).
 */
export const StageSetStrip: React.FC<Props> = ({
  previewingPairIdx,
  onPreviewTransition,
  onStopPreview,
  onAddNextSet,
}) => {
  const {
    drillMode,
    paradeConfig,
    sets,
    activeSetId,
    performers,
    selectActiveSet,
    updateSet,
    deleteSet,
    duplicateSet,
    insertSetAfter,
    moveSetOrder,
    autoFixActiveSetCrossings,
  } = useBandStore();

  // Edit Set Warning Notifier -> Single-Surface Edit Form OR Full Formation Edit Mode on Stage!
  const [editModal, setEditModal] = useState<{
    set: DrillSet;
    index: number;
    step: 'confirm' | 'form';
    name: string;
    counts: number;
    bpm: number;
    holdSeconds: number;
    notes: string;
  } | null>(null);

  // Live "Editing Set Formation" backup so users can freely edit the ENTIRE formation,
  // then click "✓ Save Changes" OR "↩ Discard & Revert" back to the exact original Set!
  const [formationEditSession, setFormationEditSession] = useState<{
    setId: string;
    setName: string;
    backup: DrillSet;
  } | null>(null);

  const openEditNotifier = (s: DrillSet, index: number) => {
    setEditModal({
      set: s,
      index,
      step: 'confirm',
      name: s.name,
      counts: s.counts,
      bpm: s.bpm,
      holdSeconds: s.holdSeconds,
      notes: s.notes ?? '',
    });
  };

  const handleStartFullFormationEdit = () => {
    if (!editModal) return;
    const backupCopy: DrillSet = JSON.parse(JSON.stringify(editModal.set));
    selectActiveSet(editModal.set.id);
    setFormationEditSession({
      setId: editModal.set.id,
      setName: editModal.set.name,
      backup: backupCopy,
    });
    setEditModal(null);
  };

  const handleDiscardFormationEdit = () => {
    if (!formationEditSession) return;
    const { setId, backup } = formationEditSession;
    updateSet(setId, {
      name: backup.name,
      counts: backup.counts,
      bpm: backup.bpm,
      durationSeconds: backup.durationSeconds,
      holdSeconds: backup.holdSeconds,
      notes: backup.notes,
      performers: backup.performers,
      props: backup.props,
    });
    selectActiveSet(setId);
    setFormationEditSession(null);
  };

  const handleSaveEditedSet = () => {
    if (!editModal) return;
    const cleanName = editModal.name.trim() || editModal.set.name;
    const safeBpm = Math.max(40, Math.min(240, Number(editModal.bpm) || 120));
    const safeCounts = Math.max(1, Math.min(128, Number(editModal.counts) || 8));
    const safeHold = Math.max(0, Math.min(30, Number(editModal.holdSeconds) || 0));
    const durationSeconds = Number(((safeCounts * 60) / safeBpm).toFixed(2));
    updateSet(editModal.set.id, {
      name: cleanName,
      counts: safeCounts,
      bpm: safeBpm,
      durationSeconds,
      holdSeconds: safeHold,
      notes: editModal.notes.trim(),
    });
    selectActiveSet(editModal.set.id);
    martsaGuard.notify({
      tag: 'SET UPDATED',
      title: `Saved changes to "${cleanName}"`,
      description: `${safeCounts} counts · ${safeBpm} BPM · Hold ${safeHold}s`,
      tone: 'success',
    });
    setEditModal(null);
  };

  const activeIdx = useMemo(() => {
    const idx = sets.findIndex((s) => s.id === activeSetId);
    return idx >= 0 ? idx : 0;
  }, [sets, activeSetId]);

  // Check which Sets (index >= 1) have 100% of players moved/accounted for vs. previous Set
  const completedSetIds = useMemo(() => {
    const done = new Set<string>();
    for (let i = 1; i < sets.length; i++) {
      const prev = sets[i - 1];
      const cur = sets[i];
      if (cur.performers.length === 0) continue;
      const prevMap = new Map(prev.performers.map((p) => [p.id, p]));
      const allDone = cur.performers.every((p) => {
        const old = prevMap.get(p.id);
        if (!old) return true;
        return (
          Math.hypot(p.x - old.x, p.y - old.y) > 0.35 ||
          Math.abs(p.facingAngle - old.facingAngle) > 0.1 ||
          (p.action ?? '') !== (old.action ?? '')
        );
      });
      if (allDone) done.add(cur.id);
    }
    return done;
  }, [sets]);

  // Check mid-walk crossings ONLY for the currently active Set (if Set 2+)
  const activeTransitionOverlaps = useMemo(() => {
    if (activeIdx <= 0 || !sets[activeIdx - 1] || !sets[activeIdx]) return 0;
    return detectMidTransitionOverlaps(
      performers,
      sets[activeIdx - 1],
      sets[activeIdx],
      sets[activeIdx].transitionStyle
    ).length;
  }, [activeIdx, sets, performers]);

  const isPlayingActive = activeIdx > 0 && previewingPairIdx === activeIdx - 1;

  // Shared Show Music Track on 02 Stage (auto-seeks to active Set's timestamp & syncs with Preview!)
  const musicInputRef = useRef<HTMLInputElement>(null);
  const [musicName, setMusicName] = useState<string | null>(() => getSharedShowAudio().fileName);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicTime, setMusicTime] = useState(0);
  const [musicDuration, setMusicDuration] = useState<number>(() => getSharedShowAudio().duration);
  const [showAudioTrack, setShowAudioTrack] = useState(false);
  const [showMusicModal, setShowMusicModal] = useState(false);

  const totalShowDuration = useMemo(() => {
    const end = computeSetStartSeconds(sets, sets.length);
    return Math.max(1, end, musicDuration || 0);
  }, [sets, musicDuration]);

  const activeSetStartSec = useMemo(
    () => computeSetStartSeconds(sets, activeIdx),
    [sets, activeIdx]
  );

  useEffect(() => {
    const syncAudioListeners = () => {
      const shared = getSharedShowAudio();
      setMusicName(shared.fileName);
      setMusicDuration(shared.duration);
      setMusicPlaying(isSharedAudioPlaying());
      setMusicTime(getSharedAudioCurrentTime());

      const a = shared.audio;
      if (!a) {
        return () => {};
      }
      const onTime = () => setMusicTime(getSharedAudioCurrentTime());
      const onPlay = () => setMusicPlaying(true);
      const onPause = () => setMusicPlaying(false);
      const onEnded = () => setMusicPlaying(false);
      a.addEventListener('timeupdate', onTime);
      a.addEventListener('play', onPlay);
      a.addEventListener('pause', onPause);
      a.addEventListener('ended', onEnded);
      return () => {
        a.removeEventListener('timeupdate', onTime);
        a.removeEventListener('play', onPlay);
        a.removeEventListener('pause', onPause);
        a.removeEventListener('ended', onEnded);
      };
    };

    let cleanupAudio = syncAudioListeners();
    const unsub = subscribeSharedShowAudio(() => {
      cleanupAudio();
      cleanupAudio = syncAudioListeners();
    });
    return () => {
      cleanupAudio();
      unsub();
    };
  }, []);

  // Automatically sync music playback (local MP3 OR YouTube) when clicking "Preview Set X -> Set Y" on 02 Stage!
  useEffect(() => {
    if (!hasActiveShowAudio()) return;
    if (previewingPairIdx !== null) {
      const targetStart = computeSetStartSeconds(sets, previewingPairIdx + 1);
      playSharedAudio(targetStart, 1);
    } else if (isSharedAudioPlaying()) {
      pauseSharedAudio();
    }
  }, [previewingPairIdx, sets]);

  const handleStageMusicUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    loadSharedShowAudio(file);
    e.target.value = '';
  };

  const handleToggleStageMusic = () => {
    if (!hasActiveShowAudio()) {
      setShowMusicModal(true);
      return;
    }
    if (!isSharedAudioPlaying()) {
      playSharedAudio(activeSetStartSec, 1);
    } else {
      pauseSharedAudio();
    }
  };

  return (
    <div
      className="border-t shrink-0 select-none overflow-hidden flex flex-col"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-color)',
      }}
    >
      {/* Row 1: Sets Sequence on Left + Cleanly Separated Music & Preview Controls on Right (Zero Overlap!) */}
      <div className="px-3 py-1.5 flex items-center justify-between gap-2 overflow-hidden">
        {/* Left: Clean Scrollable Chain of Sets (with inline Parade telemetry — zero duplicate bar!) */}
        <div className="flex-1 flex items-center gap-1.5 overflow-x-auto min-w-0 pr-2">
        <span
          className="font-mono-meta text-[9.5px] font-bold uppercase tracking-wider shrink-0 mr-1"
          style={{ color: 'var(--text-secondary)' }}
        >
          {drillMode === 'parade'
            ? (() => {
                const totalCts = sets.reduce((acc, s, i) => acc + (i === 0 ? 16 : s.counts || 16), 0);
                const estM = Math.round(totalCts * 0.5715);
                return `ROUTE (${sets.length}) · ~${estM}M · ${paradeConfig.filesWide}F`;
              })()
            : `SETS (${sets.length})`}
        </span>

        {sets.map((s, idx) => {
          const isOpening = idx === 0;
          const isActive = s.id === activeSetId;
          const isSetDone = completedSetIds.has(s.id);

          return (
            <React.Fragment key={s.id}>
              {idx > 0 && (
                <button
                  onClick={() => insertSetAfter(sets[idx - 1].id)}
                  title={`Insert a new transition Set between ${sets[idx - 1].name} and ${s.name}`}
                  className="group flex items-center justify-center w-5 h-5 rounded-full hover:bg-emerald-500/20 text-emerald-500 transition-colors shrink-0 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5 opacity-45 group-hover:hidden" style={{ color: 'var(--text-secondary)' }} />
                  <Plus className="w-3.5 h-3.5 hidden group-hover:block" />
                </button>
              )}

              <div
                className="flex items-center gap-1.5 pl-2 pr-1.5 py-0.5 rounded-md border shrink-0 transition-all"
                style={{
                  backgroundColor: isActive ? 'var(--accent-color)' : 'var(--bg-card)',
                  color: isActive ? 'var(--accent-text)' : 'var(--text-primary)',
                  borderColor: isActive ? 'var(--accent-color)' : 'var(--border-color)',
                }}
              >
                {isActive && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                    title="Currently Editing (Auto-Saved)"
                  />
                )}
                {isOpening && !isActive && <Flag className="w-3 h-3 shrink-0 opacity-75" />}
                {drillMode === 'parade' && s.paradeAudioMode && (
                  <span
                    className="font-mono-meta text-[8px] font-extrabold uppercase px-1 rounded border opacity-85"
                    style={{
                      borderColor: isActive ? 'rgba(255,255,255,0.4)' : 'var(--border-color)',
                    }}
                  >
                    {s.paradeAudioMode === 'cadence'
                      ? 'CAD'
                      : s.paradeAudioMode === 'rolloff'
                      ? 'ROLL'
                      : s.paradeAudioMode === 'showstop'
                      ? 'STOP'
                      : 'SONG'}
                  </span>
                )}
                <button
                  onClick={() => selectActiveSet(s.id)}
                  title={`Click to view & edit ${s.name}`}
                  className="text-xs font-bold cursor-pointer hover:underline whitespace-nowrap"
                >
                  {s.name}
                </button>
                {isSetDone && (
                  <span title={`All players done for ${s.name}`}>
                    <CheckCircle2
                      className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-emerald-600 dark:text-emerald-400'}`}
                    />
                  </span>
                )}
                {/* Edit Button on EVERY Set (opens Warning Notifier Card first!) */}
                <button
                  onClick={() => openEditNotifier(s, idx)}
                  title={`Edit ${s.name} (Name, Counts, BPM, Notes & Formation)`}
                  className={`p-0.5 rounded cursor-pointer transition-colors ${
                    isActive
                      ? 'text-white/95 hover:bg-white/20'
                      : 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/20'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                </button>
                {/* Quick Set Actions on the Active Set: Reorder ←/→ & Duplicate */}
                {isActive && (
                  <div className="flex items-center gap-0.5 pl-0.5 border-l border-white/25">
                    {!isOpening && idx > 1 && (
                      <button
                        onClick={() => moveSetOrder(s.id, 'left')}
                        title="Move Set earlier in the show"
                        className="p-0.5 rounded text-white/95 hover:bg-white/20 cursor-pointer"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                    )}
                    {!isOpening && idx < sets.length - 1 && (
                      <button
                        onClick={() => moveSetOrder(s.id, 'right')}
                        title="Move Set later in the show"
                        className="p-0.5 rounded text-white/95 hover:bg-white/20 cursor-pointer"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        duplicateSet(s.id);
                        martsaGuard.notify({
                          tag: 'SET DUPLICATED',
                          title: `Copied "${s.name}"`,
                          tone: 'info',
                        });
                      }}
                      title={`Duplicate ${s.name}`}
                      className="p-0.5 rounded text-white/95 hover:bg-white/20 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                  </div>
                )}
                {!isOpening && (
                  <button
                    onClick={async () => {
                      const ok = await martsaGuard.confirm({
                        tag: 'DELETE SET',
                        title: `Delete "${s.name}"?`,
                        description:
                          'This removes this Set and its formation snapshot from the show sequence.',
                        impact: 'Tip: You can press Ctrl+Z or click Undo to restore it.',
                        tone: 'danger',
                        confirmLabel: 'Delete Set',
                      });
                      if (!ok) return;
                      deleteSet(s.id);
                      martsaGuard.notify({
                        tag: 'SET DELETED',
                        title: `Removed "${s.name}"`,
                        tone: 'danger',
                        actionLabel: 'Undo',
                        onAction: () => useBandStore.getState().undo(),
                      });
                    }}
                    title={`Delete ${s.name}`}
                    className={`p-0.5 rounded-full cursor-pointer transition-colors ${
                      isActive
                        ? 'text-white/95 hover:bg-white/20'
                        : 'text-rose-600 dark:text-rose-400 hover:bg-rose-500/20'
                    }`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            </React.Fragment>
          );
        })}

        <button
          onClick={onAddNextSet}
          className="btn-tactile ml-1.5 px-3 py-1 rounded-full text-xs font-extrabold border flex items-center gap-1 cursor-pointer shrink-0"
          style={{
            backgroundColor: '#10b981',
            borderColor: '#065f46',
            color: '#ffffff',
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Set {sets.length + 1}</span>
        </button>
      </div>

      {/* Right: Synced Music Timing Pill + Crossings Auto-Fix + Preview Walk (Crisp divider prevents overlap!) */}
      <div
        className="flex items-center gap-2 shrink-0 pl-2.5 border-l"
        style={{ borderColor: 'var(--border-color)' }}
      >
        <input
          ref={musicInputRef}
          type="file"
          accept="audio/*"
          onChange={handleStageMusicUpload}
          className="hidden"
        />

        {musicName ? (
          <div
            className="flex items-center gap-1.5 pl-1.5 pr-2 py-0.5 rounded-full border text-[11px] font-bold"
            style={{
              backgroundColor: musicPlaying ? 'rgba(14, 165, 233, 0.14)' : 'var(--bg-card)',
              borderColor: musicPlaying ? '#0ea5e9' : 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
          >
            <button
              onClick={handleToggleStageMusic}
              title={
                musicPlaying
                  ? 'Pause Show Music'
                  : `Play Music synced to ${sets[activeIdx]?.name ?? 'Set'} (${formatAudioClock(activeSetStartSec)})`
              }
              className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-colors"
              style={{
                backgroundColor: musicPlaying ? '#0284c7' : 'var(--accent-color)',
                color: '#ffffff',
              }}
            >
              {musicPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 ml-0.5" />}
            </button>
            <span className="font-mono-meta text-[10px] text-sky-500 whitespace-nowrap">
              {formatAudioClock(musicTime)}
              {musicDuration > 0 ? ` / ${formatAudioClock(musicDuration)}` : ''}
            </span>
            <button
              onClick={() => setShowAudioTrack((v) => !v)}
              title="Open or collapse the CapCut-style Audio Waveform & Beat-Timing Track right inside 02 Stage"
              className="px-2 py-0.5 rounded-full text-[10px] font-extrabold cursor-pointer transition-colors whitespace-nowrap"
              style={{
                backgroundColor: showAudioTrack ? 'var(--accent-color)' : 'var(--bg-panel)',
                color: showAudioTrack ? '#ffffff' : 'var(--text-primary)',
              }}
            >
              {showAudioTrack ? 'Track ▴' : 'Track ▾'}
            </button>
            <button
              onClick={async () => {
                const ok = await martsaGuard.confirm({
                  tag: 'REMOVE AUDIO',
                  title: 'Remove show music from this drill?',
                  description: `Disconnects "${musicName}" from the current drill.`,
                  impact: 'Other saved drills keep their own music untouched.',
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
              title="Remove Music Track"
              className="p-0.5 rounded-full hover:bg-rose-500/20 text-rose-500 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowMusicModal(true)}
            title="Open Show Audio Studio: upload MP3/WAV, paste YouTube/audio link, or load a synced rehearsal track"
            className="px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-85 whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-color)',
              color: 'var(--text-primary)',
            }}
          >
            <Music className="w-3.5 h-3.5 text-sky-500" />
            <span>Add Music</span>
          </button>
        )}

        {activeIdx > 0 && activeTransitionOverlaps > 0 && (
          <button
            onClick={() => autoFixActiveSetCrossings()}
            title={`${activeTransitionOverlaps} path crossings detected into ${sets[activeIdx].name}. Click to auto-untangle by swapping same-instrument paths or curving around!`}
            className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-500/15 text-red-500 border border-red-500/35 hover:bg-red-500 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            <AlertTriangle className="w-3 h-3" />
            <span>{activeTransitionOverlaps} Crossings</span>
          </button>
        )}

        {activeIdx > 0 && (
          <button
            onClick={() =>
              isPlayingActive
                ? onStopPreview()
                : onPreviewTransition(activeIdx - 1, activeIdx)
            }
            title={`Preview ${sets[activeIdx - 1].name} → ${sets[activeIdx].name}`}
            className="btn-tactile px-3 py-1 rounded-full border-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: isPlayingActive ? '#ef4444' : 'var(--bg-card)',
              borderColor: isPlayingActive ? '#991b1b' : 'var(--border-strong)',
              color: isPlayingActive ? '#ffffff' : 'var(--text-primary)',
            }}
          >
            {isPlayingActive ? (
              <>
                <Square className="w-3 h-3" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3" />
                <span>
                  Preview Set {activeIdx} → {activeIdx + 1}
                </span>
              </>
            )}
          </button>
        )}
      </div>
      </div>

      {/* Row 2: Docked CapCut-Style Audio Waveform & Beat-Timing Track (Zero Overlap, Smooth Expand/Collapse!) */}
      {musicName && showAudioTrack && (
        <div
          className="px-3 pb-2.5 pt-1 border-t"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <AudioTimelineTrack
            compact
            sets={sets}
            totalDuration={totalShowDuration}
            currentTime={musicTime}
            activeSetIdx={activeIdx}
            onSeek={(t) => {
              setMusicTime(t);
              seekSharedAudio(t);
            }}
            onUpdateSetDuration={(setId, nextDur) => {
              const target = sets.find((s) => s.id === setId);
              if (!target) return;
              const bpm = target.bpm || 120;
              const counts = Math.max(1, Math.round((nextDur * bpm) / 60));
              updateSet(setId, { durationSeconds: nextDur, counts });
            }}
            onUploadMusicClick={() => setShowMusicModal(true)}
          />
        </div>
      )}

      {/* Clean Show Audio Studio Modal (Upload MP3/WAV, Paste YouTube/URL, Built-in Rehearsal Tracks) */}
      <MusicStudioModal
        open={showMusicModal}
        onClose={() => setShowMusicModal(false)}
        sets={sets}
        onAudioLoaded={() => setShowAudioTrack(true)}
      />
      {/* Edit Set Warning Notifier & Editor UI Card (Single-Surface, Airy Frosted Backdrop) */}
      {editModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/18 backdrop-blur-sm"
          onClick={() => setEditModal(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl border-2 p-6 shadow-2xl space-y-4"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: editModal.step === 'confirm' ? '#f59e0b' : 'var(--border-strong)',
              boxShadow:
                editModal.step === 'confirm'
                  ? '6px 6px 0px 0px #f59e0b'
                  : '6px 6px 0px 0px rgba(0,0,0,0.22)',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {editModal.step === 'confirm' ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-500 shrink-0">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-amber-500">
                        EDIT SET WARNING
                      </div>
                      <h3 className="text-base font-extrabold">
                        Edit &ldquo;{editModal.set.name}&rdquo;?
                      </h3>
                    </div>
                  </div>
                  <button
                    onClick={() => setEditModal(null)}
                    className="p-1.5 rounded-full border cursor-pointer"
                    style={{ borderColor: 'var(--border-color)' }}
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div
                  className="p-3.5 rounded-2xl border text-xs leading-relaxed space-y-1.5"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <p>
                    You are about to edit <strong style={{ color: 'var(--text-primary)' }}>{editModal.set.name}</strong>{' '}
                    (Set {editModal.index + 1} of {sets.length}).
                  </p>
                  <p>
                    Changing this Set&apos;s formation, counts, or BPM may also change how players march into{' '}
                    {editModal.index < sets.length - 1 ? (
                      <strong style={{ color: 'var(--text-primary)' }}>{sets[editModal.index + 1].name}</strong>
                    ) : (
                      'this ending spot'
                    )}
                    . Are you sure you want to edit it?
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    onClick={handleStartFullFormationEdit}
                    className="btn-tactile w-full px-4 py-2.5 rounded-2xl text-xs font-extrabold border-2 bg-emerald-500 text-white cursor-pointer flex items-center justify-center gap-1.5"
                    style={{ borderColor: '#065f46' }}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit Entire Formation on Stage (Drag, Shapes &amp; Moves)</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setEditModal(null)}
                      className="px-3 py-2 rounded-2xl border text-xs font-bold cursor-pointer hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-strong)',
                      }}
                    >
                      Cancel · Keep Safe
                    </button>
                    <button
                      onClick={() => setEditModal({ ...editModal, step: 'form' })}
                      className="btn-tactile px-3 py-2 rounded-2xl text-xs font-extrabold border bg-amber-500 text-black cursor-pointer"
                      style={{ borderColor: '#b45309' }}
                    >
                      Edit Name / BPM / Notes
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-sky-500">
                      EDITING SET {editModal.index + 1} OF {sets.length}
                    </div>
                    <h3 className="text-base font-extrabold">{editModal.set.name}</h3>
                  </div>
                  <button
                    onClick={() => setEditModal(null)}
                    className="p-1.5 rounded-full border cursor-pointer"
                    style={{ borderColor: 'var(--border-color)' }}
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-3 text-left">
                  <label className="block space-y-1">
                    <span className="font-mono-meta text-[10px] font-bold uppercase" style={{ color: 'var(--text-secondary)' }}>
                      Set Name
                    </span>
                    <input
                      type="text"
                      value={editModal.name}
                      onChange={(e) => setEditModal({ ...editModal, name: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border text-xs font-bold outline-none"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-strong)',
                      }}
                    />
                  </label>

                  <div className="grid grid-cols-3 gap-2">
                    <label className="block space-y-1">
                      <span className="font-mono-meta text-[10px] font-bold uppercase" style={{ color: 'var(--text-secondary)' }}>
                        Counts
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={128}
                        value={editModal.counts}
                        onChange={(e) =>
                          setEditModal({ ...editModal, counts: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border text-xs font-bold outline-none"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-color)',
                        }}
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="font-mono-meta text-[10px] font-bold uppercase" style={{ color: 'var(--text-secondary)' }}>
                        BPM
                      </span>
                      <input
                        type="number"
                        min={40}
                        max={240}
                        value={editModal.bpm}
                        onChange={(e) =>
                          setEditModal({ ...editModal, bpm: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border text-xs font-bold outline-none"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-color)',
                        }}
                      />
                    </label>

                    <label className="block space-y-1">
                      <span className="font-mono-meta text-[10px] font-bold uppercase" style={{ color: 'var(--text-secondary)' }}>
                        Hold (sec)
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={30}
                        step={0.5}
                        value={editModal.holdSeconds}
                        onChange={(e) =>
                          setEditModal({ ...editModal, holdSeconds: Number(e.target.value) })
                        }
                        className="w-full px-2.5 py-2 rounded-xl border text-xs font-bold outline-none"
                        style={{
                          backgroundColor: 'var(--bg-card)',
                          borderColor: 'var(--border-color)',
                        }}
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="font-mono-meta text-[10px] font-bold uppercase" style={{ color: 'var(--text-secondary)' }}>
                      Director Cue / Note
                    </span>
                    <input
                      type="text"
                      placeholder="e.g. Horns snap up on count 8..."
                      value={editModal.notes}
                      onChange={(e) => setEditModal({ ...editModal, notes: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderColor: 'var(--border-color)',
                      }}
                    />
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    onClick={() => setEditModal(null)}
                    className="px-4 py-2 rounded-full border text-xs font-bold cursor-pointer hover:opacity-80"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveEditedSet}
                    className="btn-tactile px-4 py-2 rounded-full text-xs font-extrabold border bg-emerald-500 text-white cursor-pointer"
                    style={{ borderColor: '#065f46' }}
                  >
                    Save &amp; Edit on Stage
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {/* Active Full-Formation Edit Mode Floating Banner (Save Changes OR Discard & Revert!) */}
      {formationEditSession && (() => {
        const curSet = sets.find((s) => s.id === formationEditSession.setId);
        const curIdx = sets.findIndex((s) => s.id === formationEditSession.setId);
        return (
          <div
            className="fixed top-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full border-2 shadow-2xl flex flex-wrap items-center justify-center gap-2 text-xs font-bold select-none"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: '#f59e0b',
              boxShadow: '4px 5px 0px 0px #f59e0b',
              color: 'var(--text-primary)',
            }}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
            <span>
              Editing <strong>{curSet?.name ?? formationEditSession.setName}</strong> — move players, apply shapes, or change styles freely!
            </span>
            {curSet && (
              <button
                onClick={() =>
                  setEditModal({
                    set: curSet,
                    index: Math.max(0, curIdx),
                    step: 'form',
                    name: curSet.name,
                    counts: curSet.counts,
                    bpm: curSet.bpm,
                    holdSeconds: curSet.holdSeconds,
                    notes: curSet.notes ?? '',
                  })
                }
                className="px-2.5 py-1 rounded-full border text-[11px] font-bold cursor-pointer hover:opacity-80"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
              >
                ⚙ Name / BPM / Notes
              </button>
            )}
            <button
              onClick={() => setFormationEditSession(null)}
              className="btn-tactile px-3 py-1 rounded-full bg-emerald-500 text-white border text-[11px] font-extrabold cursor-pointer"
              style={{ borderColor: '#065f46' }}
            >
              ✓ Save Updates
            </button>
            <button
              onClick={handleDiscardFormationEdit}
              className="px-3 py-1 rounded-full border text-[11px] font-bold text-rose-500 border-rose-500/40 hover:bg-rose-500/15 cursor-pointer"
            >
              ↩ Discard &amp; Revert
            </button>
          </div>
        );
      })()}
    </div>
  );
};
