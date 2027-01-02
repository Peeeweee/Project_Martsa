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
  Repeat,
  LayoutGrid,
  CheckCircle2,
  Square,
  Orbit,
  Music,
  Volume2,
  VolumeX,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useBandStore } from '../store/useBandStore';
import { EmptyDrillCard } from './EmptyDrillCard';
import { MusicStudioModal } from './MusicStudioModal';
import {
  computeSetStartSeconds,
  getSharedShowAudio,
  hasActiveShowAudio,
  pauseSharedAudio,
  playSharedAudio,
  subscribeSharedShowAudio,
} from '../utils/showAudio';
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
import { getPerformerParadeRankFile, getParadeTurnCoaching } from '../utils/paradeFormations';
import { paradeCadence } from '../utils/paradeCadence';
import { syncStudentRehearsalCheckIn } from '../utils/rehearsalSync';
import { drawFirstPerson3DPOV, drawStage3DInteractive } from '../utils/firstPerson3D';
import type { LightingMood } from '../three/BandScene3D';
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
    bandName,
    showName,
    activeDrillId,
    drillMode,
    paradeConfig,
    togglePerformersAbsent,
    bandLogoUrl,
    flagImageUrl,
    backdropImageUrl,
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
  const [shareScope, setShareScope] = useState<'student' | 'band' | 'leader'>('student');
  const [copiedMessenger, setCopiedMessenger] = useState(false);
  const [isLeaderMode, setIsLeaderMode] = useState<boolean>(() => {
    try {
      return new URLSearchParams(window.location.search).get('role') === 'leader';
    } catch {
      return false;
    }
  });
  const [instantToken, setInstantToken] = useState<string>('');
  const [cloudShareId, setCloudShareId] = useState<string | null>(null);
  const [isPublishingCloud, setIsPublishingCloud] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [offlineQrDataUrl, setOfflineQrDataUrl] = useState<string>('');
  const [povCameraMode, setPovCameraMode] = useState<'hero' | 'quad' | '25d' | 'top-down'>('hero');
  const [povLightingMood, setPovLightingMood] = useState<LightingMood>('golden');
  const sunlightMode = povLightingMood !== 'night';
  const [lookYawDeg, setLookYawDeg] = useState(0);
  const [quadOrbitYawDeg, setQuadOrbitYawDeg] = useState(0);
  const [quadOrbitTilt, setQuadOrbitTilt] = useState(1);
  const [autoQuadOrbit, setAutoQuadOrbit] = useState(false);
  const [sheetCollapsed, setSheetCollapsed] = useState(false);
  const [isDraggingLook, setIsDraggingLook] = useState(false);
  const lookDragRef = useRef<{
    active: boolean;
    mode: 'look' | 'orbit';
    startX: number;
    startY: number;
    startYaw: number;
    startTilt: number;
    moved: boolean;
  }>({
    active: false,
    mode: 'look',
    startX: 0,
    startY: 0,
    startYaw: 0,
    startTilt: 1,
    moved: false,
  });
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
  const playSpeedRef = useRef<number>(1);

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
  // Track clickable 3D bandmate positions projected in 3D Eye & Quad Marcher Cam!
  const eyeClickTargetsRef = useRef<Array<{ id: string; sx: number; sy: number }>>([]);

  // Live "Play My Move" animation state
  const [isPlayingMove, setIsPlayingMove] = useState(false);
  const [cadenceOn, setCadenceOn] = useState(false);
  const [countOffOn, setCountOffOn] = useState(false);
  const [countOffBeat, setCountOffBeat] = useState<number | null>(null);
  const countOffTimerRef = useRef<number | null>(null);
  const [checkedInMap, setCheckedInMap] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('martsa-student-checked-in') || '{}');
    } catch {
      return {};
    }
  });
  const [musicSyncOn, setMusicSyncOn] = useState(true);
  const [showMusicModal, setShowMusicModal] = useState(false);
  const [audioName, setAudioName] = useState<string | null>(() => getSharedShowAudio().fileName);
  const musicSyncRef = useRef(true);

  useEffect(() => {
    loopMoveRef.current = loopMove;
    playSpeedRef.current = playSpeed;
    musicSyncRef.current = musicSyncOn;
  }, [loopMove, playSpeed, musicSyncOn]);

  useEffect(() => {
    const sync = () => setAudioName(getSharedShowAudio().fileName);
    sync();
    const unsub = subscribeSharedShowAudio(sync);
    return () => {
      unsub();
      pauseSharedAudio();
      paradeCadence.stop();
    };
  }, []);

  useEffect(() => {
    if (drillMode === 'parade' && cadenceOn) {
      paradeCadence.start(paradeConfig.cadenceBpm || 120);
    } else {
      paradeCadence.stop();
    }
    return () => paradeCadence.stop();
  }, [drillMode, cadenceOn, paradeConfig.cadenceBpm]);
  const moveProgressRef = useRef<number | null>(null);
  const avatarCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const instMap = useMemo(
    () => new Map(instruments.map((i) => [i.id, i])),
    [instruments]
  );

  // Keep selectedId valid if performers change (e.g. after switching drills) without a cascading effect
  const effectiveSelectedId = useMemo(() => {
    if (performers.length === 0) return '';
    if (performers.some((p) => p.id === selectedId)) return selectedId;
    return performers[0].id;
  }, [performers, selectedId]);

  // Build compressed instant share token whenever the Share / QR modal opens
  useEffect(() => {
    if (!showShareQR) return;
    let cancelled = false;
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
    () => setPerformers.find((p) => p.id === effectiveSelectedId) ?? setPerformers[0] ?? null,
    [setPerformers, effectiveSelectedId]
  );

  const myNextSpot = useMemo(() => {
    if (!myPerformer || !nextSet) return null;
    return nextSet.performers.find((p) => p.id === myPerformer.id) ?? null;
  }, [myPerformer, nextSet]);

  // Nearest Neighbors Radar (Left, Right, Front/Ahead, Back/Behind — rotated 90° for Street Parade marching direction!)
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
      if (drillMode === 'parade') {
        // In Street Parade, marchers face +X (down the avenue):
        // Ahead = +X, Behind = -X, Left Curb = -Y, Right Curb = +Y
        if (Math.abs(dx) >= Math.abs(dy)) {
          if (dx > 0 && dist < dF) {
            dF = dist;
            front = p;
          } else if (dx < 0 && dist < dB) {
            dB = dist;
            back = p;
          }
        } else {
          if (dy < 0 && dist < dL) {
            dL = dist;
            left = p;
          } else if (dy > 0 && dist < dR) {
            dR = dist;
            right = p;
          }
        }
      } else {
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
    }
    if (drillMode === 'parade') {
      const instMapLocal = new Map(instruments.map((ins) => [ins.id, ins]));
      const pf = getPerformerParadeRankFile(myPerformer.id, setPerformers, instMapLocal, paradeConfig);
      if (pf.guideId) {
        const exactGuide = setPerformers.find((p) => p.id === pf.guideId);
        if (exactGuide) front = exactGuide;
      }
    }
    return { left, right, front, back };
  }, [myPerformer, setPerformers, drillMode, instruments, paradeConfig]);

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
    const povParam =
      shareScope === 'student'
        ? `pov=${encodeURIComponent(myPerformer.code)}`
        : shareScope === 'leader'
        ? 'role=leader'
        : '';
    const fullUrl = cloudShareId
      ? `${base}?cloud=${encodeURIComponent(cloudShareId)}${povParam ? `&${povParam}` : ''}`
      : `${base}${povParam ? `?${povParam}` : ''}#show=${encodeURIComponent(instantToken)}`;
    const qrData = fullUrl.length <= 2200 ? fullUrl : `${base}${povParam ? `?${povParam}` : ''}`;
    QRCode.toDataURL(qrData, { width: 220, margin: 1, color: { dark: '#09090b', light: '#ffffff' } })
      .then((url) => setOfflineQrDataUrl(url))
      .catch(() => setOfflineQrDataUrl(''));
  }, [showShareQR, myPerformer, shareScope, cloudShareId, instantToken]);

  // Switch Set cleanly and reset count scrubber / playback
  const goToSetIdx = useCallback((nextIdx: number) => {
    if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
    moveProgressRef.current = null;
    pauseSharedAudio();
    setIsPlayingMove(false);
    setScrubFraction(0);
    setSetIdx(nextIdx);
  }, []);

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
      const masteredSetIds = sets
        .filter((s) => Boolean(next[`${showName}::${myPerformer.code}::${s.id}`]))
        .map((s) => s.id);
      const isPresent = Boolean(checkedInMap[`${showName}::${myPerformer.code}`]) || !myPerformer.isAbsent;
      void syncStudentRehearsalCheckIn({
        showName,
        activeDrillId,
        performerCode: myPerformer.code,
        isPresent,
        masteredSetIds,
      });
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
      const theme =
        venue.type === 'parade'
          ? {
              ...baseTheme,
              outsideBg: '#0f172a',
              surface: '#1e222b',
              surfaceAlt: '#1e222b',
              lineMajor: '#facc15',
              labelText: '#e2e8f0',
            }
          : sunlightMode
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
      venue.type,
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

      // Helper to render a True 3D Real View camera pane (SKY CAM or GROUND CAM) with crisp projected player/neighbor badges!
      const render3DCameraPane = (
        ox: number,
        oy: number,
        pw: number,
        ph: number,
        camAngle: 'high-bleachers' | 'front-press',
        zoomLevel: number,
        focusPos: { x: number; y: number } | null,
        badgeLabel: string
      ) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(ox, oy, pw, ph);
        ctx.clip();
        ctx.translate(ox, oy);

        const proj = drawStage3DInteractive(ctx, {
          width: pw,
          height: ph,
          cameraAngle: camAngle,
          zoom: zoomLevel,
          panX: 0,
          panY: 0,
          orbitYawDeg: quadOrbitYawDeg + (autoQuadOrbit ? elapsedSec * 22 : 0),
          orbitTilt: quadOrbitTilt,
          performers: activePerfs,
          props,
          selectedPropId: null,
          selectedIds: neighborIds,
          hoveredIds: new Set<string>(),
          soloCategory: null,
          instMap,
          venue,
          fieldTheme,
          uniformColors,
          elapsedSec,
          isAnimating: isPlayingMove,
          lightingMood: povLightingMood,
          focusWorldPos: focusPos,
          selfId: liveMe?.id ?? null,
          bandLogoUrl,
          flagImageUrl,
          backdropImageUrl,
          paradeLandmarks:
            drillMode === 'parade'
              ? {
                  judgesStand: paradeConfig.judgesStand ?? 'none',
                  showCrosswalk: Boolean(paradeConfig.showCrosswalk),
                  showPinchPoint: Boolean(paradeConfig.showPinchPoint),
                  leadVehicle: paradeConfig.leadVehicle ?? 'none',
                  bannerText: paradeConfig.bannerText || bandName || 'MARTSA! CORPS',
                  bannerImageUrl: paradeConfig.bannerImageUrl,
                  bannerWidthScale: paradeConfig.bannerWidthScale ?? 1,
                  bannerHeightScale: paradeConfig.bannerHeightScale ?? 1,
                }
              : undefined,
        });

        if (proj && liveMe) {
          // Draw crisp projected labels for ME + Nearest Bandmates + Next-Set Arrow
          if (myNextSpot && Math.hypot(myNextSpot.x - liveMe.x, myNextSpot.y - liveMe.y) > 0.4) {
            const p0 = proj.project(liveMe.x, liveMe.y);
            const p1 = proj.project(myNextSpot.x, myNextSpot.y);
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 2.5;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(p0.sx, p0.sy);
            ctx.lineTo(p1.sx, p1.sy);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          for (const p of activePerfs) {
            const isMe = p.id === liveMe.id;
            const isNb = neighborIds.has(p.id);
            if (!isMe && !isNb) continue;
            const pt = proj.project(p.x, p.y);
            ctx.font = `800 ${isMe ? 10.5 : 9.5}px "JetBrains Mono", ui-monospace, monospace`;
            const txt = p.code;
            const tw = ctx.measureText(txt).width + 10;
            const ly = isMe ? pt.sy - 24 : pt.sy + 12;
            ctx.fillStyle = isMe ? '#e5482b' : 'rgba(2, 132, 199, 0.9)';
            ctx.beginPath();
            ctx.roundRect(pt.sx - tw / 2, ly - 8, tw, 16, 6);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(txt, pt.sx, ly + 0.5);
          }
        }

        // Crisp Corner Camera Label
        ctx.font = '800 10px "JetBrains Mono", ui-monospace, monospace';
        const bw = ctx.measureText(badgeLabel).width + 14;
        ctx.fillStyle = 'rgba(9, 10, 12, 0.8)';
        ctx.beginPath();
        ctx.roundRect(10, 10, bw, 20, 6);
        ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeLabel, 17, 20);
        ctx.restore();
      };

      // === PYWARE-BEATING 4-CAMERA QUAD REAL VIEW (True 3D Sky + Blimp Blueprint + True 3D Ground Close-Up + True 3D Marcher POV!) ===
      if (povCameraMode === 'quad' && liveMe && smoothMe) {
        const hw = Math.floor(size.width / 2);
        const hh = Math.floor(size.height / 2);

        // 1. Top-Left: SKY CAM (True 3D High Bleachers Stadium!)
        render3DCameraPane(0, 0, hw, hh, 'high-bleachers', 0.96, null, 'SKY CAM · 3D PRESS BOX');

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

        // 3. Top-Right: GROUND CAM (True 3D Close-Up smoothly gliding to follow the selected player!)
        render3DCameraPane(
          hw,
          0,
          size.width - hw,
          hh,
          'front-press',
          2.35,
          { x: smoothMe.x, y: smoothMe.y },
          `GROUND CAM · 3D · ${liveMe.name || liveMe.code}`
        );

        // 4. Bottom-Right: MARCHER CAM (True 3D Eye-Level POV!)
        ctx.save();
        ctx.beginPath();
        ctx.rect(hw, hh, size.width - hw, size.height - hh);
        ctx.clip();
        ctx.translate(hw, hh);
        const quadEyeLabels = drawFirstPerson3DPOV(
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
          sunlightMode,
          fieldTheme,
          nextSet?.bpm ?? currentSet?.bpm ?? 120,
          isPlayingMove,
          povLightingMood,
          props,
          bandLogoUrl,
          flagImageUrl,
          backdropImageUrl
        );
        eyeClickTargetsRef.current = (quadEyeLabels ?? [])
          .filter((l) => l.id !== '__next__')
          .map((l) => ({ id: l.id, sx: hw + l.sx, sy: hh + l.sy }));
        ctx.font = '800 10px "JetBrains Mono", ui-monospace, monospace';
        const mLabel = `MARCHER CAM · ${liveMe.code} · 3D EYE`;
        const mbw = ctx.measureText(mLabel).width + 14;
        ctx.fillStyle = 'rgba(9, 10, 12, 0.8)';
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

      // === V4 HERO-FIRST 3D EYE-LEVEL POV + FLOATING PiP BLIMP MINI-MAP ===
      if (povCameraMode === 'hero' && smoothMe) {
        const heroLabels = drawFirstPerson3DPOV(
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
          sunlightMode,
          fieldTheme,
          nextSet?.bpm ?? currentSet?.bpm ?? 120,
          isPlayingMove,
          povLightingMood,
          props,
          bandLogoUrl,
          flagImageUrl,
          backdropImageUrl
        );
        eyeClickTargetsRef.current = (heroLabels ?? [])
          .filter((l) => l.id !== '__next__')
          .map((l) => ({ id: l.id, sx: l.sx, sy: l.sy }));

        // Floating Picture-in-Picture (PiP) Blimp Mini-Map in top-right corner
        if (size.width >= 380 && size.height >= 260) {
          const pipW = Math.min(220, Math.round(size.width * 0.28));
          const pipH = Math.min(138, Math.round(size.height * 0.28));
          const pipX = size.width - pipW - 14;
          const pipY = 14;

          ctx.save();
          // Subtle drop shadow + rounded clip for frosted PiP frame
          ctx.shadowColor = 'rgba(0,0,0,0.45)';
          ctx.shadowBlur = 16;
          ctx.shadowOffsetY = 6;
          ctx.fillStyle = '#0c1118';
          ctx.beginPath();
          ctx.roundRect(pipX, pipY, pipW, pipH, 14);
          ctx.fill();
          ctx.shadowColor = 'transparent';

          ctx.beginPath();
          ctx.roundRect(pipX, pipY, pipW, pipH, 14);
          ctx.clip();

          renderCameraPane(
            ctx,
            pipX,
            pipY,
            pipW,
            pipH,
            {
              width: pipW,
              height: pipH,
              zoom: 1,
              panX: 0,
              panY: 0,
              viewMode: 'top-down',
              cameraAngle: 'top-down',
              venue,
            },
            activePerfs,
            neighborIds,
            elapsedSec
          );

          // PiP Corner Hint Badge
          ctx.font = '800 9px "JetBrains Mono", ui-monospace, monospace';
          const pipLabel = 'BLIMP · TAP TO EXPAND';
          const plw = ctx.measureText(pipLabel).width + 12;
          ctx.fillStyle = 'rgba(9, 10, 12, 0.78)';
          ctx.beginPath();
          ctx.roundRect(pipX + 8, pipY + pipH - 24, plw, 16, 6);
          ctx.fill();
          ctx.fillStyle = '#38bdf8';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(pipLabel, pipX + 14, pipY + pipH - 16);
          ctx.restore();

          // Crisp frosted border around PiP
          ctx.save();
          ctx.strokeStyle = 'rgba(255,255,255,0.34)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(pipX, pipY, pipW, pipH, 14);
          ctx.stroke();
          ctx.restore();
        }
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
      quadOrbitYawDeg,
      quadOrbitTilt,
      autoQuadOrbit,
      selectedId,
      venue,
      scrubFraction,
      renderCameraPane,
      props,
      povLightingMood,
      sunlightMode,
      isPlayingMove,
      fieldTheme,
      bandLogoUrl,
      flagImageUrl,
      backdropImageUrl,
      drillMode,
      paradeConfig,
      bandName,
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

  // Drag on Hero 3D Eye OR Quad View (360° Orbit on SKY/GROUND Cams, Look Left/Right on MARCHER Cam!)
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (povCameraMode === 'hero') {
      // Ignore drag start if pointer is inside the top-right PiP Blimp mini-map
      if (size.width >= 380 && size.height >= 260) {
        const pipW = Math.min(220, Math.round(size.width * 0.28));
        const pipH = Math.min(138, Math.round(size.height * 0.28));
        const pipX = size.width - pipW - 14;
        const pipY = 14;
        if (sx >= pipX && sx <= pipX + pipW && sy >= pipY && sy <= pipY + pipH) {
          return;
        }
      }
      lookDragRef.current = {
        active: true,
        mode: 'look',
        startX: e.clientX,
        startY: e.clientY,
        startYaw: lookYawDeg,
        startTilt: quadOrbitTilt,
        moved: false,
      };
      setIsDraggingLook(true);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (povCameraMode === 'quad') {
      const hw = Math.floor(size.width / 2);
      const hh = Math.floor(size.height / 2);
      // Top-Left (SKY CAM) or Top-Right (GROUND CAM): 360° Orbit + Vertical Tilt!
      if (sy < hh) {
        lookDragRef.current = {
          active: true,
          mode: 'orbit',
          startX: e.clientX,
          startY: e.clientY,
          startYaw: quadOrbitYawDeg,
          startTilt: quadOrbitTilt,
          moved: false,
        };
        setIsDraggingLook(true);
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      // Bottom-Right (MARCHER CAM): Drag to Look Left / Right!
      if (sx >= hw && sy >= hh) {
        lookDragRef.current = {
          active: true,
          mode: 'look',
          startX: e.clientX,
          startY: e.clientY,
          startYaw: lookYawDeg,
          startTilt: quadOrbitTilt,
          moved: false,
        };
        setIsDraggingLook(true);
        e.currentTarget.setPointerCapture(e.pointerId);
      }
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!lookDragRef.current.active) return;
    const dx = e.clientX - lookDragRef.current.startX;
    const dy = e.clientY - lookDragRef.current.startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) lookDragRef.current.moved = true;
    if (lookDragRef.current.mode === 'orbit') {
      setQuadOrbitYawDeg(lookDragRef.current.startYaw + dx * 0.45);
      setQuadOrbitTilt(Math.max(0.28, Math.min(1.65, lookDragRef.current.startTilt + dy * 0.006)));
    } else {
      const nextYaw = Math.max(-180, Math.min(180, lookDragRef.current.startYaw + dx * 0.45));
      setLookYawDeg(nextYaw);
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!lookDragRef.current.active) return;
    lookDragRef.current.active = false;
    setIsDraggingLook(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  // Tap ANY player directly on the field (works in Single Cam, Quad Real View, and PiP expand!)
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (lookDragRef.current.moved) {
      lookDragRef.current.moved = false;
      return;
    }
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    // In Hero 3D Eye mode: clicking PiP expands to Quad View; clicking ANY visible 3D bandmate jumps straight into their POV!
    if (povCameraMode === 'hero') {
      if (size.width >= 380 && size.height >= 260) {
        const pipW = Math.min(220, Math.round(size.width * 0.28));
        const pipH = Math.min(138, Math.round(size.height * 0.28));
        const pipX = size.width - pipW - 14;
        const pipY = 14;
        if (sx >= pipX && sx <= pipX + pipW && sy >= pipY && sy <= pipY + pipH) {
          setPovCameraMode('quad');
          return;
        }
      }
      // Hit-test any visible 3D bandmate (label OR body directly below the label!)
      let bestId: string | null = null;
      let bestDist = 48;
      for (const tgt of eyeClickTargetsRef.current) {
        const dx = sx - tgt.sx;
        // Check both the floating tag and the 3D marcher body below it
        const dyLabel = sy - tgt.sy;
        const dyBody = sy - (tgt.sy + 42);
        const d = Math.min(Math.hypot(dx, dyLabel), Math.hypot(dx, dyBody * 0.7));
        if (d < bestDist) {
          bestDist = d;
          bestId = tgt.id;
        }
      }
      if (bestId) setSelectedId(bestId);
      return;
    }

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
        // Bottom-Right: MARCHER 3D CAM — click ANY visible bandmate to jump straight into their POV!
        let bestId: string | null = null;
        let bestDist = 42;
        for (const tgt of eyeClickTargetsRef.current) {
          const dx = sx - tgt.sx;
          const dyLabel = sy - tgt.sy;
          const dyBody = sy - (tgt.sy + 32);
          const d = Math.min(Math.hypot(dx, dyLabel), Math.hypot(dx, dyBody * 0.75));
          if (d < bestDist) {
            bestDist = d;
            bestId = tgt.id;
          }
        }
        if (bestId) setSelectedId(bestId);
        return;
      }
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

  // Play/Stop MY move from currentSet -> nextSet with optional 4-Count Rehearsal Count-Off (`1-2-3-4!`), Slow-Mo & 1:1 Music Sync!
  const startMovePlayback = () => {
    if (!currentSet || !nextSet) return;
    setIsPlayingMove(true);
    let start = performance.now();
    const useMusic = musicSyncRef.current && hasActiveShowAudio();
    const setStartSec = computeSetStartSeconds(sets, setIdx);
    // When music is synced, use the exact real Set duration (1:1 with BPM); otherwise brisk visual preview
    const baseDur = useMusic
      ? Math.max(800, (nextSet.durationSeconds || 4) * 1000)
      : Math.max(1400, Math.min(4500, (nextSet.durationSeconds || 4) * 550));

    if (useMusic) {
      playSharedAudio(setStartSec, playSpeedRef.current);
    }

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
        if (musicSyncRef.current && hasActiveShowAudio()) {
          playSharedAudio(setStartSec, playSpeedRef.current);
        }
        playRafRef.current = requestAnimationFrame(step);
      } else {
        moveProgressRef.current = null;
        pauseSharedAudio();
        setIsPlayingMove(false);
        setScrubFraction(0);
        setSetIdx((i) => Math.min(sets.length - 1, i + 1));
      }
    };
    playRafRef.current = requestAnimationFrame(step);
  };

  const handleTogglePlayMove = () => {
    if (!currentSet || !nextSet) return;
    if (countOffTimerRef.current !== null) {
      window.clearInterval(countOffTimerRef.current);
      countOffTimerRef.current = null;
      setCountOffBeat(null);
      return;
    }
    if (isPlayingMove) {
      if (playRafRef.current) cancelAnimationFrame(playRafRef.current);
      moveProgressRef.current = null;
      pauseSharedAudio();
      setIsPlayingMove(false);
      return;
    }
    if (!countOffOn) {
      startMovePlayback();
      return;
    }
    const bpm = Math.max(60, Math.min(200, nextSet.bpm || paradeConfig.cadenceBpm || 120));
    const beatMs = Math.round(60000 / bpm);
    let b = 1;
    setCountOffBeat(1);
    paradeCadence.playCountOffBeat(1, drillMode === 'parade');
    countOffTimerRef.current = window.setInterval(() => {
      b += 1;
      if (b <= 4) {
        setCountOffBeat(b);
        paradeCadence.playCountOffBeat(b as 1 | 2 | 3 | 4, drillMode === 'parade');
      } else {
        if (countOffTimerRef.current !== null) {
          window.clearInterval(countOffTimerRef.current);
          countOffTimerRef.current = null;
        }
        setCountOffBeat(null);
        startMovePlayback();
      }
    }, beatMs);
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
    <div
      className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden"
      style={{ backgroundColor: 'var(--bg-panel)' }}
    >
      {/* Left: Flush Edge-to-Edge 3D POV Stage */}
      <div
        className="flex-1 flex flex-col min-h-0 overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-panel)',
        }}
      >
        {/* Single-Row Architectural POV Bar (zero duplicate lighting buttons, zero 2nd-row wrap!) */}
        <div
          className="px-3 py-1.5 border-b flex items-center justify-between gap-2 shrink-0 select-none overflow-x-auto"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-1.5 shrink-0">
            {/* 4-Mode Camera Switcher: 3D Eye / Quad / 2.5D / Blimp */}
            <div
              className="flex items-center p-0.5 rounded-md border text-[11px] font-bold"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              {(
                [
                  { id: 'hero', label: '3D Eye', icon: Eye },
                  { id: 'quad', label: 'Quad', icon: LayoutGrid },
                  { id: '25d', label: '2.5D', icon: null },
                  { id: 'top-down', label: 'Blimp', icon: null },
                ] as const
              ).map((m) => {
                const active = povCameraMode === m.id;
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    onClick={() => setPovCameraMode(m.id)}
                    className="px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active
                        ? m.id === 'hero'
                          ? 'var(--accent-color)'
                          : m.id === 'quad'
                          ? '#10b981'
                          : '#0284c7'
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

            {povCameraMode === 'quad' && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setAutoQuadOrbit((v) => !v)}
                  title="Auto-orbit 360° around your marcher in Sky & Ground Cams"
                  className="px-2 py-1 rounded-md border text-[10.5px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: autoQuadOrbit ? '#0284c7' : 'var(--bg-card)',
                    borderColor: autoQuadOrbit ? '#0369a1' : 'var(--border-color)',
                    color: autoQuadOrbit ? '#ffffff' : 'var(--text-primary)',
                  }}
                >
                  <Orbit className={`w-3 h-3 ${autoQuadOrbit ? 'animate-spin' : ''}`} />
                  <span>Orbit</span>
                </button>
                {(Math.abs(quadOrbitYawDeg) > 4 || Math.abs(quadOrbitTilt - 1) > 0.08 || Math.abs(lookYawDeg) > 4) && (
                  <button
                    onClick={() => {
                      setAutoQuadOrbit(false);
                      setQuadOrbitYawDeg(0);
                      setQuadOrbitTilt(1);
                      setLookYawDeg(0);
                    }}
                    title="Reset Quad 3D Orbit & Head Look back to Front"
                    className="px-2 py-1 rounded-md border text-[10px] font-bold cursor-pointer hover:opacity-80 whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-color)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    Reset
                  </button>
                )}
              </div>
            )}

            {/* Single Lighting Switcher (Golden / Sun / Night — zero duplicate button!) */}
            <div
              className="flex items-center p-0.5 rounded-md border text-[10px] font-mono-meta font-bold"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              {(
                [
                  { id: 'golden', label: 'Golden' },
                  { id: 'midday', label: 'Sun' },
                  { id: 'night', label: 'Night' },
                ] as Array<{ id: LightingMood; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setPovLightingMood(m.id)}
                  className="px-2 py-0.5 rounded cursor-pointer transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor:
                      povLightingMood === m.id
                        ? m.id === 'midday'
                          ? '#facc15'
                          : 'var(--accent-color)'
                        : 'transparent',
                    color:
                      povLightingMood === m.id
                        ? m.id === 'midday'
                          ? '#09090b'
                          : '#ffffff'
                        : 'var(--text-secondary)',
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Quick Prev / Select / Next Player Switcher */}
            <div
              className="flex items-center rounded-md border h-7"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <button
                onClick={() => {
                  const idx = performers.findIndex((p) => p.id === selectedId);
                  if (performers.length > 0) {
                    setSelectedId(performers[(idx - 1 + performers.length) % performers.length].id);
                  }
                }}
                title="Previous Player"
                className="px-1.5 h-full hover:opacity-70 cursor-pointer flex items-center"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="px-1 bg-transparent text-[11px] font-bold outline-none cursor-pointer max-w-[165px]"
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
                className="px-1.5 h-full hover:opacity-70 cursor-pointer flex items-center"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setIsLeaderMode((v) => !v)}
              title="Section Leader Attendance & Readiness Mode: take quick Roll Call & mark Absent Holes without editing the drill"
              className="px-2.5 h-7 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap"
              style={{
                backgroundColor: isLeaderMode ? '#0284c7' : 'var(--bg-card)',
                borderColor: isLeaderMode ? '#0284c7' : 'var(--border-color)',
                color: isLeaderMode ? '#ffffff' : 'var(--text-primary)',
              }}
            >
              <Users className="w-3 h-3" />
              <span>{isLeaderMode ? 'Leader ON' : 'Roll-Call'}</span>
            </button>

            <button
              onClick={() => {
                setCloudError(null);
                setShowShareQR(true);
              }}
              title="Get a direct Share Link & QR Code for this student's POV"
              className="px-2.5 h-7 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-85 whitespace-nowrap"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
            >
              <QrCode className="w-3.5 h-3.5 text-sky-500" />
              <span>Share / QR</span>
            </button>

            <button
              onClick={() => setShowDotBook(true)}
              className="px-2.5 h-7 rounded-md border text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent-color)',
                color: 'var(--accent-text)',
                borderColor: 'var(--accent-color)',
              }}
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Dot Book</span>
            </button>
          </div>
        </div>

        {/* Section Leader Attendance & Readiness Panel (Drum Major / Section Leader Roll-Call without editing the drill!) */}
        {isLeaderMode && (
          <div
            className="px-3 py-2 border-b space-y-2 shrink-0"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono-meta text-[9.5px] font-extrabold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  🛡️ SECTION LEADER ATTENDANCE · READ-ONLY DRILL
                </span>
                <span className="font-mono-meta text-[10px] font-bold px-2 py-0.5 rounded border" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                  Present: {performers.filter((p) => !p.isAbsent).length} / {performers.length} ({Math.round((performers.filter((p) => !p.isAbsent).length / Math.max(1, performers.length)) * 100)}%)
                </span>
              </div>
              <span className="text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                Tap any marcher to toggle Present ↔ Absent Hole on the field
              </span>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {performers.map((p) => {
                const absent = Boolean(p.isAbsent);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => togglePerformersAbsent([p.id])}
                    className="px-2 py-1 rounded-md border text-[10px] font-mono-meta font-extrabold whitespace-nowrap cursor-pointer transition-colors shrink-0"
                    style={{
                      backgroundColor: absent ? 'rgba(245, 158, 11, 0.2)' : 'rgba(16, 185, 129, 0.14)',
                      borderColor: absent ? '#f59e0b' : 'rgba(16, 185, 129, 0.45)',
                      color: absent ? '#d97706' : '#059669',
                    }}
                    title={`${p.code}${p.name ? ` · ${p.name}` : ''} — click to mark ${absent ? 'Present' : 'Absent Hole'}`}
                  >
                    {absent ? '○ HOLE' : '✓'} {p.code}
                    {p.name ? ` ${p.name.split(' ')[0]}` : ''}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div ref={containerRef} className="relative flex-1 min-h-0 overflow-hidden">
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            onClick={handleCanvasClick}
            className={`w-full h-full block ${
              povCameraMode === 'hero' || povCameraMode === 'quad'
                ? isDraggingLook
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : 'cursor-pointer'
            }`}
          />

          {/* Compact Non-Intrusive Head-Turn Reset Pill (only appears after dragging to look!) */}
          {povCameraMode === 'hero' && (
            <div className="absolute top-3.5 left-3.5 flex items-center gap-1.5 select-none pointer-events-auto">
              <div
                className="px-2.5 py-1 rounded-full text-[10px] font-mono-meta font-bold border shadow-sm backdrop-blur-md"
                style={{
                  backgroundColor: 'rgba(12, 16, 23, 0.72)',
                  borderColor: 'rgba(255,255,255,0.2)',
                  color: '#e2e8f0',
                }}
              >
                {Math.abs(lookYawDeg) > 4
                  ? `LOOK ${lookYawDeg > 0 ? '+' : ''}${Math.round(lookYawDeg)}°`
                  : 'DRAG TO LOOK LEFT / RIGHT'}
              </div>
              {Math.abs(lookYawDeg) > 4 && (
                <button
                  onClick={() => setLookYawDeg(0)}
                  className="px-2.5 py-1 rounded-full text-[10px] font-bold border shadow-sm cursor-pointer hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--accent-color)',
                    borderColor: 'rgba(255,255,255,0.25)',
                    color: '#ffffff',
                  }}
                >
                  Center
                </button>
              )}
            </div>
          )}

          {/* Re-open Student Sheet Pill when collapsed (full-screen 3D POV mode!) */}
          {sheetCollapsed && myPerformer && (
            <button
              onClick={() => setSheetCollapsed(false)}
              title="Open Student Dot Sheet"
              className="absolute bottom-3.5 right-3.5 px-3 py-1.5 rounded-full border shadow-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer hover:scale-[1.02] transition-transform"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{myPerformer.code} Sheet</span>
            </button>
          )}
          {countOffBeat !== null && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/30">
              <div className="px-8 py-4 rounded-2xl border-2 border-amber-400 bg-zinc-950/90 text-center shadow-2xl">
                <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-widest text-amber-400">
                  COUNT-OFF · READY
                </div>
                <div className="font-display text-6xl font-black text-white tabular-nums leading-none mt-1">
                  {countOffBeat}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Mobile-First Thumb-Friendly Outdoor Practice Bar (Phones & Portrait Tablets!) */}
        {myPerformer && currentSet && (
          <div
            className="lg:hidden px-3 py-2 border-t grid grid-cols-3 gap-1.5 shrink-0 select-none"
            style={{
              backgroundColor: sunlightMode ? '#ffffff' : 'var(--bg-card)',
              borderColor: sunlightMode ? '#09090b' : 'var(--border-color)',
            }}
          >
            <button
              type="button"
              onClick={() => {
                const key = `${showName}::${myPerformer.code}`;
                const next = { ...checkedInMap, [key]: !checkedInMap[key] };
                setCheckedInMap(next);
                try {
                  localStorage.setItem('martsa-student-checked-in', JSON.stringify(next));
                } catch {
                  // ignore
                }
                if (next[key] && myPerformer.isAbsent) {
                  togglePerformersAbsent([myPerformer.id]);
                }
                const masteredSetIds = sets
                  .filter((s) => Boolean(learnedMap[`${showName}::${myPerformer.code}::${s.id}`]))
                  .map((s) => s.id);
                void syncStudentRehearsalCheckIn({
                  showName,
                  activeDrillId,
                  performerCode: myPerformer.code,
                  isPresent: Boolean(next[key]),
                  masteredSetIds,
                });
              }}
              className="py-2 rounded-lg border text-xs font-black cursor-pointer"
              style={{
                backgroundColor: checkedInMap[`${showName}::${myPerformer.code}`]
                  ? '#0284c7'
                  : 'var(--bg-panel)',
                borderColor: '#0284c7',
                color: checkedInMap[`${showName}::${myPerformer.code}`]
                  ? '#ffffff'
                  : 'var(--text-primary)',
              }}
            >
              {checkedInMap[`${showName}::${myPerformer.code}`] ? 'Here ✓' : "I'm Here"}
            </button>
            <button
              type="button"
              onClick={handleTogglePlayMove}
              disabled={!nextSet}
              className="py-2 rounded-lg border text-xs font-black cursor-pointer disabled:opacity-40"
              style={{
                backgroundColor: isPlayingMove ? '#ef4444' : '#f59e0b',
                borderColor: isPlayingMove ? '#b91c1c' : '#d97706',
                color: isPlayingMove ? '#ffffff' : '#09090b',
              }}
            >
              {isPlayingMove ? '■ Stop' : '▶ My Move'}
            </button>
            <button
              type="button"
              onClick={() => toggleSetLearned(currentSet.id)}
              className="py-2 rounded-lg border text-xs font-black cursor-pointer"
              style={{
                backgroundColor: learnedMap[`${showName}::${myPerformer.code}::${currentSet.id}`]
                  ? '#10b981'
                  : 'var(--bg-panel)',
                borderColor: '#10b981',
                color: learnedMap[`${showName}::${myPerformer.code}::${currentSet.id}`]
                  ? '#ffffff'
                  : 'var(--text-primary)',
              }}
            >
              {learnedMap[`${showName}::${myPerformer.code}::${currentSet.id}`]
                ? 'Got It! ✓'
                : 'Mark Ready'}
            </button>
          </div>
        )}

        {/* Docked Bottom Transport Bar (Never overlaps BLIMP CAM or MARCHER CAM!) */}
        <div
          className="px-3 py-2 border-t flex flex-wrap items-center justify-between gap-2 shrink-0 select-none"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
        >
          {/* Set Stepper + Play + Speed + Loop */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => goToSetIdx(Math.max(0, setIdx - 1))}
              disabled={setIdx === 0}
              className="p-1.5 rounded-full border disabled:opacity-30 cursor-pointer"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-2 text-xs font-extrabold whitespace-nowrap">
              {currentSet?.name ?? 'Set 1'} ({setIdx + 1}/{sets.length})
            </span>

            <button
              onClick={() => goToSetIdx(Math.min(sets.length - 1, setIdx + 1))}
              disabled={setIdx >= sets.length - 1}
              className="p-1.5 rounded-full border disabled:opacity-30 cursor-pointer"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <ChevronRight className="w-4 h-4" />
            </button>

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

            {/* Minimalist Music Sync Control (ONLY the music — zero overlap, cleanly docked!) */}
            <div
              className="flex items-center gap-0.5 p-0.5 rounded-full border"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              {audioName ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setMusicSyncOn((v) => {
                        const next = !v;
                        if (!next) pauseSharedAudio();
                        return next;
                      });
                    }}
                    title={
                      musicSyncOn
                        ? `Music Sync ON (${audioName}) — plays in tempo when you click Play My Move`
                        : 'Music Muted — click to re-enable music sync'
                    }
                    className="px-2 py-0.5 rounded-full text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: musicSyncOn ? 'rgba(14, 165, 233, 0.16)' : 'transparent',
                      color: musicSyncOn ? '#0284c7' : 'var(--text-secondary)',
                    }}
                  >
                    {musicSyncOn ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
                    <span>{musicSyncOn ? 'Music ON' : 'Muted'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMusicModal(true)}
                    title={`Loaded: ${audioName} — Click to switch or upload song`}
                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold max-w-[110px] truncate hover:underline cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {audioName}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowMusicModal(true)}
                  title="Add show music so you can time your individual moves to the beat"
                  className="px-2.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-80"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <Music className="w-3 h-3 text-sky-500" />
                  <span>Add Music</span>
                </button>
              )}

              {drillMode === 'parade' && (
                <button
                  type="button"
                  onClick={() => setCadenceOn((v) => !v)}
                  title="Play/Stop built-in Street Drumline Cadence (Snare + Bombo + Cymbal) at exact Parade BPM"
                  className="px-2 py-0.5 rounded-full text-[10px] font-extrabold cursor-pointer transition-colors whitespace-nowrap"
                  style={{
                    backgroundColor: cadenceOn ? '#E5482B' : 'transparent',
                    color: cadenceOn ? '#ffffff' : 'var(--text-primary)',
                  }}
                >
                  {cadenceOn ? '■ Cadence ON' : '♪ Cadence'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setCountOffOn((v) => !v)}
                title="4-Count Rehearsal Count-Off (1 - 2 - 3 - 4!): plays 4 drumstick/whistle beats before your move starts"
                className="px-2 py-0.5 rounded-full text-[10px] font-extrabold cursor-pointer transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: countOffOn ? '#f59e0b' : 'transparent',
                  color: countOffOn ? '#09090b' : 'var(--text-secondary)',
                }}
              >
                {countOffOn ? '1-2-3-4 ON' : '1-2-3-4'}
              </button>
            </div>
          </div>

          {/* Count-by-Count Scrubber + Mid-Set Checkpoint */}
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
              <div className="flex items-center gap-2 text-[11px] font-bold flex-wrap">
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
                <span className="hidden xl:inline text-[10px] truncate max-w-[230px]" style={{ color: 'var(--text-secondary)' }}>
                  {drillMode === 'parade'
                    ? (() => {
                        const dyC = midPt.y - venue.height / 2;
                        const latSt = Math.round(Math.abs(dyC) * 1.6);
                        const lane = latSt === 0 ? 'Centerline' : dyC < 0 ? `${latSt}st L` : `${latSt}st R`;
                        const dxSt = Math.round((midPt.x - venue.width / 2) * 1.6);
                        const depth = dxSt === 0 ? 'Mid-Block' : dxSt > 0 ? `+${dxSt}st Fwd` : `${Math.abs(dxSt)}st Back`;
                        return `${lane} · ${depth}`;
                      })()
                    : formatFieldCoord(midPt.x, midPt.y, venue)}
                </span>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Right: Empty Drill Notice when there are no performers yet */}
      {performers.length === 0 && <EmptyDrillCard context="pov" placement="sidebar" />}

      {/* Right: Relatable & Beginner-Friendly Marcher Coach Sheet */}
      {myPerformer && !sheetCollapsed && (() => {
        const coord = formatMarchingCoordinate(myPerformer.x, myPerformer.y, venue);
        const facingDeg = ((((myPerformer.facingAngle * 180) / Math.PI) % 360) + 360) % 360;
        const facingLabel =
          drillMode === 'parade'
            ? facingDeg >= 45 && facingDeg < 135
              ? 'Eyes Right (Right Curb)'
              : facingDeg >= 135 && facingDeg < 225
              ? 'Facing Rear (Countermarch)'
              : facingDeg >= 225 && facingDeg < 315
              ? 'Eyes Left (Left Curb)'
              : 'Facing Forward (Down Avenue)'
            : facingDeg >= 45 && facingDeg < 135
            ? 'Facing Front (Audience)'
            : facingDeg >= 135 && facingDeg < 225
            ? 'Facing Left Sideline'
            : facingDeg >= 225 && facingDeg < 315
            ? 'Facing Back Field'
            : 'Facing Right Sideline';

        const moveArrow = !moveInfo || moveInfo.steps === 0
          ? '●'
          : moveInfo.direction === 'Forward'
          ? (drillMode === 'parade' ? '↑' : '↓')
          : moveInfo.direction === 'Backward'
          ? (drillMode === 'parade' ? '↓' : '↑')
          : moveInfo.direction === 'Left'
          ? '←'
          : moveInfo.direction === 'Right'
          ? '→'
          : moveInfo.direction === 'Forward-Left'
          ? '↙'
          : moveInfo.direction === 'Forward-Right'
          ? '↘'
          : moveInfo.direction === 'Backward-Left'
          ? '↖'
          : '↗';

        const renderNeighborTile = (
          dirTag: string,
          nb: Performer | null
        ) => {
          const nbInst = nb ? instMap.get(nb.instrumentId) : null;
          const stepsAway = nb
            ? Math.round(Math.hypot(nb.x - myPerformer.x, nb.y - myPerformer.y) * 1.6)
            : null;

          if (!nb) {
            return (
              <div
                className="w-full px-2 py-1.5 rounded-lg border border-dashed text-center select-none"
                style={{
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-secondary)',
                }}
              >
                <div className="font-mono-meta text-[8.5px] font-bold uppercase tracking-wider opacity-70">
                  {dirTag}
                </div>
                <div className="text-[10px] font-medium opacity-55 mt-0.5">Open</div>
              </div>
            );
          }

          return (
            <button
              type="button"
              onClick={() => setSelectedId(nb.id)}
              title={`Tap to jump into ${nb.name || nb.code}'s 3D view`}
              className="group w-full px-2.5 py-1.5 rounded-lg border text-left cursor-pointer transition-all hover:border-sky-500 active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className="font-mono-meta text-[8.5px] font-bold uppercase tracking-wider"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {dirTag}
                </span>
                <span className="font-mono-meta text-[9px] font-extrabold text-sky-600 dark:text-sky-400">
                  {stepsAway === 0 ? '0 st' : `${stepsAway} st`}
                </span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: nbInst?.defaultColor ?? '#0ea5e9' }}
                />
                <span className="font-extrabold text-[11px] truncate group-hover:text-sky-500 transition-colors">
                  {nb.name || nb.code}
                </span>
              </div>
            </button>
          );
        };

        return (
          <div
            className="w-full lg:w-80 shrink-0 border-t lg:border-t-0 lg:border-l p-4 overflow-y-auto space-y-3"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-color)',
            }}
          >
            {/* 1. Friendly Identity Header + Facing Direction */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-12 h-12 rounded-2xl overflow-hidden border-2 flex items-center justify-center shrink-0 shadow-xs"
                  style={{
                    borderColor: myInst?.defaultColor ?? '#10b981',
                    backgroundColor: 'var(--bg-card)',
                  }}
                >
                  {myPerformer.avatarUrl ? (
                    <img src={myPerformer.avatarUrl} alt={myPerformer.code} className="w-full h-full object-cover" />
                  ) : (
                    <User className="w-5 h-5" style={{ color: 'var(--text-secondary)' }} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="px-1.5 py-0.5 rounded-md font-mono-meta text-[9px] font-extrabold uppercase text-white"
                      style={{ backgroundColor: myInst?.defaultColor ?? '#E5482B' }}
                    >
                      {myPerformer.code}
                    </span>
                    <span className="text-[11px] font-bold truncate" style={{ color: 'var(--text-secondary)' }}>
                      {myInst?.name}
                    </span>
                  </div>
                  <h2 className="font-display text-base font-extrabold truncate leading-tight mt-0.5">
                    {myPerformer.name || `Marcher ${myPerformer.code}`}
                  </h2>
                  <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                    {facingLabel}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSheetCollapsed(true)}
                title="Hide guide for full-screen 3D view"
                className="p-1.5 rounded-full border shrink-0 cursor-pointer hover:opacity-75"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* 2. WHERE YOU STAND CARD (Plain-English 2-Tile Guide + Practice Progress) */}
            {currentSet && (() => {
              const learnedCount = sets.filter(
                (s) => learnedMap[`${showName}::${myPerformer.code}::${s.id}`]
              ).length;
              const isCurLearned = Boolean(
                learnedMap[`${showName}::${myPerformer.code}::${currentSet.id}`]
              );
              return (
                <div
                  className="p-3.5 rounded-2xl border space-y-2.5"
                  style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-extrabold">
                      <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Where You Stand</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const key = `${showName}::${myPerformer.code}`;
                          const next = { ...checkedInMap, [key]: !checkedInMap[key] };
                          setCheckedInMap(next);
                          try {
                            localStorage.setItem('martsa-student-checked-in', JSON.stringify(next));
                          } catch {
                            // ignore
                          }
                          if (next[key] && myPerformer.isAbsent) {
                            togglePerformersAbsent([myPerformer.id]);
                          }
                          const masteredSetIds = sets
                            .filter((s) => Boolean(learnedMap[`${showName}::${myPerformer.code}::${s.id}`]))
                            .map((s) => s.id);
                          void syncStudentRehearsalCheckIn({
                            showName,
                            activeDrillId,
                            performerCode: myPerformer.code,
                            isPresent: Boolean(next[key]),
                            masteredSetIds,
                          });
                        }}
                        title="Tap to check in as present for today's rehearsal (updates Director Attendance Readiness!)"
                        className="px-2 py-1 rounded-full text-[10px] font-extrabold border flex items-center gap-1 cursor-pointer transition-all active:scale-95"
                        style={{
                          backgroundColor: checkedInMap[`${showName}::${myPerformer.code}`]
                            ? 'rgba(14, 165, 233, 0.16)'
                            : 'var(--bg-panel)',
                          borderColor: checkedInMap[`${showName}::${myPerformer.code}`]
                            ? '#0284c7'
                            : 'var(--border-strong)',
                          color: checkedInMap[`${showName}::${myPerformer.code}`]
                            ? '#0284c7'
                            : 'var(--text-primary)',
                        }}
                      >
                        <span>
                          {checkedInMap[`${showName}::${myPerformer.code}`]
                            ? "Here Today ✓"
                            : "I'm Here"}
                        </span>
                      </button>
                      <button
                        onClick={() => toggleSetLearned(currentSet.id)}
                        className="px-2.5 py-1 rounded-full text-[10px] font-extrabold border flex items-center gap-1 cursor-pointer transition-all active:scale-95"
                        style={{
                          backgroundColor: isCurLearned ? '#10b981' : 'var(--bg-panel)',
                          borderColor: isCurLearned ? '#065f46' : 'var(--border-strong)',
                          color: isCurLearned ? '#ffffff' : 'var(--text-primary)',
                        }}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{isCurLearned ? 'Got It! ✓' : 'Mark Practiced'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Parade Rank & File Guide Badge (shown in Street Parade Mode!) */}
                  {drillMode === 'parade' && (() => {
                    const pf = getPerformerParadeRankFile(
                      myPerformer.id,
                      performers,
                      instMap,
                      paradeConfig
                    );
                    return (
                      <div
                        className="px-3 py-2 rounded-xl border border-l-[3px] flex items-center justify-between gap-2"
                        style={{
                          backgroundColor: 'var(--bg-panel)',
                          borderColor: 'var(--border-color)',
                          borderLeftColor: '#f59e0b',
                        }}
                      >
                        <div>
                          <div className="font-mono-meta text-[9px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                            PARADE BLOCK SPOT
                          </div>
                          <div className="text-xs font-extrabold">
                            Rank {pf.rank} of {pf.totalRanks} · File {pf.file} of {pf.filesWide}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono-meta text-[8.5px] uppercase" style={{ color: 'var(--text-secondary)' }}>
                            Guide Ahead
                          </div>
                          <div className="font-mono-meta text-xs font-extrabold text-sky-600 dark:text-sky-400">
                            {pf.guideCode ?? 'FRONT RANK'}
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Two easy-to-read visual coordinate tiles */}
                  {drillMode === 'parade' ? (() => {
                    const dyFromCenter = myPerformer.y - venue.height / 2;
                    const lateralSteps = Math.round(Math.abs(dyFromCenter) * 1.6);
                    const laneLabel =
                      lateralSteps === 0
                        ? 'On Yellow Centerline'
                        : dyFromCenter < 0
                        ? `${lateralSteps} steps Left of Centerline`
                        : `${lateralSteps} steps Right of Centerline`;
                    const dxSteps = Math.round((myPerformer.x - venue.width / 2) * 1.6);
                    const roadPosLabel =
                      dxSteps === 0
                        ? 'Center of Street Block'
                        : dxSteps > 0
                        ? `${dxSteps} steps Forward of Mid-Block`
                        : `${Math.abs(dxSteps)} steps Behind Mid-Block`;
                    return (
                      <div className="grid grid-cols-1 gap-1.5">
                        <div
                          className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2"
                          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                        >
                          <span className="text-[10px] font-bold uppercase tracking-wide shrink-0" style={{ color: 'var(--text-secondary)' }}>
                            ↔ Street Lane
                          </span>
                          <span className="text-xs font-extrabold text-right">
                            {laneLabel}
                          </span>
                        </div>
                        <div
                          className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2"
                          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                        >
                          <span className="text-[10px] font-bold uppercase tracking-wide shrink-0" style={{ color: 'var(--text-secondary)' }}>
                            ↕ Block Depth
                          </span>
                          <span className="text-xs font-extrabold text-right">
                            {roadPosLabel}
                          </span>
                        </div>
                      </div>
                    );
                  })() : (
                    <div className="grid grid-cols-1 gap-1.5">
                      <div
                        className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2"
                        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wide shrink-0" style={{ color: 'var(--text-secondary)' }}>
                          ↔ Left / Right
                        </span>
                        <span className="text-xs font-extrabold text-right">
                          {coord.sideToSide}
                        </span>
                      </div>
                      <div
                        className="px-3 py-2 rounded-xl border flex items-center justify-between gap-2"
                        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wide shrink-0" style={{ color: 'var(--text-secondary)' }}>
                          ↕ Front / Back
                        </span>
                        <span className="text-xs font-extrabold text-right">
                          {coord.frontToBack}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Segmented Set Mastery Bar */}
                  <div className="flex items-center gap-1.5 pt-0.5">
                    <div className="flex-1 flex items-center gap-1">
                      {sets.map((s) => {
                        const done = Boolean(learnedMap[`${showName}::${myPerformer.code}::${s.id}`]);
                        const active = s.id === currentSet.id;
                        return (
                          <div
                            key={s.id}
                            className="h-1.5 flex-1 rounded-full transition-all"
                            style={{
                              backgroundColor: done
                                ? '#10b981'
                                : active
                                ? 'var(--accent-color)'
                                : 'rgba(148, 163, 184, 0.35)',
                            }}
                          />
                        );
                      })}
                    </div>
                    <span className="text-[10px] font-bold whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                      {learnedCount} of {sets.length} ready
                    </span>
                  </div>

                  {/* Action / Prop / Director Note (only if present) */}
                  {(myPerformer.currentAction || linkedProp || currentSet.notes) && (
                    <div
                      className="pt-2 border-t space-y-1.5"
                      style={{ borderColor: 'var(--border-color)' }}
                    >
                      {myPerformer.currentAction && (
                        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-400 text-black font-extrabold text-[11px]">
                          <Sparkles className="w-3 h-3" />
                          <span>Cue: {myPerformer.currentAction}</span>
                        </div>
                      )}
                      {linkedProp && (
                        <div className="text-[11px] font-semibold">
                          Prop Crew: <strong>{linkedProp.label}</strong>
                        </div>
                      )}
                      {currentSet.notes && (
                        <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          Director Tip: <strong style={{ color: 'var(--text-primary)' }}>{currentSet.notes}</strong>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* 3. YOUR NEXT MOVE CARD (Visual Arrow + Human Pace Coach) */}
            <div
              className="p-3.5 rounded-2xl border space-y-2.5"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-extrabold">
                  <Compass className="w-3.5 h-3.5 text-sky-500" />
                  <span>Your Next Move</span>
                </span>
                {nextSet && (
                  <button
                    onClick={handleTogglePlayMove}
                    className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold flex items-center gap-1 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: isPlayingMove ? '#ef4444' : '#0284c7',
                      color: '#ffffff',
                    }}
                  >
                    {isPlayingMove ? <Square className="w-2.5 h-2.5" /> : <Play className="w-2.5 h-2.5" />}
                    <span>{isPlayingMove ? 'Stop' : 'Watch Move'}</span>
                  </button>
                )}
              </div>

              {moveInfo && nextSet ? (
                <>
                  <div className="flex items-center gap-3">
                    <div
                      className="w-11 h-11 rounded-2xl flex items-center justify-center text-xl font-black shrink-0 border"
                      style={{
                        backgroundColor: moveInfo.steps === 0 ? 'rgba(16,185,129,0.14)' : 'rgba(14,165,233,0.14)',
                        borderColor: moveInfo.steps === 0 ? 'rgba(16,185,129,0.35)' : 'rgba(14,165,233,0.35)',
                        color: moveInfo.steps === 0 ? '#10b981' : '#0ea5e9',
                      }}
                    >
                      {moveArrow}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold leading-snug">
                        {moveInfo.steps === 0
                          ? drillMode === 'parade'
                            ? 'March Forward in Rank'
                            : 'Hold Your Spot'
                          : `Walk ${moveInfo.direction}`}
                      </div>
                      <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        {moveInfo.steps === 0
                          ? drillMode === 'parade'
                            ? `Hold block spacing down the street into ${nextSet.name} (${moveInfo.counts} counts)`
                            : `Stay put into ${nextSet.name} (${moveInfo.counts} counts)`
                          : `${moveInfo.steps} steps in ${moveInfo.counts} counts · ${moveInfo.bpm} BPM`}
                      </div>
                    </div>
                  </div>
                  {drillMode === 'parade' && (() => {
                    const pf = getPerformerParadeRankFile(myPerformer.id, setPerformers, instMap, paradeConfig);
                    const turnCoach = getParadeTurnCoaching(pf.file, pf.filesWide, nextSet.name) ?? getParadeTurnCoaching(pf.file, pf.filesWide, currentSet?.name ?? '');
                    if (!turnCoach) return null;
                    return (
                      <div
                        className="px-3 py-1.5 rounded-lg text-[11px] font-bold border border-l-[3px]"
                        style={{
                          backgroundColor: 'var(--bg-panel)',
                          borderColor: 'var(--border-color)',
                          borderLeftColor: turnCoach.color,
                        }}
                      >
                        <div className="font-mono-meta text-[9px] font-extrabold uppercase tracking-wider" style={{ color: turnCoach.color }}>
                          {turnCoach.role}
                        </div>
                        <div>{turnCoach.cue}</div>
                      </div>
                    );
                  })()}

                  {moveInfo.steps > 0 && (() => {
                    const yds = moveInfo.steps * 0.625;
                    const ratio = Math.max(1, Math.round(5 / Math.max(0.01, yds / Math.max(1, moveInfo.counts))));
                    const isImpossible = ratio < 5.5;
                    const isFast = ratio >= 5.5 && ratio < 7.5;
                    return (
                      <div
                        className="px-3 py-1.5 rounded-xl text-[11px] font-bold border flex items-center justify-between gap-2"
                        style={{
                          backgroundColor: isImpossible
                            ? 'rgba(244, 63, 94, 0.13)'
                            : isFast
                            ? 'rgba(245, 158, 11, 0.13)'
                            : 'rgba(16, 185, 129, 0.13)',
                          borderColor: isImpossible
                            ? 'rgba(244, 63, 94, 0.35)'
                            : isFast
                            ? 'rgba(245, 158, 11, 0.35)'
                            : 'rgba(16, 185, 129, 0.35)',
                          color: isImpossible ? '#f43f5e' : isFast ? '#d97706' : '#059669',
                        }}
                      >
                        <span>
                          {isImpossible
                            ? 'Big Sprint — Take long fast strides!'
                            : isFast
                            ? 'Brisk Jazz Run — Keep your pace up'
                            : 'Comfortable standard march'}
                        </span>
                        <span className="font-mono-meta text-[10px] opacity-80 shrink-0">
                          {ratio > 16 ? 'Slow Glide' : `${ratio}-to-5`}
                        </span>
                      </div>
                    );
                  })()}
                </>
              ) : (
                <div className="text-xs font-medium py-1" style={{ color: 'var(--text-secondary)' }}>
                  You&rsquo;re on the final formation of the show!
                </div>
              )}
            </div>

            {/* 4. WHO'S AROUND YOU — CRISP SWISS MARCHING COMPASS RADAR */}
            <div
              className="p-3 rounded-xl border space-y-2.5"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <div className="flex items-center justify-between gap-1 pb-1.5 border-b" style={{ borderColor: 'var(--border-color)' }}>
                <span className="flex items-center gap-1.5 text-xs font-extrabold">
                  <Users className="w-3.5 h-3.5 text-sky-500" />
                  <span>Who&rsquo;s Around You</span>
                </span>
                <span className="font-mono-meta text-[9px] font-bold uppercase tracking-wider text-sky-500">
                  Tap to Jump
                </span>
              </div>

              {/* Clean Crosshair Radar Grid with YOU anchored in the center */}
              <div className="relative space-y-2 py-0.5">
                {/* Subtle vertical & horizontal axis hairlines connecting neighbors to YOU */}
                <div
                  className="pointer-events-none absolute left-1/2 top-4 bottom-4 w-px -translate-x-1/2 opacity-40"
                  style={{ backgroundColor: 'var(--border-strong)' }}
                />
                <div
                  className="pointer-events-none absolute top-1/2 left-4 right-4 h-px -translate-y-1/2 opacity-40"
                  style={{ backgroundColor: 'var(--border-strong)' }}
                />

                {/* Top Center: Ahead (Parade) or Behind (Showdown) */}
                <div className="relative z-10 w-[58%] mx-auto">
                  {drillMode === 'parade'
                    ? renderNeighborTile('↑ Ahead · Guide', neighbors.front)
                    : renderNeighborTile('↑ Behind', neighbors.back)}
                </div>

                {/* Left | YOU | Right */}
                <div className="relative z-10 grid grid-cols-[1fr_auto_1fr] gap-2 items-center">
                  <div>{renderNeighborTile(drillMode === 'parade' ? '← Left Curb' : '← Left', neighbors.left)}</div>
                  <div
                    className="min-w-[66px] py-2 px-2.5 rounded-xl border-2 text-center shadow-xs"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--accent-color)',
                    }}
                  >
                    <div
                      className="font-mono-meta text-[8px] font-extrabold uppercase tracking-widest leading-none"
                      style={{ color: 'var(--accent-color)' }}
                    >
                      YOU
                    </div>
                    <div className="font-display font-black text-xs truncate mt-0.5">
                      {myPerformer.code}
                    </div>
                  </div>
                  <div>{renderNeighborTile(drillMode === 'parade' ? 'Right Curb →' : 'Right →', neighbors.right)}</div>
                </div>

                {/* Bottom Center: Behind (Parade) or Front (Showdown) */}
                <div className="relative z-10 w-[58%] mx-auto">
                  {drillMode === 'parade'
                    ? renderNeighborTile('↓ Behind', neighbors.back)
                    : renderNeighborTile('↓ Front', neighbors.front)}
                </div>
              </div>

              {/* Personal Reminder Input */}
              {currentSet && (
                <input
                  type="text"
                  value={studentNotesMap[`${showName}::${myPerformer.code}::${currentSet.id}`] ?? ''}
                  onChange={(e) => updateStudentNote(currentSet.id, e.target.value)}
                  placeholder={`Write a quick reminder for ${currentSet.name}...`}
                  className="w-full px-3 py-2 rounded-xl border text-[11px] font-medium outline-none"
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    borderColor: 'var(--border-color)',
                  }}
                />
              )}
            </div>
          </div>
        );
      })()}

      {/* Student Field Share Link & QR Code Modal (Instant Compressed + Optional Supabase Cloud) */}
      {showShareQR && myPerformer && (() => {
        const base = `${window.location.origin}${window.location.pathname}`;
        const povParam =
          shareScope === 'student'
            ? `pov=${encodeURIComponent(myPerformer.code)}`
            : shareScope === 'leader'
            ? 'role=leader'
            : '';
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
                      : shareScope === 'leader'
                      ? `Section Leader Attendance · ${showName}`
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

              {/* Scope toggle: Single Student vs Whole Band vs Section Leader */}
              <div
                className="grid grid-cols-3 gap-1 p-1 rounded-xl border text-[11px] font-bold"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              >
                <button
                  onClick={() => setShareScope('student')}
                  className="py-1 rounded-lg cursor-pointer transition-colors"
                  style={{
                    backgroundColor: shareScope === 'student' ? 'var(--accent-color)' : 'transparent',
                    color: shareScope === 'student' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  Student ({myPerformer.code})
                </button>
                <button
                  onClick={() => setShareScope('band')}
                  className="py-1 rounded-lg cursor-pointer transition-colors"
                  style={{
                    backgroundColor: shareScope === 'band' ? 'var(--accent-color)' : 'transparent',
                    color: shareScope === 'band' ? 'var(--accent-text)' : 'var(--text-secondary)',
                  }}
                >
                  Whole Band
                </button>
                <button
                  onClick={() => setShareScope('leader')}
                  className="py-1 rounded-lg cursor-pointer transition-colors"
                  style={{
                    backgroundColor: shareScope === 'leader' ? '#0ea5e9' : 'transparent',
                    color: shareScope === 'leader' ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  Section Leader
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

              {/* 1-Click Messenger / Viber Group Chat Roll-Call Share */}
              <button
                type="button"
                onClick={() => {
                  const modeTag = drillMode === 'parade' ? 'STREET PARADE' : 'SHOWDOWN FIELD';
                  const msg = [
                    `🎺 MARTSA! DRILL ROLL-CALL — ${showName} (${modeTag})`,
                    `📋 ${performers.length} Performers · ${sets.length} ${drillMode === 'parade' ? 'Segments' : 'Sets'}`,
                    shareScope === 'leader'
                      ? `🛡️ Section Leader Attendance & Readiness Link:`
                      : shareScope === 'student'
                      ? `📍 Personal Spot Link for ${myPerformer.code}${myPerformer.name ? ` (${myPerformer.name})` : ''}:`
                      : `📍 Open your 3D Eye-Level Spot, check in "I'm Here", and mark Sets Practiced:`,
                    shareUrl,
                  ].join('\n');
                  navigator.clipboard?.writeText(msg);
                  setCopiedMessenger(true);
                  setTimeout(() => setCopiedMessenger(false), 2000);
                }}
                className="w-full py-2 px-3 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors hover:opacity-90"
                style={{
                  backgroundColor: copiedMessenger ? '#10b981' : 'rgba(14, 165, 233, 0.14)',
                  borderColor: copiedMessenger ? '#10b981' : 'rgba(14, 165, 233, 0.45)',
                  color: copiedMessenger ? '#ffffff' : '#0284c7',
                }}
              >
                {copiedMessenger ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>
                  {copiedMessenger
                    ? 'Copied for Messenger / Viber GC! ✓'
                    : 'Copy Messenger / Viber Roll-Call Message'}
                </span>
              </button>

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
                          {drillMode === 'parade' ? (
                            <svg width="80" height="40" viewBox="0 0 80 40" className="rounded border bg-zinc-900" style={{ borderColor: 'var(--border-color)' }}>
                              <line x1="0" y1="5" x2="80" y2="5" stroke="rgba(255,255,255,0.65)" strokeWidth="1" />
                              <line x1="0" y1="35" x2="80" y2="35" stroke="rgba(255,255,255,0.65)" strokeWidth="1" />
                              <line x1="0" y1="20" x2="80" y2="20" stroke="#f59e0b" strokeDasharray="4 3" strokeWidth="1.2" />
                              {prevSpot && (
                                <line x1={pmx} y1={pmy} x2={mx} y2={my} stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="2 1" />
                              )}
                              <circle cx={mx} cy={my} r="3.4" fill="#f59e0b" stroke="#ffffff" strokeWidth="1" />
                            </svg>
                          ) : (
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
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono-meta whitespace-nowrap">
                          {idx === 0 ? `Hold ${s.holdSeconds}s` : `${s.counts} cts (${s.durationSeconds}s)`}
                        </td>
                        <td className="py-2.5 pr-3">
                          {spot
                            ? drillMode === 'parade'
                              ? (() => {
                                  const dy = spot.y - venue.height / 2;
                                  const lat = Math.round(Math.abs(dy) * 1.6);
                                  const lane =
                                    lat === 0
                                      ? 'Centerline'
                                      : dy < 0
                                      ? `${lat} st Left of Center`
                                      : `${lat} st Right of Center`;
                                  const pf = getPerformerParadeRankFile(myPerformer.id, setPerformers, instMap, paradeConfig);
                                  return `Rank ${pf.rank} · File ${pf.file} (${lane})`;
                                })()
                              : formatFieldCoord(spot.x, spot.y, venue)
                            : '—'}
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
      {/* Show Audio Studio Modal (for individual players to load/switch music on 04 Player POV) */}
      <MusicStudioModal
        open={showMusicModal}
        onClose={() => setShowMusicModal(false)}
        sets={sets}
        onAudioLoaded={() => setMusicSyncOn(true)}
      />
    </div>
  );
};
