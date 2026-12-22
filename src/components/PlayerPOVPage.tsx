import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Play,
  Printer,
  User,
  Compass,
  Sparkles,
  Users,
  MapPin,
  X,
  Eye,
  QrCode,
  Copy,
  Check,
  CloudUpload,
  Link2,
} from 'lucide-react';
import { useBandStore } from '../store/useBandStore';
import { FIELD_THEMES } from '../data/themes';
import {
  drawArenaBackdrop,
  drawPerformerSprite,
  drawProjectedVenue,
  drawPropObject,
  drawSelectedMovementArrows,
  getCameraDepth,
  projectPoint,
  type ViewportTransform,
} from '../utils/stadiumRenderer';
import { interpolatePerformersBetweenSets } from '../utils/transitions';
import { formatMarchingCoordinate } from '../utils/coordinates';
import { drawFirstPerson3DPOV } from '../utils/firstPerson3D';
import {
  buildSharedShowPayload,
  encodeShowToToken,
  isSupabaseConfigured,
  publishShowToSupabase,
} from '../utils/shareDrill';
import type { DrillSet, Performer, VenueConfig } from '../types/band';

/** Translates logical (x, y) into authentic 8-to-5 marching band yard-line & hash coordinates */
function formatFieldCoord(x: number, y: number, venue: VenueConfig): string {
  return formatMarchingCoordinate(x, y, venue).shortSummary;
}

function directionLabel(dx: number, dy: number): string {
  if (Math.hypot(dx, dy) < 0.4) return 'Hold Spot';
  const parts: string[] = [];
  if (dy > 0.5) parts.push('Forward');
  else if (dy < -0.5) parts.push('Backward');
  if (dx > 0.5) parts.push('Right');
  else if (dx < -0.5) parts.push('Left');
  return parts.join('-') || 'Hold Spot';
}

