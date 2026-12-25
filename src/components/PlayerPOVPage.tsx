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
  Sun,
  Repeat,
  LayoutGrid,
  CheckCircle2,
  Square,
} from 'lucide-react';
import QRCode from 'qrcode';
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
  const [offlineQrDataUrl, setOfflineQrDataUrl] = useState<string>('');
  const [povCameraMode, setPovCameraMode] = useState<'quad' | '25d' | 'top-down' | '3d-eye'>('quad');
  const [sunlightMode, setSunlightMode] = useState(false);
  const [lookYawDeg, setLookYawDeg] = useState(0);
  const [playSpeed, setPlaySpeed] = useState<0.5 | 0.75 | 1>(1);
  const [loopMove, setLoopMove] = useState(false);
  const [scrubFraction, setScrubFraction] = useState<number>(0);

  // Student "Learned This Set ✓" mastery checklist & personal notes (saved locally per show + student)
  const [learnedMap, setLearnedMap] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('martsa-student-learned') || '{}');
    } catch {
      return {};
    }
  });
  const [studentNotesMap, setStudentNotesMap] = useState<Record<string, string>>(() => {
    try {
      return JSON.parse(localStorage.getItem('martsa-student-notes') || '{}');
    } catch {
      return {};
    }
  });

  const playRafRef = useRef<number>(0);
  const loopMoveRef = useRef<boolean>(false);
  loopMoveRef.current = loopMove;
  const playSpeedRef = useRef<number>(1);
  playSpeedRef.current = playSpeed;

  // Smooth 60 FPS Broadcast Camera Glide & Expanding Selection Sonar Ring when switching players!
  const camFocusRef = useRef<{
    x: number;
    y: number;
    facingAngle: number;
    lastSec: number;
    initialized: boolean;
  }>({ x: 0, y: 0, facingAngle: Math.PI / 2, lastSec: 0, initialized: false });
  const selectPulseRef = useRef<{ id: string; startSec: number }>({ id: '', startSec: -10 });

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
      viewMode: povCameraMode === 'top-down' ? 'top-down' : viewMode,
      cameraAngle: povCameraMode === 'top-down' ? 'top-down' : cameraAngle,
      venue,
    }),
    [size, viewMode, cameraAngle, venue, povCameraMode]
  );

  // Generate 100% OFFLINE local QR code whenever Share modal opens or URL updates (zero internet needed!)
  useEffect(() => {
    if (!showShareQR || !myPerformer) return;
    const base = `${window.location.origin}${window.location.pathname}`;
    const povParam = shareScope === 'student' ? `pov=${encodeURIComponent(myPerformer.code)}` : '';
    const fullUrl = cloudShareId
      ? `${base}?cloud=${encodeURIComponent(cloudShareId)}${povParam ? `&${povParam}` : ''}`
      : `${base}${povParam ? `?${povParam}` : ''}#show=${encodeURIComponent(instantToken)}`;
    const qrData = fullUrl.length <= 2200 ? fullUrl : `${base}${povParam ? `?${povParam}` : ''}`;
    QRCode.toDataURL(qrData, { width: 220, margin: 1, color: { dark: '#09090b', light: '#ffffff' } })
      .then((url) => setOfflineQrDataUrl(url))
      .catch(() => setOfflineQrDataUrl(''));
  }, [showShareQR, myPerformer, shareScope, cloudShareId, instantToken]);

  // Reset count scrubber when switching Sets
  useEffect(() => {
    setScrubFraction(0);
    moveProgressRef.current = null;
    setIsPlayingMove(false);
    if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
  }, [setIdx]);

  const toggleSetLearned = (setId: string) => {
    if (!myPerformer) return;
    const key = `${showName}::${myPerformer.code}::${setId}`;
    setLearnedMap((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem('martsa-student-learned', JSON.stringify(next));
      } catch {
        // ignore quota
      }
      return next;
    });
  };

  const updateStudentNote = (setId: string, text: string) => {
    if (!myPerformer) return;
    const key = `${showName}::${myPerformer.code}::${setId}`;
    setStudentNotesMap((prev) => {
      const next = { ...prev, [key]: text };
      try {
        localStorage.setItem('martsa-student-notes', JSON.stringify(next));
      } catch {
        // ignore quota
      }
      return next;
    });
  };

  // Helper to render a full 2.5D or Top-Down camera viewport inside any sub-rect (used by both Single Cam & Pyware-Beating Quad Real View!)
  const renderCameraPane = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      ox: number,
      oy: number,
      pw: number,
      ph: number,
      paneVp: ViewportTransform,
      activePerfs: Performer[],
      neighborIds: Set<string>,
      elapsedSec: number,
      badgeLabel?: string
    ) => {
      const baseTheme = FIELD_THEMES[fieldTheme];
      const theme = sunlightMode
        ? {
            ...baseTheme,
            outsideBg: '#e2e8f0',
            surface: '#16a34a',
            surfaceAlt: '#15803d',
            lineMajor: '#ffffff',
            labelText: '#ffffff',
          }
        : baseTheme;

      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, oy, pw, ph);
      ctx.clip();
      ctx.translate(ox, oy);

      drawArenaBackdrop(ctx, pw, ph, theme.outsideBg);
      drawProjectedVenue(ctx, paneVp, theme);

      if (myPerformer && myNextSpot && moveProgressRef.current === null && scrubFraction <= 0.001) {
        const currentAsMap = new Map([[myPerformer.id, { x: myPerformer.x, y: myPerformer.y }]]);
        const targetGhost: Performer = {
          ...myPerformer,
          x: myNextSpot.x,
          y: myNextSpot.y,
          currentMoveStyle: myNextSpot.moveStyle ?? nextSet?.transitionStyle,
        };
        drawSelectedMovementArrows(ctx, [targetGhost], currentAsMap, paneVp, elapsedSec);
      }

      for (const pr of props) {
        drawPropObject(ctx, pr, paneVp, false);
      }

      const sorted = [...activePerfs].sort(
        (a, b) => getCameraDepth(a.x, a.y, paneVp) - getCameraDepth(b.x, b.y, paneVp)
      );

      for (const p of sorted) {
        const isMe = p.id === myPerformer?.id;
        const isNeighbor = neighborIds.has(p.id);
        const img = p.avatarUrl ? avatarCacheRef.current.get(p.avatarUrl) : undefined;

        ctx.save();
        if (!isMe && !isNeighbor) {
          ctx.globalAlpha = sunlightMode ? 0.55 : 0.42;
        } else if (isNeighbor) {
          ctx.globalAlpha = 0.9;
          const npt = projectPoint(p.x, p.y, paneVp);
          ctx.beginPath();
          ctx.ellipse(npt.sx, npt.sy, 11, 5.5, 0, 0, Math.PI * 2);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        if (isMe) {
          const mpt = projectPoint(p.x, p.y, paneVp);
          const pulse = 1 + Math.sin(elapsedSec * 5) * 0.14;
          ctx.beginPath();
          ctx.ellipse(mpt.sx, mpt.sy, 18 * pulse, 9 * pulse, 0, 0, Math.PI * 2);
          ctx.fillStyle = sunlightMode ? 'rgba(250, 204, 21, 0.42)' : 'rgba(16, 185, 129, 0.34)';
          ctx.fill();
          ctx.strokeStyle = sunlightMode ? '#facc15' : '#10b981';
          ctx.lineWidth = 3;
          ctx.stroke();

          // Expanding sonar selection ripple when freshly transferring POV to this player!
          const sinceSelect = elapsedSec - selectPulseRef.current.startSec;
          if (selectPulseRef.current.id === p.id && sinceSelect >= 0 && sinceSelect < 0.72) {
            const prog = sinceSelect / 0.72;
            const easeOut = 1 - Math.pow(1 - prog, 3);
            const r = 18 + easeOut * 44;
            ctx.beginPath();
            ctx.ellipse(mpt.sx, mpt.sy, r, r * 0.5, 0, 0, Math.PI * 2);
            ctx.strokeStyle = sunlightMode
              ? `rgba(250, 204, 21, ${(1 - prog).toFixed(2)})`
              : `rgba(56, 189, 248, ${(1 - prog).toFixed(2)})`;
            ctx.lineWidth = 3.2 * (1 - prog * 0.6);
            ctx.stroke();
          }
        }

        drawPerformerSprite(
          ctx,
          p,
          instMap.get(p.instrumentId),
          paneVp,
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

      if (badgeLabel) {
        ctx.font = '800 10px ui-monospace, SFMono-Regular, monospace';
        const bw = ctx.measureText(badgeLabel).width + 14;
        ctx.fillStyle = 'rgba(9, 9, 11, 0.78)';
        ctx.beginPath();
        ctx.roundRect(10, 10, bw, 20, 6);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeLabel, 17, 20);
      }

      ctx.restore();
    },
    [
      fieldTheme,
      sunlightMode,
      myPerformer,
      myNextSpot,
      nextSet,
      props,
      instMap,
      performers.length,
      uniformColors,
      scrubFraction,
    ]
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

      const effectiveProgress =
        moveProgressRef.current !== null
          ? moveProgressRef.current
          : scrubFraction > 0.001
          ? scrubFraction
          : null;

      const activePerfs =
        effectiveProgress !== null && currentSet && nextSet
          ? interpolatePerformersBetweenSets(
              setPerformers,
              currentSet,
              nextSet,
              effectiveProgress,
              nextSet.transitionStyle
            )
          : setPerformers;

      const neighborIds = new Set<string>(
        [neighbors.left?.id, neighbors.right?.id, neighbors.front?.id, neighbors.back?.id].filter(
          Boolean
        ) as string[]
      );

      const liveMe = activePerfs.find((p) => p.id === selectedId) ?? myPerformer;

      // Update smooth camera glide focus toward liveMe (60 FPS exponential ease-out!)
      if (liveMe) {
        if (selectPulseRef.current.id !== liveMe.id) {
          selectPulseRef.current = { id: liveMe.id, startSec: elapsedSec };
        }
        const cf = camFocusRef.current;
        const dt = Math.min(0.08, Math.max(0.001, elapsedSec - cf.lastSec));
        cf.lastSec = elapsedSec;
        if (!cf.initialized) {
          cf.x = liveMe.x;
          cf.y = liveMe.y;
          cf.facingAngle = liveMe.facingAngle;
          cf.initialized = true;
        } else {
          const alpha = 1 - Math.exp(-8.5 * dt);
          cf.x += (liveMe.x - cf.x) * alpha;
          cf.y += (liveMe.y - cf.y) * alpha;
          let diff = ((liveMe.facingAngle - cf.facingAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
          if (diff < -Math.PI) diff += Math.PI * 2;
          cf.facingAngle += diff * alpha;
        }
      }

      const smoothMe: Performer | null = liveMe
        ? {
            ...liveMe,
            x: camFocusRef.current.x,
            y: camFocusRef.current.y,
            facingAngle: camFocusRef.current.facingAngle,
          }
        : null;

      // === PYWARE-BEATING 4-CAMERA QUAD REAL VIEW (Sky + Blimp + Ground Close-Up + Marcher 3D POV!) ===
      if (povCameraMode === 'quad' && liveMe && smoothMe) {
        const hw = Math.floor(size.width / 2);
        const hh = Math.floor(size.height / 2);

        // 1. Top-Left: SKY CAM (High Bleachers 2.5D)
        renderCameraPane(
          ctx,
          0,
          0,
          hw,
          hh,
          { width: hw, height: hh, zoom: 1, panX: 0, panY: 0, viewMode: 'stadium-25d', cameraAngle: 'high-bleachers', venue },
          activePerfs,
          neighborIds,
          elapsedSec,
          'SKY CAM · PRESS BOX'
        );

        // 2. Bottom-Left: BLIMP CAM (Crisp Top-Down Blueprint)
        renderCameraPane(
          ctx,
          0,
          hh,
          hw,
          size.height - hh,
          { width: hw, height: size.height - hh, zoom: 1, panX: 0, panY: 0, viewMode: 'top-down', cameraAngle: 'top-down', venue },
          activePerfs,
          neighborIds,
          elapsedSec,
          'BLIMP CAM · TOP-DOWN'
        );

        // 3. Top-Right: GROUND CAM (Smoothly glides across the field to center on the selected player!)
        const groundBaseVp: ViewportTransform = {
          width: size.width - hw,
          height: hh,
          zoom: 2.15,
          panX: 0,
          panY: 0,
          viewMode: 'stadium-25d',
          cameraAngle: 'front-press',
          venue,
        };
        const mePt = projectPoint(smoothMe.x, smoothMe.y, groundBaseVp);
        const groundCenteredVp: ViewportTransform = {
          ...groundBaseVp,
          panX: (size.width - hw) / 2 - mePt.sx,
          panY: hh * 0.56 - mePt.sy,
        };
        renderCameraPane(
          ctx,
          hw,
          0,
          size.width - hw,
          hh,
          groundCenteredVp,
          activePerfs,
          neighborIds,
          elapsedSec,
          `GROUND CAM · ${liveMe.name || liveMe.code}`
        );

        // 4. Bottom-Right: MARCHER CAM (Smoothly glides into the new player's 3D Eye-Level POV!)
        ctx.save();
        ctx.beginPath();
        ctx.rect(hw, hh, size.width - hw, size.height - hh);
        ctx.clip();
        ctx.translate(hw, hh);
        drawFirstPerson3DPOV(
          ctx,
          size.width - hw,
          size.height - hh,
          smoothMe,
          activePerfs,
          instMap,
          neighborIds,
          myNextSpot ? { x: myNextSpot.x, y: myNextSpot.y } : null,
          venue,
          uniformColors,
          lookYawDeg,
          elapsedSec,
          sunlightMode
        );
        ctx.font = '800 10px ui-monospace, SFMono-Regular, monospace';
        const mLabel = `MARCHER CAM · 3D EYE-LEVEL`;
        const mbw = ctx.measureText(mLabel).width + 14;
        ctx.fillStyle = 'rgba(9, 9, 11, 0.78)';
        ctx.beginPath();
        ctx.roundRect(10, 10, mbw, 20, 6);
        ctx.fill();
        ctx.fillStyle = '#34d399';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(mLabel, 17, 20);
        ctx.restore();

        // Crisp Quad-View Divider Crosshair
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hw, 0);
        ctx.lineTo(hw, size.height);
        ctx.moveTo(0, hh);
        ctx.lineTo(size.width, hh);
        ctx.stroke();
        return;
      }

      // === TRUE 3D FIRST-PERSON EYE-LEVEL POV MODE ===
      if (povCameraMode === '3d-eye' && smoothMe) {
        drawFirstPerson3DPOV(
          ctx,
          size.width,
          size.height,
          smoothMe,
          activePerfs,
          instMap,
          neighborIds,
          myNextSpot ? { x: myNextSpot.x, y: myNextSpot.y } : null,
          venue,
          uniformColors,
          lookYawDeg,
          elapsedSec,
          sunlightMode
        );
        return;
      }

      // === SINGLE 2.5D OR TOP-DOWN VIEW ===
      renderCameraPane(
        ctx,
        0,
        0,
        size.width,
        size.height,
        vp,
        activePerfs,
        neighborIds,
        elapsedSec
      );
    },
    [
      size,
      vp,
      currentSet,
      nextSet,
      setPerformers,
      myPerformer,
      myNextSpot,
      neighbors,
      instMap,
      uniformColors,
      povCameraMode,
      lookYawDeg,
      selectedId,
      venue,
      scrubFraction,
      renderCameraPane,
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

  // Tap ANY player directly on the field (works in Single Cam AND all 3 map panes of Quad Real View!)
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    let hitVp: ViewportTransform = vp;
    let localX = sx;
    let localY = sy;

    if (povCameraMode === 'quad' && myPerformer) {
      const hw = Math.floor(size.width / 2);
      const hh = Math.floor(size.height / 2);
      if (sx < hw && sy < hh) {
        // Top-Left: SKY CAM
        hitVp = { width: hw, height: hh, zoom: 1, panX: 0, panY: 0, viewMode: 'stadium-25d', cameraAngle: 'high-bleachers', venue };
      } else if (sx < hw && sy >= hh) {
        // Bottom-Left: BLIMP CAM
        localY = sy - hh;
        hitVp = { width: hw, height: size.height - hh, zoom: 1, panX: 0, panY: 0, viewMode: 'top-down', cameraAngle: 'top-down', venue };
      } else if (sx >= hw && sy < hh) {
        // Top-Right: GROUND CAM (Zoomed 2.15x centered on current player)
        localX = sx - hw;
        const groundBaseVp: ViewportTransform = {
          width: size.width - hw,
          height: hh,
          zoom: 2.15,
          panX: 0,
          panY: 0,
          viewMode: 'stadium-25d',
          cameraAngle: 'front-press',
          venue,
        };
        const mePt = projectPoint(myPerformer.x, myPerformer.y, groundBaseVp);
        hitVp = {
          ...groundBaseVp,
          panX: (size.width - hw) / 2 - mePt.sx,
          panY: hh * 0.56 - mePt.sy,
        };
      } else {
        // Bottom-Right: MARCHER 3D CAM
        return;
      }
    } else if (povCameraMode === '3d-eye') {
      return;
    }

    const hitPad = hitVp.zoom > 1.5 ? 24 : 16;
    const sorted = [...setPerformers].sort(
      (a, b) => getCameraDepth(b.x, b.y, hitVp) - getCameraDepth(a.x, a.y, hitVp)
    );
    for (const p of sorted) {
      const pt = projectPoint(p.x, p.y, hitVp);
      if (Math.abs(localX - pt.sx) <= hitPad && Math.abs(localY - (pt.sy - 13)) <= hitPad + 8) {
        setSelectedId(p.id);
        return;
      }
    }
  };

  // Play/Stop MY move from currentSet -> nextSet with Slow-Mo (0.5x / 0.75x / 1x) & Loop support!
  const handleTogglePlayMove = () => {
    if (!currentSet || !nextSet) return;
    if (isPlayingMove) {
      if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
      moveProgressRef.current = null;
      setIsPlayingMove(false);
      return;
    }
    setIsPlayingMove(true);
    let start = performance.now();
    const baseDur = Math.max(1400, Math.min(4500, (nextSet.durationSeconds || 4) * 550));

    const step = (now: number) => {
      const dur = baseDur / playSpeedRef.current;
      const t = Math.min(1, (now - start) / dur);
      moveProgressRef.current = t;
      setScrubFraction(t);
      if (t < 1) {
        playRafRef.current = requestAnimationFrame(step);
      } else if (loopMoveRef.current) {
        start = performance.now();
        moveProgressRef.current = 0;
        setScrubFraction(0);
        playRafRef.current = requestAnimationFrame(step);
      } else {
        moveProgressRef.current = null;
        setIsPlayingMove(false);
        setScrubFraction(0);
        setSetIdx((i) => Math.min(sets.length - 1, i + 1));
      }
    };
    playRafRef.current = requestAnimationFrame(step);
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
            {/* Pyware-Beating 4-Mode Camera Switcher: Quad Real View / 2.5D / Top-Down / 3D Eye-Level */}
            <div
              className="flex items-center p-0.5 rounded-full border text-[11px] font-bold"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
            >
              {(
                [
                  { id: 'quad', label: 'Quad Real View', icon: LayoutGrid },
                  { id: '25d', label: '2.5D', icon: null },
                  { id: 'top-down', label: 'Blimp', icon: null },
                  { id: '3d-eye', label: '3D Eye', icon: Eye },
                ] as const
              ).map((m) => {
                const active = povCameraMode === m.id;
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    onClick={() => setPovCameraMode(m.id)}
                    className="px-2.5 py-0.5 rounded-full flex items-center gap-1 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active
                        ? m.id === 'quad'
                          ? '#10b981'
                          : m.id === '3d-eye'
                          ? '#0284c7'
                          : 'var(--accent-color)'
                        : 'transparent',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {Icon && <Icon className="w-3 h-3" />}
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Outdoor Sunlight High-Contrast Mode Toggle */}
            <button
              onClick={() => setSunlightMode((v) => !v)}
              title="Outdoor Sunlight Mode: high-contrast bright turf & yellow spotlight for reading your phone in midday sun!"
              className="px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: sunlightMode ? '#facc15' : 'var(--bg-card)',
                borderColor: sunlightMode ? '#ca8a04' : 'var(--border-strong)',
                color: sunlightMode ? '#09090b' : 'var(--text-primary)',
              }}
            >
              <Sun className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{sunlightMode ? 'Sun ON' : 'Sun'}</span>
            </button>

            {/* Quick Prev / Select / Next Player Switcher */}
            <div
              className="flex items-center rounded-full border"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
            >
              <button
                onClick={() => {
                  const idx = performers.findIndex((p) => p.id === selectedId);
                  if (performers.length > 0) {
                    setSelectedId(performers[(idx - 1 + performers.length) % performers.length].id);
                  }
                }}
                title="Previous Player"
                className="p-1.5 rounded-l-full hover:opacity-70 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="px-1.5 py-1 bg-transparent text-xs font-bold outline-none cursor-pointer"
              >
                {performers.map((p) => (
                  <option key={p.id} value={p.id} style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}>
                    {p.code}{p.name ? ` — ${p.name}` : ''} ({instMap.get(p.instrumentId)?.name})
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  const idx = performers.findIndex((p) => p.id === selectedId);
                  if (performers.length > 0) {
                    setSelectedId(performers[(idx + 1) % performers.length].id);
                  }
                }}
                title="Next Player"
                className="p-1.5 rounded-r-full hover:opacity-70 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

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

          {/* Bottom Set Stepper + Count-by-Count Scrubber + Slow-Mo Loop Bar */}
          <div
            className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 max-w-[95%] select-none"
          >
            {/* Interactive Count-by-Count Scrubber (UDBapp Killer: inspect your exact coordinate at ANY count!) */}
            {nextSet && myPerformer && (() => {
              const totalCts = Math.max(1, nextSet.counts || 8);
              const curCount = Math.round(scrubFraction * totalCts);
              const midPt =
                scrubFraction > 0.001 && currentSet
                  ? interpolatePerformersBetweenSets(
                      setPerformers,
                      currentSet,
                      nextSet,
                      scrubFraction,
                      nextSet.transitionStyle
                    ).find((p) => p.id === myPerformer.id) ?? myPerformer
                  : myPerformer;
              return (
                <div
                  className="px-3 py-1 rounded-full border shadow-lg flex items-center gap-2 text-[11px] font-bold"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                >
                  <span className="font-mono-meta text-sky-500 whitespace-nowrap">
                    Ct {curCount}/{totalCts}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={totalCts}
                    step={1}
                    value={curCount}
                    onChange={(e) => {
                      const c = Number(e.target.value);
                      setScrubFraction(c / totalCts);
                    }}
                    className="w-28 sm:w-36 accent-sky-500 cursor-pointer"
                  />
                  <button
                    onClick={() => setScrubFraction(0.5)}
                    title="Jump straight to your Mid-Set Checkpoint (Halfway Count)"
                    className="px-2 py-0.5 rounded-full border text-[10px] font-extrabold cursor-pointer hover:opacity-80 whitespace-nowrap"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                  >
                    Mid (Ct {Math.round(totalCts / 2)})
                  </button>
                  <span className="hidden md:inline text-[10px] truncate max-w-[210px]" style={{ color: 'var(--text-secondary)' }}>
                    {formatFieldCoord(midPt.x, midPt.y, venue)}
                  </span>
                </div>
              );
            })()}

            <div
              className="flex items-center gap-1.5 p-1.5 rounded-full border-2 shadow-lg flex-wrap justify-center"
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
                <>
                  <button
                    onClick={handleTogglePlayMove}
                    className="btn-tactile px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 cursor-pointer border"
                    style={{
                      backgroundColor: isPlayingMove ? '#ef4444' : '#10b981',
                      borderColor: isPlayingMove ? '#991b1b' : '#065f46',
                      color: '#ffffff',
                    }}
                  >
                    {isPlayingMove ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{isPlayingMove ? 'Stop' : 'Play My Move'}</span>
                  </button>

                  {/* Slow-Mo Speed Switcher (0.5x / 0.75x / 1x) */}
                  <button
                    onClick={() =>
                      setPlaySpeed((s) => (s === 1 ? 0.5 : s === 0.5 ? 0.75 : 1))
                    }
                    title="Practice playback speed (Slow-Mo 0.5×, Practice 0.75×, Show Tempo 1.0×)"
                    className="px-2 py-1 rounded-full border text-[10px] font-mono-meta font-extrabold cursor-pointer"
                    style={{
                      backgroundColor: playSpeed < 1 ? 'rgba(245,158,11,0.16)' : 'var(--bg-card)',
                      borderColor: playSpeed < 1 ? '#f59e0b' : 'var(--border-color)',
                      color: playSpeed < 1 ? '#d97706' : 'var(--text-primary)',
                    }}
                  >
                    {playSpeed}×
                  </button>

                  {/* Loop Move Toggle */}
                  <button
                    onClick={() => setLoopMove((v) => !v)}
                    title="Loop this move continuously to practice tricky transitions"
                    className="p-1.5 rounded-full border cursor-pointer"
                    style={{
                      backgroundColor: loopMove ? '#0284c7' : 'var(--bg-card)',
                      borderColor: loopMove ? '#0369a1' : 'var(--border-color)',
                      color: loopMove ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                  </button>
                </>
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

          {/* Student Mastery Progress Bar ("Learned ✓") & Personal Reminder */}
          {currentSet && (() => {
            const learnedCount = sets.filter(
              (s) => learnedMap[`${showName}::${myPerformer.code}::${s.id}`]
            ).length;
            const isCurLearned = Boolean(
              learnedMap[`${showName}::${myPerformer.code}::${currentSet.id}`]
            );
            const myNote =
              studentNotesMap[`${showName}::${myPerformer.code}::${currentSet.id}`] ?? '';
            return (
              <div
                className="p-3.5 rounded-2xl border space-y-2"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-meta text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                    MY MASTERY · {learnedCount}/{sets.length} SETS
                  </span>
                  <button
                    onClick={() => toggleSetLearned(currentSet.id)}
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border flex items-center gap-1 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: isCurLearned ? '#10b981' : 'transparent',
                      borderColor: isCurLearned ? '#065f46' : 'var(--border-strong)',
                      color: isCurLearned ? '#ffffff' : 'var(--text-primary)',
                    }}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{isCurLearned ? 'Learned ✓' : 'Mark Learned'}</span>
                  </button>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden bg-black/15 dark:bg-white/15">
                  <div
                    className="h-full bg-emerald-500 transition-all"
                    style={{ width: `${Math.round((learnedCount / Math.max(1, sets.length)) * 100)}%` }}
                  />
                </div>
                <input
                  type="text"
                  value={myNote}
                  onChange={(e) => updateStudentNote(currentSet.id, e.target.value)}
                  placeholder={`Add personal reminder for ${currentSet.name}...`}
                  className="w-full px-2.5 py-1.5 rounded-xl border bg-transparent text-[11px] outline-none"
                  style={{ borderColor: 'var(--border-color)' }}
                />
              </div>
            );
          })()}

          {/* Nearest Neighbors Radar (with Exact 8-to-5 Step Distances!) */}
          <div className="p-3.5 rounded-2xl border space-y-2" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
            <div className="flex items-center gap-1.5 font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              <Users className="w-3.5 h-3.5" />
              Nearest Bandmates (Step Distance)
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {(
                [
                  ['Left ←', neighbors.left],
                  ['Right →', neighbors.right],
                  ['Front ↓', neighbors.front],
                  ['Back ↑', neighbors.back],
                ] as const
              ).map(([dir, nb]) => {
                const stepsAway = nb
                  ? (Math.hypot(nb.x - myPerformer.x, nb.y - myPerformer.y) * 1.6).toFixed(1)
                  : null;
                return (
                  <div key={dir} className="p-2 rounded-xl border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                    <div className="font-mono-meta text-[9px] uppercase flex items-center justify-between" style={{ color: 'var(--text-secondary)' }}>
                      <span>{dir}</span>
                      {stepsAway && <span className="text-sky-500 font-bold">{stepsAway} st</span>}
                    </div>
                    <div className="font-bold truncate">
                      {nb ? `${nb.name || nb.code}` : 'Open Edge'}
                    </div>
                  </div>
                );
              })}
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
        const qrTooLong = shareUrl.length > 2200 && !cloudShareId;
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
                {offlineQrDataUrl ? (
                  <img
                    src={offlineQrDataUrl}
                    alt={`Offline QR Code for ${myPerformer.code}`}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <span className="text-xs text-zinc-400">Generating QR…</span>
                )}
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
                    <th className="py-2 pr-3">Mini Map</th>
                    <th className="py-2 pr-3">Timing</th>
                    <th className="py-2 pr-3">Coordinate</th>
                    <th className="py-2">Action / Cue</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {sets.map((s, idx) => {
                    const spot = s.performers.find((p) => p.id === myPerformer.id);
                    const prevSpot =
                      idx > 0 ? sets[idx - 1].performers.find((p) => p.id === myPerformer.id) : null;
                    const mx = spot ? Math.max(4, Math.min(76, (spot.x / Math.max(1, venue.width)) * 80)) : 40;
                    const my = spot ? Math.max(4, Math.min(36, (spot.y / Math.max(1, venue.height)) * 40)) : 20;
                    const pmx = prevSpot ? Math.max(4, Math.min(76, (prevSpot.x / Math.max(1, venue.width)) * 80)) : mx;
                    const pmy = prevSpot ? Math.max(4, Math.min(36, (prevSpot.y / Math.max(1, venue.height)) * 40)) : my;
                    const note = studentNotesMap[`${showName}::${myPerformer.code}::${s.id}`];
                    return (
                      <tr key={s.id} style={{ borderColor: 'var(--border-color)' }}>
                        <td className="py-2.5 pr-3 font-bold whitespace-nowrap">{s.name}</td>
                        <td className="py-2.5 pr-3">
                          <svg width="80" height="40" viewBox="0 0 80 40" className="rounded border bg-emerald-950/80" style={{ borderColor: 'var(--border-color)' }}>
                            <line x1="40" y1="0" x2="40" y2="40" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
                            <line x1="20" y1="0" x2="20" y2="40" stroke="rgba(255,255,255,0.18)" strokeWidth="0.7" />
                            <line x1="60" y1="0" x2="60" y2="40" stroke="rgba(255,255,255,0.18)" strokeWidth="0.7" />
                            <line x1="0" y1="20" x2="80" y2="20" stroke="rgba(255,255,255,0.18)" strokeDasharray="2 2" strokeWidth="0.7" />
                            {prevSpot && (
                              <line x1={pmx} y1={pmy} x2={mx} y2={my} stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="2 1" />
                            )}
                            <circle cx={mx} cy={my} r="3.4" fill="#10b981" stroke="#ffffff" strokeWidth="1" />
                          </svg>
                        </td>
                        <td className="py-2.5 pr-3 font-mono-meta whitespace-nowrap">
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
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {s.notes || '—'}
                          </span>
                          {note && (
                            <div className="text-[10px] font-bold text-sky-500 mt-0.5">
                              My Note: {note}
                            </div>
                          )}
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
