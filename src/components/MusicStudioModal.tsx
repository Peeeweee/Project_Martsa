import React, { useEffect, useRef, useState } from 'react';
import {
  Music,
  Upload,
  Link2,
  Drum,
  X,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import type { DrillSet } from '../types/band';
import { useBandStore } from '../store/useBandStore';
import { martsaGuard } from '../utils/martsaGuard';
import {
  clearSharedShowAudio,
  extractYouTubeVideoId,
  formatAudioClock,
  getSharedShowAudio,
  loadSharedAudioUrl,
  loadSharedShowAudio,
  loadSharedYouTubeAudio,
  loadSynthesizedRehearsalTrack,
  setSharedAudioOffset,
  subscribeSharedShowAudio,
} from '../utils/showAudio';

interface MusicStudioModalProps {
  open: boolean;
  onClose: () => void;
  sets: DrillSet[];
  /** Optional callback triggered after a track is loaded (e.g. auto-open CapCut waveform drawer on 02 Stage) */
  onAudioLoaded?: () => void;
}

type MusicTab = 'upload' | 'link' | 'rehearsal';

export const MusicStudioModal: React.FC<MusicStudioModalProps> = ({
  open,
  onClose,
  sets,
  onAudioLoaded,
}) => {
  const [tab, setTab] = useState<MusicTab>('upload');
  const [linkInput, setLinkInput] = useState('');
  const [linkTitle, setLinkTitle] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [audioSnap, setAudioSnap] = useState(() => ({ ...getSharedShowAudio() }));
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => setAudioSnap({ ...getSharedShowAudio() });
    sync();
    return subscribeSharedShowAudio(sync);
  }, []);

  if (!open) return null;

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    loadSharedShowAudio(file);
    useBandStore.getState().saveCurrentDrillToLibrary(false);
    setFeedback(`Loaded "${file.name}" — saved to this drill & ready on the timeline!`);
    onAudioLoaded?.();
  };

  const handleApplyLink = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = linkInput.trim();
    if (!raw) return;

    const ytId = extractYouTubeVideoId(raw);
    if (ytId) {
      loadSharedYouTubeAudio(raw, linkTitle.trim() || `YouTube · ${ytId}`, sets);
      useBandStore.getState().saveCurrentDrillToLibrary(false);
      setFeedback('YouTube track saved to this drill! Press Play on the timeline to listen & sync.');
      onAudioLoaded?.();
      return;
    }

    if (/^https?:\/\//i.test(raw)) {
      loadSharedAudioUrl(raw, linkTitle.trim() || undefined);
      useBandStore.getState().saveCurrentDrillToLibrary(false);
      setFeedback('Direct audio link saved to this drill!');
      onAudioLoaded?.();
      return;
    }

    setFeedback('Please paste a valid YouTube link (youtu.be / youtube.com) or direct https:// audio URL.');
  };

  const handleLoadRehearsal = (mode: 'persis' | 'cadence') => {
    loadSynthesizedRehearsalTrack(sets, mode);
    useBandStore.getState().saveCurrentDrillToLibrary(false);
    setFeedback(
      mode === 'persis'
        ? 'Loaded Persis Rehearsal Synth — saved to this drill & synced 1:1 to every Set!'
        : 'Loaded Marching Drumline Cadence — saved to this drill & synced 1:1 to every Set!'
    );
    onAudioLoaded?.();
  };

  const hasTrack = Boolean(audioSnap.fileName && (audioSnap.audio || audioSnap.youtubeVideoId));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl overflow-hidden flex flex-col"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-lg border flex items-center justify-center"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
                color: 'var(--accent-color)',
              }}
            >
              <Music className="w-4 h-4" />
            </div>
            <div>
              <div
                className="font-mono-meta text-[9px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--text-secondary)' }}
              >
                Show Audio Studio
              </div>
              <h2 className="text-sm font-extrabold leading-tight">Add or Sync Show Music</h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
            style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean 3-Tab Switcher */}
        <div
          className="px-5 pt-3 flex items-center gap-1.5 border-b pb-3"
          style={{ borderColor: 'var(--border-color)' }}
        >
          {(
            [
              { id: 'upload', label: 'Upload Audio File', icon: Upload },
              { id: 'link', label: 'Paste YouTube / URL', icon: Link2 },
              { id: 'rehearsal', label: 'Built-in Rehearsal', icon: Drum },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setFeedback(null);
                }}
                className="flex-1 py-1.5 px-2.5 rounded-lg border text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--accent-color)' : 'var(--bg-card)',
                  borderColor: active ? 'var(--accent-color)' : 'var(--border-color)',
                  color: active ? '#ffffff' : 'var(--text-primary)',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Body */}
        <div className="p-5 space-y-4">
          {/* YouTube Embed Blocked Alert (if active YouTube video disabled embedding!) */}
          {audioSnap.youtubeError && (
            <div className="p-3 rounded-xl border border-amber-500/50 bg-amber-500/10 text-xs space-y-2">
              <div className="flex items-start gap-2 font-bold text-amber-600 dark:text-amber-400">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{audioSnap.youtubeError}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {audioSnap.youtubeUrl && (
                  <a
                    href={audioSnap.youtubeUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 hover:opacity-80"
                    style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open on YouTube</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleLoadRehearsal('persis')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-extrabold bg-emerald-600 text-white cursor-pointer"
                >
                  Use Built-in Persis Synth Instead
                </button>
              </div>
            </div>
          )}

          {/* TAB 1: UPLOAD MP3 / WAV / M4A */}
          {tab === 'upload' && (
            <div className="space-y-3">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.ogg,.aac"
                onChange={(e) => {
                  handleFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  handleFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileInputRef.current?.click()}
                className="p-6 rounded-xl border-2 border-dashed text-center space-y-2 cursor-pointer transition-colors"
                style={{
                  backgroundColor: dragOver ? 'rgba(14, 165, 233, 0.08)' : 'var(--bg-card)',
                  borderColor: dragOver ? '#0ea5e9' : 'var(--border-strong)',
                }}
              >
                <div
                  className="w-10 h-10 mx-auto rounded-xl border flex items-center justify-center"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  <Upload className="w-5 h-5 text-sky-500" />
                </div>
                <div className="text-xs font-extrabold">
                  Drop your MP3, WAV, or M4A here — or click to browse
                </div>
                <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Decodes a full CapCut-style waveform locally in your browser (100% private, never uploaded).
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: PASTE YOUTUBE OR DIRECT AUDIO LINK */}
          {tab === 'link' && (
            <form onSubmit={handleApplyLink} className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold">
                  YouTube Link or Direct Audio URL (.mp3 / .wav)
                </label>
                <input
                  type="text"
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  placeholder="https://youtu.be/... or https://example.com/show.mp3"
                  className="w-full px-3 py-2 rounded-xl border text-xs outline-none bg-transparent"
                  style={{ borderColor: 'var(--border-strong)' }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                  Track Title (Optional)
                </label>
                <input
                  type="text"
                  value={linkTitle}
                  onChange={(e) => setLinkTitle(e.target.value)}
                  placeholder="e.g., Persis — Competition Cut"
                  className="w-full px-3 py-2 rounded-xl border text-xs outline-none bg-transparent"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                  Note: Some YouTube channels block embedding — if blocked, upload your local MP3.
                </span>
                <button
                  type="submit"
                  disabled={!linkInput.trim()}
                  className="btn-tactile px-4 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-40 shrink-0"
                  style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
                >
                  Load Link →
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: BUILT-IN AUDIO LIBRARY (BUNDLED REAL TRACKS + OFFLINE BPM SYNTHS) */}
          {tab === 'rehearsal' && (
            <div className="space-y-3">
              <div className="space-y-2">
                <div
                  className="font-mono-meta text-[9.5px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  BUNDLED REAL AUDIO TRACKS · 1-CLICK
                </div>

                <div
                  className="p-3 rounded-xl border border-l-[3px] flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    borderLeftColor: '#f59e0b',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold">
                      Happy — Pharrell Williams (arr. Michael Brown)
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      2:10 · 128 BPM · Real marching band pep &amp; street parade arrangement.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      loadSharedAudioUrl(
                        '/audio/happy-michael-brown-parade.m4a',
                        'Happy — Pharrell Williams (arr. Michael Brown)'
                      );
                      setFeedback('Loaded Happy — Pharrell Williams (arr. Michael Brown)!');
                      onAudioLoaded?.();
                    }}
                    className="btn-tactile px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer shrink-0"
                    style={{ backgroundColor: '#f59e0b', color: '#09090b' }}
                  >
                    Load
                  </button>
                </div>

                <div
                  className="p-3 rounded-xl border border-l-[3px] flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-color)',
                    borderLeftColor: '#E5482B',
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold">
                      120 BPM Marching Drumline Street Cadence
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      3:51 · 120 BPM · Real snare, bombo &amp; cymbal military street rhythm.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      loadSharedAudioUrl(
                        '/audio/parade-cadence-120bpm.m4a',
                        '120 BPM Marching Drumline Street Cadence'
                      );
                      setFeedback('Loaded 120 BPM Marching Drumline Street Cadence!');
                      onAudioLoaded?.();
                    }}
                    className="btn-tactile px-3 py-1.5 rounded-lg text-[11px] font-extrabold cursor-pointer shrink-0"
                    style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
                  >
                    Load
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--border-color)' }}>
                <div
                  className="font-mono-meta text-[9.5px] font-extrabold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  GENERATED BPM-LOCKED SYNTH TRACKS (OFFLINE)
                </div>

                <div
                  className="p-3 rounded-xl border flex items-center justify-between gap-3"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold">Persis Overture Rehearsal Synth</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      Hijaz/Persian brass &amp; percussion motif that follows your exact BPM shifts (138 → 92 → 144 BPM).
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLoadRehearsal('persis')}
                    className="btn-tactile px-3 py-1.5 rounded-lg border text-[11px] font-extrabold cursor-pointer shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    Load
                  </button>
                </div>

                <div
                  className="p-3 rounded-xl border flex items-center justify-between gap-3"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold">Generated BPM Drumline Pulse</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      Crisp snare, diddles &amp; bass drum pulse locked to every Set count and tempo change.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleLoadRehearsal('cadence')}
                    className="btn-tactile px-3 py-1.5 rounded-lg border text-[11px] font-extrabold cursor-pointer shrink-0"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    Load
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Feedback Toast */}
          {feedback && (
            <div className="px-3 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Currently Loaded Track Summary + Offset Controls */}
          {hasTrack && (
            <div
              className="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <div className="min-w-0 flex-1">
                <div className="font-mono-meta text-[9px] font-bold uppercase text-sky-500">
                  Active Track {audioSnap.duration > 0 ? `· ${formatAudioClock(audioSnap.duration)}` : ''}
                </div>
                <div className="font-extrabold truncate">{audioSnap.fileName}</div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div
                  className="flex items-center gap-1 px-2 py-1 rounded-lg border font-mono-meta text-[10px]"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  <span style={{ color: 'var(--text-secondary)' }}>Offset</span>
                  <button
                    type="button"
                    onClick={() => setSharedAudioOffset(audioSnap.offsetSeconds - 0.5)}
                    className="px-1 font-extrabold cursor-pointer"
                  >
                    −
                  </button>
                  <span className="font-bold">
                    {audioSnap.offsetSeconds >= 0 ? `+${audioSnap.offsetSeconds}s` : `${audioSnap.offsetSeconds}s`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSharedAudioOffset(audioSnap.offsetSeconds + 0.5)}
                    className="px-1 font-extrabold cursor-pointer"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    const ok = await martsaGuard.confirm({
                      tag: 'REMOVE AUDIO',
                      title: 'Remove active music track?',
                      description: `Clears "${audioSnap.fileName}" from this drill only.`,
                      tone: 'warning',
                      confirmLabel: 'Remove Track',
                    });
                    if (!ok) return;
                    clearSharedShowAudio();
                    useBandStore.getState().saveCurrentDrillToLibrary(false);
                    setFeedback(null);
                    martsaGuard.notify({
                      tag: 'AUDIO REMOVED',
                      title: 'Cleared music from this drill',
                      tone: 'warning',
                    });
                  }}
                  title="Remove active track"
                  className="p-1.5 rounded-lg border text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className="px-5 py-3 border-t flex items-center justify-end gap-2"
          style={{ borderColor: 'var(--border-color)', backgroundColor: 'var(--bg-card)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile px-4 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer"
            style={{ backgroundColor: 'var(--accent-color)', color: '#ffffff' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