export const PlayerPOVPage: React.FC = () => {
  const {
    showName,
    performers,
    instruments,
    props,
    sets,
    venue,
    viewMode,
    cameraAngle,
    fieldTheme,
    uniformColors,
  } = useBandStore();

  const [selectedId, setSelectedId] = useState<string>(() => {
    const code = new URLSearchParams(window.location.search).get('pov');
    if (code) {
      const match = performers.find((p) => p.code.toLowerCase() === code.toLowerCase());
      if (match) return match.id;
    }
    return performers[0]?.id ?? '';
  });
  const [setIdx, setSetIdx] = useState(0);
  const [showDotBook, setShowDotBook] = useState(false);
  const [showShareQR, setShowShareQR] = useState(false);
  const [copiedShareLink, setCopiedShareLink] = useState(false);
  const [shareScope, setShareScope] = useState<'student' | 'band'>('student');
  const [instantToken, setInstantToken] = useState<string>('');
  const [cloudShareId, setCloudShareId] = useState<string | null>(null);
  const [isPublishingCloud, setIsPublishingCloud] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [povCameraMode, setPovCameraMode] = useState<'25d' | '3d-eye'>('25d');
  const [lookYawDeg, setLookYawDeg] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 760, height: 520 });

  // Live "Play My Move" animation state
  const [isPlayingMove, setIsPlayingMove] = useState(false);
  const moveProgressRef = useRef<number | null>(null);
  const avatarCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const instMap = useMemo(
    () => new Map(instruments.map((i) => [i.id, i])),
    [instruments]
  );

  // Keep selectedId valid if roster changes (and re-match ?pov=CODE after cloud/shared show hydrates)
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('pov');
    if (code) {
      const match = performers.find((p) => p.code.toLowerCase() === code.toLowerCase());
      if (match && match.id !== selectedId) {
        setSelectedId(match.id);
        return;
      }
    }
    if (performers.length > 0 && !performers.some((p) => p.id === selectedId)) {
      setSelectedId(performers[0].id);
    }
  }, [performers, selectedId]);

  // Build compressed instant share token whenever the Share / QR modal opens
  useEffect(() => {
    if (!showShareQR) return;
    let cancelled = false;
    setCloudError(null);
    const payload = buildSharedShowPayload({
      showName,
      venue,
      fieldTheme,
      uniformColors,
      instruments,
      performers,
      props,
      sets,
    });
    encodeShowToToken(payload).then((tok) => {
      if (!cancelled) setInstantToken(tok);
    });
    return () => {
      cancelled = true;
    };
  }, [showShareQR, showName, venue, fieldTheme, uniformColors, instruments, performers, props, sets]);

  useEffect(() => {
    const cache = avatarCacheRef.current;
    performers.forEach((p) => {
      if (p.avatarUrl && !cache.has(p.avatarUrl)) {
        const img = new Image();
        img.src = p.avatarUrl;
        cache.set(p.avatarUrl, img);
      }
    });
  }, [performers]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const currentSet: DrillSet | undefined = sets[setIdx] ?? sets[0];
  const nextSet: DrillSet | undefined = sets[setIdx + 1];

  // Hydrate performers at the currently viewed Set
  const setPerformers = useMemo(() => {
    if (!currentSet) return performers;
    const map = new Map(currentSet.performers.map((p) => [p.id, p]));
    return performers.map((p) => {
      const saved = map.get(p.id);
      return saved
        ? {
            ...p,
            x: saved.x,
            y: saved.y,
            facingAngle: saved.facingAngle,
            currentAction: saved.action,
            currentMoveStyle: saved.moveStyle,
          }
        : p;
    });
  }, [performers, currentSet]);

  const myPerformer = useMemo(
    () => setPerformers.find((p) => p.id === selectedId) ?? setPerformers[0] ?? null,
    [setPerformers, selectedId]
  );

  const myNextSpot = useMemo(() => {
    if (!myPerformer || !nextSet) return null;
    return nextSet.performers.find((p) => p.id === myPerformer.id) ?? null;
  }, [myPerformer, nextSet]);

  // Nearest Neighbors Radar (Left, Right, Front, Back)
  const neighbors = useMemo(() => {
    if (!myPerformer) return { left: null, right: null, front: null, back: null };
    let left: Performer | null = null;
    let right: Performer | null = null;
    let front: Performer | null = null;
    let back: Performer | null = null;
    let dL = Infinity,
      dR = Infinity,
      dF = Infinity,
      dB = Infinity;

    for (const p of setPerformers) {
      if (p.id === myPerformer.id) continue;
      const dx = p.x - myPerformer.x;
      const dy = p.y - myPerformer.y;
      const dist = Math.hypot(dx, dy);
      if (Math.abs(dx) >= Math.abs(dy)) {
        if (dx < 0 && dist < dL) {
          dL = dist;
          left = p;
        } else if (dx > 0 && dist < dR) {
          dR = dist;
          right = p;
        }
      } else {
        if (dy > 0 && dist < dF) {
          dF = dist;
          front = p;
        } else if (dy < 0 && dist < dB) {
          dB = dist;
          back = p;
        }
      }
    }
    return { left, right, front, back };
  }, [myPerformer, setPerformers]);

  const linkedProp = useMemo(
    () => (myPerformer ? props.find((pr) => pr.linkedCrewIds.includes(myPerformer.id)) ?? null : null),
    [props, myPerformer]
  );

  const vp: ViewportTransform = useMemo(
    () => ({
      width: size.width,
      height: size.height,
      zoom: 1,
      panX: 0,
      panY: 0,
      viewMode,
      cameraAngle,
      venue,
    }),
    [size, viewMode, cameraAngle, venue]
  );

  const drawPOVFrame = useCallback(
    (elapsedSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const tw = Math.floor(size.width * dpr);
      const th = Math.floor(size.height * dpr);
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const theme = FIELD_THEMES[fieldTheme];
      drawArenaBackdrop(ctx, size.width, size.height, theme.outsideBg);
      drawProjectedVenue(ctx, vp, theme);

      // Compute frame performers (either live moving between currentSet -> nextSet, or static on currentSet)
      const activePerfs =
        moveProgressRef.current !== null && currentSet && nextSet
          ? interpolatePerformersBetweenSets(
              setPerformers,
              currentSet,
              nextSet,
              moveProgressRef.current,
              nextSet.transitionStyle
            )
          : setPerformers;

      // === TRUE 3D FIRST-PERSON EYE-LEVEL POV MODE ===
      if (povCameraMode === '3d-eye') {
        const liveMe = activePerfs.find((p) => p.id === selectedId) ?? myPerformer;
        if (liveMe) {
          const nIds = new Set<string>(
            [neighbors.left?.id, neighbors.right?.id, neighbors.front?.id, neighbors.back?.id].filter(
              Boolean
            ) as string[]
          );
          drawFirstPerson3DPOV(
            ctx,
            size.width,
            size.height,
            liveMe,
            activePerfs,
            instMap,
            nIds,
            myNextSpot ? { x: myNextSpot.x, y: myNextSpot.y } : null,
            venue,
            uniformColors,
            lookYawDeg,
            elapsedSec
          );
          return;
        }
      }

      // Draw animated path arrow from MY current spot -> MY next spot!
      if (myPerformer && myNextSpot && moveProgressRef.current === null) {
        const currentAsMap = new Map([[myPerformer.id, { x: myPerformer.x, y: myPerformer.y }]]);
        const targetGhost: Performer = {
          ...myPerformer,
          x: myNextSpot.x,
          y: myNextSpot.y,
          currentMoveStyle: myNextSpot.moveStyle ?? nextSet?.transitionStyle,
        };
        drawSelectedMovementArrows(ctx, [targetGhost], currentAsMap, vp, elapsedSec);
      }

      // Highlight nearest neighbor ground rings in subtle sky blue
      const neighborIds = new Set(
        [neighbors.left?.id, neighbors.right?.id, neighbors.front?.id, neighbors.back?.id].filter(
          Boolean
        ) as string[]
      );

      for (const pr of props) {
        drawPropObject(ctx, pr, vp, false);
      }

      // Depth-sorted performers (dim others gently, spotlight YOU brightly!)
      const sorted = [...activePerfs].sort(
        (a, b) => getCameraDepth(a.x, a.y, vp) - getCameraDepth(b.x, b.y, vp)
      );

      for (const p of sorted) {
        const isMe = p.id === myPerformer?.id;
        const isNeighbor = neighborIds.has(p.id);
        const img = p.avatarUrl ? avatarCacheRef.current.get(p.avatarUrl) : undefined;

        ctx.save();
        if (!isMe && !isNeighbor) {
          ctx.globalAlpha = 0.42;
        } else if (isNeighbor) {
          ctx.globalAlpha = 0.85;
          const npt = projectPoint(p.x, p.y, vp);
          ctx.beginPath();
          ctx.ellipse(npt.sx, npt.sy, 11, 5.5, 0, 0, Math.PI * 2);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        if (isMe) {
          // Pulsing emerald spotlight ring around YOU!
          const mpt = projectPoint(p.x, p.y, vp);
          const pulse = 1 + Math.sin(elapsedSec * 5) * 0.14;
          ctx.beginPath();
          ctx.ellipse(mpt.sx, mpt.sy, 17 * pulse, 8.5 * pulse, 0, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(16, 185, 129, 0.32)';
          ctx.fill();
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 3;
          ctx.stroke();
        }

        drawPerformerSprite(
          ctx,
          p,
          instMap.get(p.instrumentId),
          vp,
          isMe,
          isMe ? 'avatar' : isNeighbor ? 'code' : 'uniform',
          isMe,
          img,
          performers.length,
          uniformColors,
          elapsedSec
        );
        ctx.restore();
      }
    },
    [
      size,
      fieldTheme,
      vp,
      currentSet,
      nextSet,
      setPerformers,
      myPerformer,
      myNextSpot,
      neighbors,
      props,
      instMap,
      performers.length,
      uniformColors,
      povCameraMode,
      lookYawDeg,
      selectedId,
      venue,
    ]
  );

  // Continuous 60fps loop for pulsing spotlight & flowing movement arrow
  useEffect(() => {
    let rafId = 0;
    const t0 = performance.now();
    const loop = (now: number) => {
      drawPOVFrame((now - t0) / 1000);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [drawPOVFrame]);

  // Tap-Your-Avatar directly on the field!
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    const sorted = [...setPerformers].sort(
      (a, b) => getCameraDepth(b.x, b.y, vp) - getCameraDepth(a.x, a.y, vp)
    );
    for (const p of sorted) {
      const pt = projectPoint(p.x, p.y, vp);
      if (Math.abs(sx - pt.sx) <= 15 && Math.abs(sy - (pt.sy - 13)) <= 22) {
        setSelectedId(p.id);
        return;
      }
    }
  };

  // Play just MY move from currentSet -> nextSet!
  const handlePlayMyMove = () => {
    if (!currentSet || !nextSet || isPlayingMove) return;
    setIsPlayingMove(true);
    const start = performance.now();
    const dur = Math.max(1200, Math.min(3500, (nextSet.durationSeconds || 4) * 350));

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      moveProgressRef.current = t;
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        moveProgressRef.current = null;
        setIsPlayingMove(false);
        setSetIdx((i) => Math.min(sets.length - 1, i + 1));
      }
    };
    requestAnimationFrame(step);
  };

  // Compute step count to next Set (standard 8-to-5 marching band stride: 1.6 steps per yard)
  const moveInfo = useMemo(() => {
    if (!myPerformer || !myNextSpot || !nextSet) return null;
    const dx = myNextSpot.x - myPerformer.x;
    const dy = myNextSpot.y - myPerformer.y;
    const distUnits = Math.hypot(dx, dy);
    const steps = Math.round(distUnits * 1.6);
    const style = myNextSpot.moveStyle ?? nextSet.transitionStyle;
    return {
      distUnits: distUnits.toFixed(1),
      steps,
      direction: directionLabel(dx, dy),
      style,
      counts: nextSet.counts,
      bpm: nextSet.bpm,
      seconds: nextSet.durationSeconds,
    };
  }, [myPerformer, myNextSpot, nextSet]);

  const myInst = myPerformer ? instMap.get(myPerformer.instrumentId) : null;

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 px-4 sm:px-6 pb-4 gap-4 overflow-hidden">
      {/* Left: Tap-Your-Avatar Spotlight Stadium */}
      <div
        className="flex-1 flex flex-col min-h-0 rounded-3xl border-2 overflow-hidden shadow-sm"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div
          className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 select-none"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="font-mono-meta text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
            04 · TAP YOUR AVATAR ON THE FIELD OR SELECT YOUR NAME
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* 2.5D Bird's Eye vs True 3D First-Person Eye-Level POV Toggle */}
            <div
              className="flex items-center p-0.5 rounded-full border text-[11px] font-bold"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
            >
              <button
                onClick={() => setPovCameraMode('25d')}
                className="px-2.5 py-0.5 rounded-full cursor-pointer"
                style={{
                  backgroundColor: povCameraMode === '25d' ? 'var(--accent-color)' : 'transparent',
                  color: povCameraMode === '25d' ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                2.5D Field
              </button>
              <button
                onClick={() => setPovCameraMode('3d-eye')}
                title="Stand literally inside your shoes at eye-level in 3D!"
                className="px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: povCameraMode === '3d-eye' ? '#0284c7' : 'transparent',
                  color: povCameraMode === '3d-eye' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <Eye className="w-3 h-3" />
                <span>3D Eye-Level</span>
              </button>
            </div>

            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="px-3 py-1 rounded-full border text-xs font-bold"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
            >
              {performers.map((p) => (
                <option key={p.id} value={p.id} style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}>
                  {p.code}{p.name ? ` — ${p.name}` : ''} ({instMap.get(p.instrumentId)?.name})
                </option>
              ))}
            </select>

            <button
              onClick={() => setShowShareQR(true)}
              title="Get a direct Share Link & QR Code for this student's POV"
              className="px-3 py-1 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <QrCode className="w-3.5 h-3.5 text-sky-500" />
              <span>Share / QR</span>
            </button>

            <button
              onClick={() => setShowDotBook(true)}
              className="btn-tactile px-3 py-1 rounded-full border text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-color)',
                color: 'var(--accent-text)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>My Dot Book</span>
            </button>
          </div>
        </div>

        <div ref={containerRef} className="relative flex-1 min-h-0 overflow-hidden">
          <canvas
            ref={canvasRef}
            onClick={handleCanvasClick}
            className="w-full h-full block cursor-pointer"
          />

          {/* 3D Eye-Level Head-Turn Slider (Look Left / Front / Right) */}
          {povCameraMode === '3d-eye' && (
            <div
              className="absolute top-12 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-full border shadow-lg text-[11px] font-bold select-none"
              style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>Look:</span>
              <button
                onClick={() => setLookYawDeg(-90)}
                className="px-2 py-0.5 rounded-full border text-[10px] cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                ← Left
              </button>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                value={lookYawDeg}
                onChange={(e) => setLookYawDeg(Number(e.target.value))}
                className="w-28 accent-sky-500 cursor-pointer"
              />
              <button
                onClick={() => setLookYawDeg(0)}
                className="px-2 py-0.5 rounded-full border text-[10px] cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                Center
              </button>
              <button
                onClick={() => setLookYawDeg(90)}
                className="px-2 py-0.5 rounded-full border text-[10px] cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                Right →
              </button>
            </div>
          )}

          {/* Bottom Set Stepper Pill */}
          <div
            className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 p-1.5 rounded-full border-2 shadow-lg select-none"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
          >
            <button
              onClick={() => setSetIdx((i) => Math.max(0, i - 1))}
              disabled={setIdx === 0}
              className="p-1.5 rounded-full border disabled:opacity-30 cursor-pointer"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-2 text-xs font-extrabold whitespace-nowrap">
              {currentSet?.name ?? 'Set 1'} ({setIdx + 1}/{sets.length})
            </span>

            {nextSet && (
              <button
                onClick={handlePlayMyMove}
                disabled={isPlayingMove}
                className="btn-tactile px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer border"
                style={{
                  backgroundColor: '#10b981',
                  borderColor: '#065f46',
                  color: '#ffffff',
                }}
              >
                <Play className="w-3 h-3" />
                <span>Play My Move</span>
              </button>
            )}

            <button
              onClick={() => setSetIdx((i) => Math.min(sets.length - 1, i + 1))}
              disabled={setIdx >= sets.length - 1}
              className="p-1.5 rounded-full border disabled:opacity-30 cursor-pointer"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Right: "My Next To-Do" Student Dashboard Card */}
      {myPerformer && (
        <div
          className="w-full lg:w-84 shrink-0 rounded-3xl border-2 p-5 overflow-y-auto space-y-4 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-strong)',
          }}
        >
          {/* Identity Card */}
          <div className="flex items-center gap-3.5">
            <div
              className="w-14 h-14 rounded-full overflow-hidden border-2 flex items-center justify-center shrink-0"
              style={{
                borderColor: myInst?.defaultColor ?? '#10b981',
                backgroundColor: 'var(--bg-card)',
              }}
            >
              {myPerformer.avatarUrl ? (
                <img src={myPerformer.avatarUrl} alt={myPerformer.code} className="w-full h-full object-cover" />
              ) : (
                <User className="w-6 h-6" style={{ color: 'var(--text-secondary)' }} />
              )}
            </div>
            <div className="min-w-0">
              <div className="font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: myInst?.defaultColor }}>
                {myPerformer.code} · {myInst?.name}
              </div>
              <h2 className="text-xl font-extrabold truncate">
                {myPerformer.name || myPerformer.code}
              </h2>
            </div>
          </div>

          {/* Current Spot */}
          <div className="p-3.5 rounded-2xl border space-y-1" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
            <div className="flex items-center gap-1.5 font-mono-meta text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              <MapPin className="w-3.5 h-3.5" />
              Where You Are Now ({currentSet?.name})
            </div>
            <div className="text-sm font-extrabold">
              {formatFieldCoord(myPerformer.x, myPerformer.y, venue)}
            </div>
          </div>

          {/* Action / Cue & Director Notes */}
          <div className="p-3.5 rounded-2xl border space-y-1.5" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
            <div className="flex items-center gap-1.5 font-mono-meta text-[10px] font-bold uppercase tracking-wider text-amber-500">
              <Sparkles className="w-3.5 h-3.5" />
              Your Action &amp; To-Dos
            </div>
            {myPerformer.currentAction ? (
              <div className="inline-block px-3 py-1 rounded-full bg-amber-400 text-black font-extrabold text-xs">
                {myPerformer.currentAction}
              </div>
            ) : (
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                No special solo action on this set.
              </div>
            )}
            {linkedProp && (
              <div className="text-xs font-semibold pt-1">
                Prop Task: Move <strong>{linkedProp.label}</strong> with crew.
              </div>
            )}
            {currentSet?.notes && (
              <div className="text-xs pt-1 border-t" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                Director Note: <strong style={{ color: 'var(--text-primary)' }}>{currentSet.notes}</strong>
              </div>
            )}
          </div>

          {/* Next Move Instructions */}
          <div className="p-3.5 rounded-2xl border space-y-1.5" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
            <div className="flex items-center gap-1.5 font-mono-meta text-[10px] font-bold uppercase tracking-wider text-sky-500">
              <Compass className="w-3.5 h-3.5" />
              Next Formation Move
            </div>
            {moveInfo && nextSet ? (
              <>
                <div className="text-sm font-extrabold">
                  {moveInfo.steps === 0
                    ? `Hold spot into ${nextSet.name}`
                    : `March ${moveInfo.direction} · ${moveInfo.steps} steps`}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Over <strong>{moveInfo.counts} counts</strong> ({moveInfo.seconds}s @ {moveInfo.bpm} BPM) · Style: <strong className="uppercase">{moveInfo.style}</strong>
                </div>
                {moveInfo.steps > 0 && (() => {
                  const yds = moveInfo.steps * 0.625;
                  const ratio = Number((5 / Math.max(0.01, yds / Math.max(1, moveInfo.counts))).toFixed(1));
                  const isImpossible = ratio < 5.5;
                  const isFast = ratio >= 5.5 && ratio < 7.5;
                  return (
                    <div
                      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border mt-1"
                      style={{
                        backgroundColor: isImpossible
                          ? 'rgba(244, 63, 94, 0.14)'
                          : isFast
                          ? 'rgba(245, 158, 11, 0.14)'
                          : 'rgba(16, 185, 129, 0.14)',
                        borderColor: isImpossible
                          ? 'rgba(244, 63, 94, 0.4)'
                          : isFast
                          ? 'rgba(245, 158, 11, 0.4)'
                          : 'rgba(16, 185, 129, 0.4)',
                        color: isImpossible ? '#f43f5e' : isFast ? '#d97706' : '#059669',
                      }}
                    >
                      <span>
                        Step Size: {ratio}-to-5 ·{' '}
                        {isImpossible ? '⚠ Sprint!' : isFast ? 'Jazz Run' : 'Standard March'}
                      </span>
                    </div>
                  );
                })()}
              </>
            ) : (
              <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Final formation of the show! Add more Sets on <strong>02 Stage</strong> to see your next move.
              </div>
            )}
          </div>

          {/* Nearest Neighbors Radar */}
          <div className="p-3.5 rounded-2xl border space-y-2" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
            <div className="flex items-center gap-1.5 font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              <Users className="w-3.5 h-3.5" />
              Nearest Bandmates (Blue Rings)
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {(
                [
                  ['Left ←', neighbors.left],
                  ['Right →', neighbors.right],
                  ['Front ↓', neighbors.front],
                  ['Back ↑', neighbors.back],
                ] as const
              ).map(([dir, nb]) => (
                <div key={dir} className="p-2 rounded-xl border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                  <div className="font-mono-meta text-[9px] uppercase" style={{ color: 'var(--text-secondary)' }}>{dir}</div>
                  <div className="font-bold truncate">
                    {nb ? `${nb.name || nb.code}` : 'Open Edge'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Student Field Share Link & QR Code Modal (Instant Compressed + Optional Supabase Cloud) */}
      {showShareQR && myPerformer && (() => {
        const base = `${window.location.origin}${window.location.pathname}`;
        const povParam = shareScope === 'student' ? `pov=${encodeURIComponent(myPerformer.code)}` : '';
        const shareUrl = cloudShareId
          ? `${base}?cloud=${encodeURIComponent(cloudShareId)}${povParam ? `&${povParam}` : ''}`
          : `${base}${povParam ? `?${povParam}` : ''}#show=${encodeURIComponent(instantToken)}`;
        // QR codes work best under ~2200 chars; if instant link is huge, keep QR pointing to base POV or encourage Cloud Publish
        const qrData = shareUrl.length <= 2200 ? shareUrl : `${base}${povParam ? `?${povParam}` : ''}`;
        const qrTooLong = shareUrl.length > 2200 && !cloudShareId;
        const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(qrData)}`;
        const supabaseReady = isSupabaseConfigured();

        const handlePublishCloud = async () => {
          setIsPublishingCloud(true);
          setCloudError(null);
          const payload = buildSharedShowPayload({
            showName,
            venue,
            fieldTheme,
            uniformColors,
            instruments,
            performers,
            props,
            sets,
          });
          const result = await publishShowToSupabase(payload);
          setIsPublishingCloud(false);
          if (result.ok) {
            setCloudShareId(result.cloudId);
          } else {
            setCloudError(result.error);
          }
        };

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/18 backdrop-blur-sm"
            onClick={() => setShowShareQR(false)}
          >
            <div
              className="w-full max-w-md rounded-3xl border-2 p-6 shadow-2xl space-y-4 text-center"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-strong)',
                boxShadow: '6px 6px 0px 0px rgba(0,0,0,0.22)',
                color: 'var(--text-primary)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div className="text-left">
                  <div className="font-mono-meta text-[10px] uppercase tracking-wider font-bold text-sky-500 flex items-center gap-1.5">
                    <Link2 className="w-3 h-3" />
                    {cloudShareId ? 'CLOUD LIVE QR SHARE' : 'INSTANT STUDENT QR SHARE'}
                  </div>
                  <h3 className="text-base font-extrabold">
                    {shareScope === 'student'
                      ? `${myPerformer.code}${myPerformer.name ? ` · ${myPerformer.name}` : ''}`
                      : `Whole Band · ${showName}`}
                  </h3>
                </div>
                <button
                  onClick={() => setShowShareQR(false)}
                  className="p-1.5 rounded-full border cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scope toggle: Single Student vs Whole Band */}
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-full border text-xs font-bold"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                <button
                  onClick={() => setShareScope('student')}
                  className="py-1 rounded-full cursor-pointer transition-colors"
                  style={{
                    backgroundColor: shareScope === 'student' ? 'var(--accent-color)' : 'transparent',
                    color: shareScope === 'student' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  This Student ({myPerformer.code})
                </button>
                <button
                  onClick={() => setShareScope('band')}
                  className="py-1 rounded-full cursor-pointer transition-colors"
                  style={{
                    backgroundColor: shareScope === 'band' ? 'var(--accent-color)' : 'transparent',
                    color: shareScope === 'band' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  Whole Band Picker
                </button>
              </div>

              <div className="mx-auto w-48 h-48 rounded-2xl bg-white p-3 border-2 flex items-center justify-center" style={{ borderColor: 'var(--border-strong)' }}>
                <img
                  src={qrImgUrl}
                  alt={`QR Code for ${myPerformer.code}`}
                  className="w-full h-full object-contain"
                />
              </div>

              <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {cloudShareId ? (
                  <>
                    Published to Supabase Cloud! Any student can scan this short QR on their phone to load <strong>{showName}</strong> live.
                  </>
                ) : qrTooLong ? (
                  <>
                    This show is large ({sets.length} Sets). Copy the <strong>Instant Link</strong> below to send via Messenger/GC, or publish to Supabase Cloud for a tiny QR code!
                  </>
                ) : (
                  <>
                    Works <strong>instantly with zero login</strong>! Scanning loads your full drill &amp; jumps straight to{' '}
                    <strong>{shareScope === 'student' ? `${myPerformer.code}'s` : "each student's"}</strong> 3D Eye-Level POV &amp; Dot Book.
                  </>
                )}
              </p>

              {/* Copyable Share Link */}
              <div className="flex items-center gap-1.5 p-1.5 rounded-xl border text-left" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="flex-1 bg-transparent text-[11px] font-mono-meta outline-none px-1.5 truncate"
                />
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(shareUrl);
                    setCopiedShareLink(true);
                    setTimeout(() => setCopiedShareLink(false), 1800);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-sky-500 text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedShareLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedShareLink ? 'Copied!' : 'Copy'}</span>
                </button>
              </div>

              {/* Optional Supabase Cloud Publish */}
              <div
                className="p-3 rounded-2xl border text-left space-y-2"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-extrabold">
                    <CloudUpload className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Supabase Cloud Short Link</span>
                  </div>
                  {supabaseReady ? (
                    <button
                      onClick={handlePublishCloud}
                      disabled={isPublishingCloud}
                      className="px-3 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {isPublishingCloud
                        ? 'Publishing…'
                        : cloudShareId
                        ? 'Re-Publish ✓'
                        : 'Publish to Cloud'}
                    </button>
                  ) : (
                    <span className="font-mono-meta text-[10px] px-2 py-0.5 rounded-full bg-zinc-500/15" style={{ color: 'var(--text-secondary)' }}>
                      Optional
                    </span>
                  )}
                </div>
                {!supabaseReady && (
                  <p className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                    Instant Link already works right now! To use ultra-short Cloud QR codes for 100+ player shows, run <code>supabase/shared_drills.sql</code> and add <code>VITE_SUPABASE_URL</code> + <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> to <code>.env</code>.
                  </p>
                )}
                {cloudError && (
                  <p className="text-[11px] font-bold text-rose-500">{cloudError}</p>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Printable Personal Dot Book Modal */}
      {showDotBook && myPerformer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          onClick={() => setShowDotBook(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] rounded-3xl border-2 shadow-2xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b flex items-center justify-between" style={{ borderColor: 'var(--border-color)' }}>
              <div>
                <div className="font-mono-meta text-[10px] uppercase tracking-widest" style={{ color: 'var(--text-secondary)' }}>
                  PERSONAL DOT BOOK · {showName}
                </div>
                <h2 className="font-extrabold text-lg">
                  {myPerformer.name || myPerformer.code} ({myPerformer.code} · {myInst?.name})
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="btn-tactile px-4 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-color)', color: 'var(--accent-text)', borderColor: 'var(--border-strong)' }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Sheet
                </button>
                <button
                  onClick={() => setShowDotBook(false)}
                  className="p-1.5 rounded-full border cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                  aria-label="Close Dot Book"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b font-mono-meta text-[10px] uppercase" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                    <th className="py-2 pr-3">Set</th>
                    <th className="py-2 pr-3">Timing</th>
                    <th className="py-2 pr-3">Coordinate</th>
                    <th className="py-2">Action / Cue</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {sets.map((s, idx) => {
                    const spot = s.performers.find((p) => p.id === myPerformer.id);
                    return (
                      <tr key={s.id} style={{ borderColor: 'var(--border-color)' }}>
                        <td className="py-2.5 pr-3 font-bold">{s.name}</td>
                        <td className="py-2.5 pr-3 font-mono-meta">
                          {idx === 0 ? `Hold ${s.holdSeconds}s` : `${s.counts} cts (${s.durationSeconds}s)`}
                        </td>
                        <td className="py-2.5 pr-3">
                          {spot ? formatFieldCoord(spot.x, spot.y, venue) : '—'}
                        </td>
                        <td className="py-2.5">
                          {spot?.action ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-400 text-black font-bold text-[10px] mr-1.5">
                              {spot.action}
                            </span>
                          ) : null}
                          <span style={{ color: 'var(--text-secondary)' }}>{s.notes || '—'}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
