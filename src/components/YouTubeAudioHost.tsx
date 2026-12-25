import React, { useEffect, useRef, useState } from 'react';
import { PlayCircle, X } from 'lucide-react';
import {
  getSharedShowAudio,
  registerYouTubePlayer,
  setYouTubeError,
  setYouTubeVideoVisible,
  subscribeSharedShowAudio,
  updateYouTubePlaybackState,
  type YouTubePlayerLike,
} from '../utils/showAudio';

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId: string;
          width?: number | string;
          height?: number | string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YouTubePlayerLike }) => void;
            onStateChange?: (e: { data: number; target: YouTubePlayerLike }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YouTubePlayerLike;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function ensureYouTubeIframeAPI(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT && typeof window.YT.Player === 'function') return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prev) prev();
      resolve();
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
  });
  return ytApiPromise;
}

/**
 * Official YouTube IFrame Player host that stays mounted across 02 Stage & 03 Timeline
 * whenever a YouTube track (such as Persis: https://youtu.be/A1yzuGRnctc) is loaded.
 * Compact & collapsible so it never blocks the field!
 */
export const YouTubeAudioHost: React.FC = () => {
  const [videoId, setVideoId] = useState<string | null>(() => getSharedShowAudio().youtubeVideoId);
  const [title, setTitle] = useState<string | null>(() => getSharedShowAudio().fileName);
  const [videoVisible, setVideoVisible] = useState<boolean>(() => getSharedShowAudio().youtubeVideoVisible);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YouTubePlayerLike | null>(null);

  useEffect(() => {
    const sync = () => {
      const s = getSharedShowAudio();
      setVideoId(s.youtubeVideoId);
      setTitle(s.fileName);
      setVideoVisible(s.youtubeVideoVisible);
    };
    sync();
    return subscribeSharedShowAudio(sync);
  }, []);

  useEffect(() => {
    if (!videoId) {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
      registerYouTubePlayer(null);
      return;
    }

    let cancelled = false;
    let pollTimer: number | null = null;

    ensureYouTubeIframeAPI().then(() => {
      if (cancelled || !hostRef.current || !window.YT?.Player) return;
      hostRef.current.innerHTML = '';
      const mountEl = document.createElement('div');
      hostRef.current.appendChild(mountEl);

      const player = new window.YT.Player(mountEl, {
        videoId,
        width: '240',
        height: '135',
        playerVars: {
          autoplay: 0,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            if (cancelled) return;
            playerRef.current = e.target;
            registerYouTubePlayer(e.target);
            setYouTubeError(null);
            const dur = e.target.getDuration();
            updateYouTubePlaybackState(false, 0, dur);
          },
          onStateChange: (e) => {
            if (cancelled) return;
            const playing = e.data === 1;
            const t = e.target.getCurrentTime();
            const dur = e.target.getDuration();
            updateYouTubePlaybackState(playing, t, dur);
          },
          onError: (e) => {
            if (cancelled) return;
            if (e.data === 101 || e.data === 150) {
              setYouTubeError(
                'This YouTube video has embedding disabled by its uploader. Upload your MP3/WAV file or try another YouTube link!'
              );
            } else {
              setYouTubeError(
                `YouTube player could not load this video (code ${e.data}). Try another YouTube link or upload an MP3/WAV.`
              );
            }
          },
        },
      });
      playerRef.current = player;

      pollTimer = window.setInterval(() => {
        if (!playerRef.current) return;
        try {
          const st = playerRef.current.getPlayerState();
          if (st === 1) {
            updateYouTubePlaybackState(
              true,
              playerRef.current.getCurrentTime(),
              playerRef.current.getDuration()
            );
          }
        } catch {
          // ignore
        }
      }, 250);
    });

    return () => {
      cancelled = true;
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
      registerYouTubePlayer(null);
    };
  }, [videoId]);

  if (!videoId) return null;

  return (
    <div
      className={
        videoVisible
          ? 'fixed top-16 right-4 z-50 rounded-xl border shadow-2xl overflow-hidden select-none'
          : 'fixed -left-[9999px] top-0 w-[240px] h-[135px] opacity-0 pointer-events-none overflow-hidden'
      }
      style={
        videoVisible
          ? {
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
              width: 248,
            }
          : undefined
      }
    >
      {videoVisible && (
        <div
          className="px-2.5 py-1.5 flex items-center justify-between gap-1.5 text-[10px] font-bold border-b"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <span className="flex items-center gap-1.5 truncate">
            <PlayCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
            <span className="truncate">{title || 'YouTube Audio'}</span>
          </span>
          <button
            type="button"
            onClick={() => setYouTubeVideoVisible(false)}
            title="Hide video window (music keeps playing cleanly)"
            className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Always kept mounted at 240x135 (off-screen when hidden) so YouTube audio plays with ZERO UI overlap! */}
      <div ref={hostRef} className="bg-black w-[248px] h-[138px]" />
    </div>
  );
};
