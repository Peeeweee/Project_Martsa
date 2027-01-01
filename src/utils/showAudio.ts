import type { DrillAudioConfig, DrillSet } from '../types/band';

export interface YouTubePlayerLike {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number; // 1 = playing, 2 = paused, 0 = ended
  destroy: () => void;
}

export interface SharedAudioState {
  audio: HTMLAudioElement | null;
  /** Official YouTube video ID when syncing directly with YouTube (e.g. 'A1yzuGRnctc') */
  youtubeVideoId: string | null;
  youtubeUrl: string | null;
  youtubeReady: boolean;
  youtubePlaying: boolean;
  youtubeCurrentTime: number;
  /** Non-null if YouTube blocked embedding (Error 101/150) or failed to load */
  youtubeError: string | null;
  /** Only shows the floating YouTube PiP video card when the user explicitly toggles Video ON */
  youtubeVideoVisible: boolean;
  fileName: string | null;
  url: string | null;
  duration: number;
  /** Normalized 0..1 waveform amplitude bars for the CapCut-style audio track */
  peaks: number[];
  /** Trim / start offset in seconds (shifts where the audio begins relative to Show 0:00) */
  offsetSeconds: number;
  /** User-dropped or auto-detected beat/cue markers (in Show seconds) */
  beatMarkers: number[];
  /** True when this is a built-in synthesized rehearsal backing track */
  isSynthesized?: boolean;
  /** Metadata used to persist & restore audio strictly per drill */
  sourceKind: 'file' | 'youtube' | 'url' | 'rehearsal' | null;
  directUrl: string | null;
  rehearsalMode: 'persis' | 'cadence' | null;
  localFileKey: string | null;
}

const state: SharedAudioState = {
  audio: null,
  youtubeVideoId: null,
  youtubeUrl: null,
  youtubeReady: false,
  youtubePlaying: false,
  youtubeCurrentTime: 0,
  youtubeError: null,
  youtubeVideoVisible: false,
  fileName: null,
  url: null,
  duration: 0,
  peaks: [],
  offsetSeconds: 0,
  beatMarkers: [],
  isSynthesized: false,
  sourceKind: null,
  directUrl: null,
  rehearsalMode: null,
  localFileKey: null,
};

// Per-drill local MP3/WAV cache (in-memory + IndexedDB so each drill keeps its own uploaded song!)
const memoryAudioFiles = new Map<string, File>();
const AUDIO_IDB_NAME = 'martsa-drill-audio-db';
const AUDIO_IDB_STORE = 'files';

function openAudioDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(AUDIO_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(AUDIO_IDB_STORE)) {
          db.createObjectStore(AUDIO_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function persistLocalAudioFile(key: string, file: File): Promise<void> {
  memoryAudioFiles.set(key, file);
  const db = await openAudioDB();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(AUDIO_IDB_STORE, 'readwrite');
      tx.objectStore(AUDIO_IDB_STORE).put(file, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore quota errors
  } finally {
    db.close();
  }
}

async function readLocalAudioFile(key: string): Promise<File | null> {
  const cached = memoryAudioFiles.get(key);
  if (cached) return cached;
  const db = await openAudioDB();
  if (!db) return null;
  try {
    return await new Promise<File | null>((resolve) => {
      const tx = db.transaction(AUDIO_IDB_STORE, 'readonly');
      const req = tx.objectStore(AUDIO_IDB_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result as File | undefined;
        if (val) memoryAudioFiles.set(key, val);
        resolve(val ?? null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  } finally {
    db.close();
  }
}

let ytPlayerRef: YouTubePlayerLike | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function getSharedShowAudio(): SharedAudioState {
  return state;
}

export function subscribeSharedShowAudio(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Extracts an 11-character YouTube video ID from any youtu.be / youtube.com URL or raw ID. */
export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    const v = u.searchParams.get('v');
    if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
    const parts = u.pathname.split('/').filter(Boolean);
    const embedIdx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live');
    if (embedIdx >= 0 && parts[embedIdx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[embedIdx + 1])) {
      return parts[embedIdx + 1];
    }
  } catch {
    return null;
  }
  return null;
}

/** Called internally by YouTubeAudioHost when the official YT IFrame Player mounts/updates. */
export function registerYouTubePlayer(player: YouTubePlayerLike | null) {
  ytPlayerRef = player;
  state.youtubeReady = Boolean(player);
  if (player) {
    try {
      const d = player.getDuration();
      if (Number.isFinite(d) && d > 0) state.duration = d;
    } catch {
      // ignore
    }
  } else {
    state.youtubePlaying = false;
  }
  notify();
}

export function updateYouTubePlaybackState(playing: boolean, currentTime?: number, duration?: number) {
  let changed = false;
  if (state.youtubePlaying !== playing) {
    state.youtubePlaying = playing;
    changed = true;
  }
  if (typeof currentTime === 'number' && Number.isFinite(currentTime)) {
    state.youtubeCurrentTime = currentTime;
    changed = true;
  }
  if (typeof duration === 'number' && Number.isFinite(duration) && duration > 0 && state.duration !== duration) {
    state.duration = duration;
    changed = true;
  }
  if (changed) notify();
}

export function setYouTubeError(message: string | null) {
  state.youtubeError = message;
  if (message) state.youtubePlaying = false;
  notify();
}

export function setYouTubeVideoVisible(visible: boolean) {
  state.youtubeVideoVisible = visible;
  notify();
}

export function toggleYouTubeVideoVisible() {
  state.youtubeVideoVisible = !state.youtubeVideoVisible;
  notify();
}

/** Unified playback helpers that work identically for local MP3/WAV AND YouTube IFrame Player! */
export function hasActiveShowAudio(): boolean {
  return Boolean(state.audio || state.youtubeVideoId);
}

export function isSharedAudioPlaying(): boolean {
  if (state.youtubeVideoId) return state.youtubePlaying;
  return Boolean(state.audio && !state.audio.paused);
}

export function getSharedAudioCurrentTime(): number {
  if (state.youtubeVideoId) {
    if (ytPlayerRef) {
      try {
        const t = ytPlayerRef.getCurrentTime();
        if (Number.isFinite(t)) return Math.max(0, t - state.offsetSeconds);
      } catch {
        // fallback
      }
    }
    return Math.max(0, state.youtubeCurrentTime - state.offsetSeconds);
  }
  if (state.audio) {
    return Math.max(0, (state.audio.currentTime || 0) - state.offsetSeconds);
  }
  return 0;
}

export function playSharedAudio(showSeconds: number, rate = 1) {
  const target = Math.max(0, showSeconds + (state.offsetSeconds || 0));
  if (state.youtubeVideoId && ytPlayerRef) {
    try {
      ytPlayerRef.setPlaybackRate(rate);
      ytPlayerRef.seekTo(target, true);
      ytPlayerRef.playVideo();
      state.youtubePlaying = true;
      notify();
    } catch {
      // ignore
    }
    return;
  }
  if (state.audio) {
    if (Number.isFinite(state.audio.duration) && state.audio.duration > 0) {
      state.audio.currentTime = Math.min(target, Math.max(0, state.audio.duration - 0.1));
    } else {
      state.audio.currentTime = target;
    }
    state.audio.playbackRate = rate;
    state.audio.play().catch(() => {});
  }
}

export function pauseSharedAudio() {
  if (state.youtubeVideoId && ytPlayerRef) {
    try {
      ytPlayerRef.pauseVideo();
      state.youtubePlaying = false;
      notify();
    } catch {
      // ignore
    }
    return;
  }
  if (state.audio && !state.audio.paused) {
    state.audio.pause();
  }
}

export function seekSharedAudio(showSeconds: number) {
  const target = Math.max(0, showSeconds + (state.offsetSeconds || 0));
  if (state.youtubeVideoId && ytPlayerRef) {
    try {
      ytPlayerRef.seekTo(target, true);
      state.youtubeCurrentTime = target;
      notify();
    } catch {
      // ignore
    }
    return;
  }
  if (state.audio) {
    if (Number.isFinite(state.audio.duration) && state.audio.duration > 0) {
      state.audio.currentTime = Math.min(target, Math.max(0, state.audio.duration - 0.1));
    } else {
      state.audio.currentTime = target;
    }
  }
}

/** Extracts ~260 normalized waveform peaks from an AudioBuffer for CapCut-style rendering. */
function extractPeaksFromBuffer(buffer: AudioBuffer, numBars = 260): number[] {
  const data = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(data.length / numBars));
  const peaks: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < numBars; i++) {
    const start = i * blockSize;
    const end = Math.min(data.length, start + blockSize);
    let sumSq = 0;
    const step = Math.max(1, Math.floor((end - start) / 48));
    let count = 0;
    for (let j = start; j < end; j += step) {
      const v = data[j];
      sumSq += v * v;
      count++;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, count));
    peaks.push(rms);
    if (rms > maxPeak) maxPeak = rms;
  }
  return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)));
}

