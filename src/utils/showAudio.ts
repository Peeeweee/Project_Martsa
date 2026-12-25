import type { DrillSet } from '../types/band';

export interface SharedAudioState {
  audio: HTMLAudioElement | null;
  fileName: string | null;
  url: string | null;
  duration: number;
}

const state: SharedAudioState = {
  audio: null,
  fileName: null,
  url: null,
  duration: 0,
};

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

export function loadSharedShowAudio(file: File): HTMLAudioElement {
  if (state.audio) {
    state.audio.pause();
  }
  if (state.url) {
    URL.revokeObjectURL(state.url);
  }
  const url = URL.createObjectURL(file);
  const audio = new Audio(url);
  audio.preload = 'auto';
  audio.addEventListener('loadedmetadata', () => {
    state.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    notify();
  });
  state.audio = audio;
  state.fileName = file.name;
  state.url = url;
  state.duration = 0;
  notify();
  return audio;
}

export function clearSharedShowAudio() {
  if (state.audio) {
    state.audio.pause();
    state.audio.src = '';
  }
  if (state.url) {
    URL.revokeObjectURL(state.url);
  }
  state.audio = null;
  state.fileName = null;
  state.url = null;
  state.duration = 0;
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
