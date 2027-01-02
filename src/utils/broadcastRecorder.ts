/**
 * Broadcast-Grade 1080p 60 FPS Video Recorder for Martsa! (MP4 H.264 + AAC first, 14 Mbps VP9 fallback).
 *
 * Why previous recordings looked blurry/choppy:
 * 1. `MediaRecorder` without `videoBitsPerSecond` defaults to ~2.5 Mbps (blocky on grass lines & 3D marchers).
 * 2. `captureStream(30)` locked playback to 30 FPS with variable browser frame drops.
 * 3. Recording raw CSS canvas sizes (often odd pixel dimensions) broke hardware H.264 acceleration.
 *
 * This engine composites onto an exact Full HD broadcast canvas (1920x1080 for 16:9 or 1080x1920 for 9:16),
 * encodes at 60 FPS with 14 Mbps video + 192 kbps stereo audio, and prefers native H.264 .mp4 so exported
 * videos play natively on iPhone, Android, TikTok, Reels, Messenger, and YouTube!
 */

export interface BroadcastRecorderOptions {
  sourceCanvas: HTMLCanvasElement;
  aspect: '16:9' | '9:16';
  audioTracks?: MediaStreamTrack[];
  showName: string;
  onStop?: (meta: { fileName: string; ext: 'mp4' | 'webm'; sizeMb: number }) => void;
}

export interface ActiveBroadcastRecorder {
  stop: () => void;
  ext: 'mp4' | 'webm';
  resolutionLabel: string;
  fps: number;
  bitrateMbps: number;
}

function pickBestBroadcastMime(hasAudio: boolean): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = hasAudio
    ? [
        { mime: 'video/mp4;codecs=avc1.64002a,mp4a.40.2', ext: 'mp4' },
        { mime: 'video/mp4;codecs=avc1.4d002a,mp4a.40.2', ext: 'mp4' },
        { mime: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
        { mime: 'video/mp4', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' },
      ]
    : [
        { mime: 'video/mp4;codecs=avc1.64002a', ext: 'mp4' },
        { mime: 'video/mp4;codecs=avc1.4d002a', ext: 'mp4' },
        { mime: 'video/mp4', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp9', ext: 'webm' },
        { mime: 'video/webm;codecs=vp8', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' },
      ];

  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime)) {
      return { mimeType: c.mime, ext: c.ext };
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

export function startBroadcastRecording(
  opts: BroadcastRecorderOptions
): ActiveBroadcastRecorder | null {
  if (typeof MediaRecorder === 'undefined') return null;

  const targetW = opts.aspect === '9:16' ? 1080 : 1920;
  const targetH = opts.aspect === '9:16' ? 1920 : 1080;
  const fps = 60;
  const videoBitsPerSecond = 14_000_000; // Crisp 14 Mbps Full HD broadcast bitrate!
  const audioBitsPerSecond = 192_000; // High-fidelity 192 kbps stereo audio

  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const ctx = outCanvas.getContext('2d', { alpha: false });
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  let rafId = 0;
  let active = true;

  const pump = () => {
    if (!active) return;
    const src = opts.sourceCanvas;
    if (src.width > 0 && src.height > 0) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(0, 0, targetW, targetH);

      if (opts.aspect === '9:16') {
        // Center-crop 9:16 vertical slice for TikTok / Instagram Reels at crisp 1080x1920
        const srcH = src.height;
        const srcW = Math.min(src.width, Math.round(srcH * (9 / 16)));
        const sx = Math.max(0, Math.round((src.width - srcW) / 2));
        ctx.drawImage(src, sx, 0, srcW, srcH, 0, 0, targetW, targetH);
      } else {
        // Crisp 1920x1080 cover-fit with zero stretching (preserves exact 3D stadium aspect ratio!)
        const srcRatio = src.width / src.height;
        const dstRatio = targetW / targetH;
        let dw = targetW;
        let dh = targetH;
        let dx = 0;
        let dy = 0;
        if (srcRatio > dstRatio) {
          dh = Math.round(targetW / srcRatio);
          dy = Math.round((targetH - dh) / 2);
        } else {
          dw = Math.round(targetH * srcRatio);
          dx = Math.round((targetW - dw) / 2);
        }
        ctx.drawImage(src, 0, 0, src.width, src.height, dx, dy, dw, dh);
      }
    }
    rafId = requestAnimationFrame(pump);
  };
  pump();

  const videoStream = outCanvas.captureStream(fps);
  const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
  if (opts.audioTracks && opts.audioTracks.length > 0) {
    tracks.push(...opts.audioTracks);
  }

  const combinedStream = new MediaStream(tracks);
  const hasAudio = combinedStream.getAudioTracks().length > 0;
  const { mimeType, ext } = pickBestBroadcastMime(hasAudio);

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond,
    audioBitsPerSecond,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  recorder.onstop = () => {
    active = false;
    if (rafId) cancelAnimationFrame(rafId);
    videoStream.getTracks().forEach((t) => t.stop());

    const blob = new Blob(chunks, { type: ext === 'mp4' ? 'video/mp4' : 'video/webm' });
    const sizeMb = Number((blob.size / (1024 * 1024)).toFixed(1));
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const suffix = opts.aspect === '9:16' ? '-reels-1080x1920' : '-1080p60';
    const fileName = `${opts.showName.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'martsa-show'}${suffix}.${ext}`;
    a.download = fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    opts.onStop?.({ fileName, ext, sizeMb });
  };

  // Flush chunks every 1s so long 10-minute shows never stutter or spike memory!
  recorder.start(1000);

  return {
    stop: () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    },
    ext,
    resolutionLabel: opts.aspect === '9:16' ? '1080×1920' : '1920×1080',
    fps,
    bitrateMbps: Math.round(videoBitsPerSecond / 1_000_000),
  };
}