/** Loads any official YouTube video URL/ID into the synced Martsa audio track! */
export function loadSharedYouTubeAudio(
  urlOrId: string,
  title?: string,
  setsForBeats?: DrillSet[]
): boolean {
  const videoId = extractYouTubeVideoId(urlOrId);
  if (!videoId) return false;

  if (state.audio) {
    state.audio.pause();
    state.audio.src = '';
  }
  if (state.url) {
    URL.revokeObjectURL(state.url);
  }

  state.audio = null;
  state.url = null;
  state.youtubeVideoId = videoId;
  state.youtubeUrl = `https://youtu.be/${videoId}`;
  state.youtubeReady = false;
  state.youtubePlaying = false;
  state.youtubeCurrentTime = 0;
  state.youtubeError = null;
  state.fileName = title || `YouTube · ${videoId}`;
  state.duration = 0;
  state.offsetSeconds = 0;
  state.isSynthesized = false;
  state.sourceKind = 'youtube';
  state.directUrl = null;
  state.rehearsalMode = null;
  state.localFileKey = null;

  // Dynamic musical-contour waveform preview (YouTube IFrame does not expose raw PCM samples due to CORS)
  state.peaks = Array.from({ length: 260 }, (_, i) => {
    const frac = i / 260;
    // Mirror Persis dramatic contour: intense opening -> dance -> soft ballad -> explosive chase & finale
    const env =
      frac < 0.22
        ? 0.72
        : frac < 0.42
        ? 0.8
        : frac < 0.58
        ? 0.36
        : frac < 0.82
        ? 0.92
        : 0.98;
    const ripple = 0.35 + 0.65 * Math.abs(Math.sin(i * 0.31) * Math.cos(i * 0.11));
    return Number(Math.max(0.12, Math.min(1, env * ripple)).toFixed(2));
  });

  if (setsForBeats && setsForBeats.length > 1) {
    const markers: number[] = [];
    let cursor = 0;
    setsForBeats.forEach((s, idx) => {
      if (idx === 0 || idx === 7 || idx === 14 || idx === 19 || idx === 27 || idx === 31) {
        markers.push(Number(cursor.toFixed(1)));
      }
      cursor +=
        idx === 0
          ? Math.max(0, s.holdSeconds ?? 0)
          : Math.max(0.5, s.durationSeconds) + Math.max(0, s.holdSeconds ?? 0);
    });
    state.beatMarkers = markers;
  } else {
    state.beatMarkers = [];
  }

  notify();
  return true;
}

export function loadSharedShowAudio(file: File, existingKey?: string): HTMLAudioElement {
  if (state.audio) {
    state.audio.pause();
  }
  if (state.url) {
    URL.revokeObjectURL(state.url);
  }
  if (ytPlayerRef) {
    try {
      ytPlayerRef.pauseVideo();
    } catch {
      // ignore
    }
  }
  const fileKey = existingKey || `audio_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  void persistLocalAudioFile(fileKey, file);

  const url = URL.createObjectURL(file);
  const audio = new Audio(url);
  audio.preload = 'auto';
  audio.addEventListener('loadedmetadata', () => {
    state.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    notify();
  });
  state.audio = audio;
  state.youtubeVideoId = null;
  state.youtubeUrl = null;
  state.youtubeReady = false;
  state.youtubePlaying = false;
  state.youtubeCurrentTime = 0;
  state.youtubeError = null;
  state.fileName = file.name;
  state.url = url;
  state.duration = 0;
  state.peaks = [];
  state.offsetSeconds = 0;
  state.beatMarkers = [];
  state.isSynthesized = false;
  state.sourceKind = 'file';
  state.directUrl = null;
  state.rehearsalMode = null;
  state.localFileKey = fileKey;
  notify();

  // Decode waveform asynchronously for the CapCut-style timeline editor
  if (typeof window !== 'undefined' && typeof file.arrayBuffer === 'function') {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      file
        .arrayBuffer()
        .then((buf) => {
          const ctx = new AudioCtx();
          return ctx.decodeAudioData(buf).then((decoded) => {
            if (state.url === url) {
              state.peaks = extractPeaksFromBuffer(decoded, 260);
              if (!state.duration && Number.isFinite(decoded.duration)) {
                state.duration = decoded.duration;
              }
              notify();
            }
            ctx.close().catch(() => {});
          });
        })
        .catch(() => {
          if (state.url === url && state.peaks.length === 0) {
            state.peaks = Array.from({ length: 240 }, (_, i) =>
              Number((0.25 + 0.65 * Math.abs(Math.sin(i * 0.27) * Math.cos(i * 0.09))).toFixed(2))
            );
            notify();
          }
        });
    }
  }

  return audio;
}

export function setSharedAudioOffset(offsetSeconds: number) {
  state.offsetSeconds = Number(Math.max(-30, Math.min(120, offsetSeconds)).toFixed(2));
  notify();
}

export function addSharedBeatMarker(showSeconds: number) {
  const t = Number(Math.max(0, showSeconds).toFixed(2));
  if (state.beatMarkers.some((m) => Math.abs(m - t) < 0.25)) return;
  state.beatMarkers = [...state.beatMarkers, t].sort((a, b) => a - b);
  notify();
}

export function removeSharedBeatMarker(showSeconds: number) {
  state.beatMarkers = state.beatMarkers.filter((m) => Math.abs(m - showSeconds) > 0.25);
  notify();
}

export function clearSharedBeatMarkers() {
  state.beatMarkers = [];
  notify();
}

/** Loads any direct audio URL (.mp3, .wav, .ogg, .m4a) into the synced Martsa audio track. */
export function loadSharedAudioUrl(audioUrl: string, title?: string): HTMLAudioElement {
  if (state.audio) state.audio.pause();
  if (state.url) URL.revokeObjectURL(state.url);
  if (ytPlayerRef) {
    try {
      ytPlayerRef.pauseVideo();
    } catch {
      // ignore
    }
  }
  const audio = new Audio(audioUrl);
  if (/^https?:\/\//i.test(audioUrl)) {
    audio.crossOrigin = 'anonymous';
  }
  audio.preload = 'auto';
  audio.addEventListener('loadedmetadata', () => {
    state.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    notify();
  });
  audio.load();
  state.audio = audio;
  state.youtubeVideoId = null;
  state.youtubeUrl = null;
  state.youtubeReady = false;
  state.youtubePlaying = false;
  state.youtubeCurrentTime = 0;
  state.youtubeError = null;
  state.url = null;
  state.fileName = title || audioUrl.split('/').pop() || 'Audio Stream';
  state.duration = 0;
  state.offsetSeconds = 0;
  state.beatMarkers = [];
  state.isSynthesized = false;
  state.sourceKind = 'url';
  state.directUrl = audioUrl;
  state.rehearsalMode = null;
  state.localFileKey = null;
  state.peaks = Array.from({ length: 240 }, (_, i) =>
    Number((0.25 + 0.65 * Math.abs(Math.sin(i * 0.27) * Math.cos(i * 0.09))).toFixed(2))
  );
  notify();
  return audio;
}

/**
 * Generates an instant, 100% offline marching band rehearsal backing track (WAV Blob)
 * synced 1:1 to every Set & BPM change in your show!
 * mode: 'persis' (Persian Hijaz brass/percussion motif) | 'cadence' (crisp snare/bass drum cadence)
 */
export function loadSynthesizedRehearsalTrack(
  sets: DrillSet[],
  mode: 'persis' | 'cadence' = 'persis'
): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Blob === 'undefined') return null;

  const totalSec = Math.max(
    10,
    Math.min(
      620,
      sets.reduce(
        (acc, s, idx) =>
          acc +
          (idx === 0
            ? Math.max(0, s.holdSeconds ?? 0)
            : Math.max(0.5, s.durationSeconds) + Math.max(0, s.holdSeconds ?? 0)),
        0
      )
    )
  );

  const segments: Array<{ start: number; end: number; bpm: number; isBallad: boolean; isFinale: boolean }> = [];
  let cursor = 0;
  sets.forEach((s, idx) => {
    const dur =
      idx === 0
        ? Math.max(0, s.holdSeconds ?? 0)
        : Math.max(0.5, s.durationSeconds) + Math.max(0, s.holdSeconds ?? 0);
    const bpm = s.bpm || 138;
    segments.push({
      start: cursor,
      end: cursor + dur,
      bpm,
      isBallad: bpm <= 104,
      isFinale: idx >= sets.length - 6,
    });
    cursor += dur;
  });

  const sampleRate = 8000;
  const numSamples = Math.floor(totalSec * sampleRate);
  const wavBuffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(wavBuffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const scaleHz = [146.83, 155.56, 185.0, 196.0, 220.0, 233.08, 261.63, 293.66, 311.13, 369.99];
  const peaks: number[] = new Array(260).fill(0);
  const samplesPerBar = Math.max(1, Math.floor(numSamples / 260));

  let segIdx = 0;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    while (segIdx < segments.length - 1 && t >= segments[segIdx].end) segIdx++;
    const seg = segments[segIdx] ?? { start: 0, end: totalSec, bpm: 138, isBallad: false, isFinale: false };
    const beatDur = 60 / seg.bpm;
    const localT = t - seg.start;
    const beatIndex = Math.floor(localT / beatDur);
    const beatFrac = (localT % beatDur) / beatDur;

    let sample = 0;
    const isDownbeat = beatIndex % 4 === 0;
    const isBackbeat = beatIndex % 2 === 1;

    // Crisp marching drumline pulse
    if (isDownbeat && beatFrac < 0.18) {
      sample += Math.sin(2 * Math.PI * (95 - beatFrac * 260) * beatFrac) * Math.exp(-beatFrac * 18) * 0.52;
    }
    if (isBackbeat && beatFrac < 0.12) {
      const noise = Math.sin(i * 12.9898) * 43758.5453;
      const n = (noise - Math.floor(noise)) * 2 - 1;
      sample += n * Math.exp(-beatFrac * 26) * (mode === 'cadence' ? 0.42 : 0.28);
    }
    if (mode === 'cadence' && beatFrac > 0.5 && beatFrac < 0.58) {
      // Crisp 8th-note snare diddle
      const noise = Math.sin(i * 78.233) * 43758.5453;
      const n = (noise - Math.floor(noise)) * 2 - 1;
      sample += n * Math.exp(-(beatFrac - 0.5) * 35) * 0.2;
    }

    if (mode === 'persis') {
      const drone = Math.sin(2 * Math.PI * 73.42 * t) * 0.2 + Math.sin(2 * Math.PI * 110 * t) * 0.11;
      const noteIdx = seg.isBallad
        ? [0, 2, 4, 3, 2, 1, 0, 4][Math.floor(beatIndex / 2) % 8]
        : seg.isFinale
        ? [7, 8, 9, 7, 4, 7, 9, 7][beatIndex % 8]
        : [0, 1, 2, 4, 3, 2, 1, 0][beatIndex % 8];
      const freq = scaleHz[noteIdx] * (seg.isBallad ? 1 : 2);
      const env = seg.isBallad
        ? 0.22 * Math.sin(Math.PI * Math.min(1, beatFrac))
        : 0.24 * Math.exp(-beatFrac * 3.8);
      const melody = (Math.sin(2 * Math.PI * freq * t) + 0.32 * Math.sin(2 * Math.PI * freq * 2 * t)) * env;
      const dynamics = seg.isFinale ? 1.08 : seg.isBallad ? 0.58 : 0.9;
      sample = (sample + drone + melody) * dynamics;
    }

    sample = Math.max(-0.95, Math.min(0.95, sample));
    view.setInt16(44 + i * 2, Math.round(sample * 32767), true);
    const barIdx = Math.min(259, Math.floor(i / samplesPerBar));
    const absVal = Math.abs(sample);
    if (absVal > peaks[barIdx]) peaks[barIdx] = absVal;
  }

  const blob = new Blob([wavBuffer], { type: 'audio/wav' });
  if (state.audio) state.audio.pause();
  if (state.url) URL.revokeObjectURL(state.url);
  if (ytPlayerRef) {
    try {
      ytPlayerRef.pauseVideo();
    } catch {
      // ignore
    }
  }

  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.preload = 'auto';

  state.audio = audio;
  state.youtubeVideoId = null;
  state.youtubeUrl = null;
  state.youtubeReady = false;
  state.youtubePlaying = false;
  state.youtubeCurrentTime = 0;
  state.youtubeError = null;
  state.fileName =
    mode === 'persis'
      ? 'Persis Rehearsal Synth (Synced BPM)'
      : 'Marching Drumline Cadence (Synced BPM)';
  state.url = url;
  state.duration = totalSec;
  state.peaks = peaks.map((p) => Math.max(0.12, Math.min(1, p)));
  state.offsetSeconds = 0;
  state.beatMarkers = segments
    .filter((_, idx) => idx === 0 || idx === 7 || idx === 14 || idx === 19 || idx === 27 || idx === 31)
    .map((seg) => Number(seg.start.toFixed(1)));
  state.isSynthesized = true;
  state.sourceKind = 'rehearsal';
  state.directUrl = null;
  state.rehearsalMode = mode;
  state.localFileKey = null;
  notify();
  return audio;
}

/** Snapshots the currently loaded music so it is saved strictly inside the active drill! */
export function exportActiveAudioConfig(): DrillAudioConfig | undefined {
  if (!state.sourceKind || !state.fileName) return undefined;
  return {
    kind: state.sourceKind,
    title: state.fileName,
    sourceUrl:
      state.sourceKind === 'youtube'
        ? state.youtubeUrl ?? undefined
        : state.sourceKind === 'url'
        ? state.directUrl ?? undefined
        : undefined,
    rehearsalMode: state.sourceKind === 'rehearsal' ? state.rehearsalMode ?? 'persis' : undefined,
    localFileKey: state.sourceKind === 'file' ? state.localFileKey ?? undefined : undefined,
    offsetSeconds: state.offsetSeconds || 0,
    beatMarkers: state.beatMarkers.length > 0 ? [...state.beatMarkers] : undefined,
  };
}

/** Restores ONLY the target drill's saved audio (or leaves audio completely empty if none is saved!). */
export async function restoreDrillAudioConfig(
  config: DrillAudioConfig | undefined,
  sets: DrillSet[]
): Promise<void> {
  clearSharedShowAudio();
  if (!config) return;

  if (config.kind === 'youtube' && config.sourceUrl) {
    loadSharedYouTubeAudio(config.sourceUrl, config.title, sets);
  } else if (config.kind === 'url' && config.sourceUrl) {
    loadSharedAudioUrl(config.sourceUrl, config.title);
  } else if (config.kind === 'rehearsal') {
    loadSynthesizedRehearsalTrack(sets, config.rehearsalMode ?? 'persis');
  } else if (config.kind === 'file' && config.localFileKey) {
    const file = await readLocalAudioFile(config.localFileKey);
    if (!file) return;
    loadSharedShowAudio(file, config.localFileKey);
  }

  if (typeof config.offsetSeconds === 'number') {
    state.offsetSeconds = config.offsetSeconds;
  }
  if (Array.isArray(config.beatMarkers) && config.beatMarkers.length > 0) {
    state.beatMarkers = [...config.beatMarkers];
  }
  notify();
}

/** Loads the official YouTube recording of Persis (https://youtu.be/A1yzuGRnctc) synced to the drill! */
export function loadPersisRehearsalTrack(sets: DrillSet[]): void {
  loadSharedYouTubeAudio(
    'https://youtu.be/A1yzuGRnctc',
    'Persis — James L. Hosay (YouTube)',
    sets
  );
}

export function clearSharedShowAudio() {
  if (state.audio) {
    state.audio.pause();
    state.audio.src = '';
  }
  if (state.url) {
    URL.revokeObjectURL(state.url);
  }
  if (ytPlayerRef) {
    try {
      ytPlayerRef.pauseVideo();
    } catch {
      // ignore
    }
  }
  state.audio = null;
  state.youtubeVideoId = null;
  state.youtubeUrl = null;
  state.youtubeReady = false;
  state.youtubePlaying = false;
  state.youtubeCurrentTime = 0;
  state.fileName = null;
  state.url = null;
  state.duration = 0;
  state.peaks = [];
  state.offsetSeconds = 0;
  state.beatMarkers = [];
  state.isSynthesized = false;
  state.sourceKind = null;
  state.directUrl = null;
  state.rehearsalMode = null;
  state.localFileKey = null;
  notify();
}

/**
 * Computes the exact cumulative show timestamp (in seconds) where `sets[targetIdx]`
 * begins its transition (matching 03 Timeline's segment timing).
 */
export function computeSetStartSeconds(sets: DrillSet[], targetIdx: number): number {
  let cursor = 0;
  for (let i = 0; i < Math.min(targetIdx, sets.length); i++) {
    const s = sets[i];
    if (i === 0) {
      cursor += Math.max(0, s.holdSeconds ?? 0);
    } else {
      cursor += Math.max(0.5, s.durationSeconds ?? 4) + Math.max(0, s.holdSeconds ?? 0);
    }
  }
  return Number(cursor.toFixed(2));
}

export function formatAudioClock(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
