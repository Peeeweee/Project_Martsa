import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Hand,
  Magnet,
  LayoutGrid,
  Box,
  Users,
  AlertTriangle,
  CheckCircle2,
  Spline,
  Camera,
  X,
  ClipboardList,
  Clock,
  Undo2,
  Redo2,
  Orbit,
  FlipHorizontal2,
  UserCheck,
  Layers,
} from 'lucide-react';
import { AttendanceDrawer } from './AttendanceDrawer';
import { useBandStore } from '../store/useBandStore';
import { martsaGuard } from '../utils/martsaGuard';
import { analyzeSoundBalance } from '../utils/acousticStaging';
import { EmptyDrillCard } from './EmptyDrillCard';
import { SECTION_COLORS, SECTION_LABELS } from '../data/instruments';
import { DEFAULT_VENUES, FIELD_THEMES, VENUE_LABELS } from '../data/themes';
import {
  computeSelectionTransformBox,
  drawArenaBackdrop,
  drawCollisionRings,
  drawGhostOnionSkin,
  drawHoverPreviewLine,
  drawPerformer3DOverlay,
  drawPerformerSprite,
  drawProjectedVenue,
  drawPropObject,
  drawInspectedMarkerLine,
  drawSelectedMovementArrows,
  drawSelectionTransformBox,
  drawSnakeChainOverlay,
  drawSnakePathOverlay,
  drawSyncAndActionBadges,
  drawTransitionTrails,
  getCameraDepth,
  getInteractiveFieldMarkers,
  projectPoint,
  unprojectPoint,
  type InteractiveFieldMarker,
  type ViewportTransform,
} from '../utils/stadiumRenderer';
import {
  computePerformerStride,
  computeSnakeFormation,
  detectCollisions,
  resolveCollisions,
  type PerformerStrideMetric,
  type Point2D,
} from '../utils/formations';
import {
  detectMidTransitionOverlaps,
  interpolatePerformersBetweenSets,
} from '../utils/transitions';
import { ChoreoDock } from './ChoreoDock';
import { ParadeDock } from './ParadeDock';
import { applyParadeSaluteZone, computeLiveParadeTraversal, sortPerformersForParade } from '../utils/paradeFormations';
import { paradeCadence } from '../utils/paradeCadence';
import type { ParadeMarchCommand } from '../types/band';
import { InspectorDrawer } from './InspectorDrawer';
import { StageSetStrip } from './StageSetStrip';
import { NamesCodesModal } from './NamesCodesModal';
import { PerformerContextMenu } from './PerformerContextMenu';
import { SelectionMovementBar } from './SelectionMovementBar';
import { drawStage3DInteractive } from '../utils/firstPerson3D';
import type { LightingMood, Stage3DProjector } from '../three/BandScene3D';
import type {
  CameraAngleId,
  NodeDisplayMode,
  Performer,
  PropObject,
  SectionCategory,
} from '../types/band';

interface CameraState {
  zoom: number;
  panX: number;
  panY: number;
  orbitYawDeg: number;
  orbitTilt: number;
}

const CAMERA_ANGLES: Array<{ id: CameraAngleId; label: string }> = [
  { id: 'front-press', label: 'Front Press' },
  { id: 'high-bleachers', label: 'High Bleachers' },
  { id: 'back-field', label: 'Back Field' },
  { id: 'left-sideline', label: 'Left Side' },
  { id: 'right-sideline', label: 'Right Side' },
  { id: 'top-down', label: 'Top-Down' },
];

/** Smooth shortest-arc angle interpolation in radians */
function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export const FieldCanvas: React.FC = () => {
  const {
    showName,
    bandName,
    drillMode,
    studioComplexity,
    paradeConfig,
    updateParadeConfig,
    transferRosterToMode,
    bandLogoUrl,
    flagImageUrl,
    backdropImageUrl,
    instruments,
    performers,
    props,
    sets,
    activeSetId,
    customSquads,
    selectCustomSquad,
    deleteCustomSquad,
    uniformColors,
    selectedPerformerIds,
    hoveredPreviewIds,
    selectedPropId,
    venue,
    viewMode,
    cameraAngle,
    setCameraAngle,
    fieldTheme,
    nodeDisplayMode,
    setNodeDisplayMode,
    snapToGrid,
    toggleSnapToGrid,
    showFacingArrows,
    toggleFacingArrows,
    showPropLinks,
    showGhostOnionSkin,
    toggleGhostOnionSkin,
    isDrawingSnake,
    snakePath,
    snakeChainIds,
    snakeWidth,
    followTrailIds,
    followTrailDrawnPath,
    transitionTick,
    setSelectedPerformers,
    selectByCategory,
    setSelectedProp,
    clearSelection,
    movePerformers,
    movePropWithCrew,
    arrangeAllInBlock,
    resetAllSetsToOpening,
    addProp,
    addNextSet,
    setPerformersAction,
    resetPerformersToLastSet,
    setActiveStep,
    setIsDrawingSnake,
    setSnakePath,
    pullSnakeHead,
    clearSnakeChain,
    isPickingGatherSpot,
    setIsPickingGatherSpot,
    gatherSelectedAt,
    advanceFollowTrailHead,
    reverseFollowTrail,
    finishFollowTrail,
    cancelFollowTrail,
    autoFillUnplacedPerformers,
    applyFormation,
    previewFormation,
    pendingFormation,
    commitPendingFormation,
    commitPendingAsNewSet,
    cancelPendingFormation,
    pushHistorySnapshot,
    historyPast,
    historyFuture,
    undo,
    redo,
  } = useBandStore();

  const [captureToast, setCaptureToast] = useState<string | null>(null);
  const [activeQuickSection, setActiveQuickSection] = useState<SectionCategory | 'all'>('all');
  const [showNamesModal, setShowNamesModal] = useState(false);
  const [showResetWarning, setShowResetWarning] = useState(false);

  // Sync Remarks (Moved vs. Not Moved Yet since previous Set)
  const [showSyncRings, setShowSyncRings] = useState(false);
  const [showDoneMarkers, setShowDoneMarkers] = useState(false);
  const [showSyncPopover, setShowSyncPopover] = useState(false);
  const prevCompleteSetRef = useRef<string | null>(null);

  // Right-Click Context Menu state
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    targetIds: string[];
    clickedId?: string;
  } | null>(null);

  // Live Set-to-Set Transition Preview state
  const [previewingPairIdx, setPreviewingPairIdx] = useState<number | null>(null);
  const previewRafRef = useRef<number>(0);
  const previewOverrideRef = useRef<{
    performers: Performer[];
    overlaps: Array<{ x: number; y: number; t: number }>;
    hudLabel?: string;
    progress?: number;
  } | null>(null);

  useEffect(() => {
    if (!captureToast) return;
    const t = setTimeout(() => setCaptureToast(null), 2400);
    return () => clearTimeout(t);
  }, [captureToast]);

  // Active sections present in the current band for 1-tap Section Quick-Select Chips
  const presentSections = useMemo(() => {
    const instMapLocal = new Map(instruments.map((i) => [i.id, i]));
    const counts = new Map<SectionCategory, number>();
    for (const p of performers) {
      const cat = instMapLocal.get(p.instrumentId)?.category;
      if (cat) counts.set(cat, (counts.get(cat) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [performers, instruments]);

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 960, height: 540 });
  const [camera, setCamera] = useState<CameraState>({
    zoom: 1,
    panX: 0,
    panY: 0,
    orbitYawDeg: 0,
    orbitTilt: 1,
  });
  const [isPanTool, setIsPanTool] = useState(false);
  const [isOrbitTool, setIsOrbitTool] = useState(false);

  const avatarCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [avatarTick, setAvatarTick] = useState(0);

  // Ref-driven 60 FPS animation state (ZERO React re-renders during smooth 750ms march!)
  const prevSnapRef = useRef<Map<string, { x: number; y: number; facingAngle: number }>>(new Map());
  const animRef = useRef<{
    active: boolean;
    startTime: number;
    duration: number;
    from: Map<string, { x: number; y: number; facingAngle: number }>;
  }>({ active: false, startTime: 0, duration: 750, from: new Map() });

  const [liveSnakeDraft, setLiveSnakeDraft] = useState<Point2D[]>([]);
  const [transformReadout, setTransformReadout] = useState<string | null>(null);
  const [inspectedMarker, setInspectedMarker] = useState<InteractiveFieldMarker | null>(null);
  const [showHealthModal, setShowHealthModal] = useState(false);
  const [showStepHeatmap, setShowStepHeatmap] = useState(false);
  const [showSoundCheck, setShowSoundCheck] = useState(false);
  const [showLayersMenu, setShowLayersMenu] = useState(false);
  const [showDisplayMenu, setShowDisplayMenu] = useState(false);
  const [focusCanvasMode, setFocusCanvasMode] = useState(false);
  const [symmetryMirror, setSymmetryMirror] = useState(false);
  const [showAttendance, setShowAttendance] = useState(false);
  const [paradeCommand, setParadeCommand] = useState<ParadeMarchCommand>('halt');
  const [cadenceOn, setCadenceOn] = useState(false);
  const [showParadeGuides, setShowParadeGuides] = useState(false);
  const paradeOffsetRef = useRef<number>(0);

  // Sync built-in Web Audio Street Cadence BPM & cleanup cleanly on unmount
  useEffect(() => {
    if (drillMode === 'parade' && cadenceOn) {
      paradeCadence.start(paradeConfig.cadenceBpm || 120);
    } else {
      paradeCadence.stop();
    }
    return () => {
      paradeCadence.stop();
    };
  }, [drillMode, cadenceOn, paradeConfig.cadenceBpm]);
  const [soloSectionMode, setSoloSectionMode] = useState(false);
  const [stage3DMode, setStage3DMode] = useState(true);
  const [stageLightingMood, setStageLightingMood] = useState<LightingMood>('golden');
  const stage3DProjectorRef = useRef<Stage3DProjector | null>(null);
  const [hoveredPerformerId, setHoveredPerformerId] = useState<string | null>(null);
  const [isSpacePanning, setIsSpacePanning] = useState(false);

  // Universal Pro Keyboard Shortcuts on 02 Stage:
  // Arrow keys nudge selected players by 0.5 steps (Shift+Arrow = 2.0 steps), Esc clears selection, L toggles Pit Lock!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        clearSelection();
        setInspectedMarker(null);
        return;
      }

      if (selectedPerformerIds.length === 0) return;

      const step = e.shiftKey ? 1.25 : 0.3125; // 2.0 steps vs 0.5 steps (8-to-5)
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const selSet = new Set(selectedPerformerIds);
        pushHistorySnapshot();
        movePerformers(
          performers
            .filter((p) => selSet.has(p.id))
            .map((p) => ({ id: p.id, x: p.x + dx, y: p.y + dy }))
        );
      } else if (e.key.toLowerCase() === 'l' && !e.ctrlKey && !e.metaKey) {
        useBandStore.getState().togglePerformersStationary(selectedPerformerIds);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPerformerIds, performers, clearSelection, pushHistorySnapshot, movePerformers]);

  // Multi-touch tracking for Tablet / Mobile Pinch-to-Zoom & Two-Finger Pan
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    startDist: number;
    startMidX: number;
    startMidY: number;
    origZoom: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const dragRef = useRef<{
    mode:
      | 'none'
      | 'pan'
      | 'orbit'
      | 'performers'
      | 'prop'
      | 'marquee'
      | 'snake'
      | 'snake-head'
      | 'follow-trail-head'
      | 'transform-rotate'
      | 'transform-scale';
    startScreenX: number;
    startScreenY: number;
    startFieldX: number;
    startFieldY: number;
    origPanX: number;
    origPanY: number;
    origOrbitYaw?: number;
    origOrbitTilt?: number;
    origPositions: Array<{ id: string; x: number; y: number }>;
    mirrorPairs?: Array<{ sourceId: string; mirrorId: string }>;
    waypointAutoChecked?: boolean;
    transformCenterX?: number;
    transformCenterY?: number;
    transformScreenCenterX?: number;
    transformScreenCenterY?: number;
    transformStartAngle?: number;
    transformStartDist?: number;
    propId?: string;
    origPropX?: number;
    origPropY?: number;
  }>({
    mode: 'none',
    startScreenX: 0,
    startScreenY: 0,
    startFieldX: 0,
    startFieldY: 0,
    origPanX: 0,
    origPanY: 0,
    origPositions: [],
  });

  const [marqueeRect, setMarqueeRect] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);

  const instMap = useMemo(
    () => new Map(instruments.map((i) => [i.id, i])),
    [instruments]
  );

  const collisions = useMemo(
    () => detectCollisions(performers, props, 1.8),
    [performers, props]
  );

  // Active Set & Previous Set reference for crystal-clear Active-Set Sync & Animated Arrows!
  const activeSetIndex = useMemo(() => {
    const idx = sets.findIndex((s) => s.id === activeSetId);
    return idx >= 0 ? idx : 0;
  }, [sets, activeSetId]);

  const activeSet = sets[activeSetIndex] ?? null;
  const previousSet = activeSetIndex > 0 ? sets[activeSetIndex - 1] : null;
  const nextSet = activeSetIndex < sets.length - 1 ? sets[activeSetIndex + 1] : null;

  // Live 8-to-5 Step-Size / Stride Realism Checker across the Active Set!
  const strideStats = useMemo(() => {
    const byId = new Map<string, PerformerStrideMetric>();
    const impossibleIds: string[] = [];
    const fastIds: string[] = [];

    if (!previousSet || !activeSet) {
      return { byId, impossibleIds, fastIds };
    }
    const prevMap = new Map(previousSet.performers.map((p) => [p.id, p]));
    const setCounts = activeSet.counts || 16;

    for (const p of performers) {
      const m = computePerformerStride(p, prevMap.get(p.id), setCounts);
      byId.set(p.id, m);
      if (m.severity === 'impossible') impossibleIds.push(p.id);
      else if (m.severity === 'fast') fastIds.push(p.id);
    }
    return { byId, impossibleIds, fastIds };
  }, [performers, previousSet, activeSet]);

  const selectedWorstStride = useMemo(() => {
    if (selectedPerformerIds.length === 0) return null;
    let worst: PerformerStrideMetric | null = null;
    for (const id of selectedPerformerIds) {
      const m = strideStats.byId.get(id);
      if (!m || m.severity === 'hold') continue;
      if (!worst || m.stepsPer5Yds < worst.stepsPer5Yds) {
        worst = m;
      }
    }
    return worst;
  }, [selectedPerformerIds, strideStats.byId]);

  // Compare Active Set positions vs. Previous Set to track who Moved vs. Not Moved Yet!
  const syncStatus = useMemo(() => {
    const movedIds = new Set<string>();
    const unmovedIds: string[] = [];

    if (!previousSet) {
      return {
        isOpening: true,
        referenceName: activeSet?.name ?? 'Set 1 · Opening',
        movedIds,
        unmovedIds: [] as string[],
      };
    }

    const prevMap = new Map(previousSet.performers.map((p) => [p.id, p]));
    for (const p of performers) {
      const prev = prevMap.get(p.id);
      if (!prev) {
        movedIds.add(p.id);
        continue;
      }
      const dist = Math.hypot(p.x - prev.x, p.y - prev.y);
      const angleDiff = Math.abs(p.facingAngle - prev.facingAngle);
      const actionChanged = (p.currentAction ?? '') !== (prev.action ?? '');
      const hasWaypoints = (p.currentWaypoints?.length ?? 0) > 0;
      const hasTimingOverride = Boolean(
        p.currentTiming?.skipSet ||
          (p.currentTiming?.loopCount ?? 1) > 1 ||
          (p.currentTiming?.startFrac ?? 0) > 0.01 ||
          (p.currentTiming?.endFrac ?? 1) < 0.99
      );
      if (
        p.isStationary ||
        dist > 0.35 ||
        angleDiff > 0.1 ||
        actionChanged ||
        hasWaypoints ||
        hasTimingOverride
      ) {
        movedIds.add(p.id);
      } else {
        unmovedIds.push(p.id);
      }
    }

    return {
      isOpening: false,
      referenceName: previousSet.name,
      movedIds,
      unmovedIds,
    };
  }, [performers, previousSet, activeSet]);

  // Notify user with a crisp green toast the moment ALL players in a Set are done!
  useEffect(() => {
    if (
      !syncStatus.isOpening &&
      activeSet &&
      performers.length > 0 &&
      syncStatus.unmovedIds.length === 0
    ) {
      if (prevCompleteSetRef.current !== activeSet.id) {
        prevCompleteSetRef.current = activeSet.id;
        setCaptureToast(`✓ ${activeSet.name} Complete — All ${performers.length} players done!`);
      }
    } else if (activeSet && prevCompleteSetRef.current === activeSet.id && syncStatus.unmovedIds.length > 0) {
      prevCompleteSetRef.current = null;
    }
  }, [syncStatus.isOpening, syncStatus.unmovedIds.length, activeSet, performers.length]);

  // Preload avatar images
  useEffect(() => {
    const cache = avatarCacheRef.current;
    performers.forEach((p) => {
      if (p.avatarUrl && !cache.has(p.avatarUrl)) {
        const img = new Image();
        img.onload = () => setAvatarTick((t) => t + 1);
        img.src = p.avatarUrl;
        cache.set(p.avatarUrl, img);
      }
    });
  }, [performers]);

  // Observe container resize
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

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsSpacePanning(true);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (e.key === 'Escape') {
        if (focusCanvasMode) setFocusCanvasMode(false);
        else if (showDisplayMenu) setShowDisplayMenu(false);
        else if (showLayersMenu) setShowLayersMenu(false);
        else if (isDrawingSnake) setIsDrawingSnake(false);
        else clearSelection();
      } else if (
        e.key.toLowerCase() === 'f' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)
      ) {
        setFocusCanvasMode((v) => !v);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setIsSpacePanning(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [undo, redo, focusCanvasMode, showDisplayMenu, showLayersMenu, isDrawingSnake, setIsDrawingSnake, clearSelection]);

  const vp: ViewportTransform = useMemo(
    () => ({
      width: size.width,
      height: size.height,
      zoom: camera.zoom,
      panX: camera.panX,
      panY: camera.panY,
      orbitYawDeg: camera.orbitYawDeg,
      orbitTilt: camera.orbitTilt,
      viewMode,
      cameraAngle,
      venue,
      stage3DProjector: stage3DMode
        ? {
            project: (wx: number, wy: number) =>
              stage3DProjectorRef.current
                ? stage3DProjectorRef.current.project(wx, wy)
                : { sx: size.width / 2, sy: size.height / 2, scale: 10 },
            unproject: (sx: number, sy: number) =>
              stage3DProjectorRef.current
                ? stage3DProjectorRef.current.unproject(sx, sy)
                : { x: venue.width / 2, y: venue.height / 2 },
          }
        : null,
    }),
    [size, camera, viewMode, cameraAngle, venue, stage3DMode]
  );

  // Strict Snap-to-Lines Only: locks performers onto grid/yard lines inside the marked arena,
  // while allowing free placement in Extra Space (Front Pit, Back Backdrop, Side Wings)!
  const snapToLineX = useCallback(
    (val: number) => {
      if (!snapToGrid || val < 0 || val > venue.width) return val;
      const markers = venue.markers ?? DEFAULT_VENUES[venue.type].markers;
      const step = Math.max(2, markers.gridStep || 5);
      const startX = venue.type === 'football' ? 10 : 0;
      return startX + Math.round((val - startX) / step) * step;
    },
    [snapToGrid, venue]
  );

  const snapToLineY = useCallback(
    (val: number) => {
      if (!snapToGrid || val < 0 || val > venue.height) return val;
      const markers = venue.markers ?? DEFAULT_VENUES[venue.type].markers;
      const step = Math.max(2, markers.gridStep || 5);
      return Math.round(val / step) * step;
    },
    [snapToGrid, venue]
  );

  const lastSetPosMap = useMemo(() => {
    if (!previousSet) return new Map<string, { x: number; y: number }>();
    return new Map(previousSet.performers.map((p) => [p.id, { x: p.x, y: p.y }]));
  }, [previousSet]);

  // Core pure Canvas draw function (called directly by both useEffect AND 60 FPS RAF loop!)
  const drawFrame = useCallback(
    (progress: number, elapsedSec = 0) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      const liveRect = containerRef.current?.getBoundingClientRect();
      const drawW = liveRect && liveRect.width > 16 ? Math.round(liveRect.width) : size.width;
      const drawH = liveRect && liveRect.height > 16 ? Math.round(liveRect.height) : size.height;
      const targetW = Math.floor(drawW * dpr);
      const targetH = Math.floor(drawH * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const theme = FIELD_THEMES[fieldTheme];

      // Compute smoothly interpolated performers FIRST so both True 3D Stage & 2D HUD share the exact same positions!
      const isAnimating = animRef.current.active && progress < 1;
      const fromMap = animRef.current.from;
      const previewOverride = previewOverrideRef.current;

      const framePerformers: Performer[] = previewOverride
        ? previewOverride.performers
        : isAnimating
          ? performers.map((p, idx) => {
              const start = fromMap.get(p.id);
              if (!start) return p;
              const dist = Math.hypot(p.x - start.x, p.y - start.y);
              const marchBob =
                dist > 0.3 ? Math.abs(Math.sin(progress * Math.PI * 6 + idx * 0.4)) * 0.45 : 0;
              const cx = start.x + (p.x - start.x) * progress;
              const cy = start.y + (p.y - start.y) * progress - marchBob;

              const travelAngle = dist > 0.6 ? Math.atan2(p.y - start.y, p.x - start.x) : p.facingAngle;
              const midAngle =
                progress < 0.72
                  ? lerpAngle(start.facingAngle, travelAngle, Math.min(1, progress / 0.25))
                  : lerpAngle(travelAngle, p.facingAngle, (progress - 0.72) / 0.28);

              return { ...p, x: cx, y: cy, facingAngle: midAngle };
            })
          : performers;

      const selectedSetFor3D = new Set(selectedPerformerIds);
      const hoveredSetFor3D = new Set(hoveredPreviewIds);
      let rendered3D = false;

      if (stage3DMode) {
        const proj = drawStage3DInteractive(ctx, {
          width: drawW,
          height: drawH,
          cameraAngle: viewMode === 'top-down' ? 'top-down' : cameraAngle,
          zoom: camera.zoom,
          panX: camera.panX,
          panY: camera.panY,
          orbitYawDeg: camera.orbitYawDeg,
          orbitTilt: camera.orbitTilt,
          performers: framePerformers,
          props,
          selectedPropId,
          selectedIds: selectedSetFor3D,
          hoveredIds: hoveredSetFor3D,
          soloCategory: soloSectionMode ? activeQuickSection : null,
          instMap,
          venue,
          fieldTheme,
          uniformColors,
          elapsedSec,
          isAnimating:
            isAnimating ||
            Boolean(previewOverride) ||
            (drillMode === 'parade' && paradeCommand !== 'halt'),
          lightingMood: stageLightingMood,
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
        if (proj) {
          stage3DProjectorRef.current = proj;
          rendered3D = true;
        }
      }

      if (!rendered3D) {
        stage3DProjectorRef.current = null;
        // 1. Rich Stadium Spotlight Backdrop
        drawArenaBackdrop(ctx, size.width, size.height, theme.outsideBg);

        // 2. Projected Venue Field (respects all 6 Camera POVs!)
        drawProjectedVenue(ctx, vp, theme);
      }

      // 2b. Click-to-Inspect Marker Alignment Line & On-Line / Off-Line Badges!
      if (inspectedMarker) {
        drawInspectedMarkerLine(ctx, inspectedMarker, performers, vp);
      }

      // 3. Snake Path Guide Overlay
      const activeSnake = liveSnakeDraft.length >= 2 ? liveSnakeDraft : snakePath;
      if (activeSnake.length >= 2) {
        drawSnakePathOverlay(ctx, activeSnake, vp);
      }

      // 4. Fading March Trails while animating
      if (isAnimating) {
        drawTransitionTrails(ctx, fromMap, framePerformers, vp, 1 - progress * 0.7);
      }

      // 4a. Live Connected Head-to-Tail Snake Chain Overlay
      if (snakeChainIds.length >= 2) {
        drawSnakeChainOverlay(ctx, snakeChainIds, framePerformers, snakeWidth, vp);
      }

      // 4a-ii. Glowing Cyan Follow Trail Path & LEADER Badge!
      if (followTrailIds.length >= 2) {
        ctx.save();
        if (followTrailDrawnPath.length >= 2) {
          ctx.strokeStyle = '#06b6d4';
          ctx.lineWidth = 3.5;
          ctx.setLineDash([8, 5]);
          ctx.beginPath();
          followTrailDrawnPath.forEach((pt, idx) => {
            const sp = projectPoint(pt.x, pt.y, vp);
            if (idx === 0) ctx.moveTo(sp.sx, sp.sy);
            else ctx.lineTo(sp.sx, sp.sy);
          });
          ctx.stroke();
          ctx.setLineDash([]);
        }
        const leaderP = framePerformers.find((p) => p.id === followTrailIds[0]);
        if (leaderP) {
          const lp = projectPoint(leaderP.x, leaderP.y, vp);
          const pulse = 1 + 0.14 * Math.sin(elapsedSec * 6);
          ctx.strokeStyle = '#06b6d4';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(lp.sx, lp.sy, 17 * pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.font = '800 10px "JetBrains Mono", ui-monospace, monospace';
          const tag = 'DRAG LEADER (S-PATH)';
          const tw = ctx.measureText(tag).width + 12;
          ctx.fillStyle = '#0891b2';
          ctx.beginPath();
          ctx.roundRect(lp.sx - tw / 2, lp.sy - 38, tw, 17, 6);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, lp.sx, lp.sy - 29.5);
        }
        const tailP = framePerformers.find((p) => p.id === followTrailIds[followTrailIds.length - 1]);
        if (tailP && tailP.id !== followTrailIds[0]) {
          const tp = projectPoint(tailP.x, tailP.y, vp);
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(tp.sx, tp.sy, 14, 0, Math.PI * 2);
          ctx.stroke();
          ctx.font = '800 9.5px "JetBrains Mono", ui-monospace, monospace';
          const tailTag = 'TAIL';
          const tw2 = ctx.measureText(tailTag).width + 10;
          ctx.fillStyle = '#d97706';
          ctx.beginPath();
          ctx.roundRect(tp.sx - tw2 / 2, tp.sy + 14, tw2, 15, 5);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tailTag, tp.sx, tp.sy + 21.5);
        }
        ctx.restore();
      }

      // 4a-iii. Pulsing Amber Halos for Unplaced New Members!
      const unplacedNow = framePerformers.filter((p) => p.isUnplaced && !p.isStationary);
      if (unplacedNow.length > 0) {
        ctx.save();
        const pulse = 1 + 0.16 * Math.sin(elapsedSec * 5.5);
        for (const u of unplacedNow) {
          const up = projectPoint(u.x, u.y, vp);
          ctx.strokeStyle = '#f59e0b';
          ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(up.sx, up.sy, 14 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4b. Mid-Transition Overlap Hotspots when previewing a Set A -> Set B movement!
      if (previewOverride && previewOverride.overlaps.length > 0) {
        ctx.save();
        for (const h of previewOverride.overlaps) {
          const hp = projectPoint(h.x, h.y, vp);
          ctx.beginPath();
          ctx.arc(hp.sx, hp.sy, 8, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
          ctx.fill();
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5. Real-Time Collision Warning Rings
      if (!isAnimating && collisions.collidingIds.size > 0) {
        drawCollisionRings(ctx, framePerformers, collisions.collidingIds, vp);
      }

      // 5a. Ghost Onion-Skinning (Previous Set in Cyan + Next Set in Violet!)
      if (showGhostOnionSkin && !isAnimating && !previewOverride) {
        if (previousSet) {
          drawGhostOnionSkin(ctx, previousSet.performers, framePerformers, '#38bdf8', vp);
        }
        if (nextSet) {
          drawGhostOnionSkin(ctx, nextSet.performers, framePerformers, '#c084fc', vp);
        }
      }

      // 5a-2. Live Symmetry Mirror Axis Line (50-yard center line when Mirror L↔R is ON!)
      if (symmetryMirror) {
        const topPt = projectPoint(venue.width / 2, 0, vp);
        const botPt = projectPoint(venue.width / 2, venue.height, vp);
        ctx.save();
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(topPt.sx, topPt.sy);
        ctx.lineTo(botPt.sx, botPt.sy);
        ctx.stroke();
        ctx.setLineDash([]);
        const midY = (topPt.sy + botPt.sy) / 2;
        const badge = 'MIRROR L ↔ R';
        ctx.font = '800 9.5px "JetBrains Mono", ui-monospace, monospace';
        const bw = ctx.measureText(badge).width + 12;
        ctx.fillStyle = 'rgba(8, 51, 68, 0.9)';
        ctx.beginPath();
        ctx.roundRect(topPt.sx - bw / 2, midY - 9, bw, 18, 5);
        ctx.fill();
        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#67e8f9';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, topPt.sx, midY + 0.5);
        ctx.restore();
      }

      // 5a-2b. Glowing Dashed "ABSENT HOLE" Overlays so neighboring marchers keep the gap open!
      const absentPlayers = framePerformers.filter((p) => p.isAbsent);
      if (absentPlayers.length > 0) {
        ctx.save();
        for (const ap of absentPlayers) {
          const pt = projectPoint(ap.x, ap.y, vp);
          const r = Math.max(11, Math.min(20, 14 * (pt.scale || 1)));
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
          ctx.fill();

          const tag = `HOLE · ${ap.code}`;
          ctx.font = '800 9px "JetBrains Mono", ui-monospace, monospace';
          const tw = ctx.measureText(tag).width + 10;
          ctx.fillStyle = 'rgba(120, 53, 15, 0.92)';
          ctx.beginPath();
          ctx.roundRect(pt.sx - tw / 2, pt.sy - r - 18, tw, 15, 4);
          ctx.fill();
          ctx.fillStyle = '#fef3c7';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, pt.sx, pt.sy - r - 10);
        }
        ctx.restore();
      }

      // 5a-2c. Cover-Down (Amber Files) & Dress-Right (Cyan Ranks) Alignment Guide Lines — works in BOTH Parade AND Showdown!
      if (showParadeGuides && framePerformers.length > 1) {
        ctx.save();
        if (drillMode === 'parade') {
          const ordered = sortPerformersForParade(framePerformers, instMap, paradeConfig);
          const fWide = Math.max(1, Math.min(24, Math.round(paradeConfig.filesWide || 6)));
          const totalR = Math.ceil(ordered.length / fWide);
          // Cyan Rank Dress Lines (side-by-side in each rank)
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 4]);
          for (let r = 0; r < totalR; r++) {
            ctx.beginPath();
            for (let f = 0; f < fWide; f++) {
              const p = ordered[r * fWide + f];
              if (!p) break;
              const pt = projectPoint(p.x, p.y, vp);
              if (f === 0) ctx.moveTo(pt.sx, pt.sy);
              else ctx.lineTo(pt.sx, pt.sy);
            }
            ctx.stroke();
          }
          // Amber File Cover-Down Lines (front-to-back in each file)
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([]);
          for (let f = 0; f < fWide; f++) {
            ctx.beginPath();
            let started = false;
            for (let r = 0; r < totalR; r++) {
              const p = ordered[r * fWide + f];
              if (!p) continue;
              const pt = projectPoint(p.x, p.y, vp);
              if (!started) {
                ctx.moveTo(pt.sx, pt.sy);
                started = true;
              } else {
                ctx.lineTo(pt.sx, pt.sy);
              }
            }
            ctx.stroke();
          }
        } else {
          // Showdown Mode: cluster aligned Rows (Cyan dashed dress lines) & aligned Files/Columns (Amber cover-down lines)!
          const tol = 2.2;
          const byY = [...framePerformers].sort((a, b) => a.y - b.y || a.x - b.x);
          const rows: Performer[][] = [];
          for (const p of byY) {
            const lastRow = rows[rows.length - 1];
            if (lastRow && Math.abs(p.y - lastRow[0].y) <= tol) {
              lastRow.push(p);
            } else {
              rows.push([p]);
            }
          }
          ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([5, 4]);
          for (const row of rows) {
            if (row.length < 2) continue;
            row.sort((a, b) => a.x - b.x);
            ctx.beginPath();
            row.forEach((p, idx) => {
              const pt = projectPoint(p.x, p.y, vp);
              if (idx === 0) ctx.moveTo(pt.sx, pt.sy);
              else ctx.lineTo(pt.sx, pt.sy);
            });
            ctx.stroke();
          }

          const byX = [...framePerformers].sort((a, b) => a.x - b.x || a.y - b.y);
          const cols: Performer[][] = [];
          for (const p of byX) {
            const lastCol = cols[cols.length - 1];
            if (lastCol && Math.abs(p.x - lastCol[0].x) <= tol) {
              lastCol.push(p);
            } else {
              cols.push([p]);
            }
          }
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([]);
          for (const col of cols) {
            if (col.length < 2) continue;
            col.sort((a, b) => a.y - b.y);
            ctx.beginPath();
            col.forEach((p, idx) => {
              const pt = projectPoint(p.x, p.y, vp);
              if (idx === 0) ctx.moveTo(pt.sx, pt.sy);
              else ctx.lineTo(pt.sx, pt.sy);
            });
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 5a-3. Optional Live "Sound Check" Acoustic Section Cluster Overlay
      if (showSoundCheck && framePerformers.length > 0) {
        const report = analyzeSoundBalance(framePerformers, instMap, venue);
        ctx.save();
        for (const cl of report.clusters) {
          const center = projectPoint(cl.cx, cl.cy, vp);
          const edgeX = projectPoint(cl.cx + cl.radius, cl.cy, vp);
          const edgeY = projectPoint(cl.cx, cl.cy + cl.radius * 0.72, vp);
          const rx = Math.max(22, Math.abs(edgeX.sx - center.sx));
          const ry = Math.max(14, Math.abs(edgeY.sy - center.sy));

          ctx.fillStyle = `${cl.color}1c`;
          ctx.strokeStyle = cl.isTight ? cl.color : '#f59e0b';
          ctx.lineWidth = cl.isTight ? 1.8 : 2.2;
          ctx.setLineDash(cl.isTight ? [] : [5, 4]);
          ctx.beginPath();
          ctx.ellipse(center.sx, center.sy, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Crisp section badge centered above the cluster
          ctx.setLineDash([]);
          const tag = `${cl.label.toUpperCase()} (${cl.count})`;
          ctx.font = '800 9.5px "JetBrains Mono", ui-monospace, monospace';
          const tw = ctx.measureText(tag).width + 12;
          ctx.fillStyle = 'rgba(11, 15, 23, 0.84)';
          ctx.beginPath();
          ctx.roundRect(center.sx - tw / 2, center.sy - ry - 18, tw, 16, 6);
          ctx.fill();
          ctx.fillStyle = cl.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tag, center.sx, center.sy - ry - 10);
        }
        ctx.restore();
      }

      // 5a-2. Live Step-Size Heatmap Overlay (Emerald = 8-to-5 easy, Amber = 6-to-5 brisk, Vermilion = Sprint!)
      if (showStepHeatmap && !isAnimating && !previewOverride && previousSet) {
        const prevMap = new Map(previousSet.performers.map((sp) => [sp.id, sp]));
        const counts = Math.max(1, activeSet?.counts || 8);
        ctx.save();
        ctx.lineCap = 'round';
        for (const p of framePerformers) {
          const prev = prevMap.get(p.id);
          if (!prev) continue;
          const distYds = Math.hypot(p.x - prev.x, p.y - prev.y);
          if (distYds < 0.35) continue;
          const ydsPerStep = distYds / counts;
          const xTo5 = 5 / Math.max(0.01, ydsPerStep);
          const color =
            xTo5 >= 7.5 ? 'rgba(16, 185, 129, 0.85)' : xTo5 >= 5.5 ? 'rgba(245, 158, 11, 0.9)' : 'rgba(229, 72, 43, 0.95)';
          const p0 = projectPoint(prev.x, prev.y, vp);
          const p1 = projectPoint(p.x, p.y, vp);
          ctx.strokeStyle = color;
          ctx.lineWidth = xTo5 < 5.5 ? 3.2 : 2.2;
          ctx.beginPath();
          ctx.moveTo(p0.sx, p0.sy);
          ctx.lineTo(p1.sx, p1.sy);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5b. Animated Ground Movement Arrows below selected performers (Systematic 90° vs Direct)
      if (!isAnimating && !previewOverride && selectedPerformerIds.length > 0) {
        const selSet = new Set(selectedPerformerIds);
        const selList = framePerformers.filter((p) => selSet.has(p.id));
        drawSelectedMovementArrows(ctx, selList, lastSetPosMap, vp, elapsedSec);
      }

      // 6. Prop-to-Crew Link Lines
      const performerMap = new Map(framePerformers.map((p) => [p.id, p]));
      if (showPropLinks) {
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.8;
        for (const pr of props) {
          if (pr.linkedCrewIds.length === 0) continue;
          const propPt = projectPoint(pr.x, pr.y, vp);
          ctx.strokeStyle = '#facc15cc';
          for (const cid of pr.linkedCrewIds) {
            const crew = performerMap.get(cid);
            if (!crew) continue;
            const crewPt = projectPoint(crew.x, crew.y, vp);
            ctx.beginPath();
            ctx.moveTo(propPt.sx, propPt.sy);
            ctx.lineTo(crewPt.sx, crewPt.sy);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 7. Accurate Camera-Space Depth Sorting (works from Back Field, Left Side, Right Side, Front!)
      const selectedSet = new Set(selectedPerformerIds);
      const hoveredSet = new Set(hoveredPreviewIds);
      const isHoveringLine = hoveredSet.size > 0;
      type RenderItem =
        | { kind: 'performer'; depth: number; data: Performer }
        | { kind: 'prop'; depth: number; data: PropObject };

      const items: RenderItem[] = [
        ...framePerformers.map((p) => ({
          kind: 'performer' as const,
          depth: getCameraDepth(p.x, p.y, vp),
          data: p,
        })),
        ...props.map((pr) => ({
          kind: 'prop' as const,
          depth: getCameraDepth(pr.x, pr.y, vp),
          data: pr,
        })),
      ];
      items.sort((a, b) => a.depth - b.depth);

      // Priority-sorted label placement tracker (Selected first, then nearest-to-camera) so dense 144-player crowds NEVER overlap!
      const placed3DLabels: Array<{ x: number; y: number; w: number; h: number }> = [];
      const renderItemsOrdered = rendered3D
        ? [...items].sort((a, b) => {
            const aSel = a.kind === 'performer' && (selectedSet.has(a.data.id) || hoveredSet.has(a.data.id)) ? 0 : 1;
            const bSel = b.kind === 'performer' && (selectedSet.has(b.data.id) || hoveredSet.has(b.data.id)) ? 0 : 1;
            if (aSel !== bSel) return aSel - bSel;
            return b.depth - a.depth; // nearest players get label priority!
          })
        : items;

      for (const item of renderItemsOrdered) {
        if (item.kind === 'prop') {
          if (rendered3D) {
            // Draw crisp floating label over the real 3D prop mesh!
            const pr = item.data;
            const pp = projectPoint(pr.x, pr.y, vp);
            ctx.save();
            ctx.font = '800 10px "JetBrains Mono", ui-monospace, monospace';
            const tw = ctx.measureText(pr.label).width + 12;
            ctx.fillStyle = selectedPropId === pr.id ? '#e5482b' : 'rgba(9, 10, 12, 0.82)';
            ctx.beginPath();
            ctx.roundRect(pp.sx - tw / 2, pp.sy - 24, tw, 18, 6);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(pr.label, pp.sx, pp.sy - 15);
            ctx.restore();
            continue;
          }
          ctx.save();
          if (isHoveringLine) ctx.globalAlpha = 0.35;
          drawPropObject(ctx, item.data, vp, selectedPropId === item.data.id);
          ctx.restore();
        } else {
          const p = item.data;
          const avatarImg = p.avatarUrl ? avatarCacheRef.current.get(p.avatarUrl) : undefined;
          const isHovered = hoveredSet.has(p.id);
          const instCat = instMap.get(p.instrumentId)?.category;
          const isDimmedBySolo =
            soloSectionMode &&
            activeQuickSection !== 'all' &&
            instCat !== activeQuickSection;
          ctx.save();
          // Keep all players visible during Row/Col hover; only dim non-solo sections when SOLO Spotlight is ON!
          if (isDimmedBySolo) {
            ctx.globalAlpha = 0.16;
          }
          if (rendered3D) {
            drawPerformer3DOverlay(
              ctx,
              p,
              instMap.get(p.instrumentId),
              vp,
              selectedSet.has(p.id) || isHovered,
              nodeDisplayMode,
              showFacingArrows,
              avatarImg,
              placed3DLabels
            );
          } else {
            drawPerformerSprite(
              ctx,
              p,
              instMap.get(p.instrumentId),
              vp,
              selectedSet.has(p.id) || isHovered,
              nodeDisplayMode,
              showFacingArrows,
              avatarImg,
              performers.length,
              uniformColors,
              elapsedSec
            );
          }
          ctx.restore();
        }
      }

      // 7b. Sync Status Rings, Green ✓ Done Markers (on Set 2+), & Captured Action Badges
      drawSyncAndActionBadges(
        ctx,
        framePerformers,
        syncStatus.movedIds,
        showSyncRings,
        vp,
        showDoneMarkers && !syncStatus.isOpening && !previewOverride
      );

      // 7c. Smooth Cascading Row/Column Hover Wave & Numbered Sequence Preview!
      if (isHoveringLine) {
        drawHoverPreviewLine(ctx, hoveredPreviewIds, framePerformers, vp, elapsedSec);
      }

      // 7c-2. Live Mouse-Hover Highlight Ring & Crisp Floating Readout Pill on 3D/2D Stage!
      if (hoveredPerformerId && !isAnimating && !previewOverride && !isHoveringLine) {
        const hp = framePerformers.find((p) => p.id === hoveredPerformerId);
        if (hp) {
          const pt = projectPoint(hp.x, hp.y, vp);
          const inst = instMap.get(hp.instrumentId);
          ctx.save();
          // Crisp luminous hover ring around marcher's feet
          ctx.strokeStyle = '#ffffff';
          ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(pt.sx, pt.sy, 14, 6.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Floating frosted identity pill above their head
          const tip = hp.name
            ? `${hp.code} · ${hp.name} (${inst?.name ?? ''})`
            : `${hp.code} · ${inst?.name ?? 'Performer'}`;
          ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
          const tw = ctx.measureText(tip).width + 16;
          const ty = pt.sy - 38;
          ctx.fillStyle = 'rgba(17, 19, 23, 0.92)';
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(pt.sx - tw / 2, ty - 11, tw, 22, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(tip, pt.sx, ty + 0.5);
          ctx.restore();
        }
      }

      // 7d. Interactive On-Canvas Transform Box (Drag-Rotate & Corner Resize Handles for 2+ selected!)
      if (
        !isAnimating &&
        !previewOverride &&
        !isDrawingSnake &&
        snakeChainIds.length < 2 &&
        selectedPerformerIds.length >= 2
      ) {
        const selSetBox = new Set(selectedPerformerIds);
        const selPerfs = framePerformers.filter((p) => selSetBox.has(p.id));
        const tBox = computeSelectionTransformBox(selPerfs, vp);
        if (tBox) {
          drawSelectionTransformBox(ctx, tBox, transformReadout, selPerfs, vp);
        }
      }

      // 8b. Timeline-style Live Preview HUD when playing "Preview Set X -> Set Y" on 02 Stage!
      if (previewOverride?.hudLabel) {
        ctx.save();
        ctx.font = '800 11px "JetBrains Mono", ui-monospace, monospace';
        const hudW = ctx.measureText(previewOverride.hudLabel).width + 32;
        const hx = Math.max(14, (drawW - hudW) / 2);
        const hy = 14;
        ctx.fillStyle = 'rgba(11, 15, 23, 0.86)';
        ctx.beginPath();
        ctx.roundRect(hx, hy, hudW, 28, 10);
        ctx.fill();
        ctx.fillStyle = '#34d399';
        ctx.beginPath();
        ctx.arc(hx + 14, hy + 13, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(previewOverride.hudLabel, hx + 24, hy + 13);
        // Smooth progress bar along bottom edge of HUD
        const prog = Math.max(0, Math.min(1, previewOverride.progress ?? 0));
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(hx + 8, hy + 23, hudW - 16, 2.5);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(hx + 8, hy + 23, (hudW - 16) * prog, 2.5);
        ctx.restore();
      }

      // 8. Box Selection Marquee
      if (marqueeRect) {
        const rx = Math.min(marqueeRect.x1, marqueeRect.x2);
        const ry = Math.min(marqueeRect.y1, marqueeRect.y2);
        const rw = Math.abs(marqueeRect.x2 - marqueeRect.x1);
        const rh = Math.abs(marqueeRect.y2 - marqueeRect.y1);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      }
    },
    [
      size,
      vp,
      fieldTheme,
      performers,
      props,
      followTrailIds,
      followTrailDrawnPath,
      selectedPerformerIds,
      selectedPropId,
      nodeDisplayMode,
      showFacingArrows,
      showPropLinks,
      showGhostOnionSkin,
      showStepHeatmap,
      showSoundCheck,
      soloSectionMode,
      activeQuickSection,
      stage3DMode,
      stageLightingMood,
      hoveredPerformerId,
      camera,
      viewMode,
      cameraAngle,
      venue,
      previousSet,
      nextSet,
      transformReadout,
      instMap,
      marqueeRect,
      collisions,
      liveSnakeDraft,
      snakePath,
      snakeChainIds,
      snakeWidth,
      uniformColors,
      syncStatus.movedIds,
      syncStatus.isOpening,
      showSyncRings,
      showDoneMarkers,
      lastSetPosMap,
      hoveredPreviewIds,
      inspectedMarker,
      isDrawingSnake,
      activeSet?.counts,
      bandLogoUrl,
      flagImageUrl,
      backdropImageUrl,
      symmetryMirror,
      drillMode,
      bandName,
      paradeCommand,
      paradeConfig,
      showParadeGuides,
    ]
  );

  // Continuous 60 FPS Drum Major Parade Command Traversal Loop
  // (Forward March, Half Step, Mark Time, & Systematic Return around City Oval / Sports Oval / City Street!)
  useEffect(() => {
    if (drillMode !== 'parade' || paradeCommand === 'halt') {
      return;
    }

    let rafId = 0;
    const startMs = performance.now();
    let lastMs = startMs;
    const bpm = Math.max(60, Math.min(200, paradeConfig.cadenceBpm || 120));
    // Authentic 8-to-5 marching band stride = 0.625 yards per beat!
    const fullSpeedYdsPerSec = (bpm / 60) * 0.625;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastMs) / 1000);
      lastMs = now;
      const elapsedSec = (now - startMs) / 1000;

      if (
        paradeCommand === 'forward-march' ||
        paradeCommand === 'column-left' ||
        paradeCommand === 'column-right'
      ) {
        paradeOffsetRef.current += fullSpeedYdsPerSec * dt;
      } else if (paradeCommand === 'half-step') {
        paradeOffsetRef.current += fullSpeedYdsPerSec * 0.5 * dt;
      } else if (paradeCommand === 'countermarch') {
        paradeOffsetRef.current -= fullSpeedYdsPerSec * dt;
      }

      const rawPerfs = computeLiveParadeTraversal(
        performers,
        instMap,
        venue,
        paradeConfig,
        paradeCommand,
        paradeOffsetRef.current
      );
      const { performers: livePerfs, salutingCount } = applyParadeSaluteZone(
        rawPerfs,
        instMap,
        venue,
        paradeConfig
      );
      const saluteSuffix =
        salutingCount > 0
          ? ` · ★ EYES ${paradeConfig.judgesStand === 'left' ? 'LEFT' : 'RIGHT'} SALUTE (${salutingCount})`
          : '';
      previewOverrideRef.current = {
        performers: livePerfs,
        overlaps: [],
        hudLabel:
          (paradeCommand === 'forward-march'
            ? `FORWARD MARCH · ${bpm} BPM (8-to-5)`
            : paradeCommand === 'half-step'
            ? `HALF STEP · ${bpm} BPM`
            : paradeCommand === 'mark-time'
            ? `MARK TIME · ${bpm} BPM`
            : paradeCommand === 'column-left'
            ? `90° COLUMN LEFT TURN · ${bpm} BPM`
            : paradeCommand === 'column-right'
            ? `90° COLUMN RIGHT TURN · ${bpm} BPM`
            : `INSIDE-OUT COUNTERMARCH · ${bpm} BPM`) + saluteSuffix,
      };
      drawFrame(1, elapsedSec);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      previewOverrideRef.current = null;
      drawFrame(1);
    };
  }, [drillMode, paradeCommand, performers, instMap, venue, paradeConfig, drawFrame]);

  // Trigger zero-React-overhead 60 FPS march transition whenever transitionTick increments
  useEffect(() => {
    if (transitionTick === 0) {
      prevSnapRef.current = new Map(
        performers.map((p) => [p.id, { x: p.x, y: p.y, facingAngle: p.facingAngle }])
      );
      return;
    }

    animRef.current = {
      active: true,
      startTime: performance.now(),
      duration: 750,
      from: new Map(prevSnapRef.current),
    };

    let rafId = 0;
    const step = (now: number) => {
      const elapsed = now - animRef.current.startTime;
      const rawT = Math.min(1, elapsed / animRef.current.duration);
      // Smooth ease-in-out cubic
      const eased = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
      drawFrame(eased);

      if (rawT < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        animRef.current.active = false;
        prevSnapRef.current = new Map(
          performers.map((p) => [p.id, { x: p.x, y: p.y, facingAngle: p.facingAngle }])
        );
        drawFrame(1);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [transitionTick]);

  // Normal static redraw + continuous 60fps chevron flow when selected performers have moved!
  useEffect(() => {
    if (!animRef.current.active) {
      prevSnapRef.current = new Map(
        performers.map((p) => [p.id, { x: p.x, y: p.y, facingAngle: p.facingAngle }])
      );
    }

    const hasSelectedMoved = selectedPerformerIds.some((id) => syncStatus.movedIds.has(id));
    const needsContinuousAnim = hasSelectedMoved || hoveredPreviewIds.length > 0;
    if (!needsContinuousAnim || animRef.current.active) {
      if (!animRef.current.active) drawFrame(1, 0);
      return;
    }

    let rafId = 0;
    const t0 = performance.now();
    const tickArrows = (now: number) => {
      if (!animRef.current.active && !previewOverrideRef.current) {
        drawFrame(1, (now - t0) / 1000);
      }
      rafId = requestAnimationFrame(tickArrows);
    };
    rafId = requestAnimationFrame(tickArrows);
    return () => cancelAnimationFrame(rafId);
  }, [drawFrame, performers, avatarTick, selectedPerformerIds, syncStatus.movedIds, hoveredPreviewIds]);

  // Hit-testing in screen space (scales cleanly with zoom so zoomed-in players are easy to grab!)
  const hitTestPerformer = (sx: number, sy: number, touchPad = 0): Performer | null => {
    const zoomScale = Math.max(1, Math.min(2.6, camera.zoom * 0.9));
    const hitW = 13 * zoomScale + touchPad;
    const hitH = 19 * zoomScale + touchPad;
    const sorted = [...performers].sort(
      (a, b) => getCameraDepth(b.x, b.y, vp) - getCameraDepth(a.x, a.y, vp)
    );
    for (const p of sorted) {
      const pt = projectPoint(p.x, p.y, vp);
      const dx = sx - pt.sx;
      const dy = sy - (pt.sy - 13 * zoomScale);
      if (Math.abs(dx) <= hitW && Math.abs(dy) <= hitH) return p;
    }
    return null;
  };

  const hitTestProp = (fx: number, fy: number): PropObject | null => {
    for (let i = props.length - 1; i >= 0; i--) {
      const pr = props[i];
      const dx = fx - pr.x;
      const dy = fy - pr.y;
      const cos = Math.cos(-pr.rotation);
      const sin = Math.sin(-pr.rotation);
      const localX = dx * cos - dy * sin;
      const localY = dx * sin + dy * cos;
      if (Math.abs(localX) <= pr.width / 2 + 1 && Math.abs(localY) <= pr.height / 2 + 2) {
        return pr;
      }
    }
    return null;
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const hitP = hitTestPerformer(sx, sy);

    if (hitP) {
      let ids: string[];
      if (selectedPerformerIds.includes(hitP.id)) {
        // Keep full multi-selection intact!
        ids = selectedPerformerIds;
      } else if (e.shiftKey || e.ctrlKey || e.metaKey) {
        // Shift or Ctrl + Right-Click adds this performer to the multi-selection!
        ids = [...selectedPerformerIds, hitP.id];
        setSelectedPerformers(ids);
      } else {
        ids = [hitP.id];
        setSelectedPerformers(ids);
      }
      setContextMenu({ x: e.clientX, y: e.clientY, targetIds: ids, clickedId: hitP.id });
    } else if (selectedPerformerIds.length > 0) {
      // Right-clicking anywhere on the turf while multiple players are selected opens Group Menu!
      setContextMenu({ x: e.clientX, y: e.clientY, targetIds: selectedPerformerIds });
    } else {
      setContextMenu(null);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return; // handled by right-click context menu!
    setContextMenu(null);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const { x: fx, y: fy } = unprojectPoint(sx, sy, vp);

    e.currentTarget.setPointerCapture(e.pointerId);

    // Track touch pointers for two-finger Pinch-to-Zoom & Pan on iPads / Tablets / Phones
    activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      pinchRef.current = {
        startDist: dist,
        startMidX: midX,
        startMidY: midY,
        origZoom: camera.zoom,
        origPanX: camera.panX,
        origPanY: camera.panY,
      };
      dragRef.current.mode = 'none';
      setMarqueeRect(null);
      setTransformReadout(null);
      return;
    }

    const touchPad = e.pointerType === 'touch' ? 7 : 0;

    if (isDrawingSnake) {
      dragRef.current = {
        mode: 'snake',
        startScreenX: sx,
        startScreenY: sy,
        startFieldX: fx,
        startFieldY: fy,
        origPanX: camera.panX,
        origPanY: camera.panY,
        origPositions: [],
      };
      setLiveSnakeDraft([{ x: fx, y: fy }]);
      return;
    }

    if (isPickingGatherSpot && selectedPerformerIds.length > 0 && e.button === 0) {
      gatherSelectedAt({ x: fx, y: fy });
      return;
    }

    if ((isOrbitTool || e.altKey) && stage3DMode) {
      dragRef.current = {
        mode: 'orbit',
        startScreenX: sx,
        startScreenY: sy,
        startFieldX: fx,
        startFieldY: fy,
        origPanX: camera.panX,
        origPanY: camera.panY,
        origOrbitYaw: camera.orbitYawDeg,
        origOrbitTilt: camera.orbitTilt,
        origPositions: [],
      };
      return;
    }

    if (e.button === 1 || isPanTool || isSpacePanning) {
      dragRef.current = {
        mode: 'pan',
        startScreenX: sx,
        startScreenY: sy,
        startFieldX: fx,
        startFieldY: fy,
        origPanX: camera.panX,
        origPanY: camera.panY,
        origPositions: [],
      };
      return;
    }

    // Hit-test On-Canvas Transform Box Handles (Rotate ↻ & 4 Corner Stretch Handles) for 2+ selected!
    if (
      !isDrawingSnake &&
      snakeChainIds.length < 2 &&
      selectedPerformerIds.length >= 2
    ) {
      const selSetBox = new Set(selectedPerformerIds);
      const selPerfs = performers.filter((p) => selSetBox.has(p.id));
      const tBox = computeSelectionTransformBox(selPerfs, vp);
      if (tBox) {
        const distRot = Math.hypot(sx - tBox.rotateHandle.x, sy - tBox.rotateHandle.y);
        if (distRot <= 14 + touchPad) {
          pushHistorySnapshot();
          dragRef.current = {
            mode: 'transform-rotate',
            startScreenX: sx,
            startScreenY: sy,
            startFieldX: fx,
            startFieldY: fy,
            origPanX: camera.panX,
            origPanY: camera.panY,
            origPositions: selPerfs.map((p) => ({ id: p.id, x: p.x, y: p.y })),
            transformCenterX: tBox.fieldCenterX,
            transformCenterY: tBox.fieldCenterY,
            transformScreenCenterX: tBox.centerX,
            transformScreenCenterY: tBox.centerY,
            transformStartAngle: Math.atan2(sy - tBox.centerY, sx - tBox.centerX),
          };
          setTransformReadout('0°');
          return;
        }
        const hitCorner = tBox.corners.find((c) => Math.hypot(sx - c.x, sy - c.y) <= 11 + touchPad);
        if (hitCorner) {
          pushHistorySnapshot();
          dragRef.current = {
            mode: 'transform-scale',
            startScreenX: sx,
            startScreenY: sy,
            startFieldX: fx,
            startFieldY: fy,
            origPanX: camera.panX,
            origPanY: camera.panY,
            origPositions: selPerfs.map((p) => ({ id: p.id, x: p.x, y: p.y })),
            transformCenterX: tBox.fieldCenterX,
            transformCenterY: tBox.fieldCenterY,
            transformScreenCenterX: tBox.centerX,
            transformScreenCenterY: tBox.centerY,
            transformStartDist: Math.max(12, Math.hypot(sx - tBox.centerX, sy - tBox.centerY)),
          };
          setTransformReadout('1.00×');
          return;
        }
      }
    }

    const hitP = hitTestPerformer(sx, sy, touchPad);
    if (hitP) {
      // If Follow Trail is active and you grab the LEADER, trace the exact S-curve path!
      if (followTrailIds.length >= 2 && hitP.id === followTrailIds[0]) {
        dragRef.current = {
          mode: 'follow-trail-head',
          startScreenX: sx,
          startScreenY: sy,
          startFieldX: fx,
          startFieldY: fy,
          origPanX: camera.panX,
          origPanY: camera.panY,
          origPositions: [],
        };
        return;
      }

      // If a Snake Chain is active and you grab the HEAD (any performer in the first rank), pull the whole snake!
      const headRankIds = snakeChainIds.slice(0, Math.max(1, snakeWidth));
      if (snakeChainIds.length >= 2 && headRankIds.includes(hitP.id)) {
        pushHistorySnapshot();
        dragRef.current = {
          mode: 'snake-head',
          startScreenX: sx,
          startScreenY: sy,
          startFieldX: fx,
          startFieldY: fy,
          origPanX: camera.panX,
          origPanY: camera.panY,
          origPositions: [],
        };
        return;
      }

      let nextSelected = selectedPerformerIds;
      if (e.shiftKey || e.ctrlKey || e.metaKey) {
        nextSelected = selectedPerformerIds.includes(hitP.id)
          ? selectedPerformerIds.filter((id) => id !== hitP.id)
          : [...selectedPerformerIds, hitP.id];
        setSelectedPerformers(nextSelected);
        // Pure multi-select toggle: NEVER start dragging or snapping players while Ctrl/Shift clicking!
        dragRef.current.mode = 'none';
        return;
      } else if (!selectedPerformerIds.includes(hitP.id)) {
        nextSelected = [hitP.id];
        setSelectedPerformers(nextSelected);
      }

      pushHistorySnapshot();
      const selectedSet = new Set(nextSelected);
      // Users can freely drag Pit / Stationary players to assign their fixed Pit position
      // (movePerformers automatically syncs their fixed spot across ALL Sets so they never march between Sets!)
      const movablePositions = performers
        .filter((p) => selectedSet.has(p.id))
        .map((p) => ({ id: p.id, x: p.x, y: p.y }));

      // If Live Symmetry Mirror (L <-> R) is ON, pair each dragged player with their closest mirror partner across the 50!
      const mirrorPairs: Array<{ sourceId: string; mirrorId: string }> = [];
      if (symmetryMirror) {
        const usedMirrorIds = new Set(movablePositions.map((m) => m.id));
        const halfW = venue.width / 2;
        for (const orig of movablePositions) {
          // Skip players sitting directly on the 50-yard center line
          if (Math.abs(orig.x - halfW) < 0.75) continue;
          const srcPerf = performers.find((p) => p.id === orig.id);
          const targetX = venue.width - orig.x;
          const targetY = orig.y;
          let bestId: string | null = null;
          let bestScore = Infinity;
          for (const cand of performers) {
            if (usedMirrorIds.has(cand.id) || cand.isStationary) continue;
            const d = Math.hypot(cand.x - targetX, cand.y - targetY);
            if (d > 22) continue;
            const sameInstBonus = srcPerf && cand.instrumentId === srcPerf.instrumentId ? 0 : 4;
            const score = d + sameInstBonus;
            if (score < bestScore) {
              bestScore = score;
              bestId = cand.id;
            }
          }
          if (bestId) {
            usedMirrorIds.add(bestId);
            mirrorPairs.push({ sourceId: orig.id, mirrorId: bestId });
          }
        }
      }

      dragRef.current = {
        mode: 'performers',
        startScreenX: sx,
        startScreenY: sy,
        startFieldX: fx,
        startFieldY: fy,
        origPanX: camera.panX,
        origPanY: camera.panY,
        origPositions: movablePositions,
        mirrorPairs,
        waypointAutoChecked: false,
      };
      return;
    }

    const hitPr = hitTestProp(fx, fy);
    if (hitPr) {
      setSelectedProp(hitPr.id);
      dragRef.current = {
        mode: 'prop',
        startScreenX: sx,
        startScreenY: sy,
        startFieldX: fx,
        startFieldY: fy,
        origPanX: camera.panX,
        origPanY: camera.panY,
        origPositions: [],
        propId: hitPr.id,
        origPropX: hitPr.x,
        origPropY: hitPr.y,
      };
      return;
    }

    // Click any Front or Side Field Marker (10, 20, 30, 40, 50, 15..45, Side 0..45) to inspect its alignment line!
    const fieldMarkers = getInteractiveFieldMarkers(venue);
    const hitMarker = fieldMarkers.find((m) => {
      const mp = projectPoint(m.x, m.y, vp);
      return Math.hypot(sx - mp.sx, sy - mp.sy) <= 18 + touchPad;
    });
    if (hitMarker) {
      setInspectedMarker((cur) => (cur?.id === hitMarker.id ? null : hitMarker));
      dragRef.current.mode = 'none';
      return;
    }

    // Dragging OUTSIDE the court automatically pans/glides the whole stadium map freely (no Hand tool needed!)
    const ext = venue.extraSpace;
    const isOutsideCourt =
      fx < -(ext?.left ?? 0) - 1.5 ||
      fx > venue.width + (ext?.right ?? 0) + 1.5 ||
      fy < -(ext?.back ?? 0) - 1.5 ||
      fy > venue.height + (ext?.front ?? 0) + 1.5;

    if (isOutsideCourt) {
      // Dragging outside the court smoothly glides/pans the entire map freely (no Hand tool needed!)
      dragRef.current = {
        mode: 'pan',
        startScreenX: sx,
        startScreenY: sy,
        startFieldX: fx,
        startFieldY: fy,
        origPanX: camera.panX,
        origPanY: camera.panY,
        origPositions: [],
      };
      return;
    }

    if (!e.shiftKey && !e.ctrlKey && !e.metaKey) {
      clearSelection();
      setInspectedMarker(null);
    }
    dragRef.current = {
      mode: 'marquee',
      startScreenX: sx,
      startScreenY: sy,
      startFieldX: fx,
      startFieldY: fy,
      origPanX: camera.panX,
      origPanY: camera.panY,
      origPositions: [],
    };
    setMarqueeRect({ x1: sx, y1: sy, x2: sx, y2: sy });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    // Two-finger Pinch-to-Zoom & Pan on touchscreens
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: sx, y: sy });
      if (activePointersRef.current.size === 2 && pinchRef.current) {
        const pts = Array.from(activePointersRef.current.values());
        const curDist = Math.max(10, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
        const curMidX = (pts[0].x + pts[1].x) / 2;
        const curMidY = (pts[0].y + pts[1].y) / 2;
        const p0 = pinchRef.current;
        const nextZoom = Math.max(0.45, Math.min(3.5, p0.origZoom * (curDist / p0.startDist)));
        setCamera((c) => ({
          ...c,
          zoom: nextZoom,
          panX: p0.origPanX + (curMidX - p0.startMidX),
          panY: p0.origPanY + (curMidY - p0.startMidY),
        }));
        return;
      }
    }

    const drag = dragRef.current;
    if (drag.mode === 'none') {
      // Live hover detection over any marcher so hovering lights them up with a crisp identity pill!
      const hitHover = hitTestPerformer(sx, sy);
      const nextId = hitHover?.id ?? null;
      if (nextId !== hoveredPerformerId) {
        setHoveredPerformerId(nextId);
      }
      return;
    }

    if (drag.mode === 'orbit') {
      const dx = sx - drag.startScreenX;
      const dy = sy - drag.startScreenY;
      const nextYaw = (((drag.origOrbitYaw ?? 0) + dx * 0.42) % 360 + 360) % 360;
      const nextTilt = Math.max(0.22, Math.min(1.9, (drag.origOrbitTilt ?? 1) + dy * 0.0045));
      setCamera((c) => ({
        ...c,
        orbitYawDeg: nextYaw,
        orbitTilt: nextTilt,
      }));
      return;
    }

    if (drag.mode === 'pan') {
      setCamera((c) => ({
        ...c,
        panX: drag.origPanX + (sx - drag.startScreenX),
        panY: drag.origPanY + (sy - drag.startScreenY),
      }));
      return;
    }

    const { x: fx, y: fy } = unprojectPoint(sx, sy, vp);

    if (drag.mode === 'snake') {
      setLiveSnakeDraft((prev) => {
        const last = prev[prev.length - 1];
        if (!last || Math.hypot(fx - last.x, fy - last.y) >= 1.5) {
          return [...prev, { x: fx, y: fy }];
        }
        return prev;
      });
      return;
    }

    if (drag.mode === 'follow-trail-head') {
      advanceFollowTrailHead(fx, fy);
      return;
    }

    if (drag.mode === 'snake-head') {
      pullSnakeHead(snapToLineX(fx), snapToLineY(fy));
      return;
    }

    if (
      drag.mode === 'transform-rotate' &&
      drag.transformCenterX !== undefined &&
      drag.transformCenterY !== undefined &&
      drag.transformScreenCenterX !== undefined &&
      drag.transformScreenCenterY !== undefined &&
      drag.transformStartAngle !== undefined
    ) {
      const curAngle = Math.atan2(
        sy - drag.transformScreenCenterY,
        sx - drag.transformScreenCenterX
      );
      const deltaRad = curAngle - drag.transformStartAngle;
      const deg = Math.round((deltaRad * 180) / Math.PI);
      setTransformReadout(`${deg >= 0 ? `+${deg}` : deg}°`);
      const cos = Math.cos(deltaRad);
      const sin = Math.sin(deltaRad);
      const cx = drag.transformCenterX;
      const cy = drag.transformCenterY;
      movePerformers(
        drag.origPositions.map((orig) => {
          const rx = orig.x - cx;
          const ry = orig.y - cy;
          return {
            id: orig.id,
            x: cx + rx * cos - ry * sin,
            y: cy + rx * sin + ry * cos,
          };
        })
      );
      return;
    }

    if (
      drag.mode === 'transform-scale' &&
      drag.transformCenterX !== undefined &&
      drag.transformCenterY !== undefined &&
      drag.transformScreenCenterX !== undefined &&
      drag.transformScreenCenterY !== undefined &&
      drag.transformStartDist !== undefined
    ) {
      const curDist = Math.max(8, Math.hypot(sx - drag.transformScreenCenterX, sy - drag.transformScreenCenterY));
      const factor = Math.max(0.35, Math.min(2.6, curDist / drag.transformStartDist));
      setTransformReadout(`${factor.toFixed(2)}×`);
      const cx = drag.transformCenterX;
      const cy = drag.transformCenterY;
      movePerformers(
        drag.origPositions.map((orig) => ({
          id: orig.id,
          x: cx + (orig.x - cx) * factor,
          y: cy + (orig.y - cy) * factor,
        }))
      );
      return;
    }

    if (drag.mode === 'performers') {
      // 5px screen dead-zone so a normal click to select NEVER accidentally nudges or snaps players!
      if (Math.hypot(sx - drag.startScreenX, sy - drag.startScreenY) < 5) {
        return;
      }
      const dx = fx - drag.startFieldX;
      const dy = fy - drag.startFieldY;
      // Versatile Multi-Move Snap recording:
      // 1. If a player already moved in this Set and you switched Snap ON <-> OFF,
      //    automatically pin their previous spot as Waypoint 1 so Move 1 + Move 2 chain!
      // 2. Then tag this new drag leg with Systematic 90° (Snap ON) or Straight (Snap OFF).
      if (Math.hypot(dx, dy) > 0.4) {
        const draggedIds = drag.origPositions.map((o) => o.id);
        const desiredStyle = snapToGrid ? 'systematic' : 'straight';

        if (!drag.waypointAutoChecked) {
          drag.waypointAutoChecked = true;
          if (lastSetPosMap.size > 0) {
            const origMap = new Map(drag.origPositions.map((o) => [o.id, o]));
            const autoPinIds: string[] = [];
            for (const p of performers) {
              if (!draggedIds.includes(p.id)) continue;
              const orig = origMap.get(p.id);
              const prevSetPos = lastSetPosMap.get(p.id);
              if (!orig || !prevSetPos) continue;
              const wps = p.currentWaypoints ?? [];
              const anchor = wps.length > 0 ? wps[wps.length - 1] : prevSetPos;
              const movedFromAnchor = Math.hypot(orig.x - anchor.x, orig.y - anchor.y);
              const prevStyle = p.currentMoveStyle ?? 'straight';
              // Player already completed a leg in the opposite Snap style -> chain a new leg!
              if (
                movedFromAnchor > 0.6 &&
                (prevStyle === 'systematic' || prevStyle === 'straight') &&
                prevStyle !== desiredStyle
              ) {
                autoPinIds.push(p.id);
              }
            }
            if (autoPinIds.length > 0) {
              useBandStore.getState().addWaypointForPerformers(autoPinIds);
              setCaptureToast(
                `Pinned Move 1 & chained ${snapToGrid ? 'Snapped 90°' : 'Abstract Diagonal'} Move!`
              );
            }
          }
        }

        const latestPerformers = useBandStore.getState().performers;
        const needsSwitch = latestPerformers.some(
          (p) =>
            draggedIds.includes(p.id) &&
            (p.currentMoveStyle === undefined ||
              p.currentMoveStyle === 'straight' ||
              p.currentMoveStyle === 'systematic') &&
            p.currentMoveStyle !== desiredStyle
        );
        if (needsSwitch) {
          useBandStore.getState().setPerformersMoveStyle(draggedIds, desiredStyle);
        }
      }
      const baseMoves = drag.origPositions.map((orig) => ({
        id: orig.id,
        x: snapToLineX(orig.x + dx),
        y: snapToLineY(orig.y + dy),
      }));
      if (symmetryMirror && drag.mirrorPairs && drag.mirrorPairs.length > 0) {
        const movedById = new Map(baseMoves.map((m) => [m.id, m]));
        for (const pair of drag.mirrorPairs) {
          const src = movedById.get(pair.sourceId);
          if (!src) continue;
          baseMoves.push({
            id: pair.mirrorId,
            x: snapToLineX(venue.width - src.x),
            y: src.y,
          });
        }
      }
      movePerformers(baseMoves);
      return;
    }

    if (
      drag.mode === 'prop' &&
      drag.propId &&
      drag.origPropX !== undefined &&
      drag.origPropY !== undefined
    ) {
      const dx = fx - drag.startFieldX;
      const dy = fy - drag.startFieldY;
      movePropWithCrew(
        drag.propId,
        snapToLineX(drag.origPropX + dx),
        snapToLineY(drag.origPropY + dy)
      );
      return;
    }

    if (drag.mode === 'marquee') {
      setMarqueeRect({ x1: drag.startScreenX, y1: drag.startScreenY, x2: sx, y2: sy });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    const drag = dragRef.current;

    if (drag.mode === 'snake') {
      if (liveSnakeDraft.length >= 2) {
        setSnakePath(liveSnakeDraft);
        const targets =
          selectedPerformerIds.length > 0
            ? performers.filter((p) => selectedPerformerIds.includes(p.id))
            : performers;
        const updates = computeSnakeFormation(liveSnakeDraft, targets, venue, 0);
        // Use safe previewFormation so user can Save to Set, Save as New Set, OR Cancel & Undo!
        previewFormation(updates, 'Custom Snake Path');
      }
      setLiveSnakeDraft([]);
      setIsDrawingSnake(false);
    }

    if (drag.mode === 'marquee' && marqueeRect) {
      const minX = Math.min(marqueeRect.x1, marqueeRect.x2);
      const maxX = Math.max(marqueeRect.x1, marqueeRect.x2);
      const minY = Math.min(marqueeRect.y1, marqueeRect.y2);
      const maxY = Math.max(marqueeRect.y1, marqueeRect.y2);

      const inside = performers
        .filter((p) => {
          const pt = projectPoint(p.x, p.y, vp);
          return pt.sx >= minX && pt.sx <= maxX && pt.sy >= minY && pt.sy <= maxY;
        })
        .map((p) => p.id);

      if (inside.length > 0) {
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
          setSelectedPerformers(Array.from(new Set([...selectedPerformerIds, ...inside])));
        } else {
          setSelectedPerformers(inside);
        }
      }
      setMarqueeRect(null);
    }

    dragRef.current.mode = 'none';
    setTransformReadout(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();

    // Shift + Scroll OR horizontal trackpad swipe pans smoothly Left / Right / Up / Down!
    if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      const panDx = e.shiftKey && Math.abs(e.deltaX) < 1 ? -e.deltaY * 0.85 : -e.deltaX * 0.85;
      const panDy = e.shiftKey ? 0 : -e.deltaY * 0.85;
      setCamera((c) => ({
        ...c,
        panX: c.panX + panDx,
        panY: c.panY + panDy,
      }));
      return;
    }

    // Zoom smoothly TOWARD your mouse cursor so hovering over any player & scrolling flies straight to them!
    const factor = e.deltaY < 0 ? 1.14 : 0.88;
    const mx = rect ? e.clientX - rect.left - rect.width / 2 : 0;
    const my = rect ? e.clientY - rect.top - rect.height / 2 : 0;

    setCamera((c) => {
      const nextZoom = Math.max(0.45, Math.min(3.8, c.zoom * factor));
      const ratio = nextZoom / c.zoom;
      return {
        ...c,
        zoom: nextZoom,
        panX: c.panX * ratio - mx * (ratio - 1) * 0.45,
        panY: c.panY * ratio - my * (ratio - 1) * 0.45,
      };
    });
  };

  const handleAutoFixCollisions = () => {
    // Protect your untouched planned drill! Pin unselected / unmoved players so ONLY overlapping newcomers adjust.
    let pinnedIds: Set<string> | undefined;
    if (followTrailIds.length >= 2) {
      const trailSet = new Set(followTrailIds);
      pinnedIds = new Set(performers.filter((p) => !trailSet.has(p.id)).map((p) => p.id));
    } else if (selectedPerformerIds.length > 0 && selectedPerformerIds.length < performers.length) {
      const selSet = new Set(selectedPerformerIds);
      pinnedIds = new Set(performers.filter((p) => !selSet.has(p.id)).map((p) => p.id));
    } else if (!syncStatus.isOpening && syncStatus.movedIds.size > 0 && syncStatus.movedIds.size < performers.length) {
      pinnedIds = new Set(performers.filter((p) => !syncStatus.movedIds.has(p.id)).map((p) => p.id));
    }
    const updates = resolveCollisions(performers, venue, 2.6, pinnedIds);
    if (updates.length === 0) return;
    applyFormation(updates, 'Auto-Fixed Spacing (Protected Planned Drill)');
    martsaGuard.notify({
      tag: 'SPACING FIXED',
      title: `Adjusted ${updates.length} overlapping player${updates.length === 1 ? '' : 's'}`,
      description: pinnedIds
        ? 'Your untouched planned formation stayed 100% locked in place.'
        : 'All performers now have clean 2.6-yd spacing.',
      tone: 'success',
      actionLabel: 'Undo',
      onAction: () => useBandStore.getState().undo(),
    });
  };

  const handleStopTransitionPreview = useCallback(() => {
    if (previewRafRef.current) cancelAnimationFrame(previewRafRef.current);
    previewOverrideRef.current = null;
    setPreviewingPairIdx(null);
    drawFrame(1);
  }, [drawFrame]);

  const handlePreviewTransition = useCallback(
    (fromIdx: number, toIdx: number) => {
      if (previewRafRef.current) cancelAnimationFrame(previewRafRef.current);
      const liveState = useBandStore.getState();
      const setA = liveState.sets[fromIdx];
      const setB = liveState.sets[toIdx];
      if (!setA || !setB) return;

      const basePerfs = liveState.performers;
      const style = setB.transitionStyle;
      const overlaps = detectMidTransitionOverlaps(basePerfs, setA, setB, style);
      setPreviewingPairIdx(fromIdx);

      const start = performance.now();
      const counts = Math.max(4, setB.counts || 16);
      const bpm = setB.bpm || 120;
      // Real timeline-tempo duration so Preview Set X -> Y marches smoothly at real show speed!
      const durationMs = Math.max(1800, Math.min(12000, (setB.durationSeconds || (counts * 60) / bpm) * 1000));

      const loop = (now: number) => {
        const elapsedSec = (now - start) / 1000;
        const t = Math.min(1, (now - start) / durationMs);
        const frame = interpolatePerformersBetweenSets(basePerfs, setA, setB, t, style);
        const curCt = Math.min(counts, Math.max(1, Math.floor(t * counts) + 1));
        previewOverrideRef.current = {
          performers: frame,
          overlaps,
          hudLabel: `${setA.name.replace(' · Opening', '')} → ${setB.name} · CT ${curCt}/${counts} · ${bpm} BPM`,
          progress: t,
        };
        drawFrame(1, elapsedSec);
        if (t < 1) {
          previewRafRef.current = requestAnimationFrame(loop);
        } else {
          previewOverrideRef.current = null;
          setPreviewingPairIdx(null);
          drawFrame(1, 0);
        }
      };
      previewRafRef.current = requestAnimationFrame(loop);
    },
    [drawFrame]
  );

  const resetCamera = () =>
    setCamera({ zoom: 1, panX: 0, panY: 0, orbitYawDeg: 0, orbitTilt: 1 });

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Flush Edge-to-Edge Pro Studio Stage */}
      <div
        className="flex-1 flex flex-col min-h-0 overflow-hidden relative"
        style={{
          backgroundColor: 'var(--bg-panel)',
        }}
      >
        {/* Single-Row Architectural Studio Bar (34px tight — hidden in Focus Canvas Mode!) */}
        {!focusCanvasMode && (
        <div
          className="px-3 py-1 border-b flex items-center justify-between gap-2 shrink-0 select-none overflow-x-auto"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-color)',
          }}
        >
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-2 font-mono-meta text-[11px] uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
              <span>
                {drillMode === 'parade'
                  ? `02 · PARADE ROUTE (${
                      paradeConfig.routeStyle === 'oval'
                        ? 'SPORTS OVAL'
                        : paradeConfig.routeStyle === 'city-oval'
                        ? 'CITY STREET OVAL'
                        : 'CITY STREET'
                    })`
                  : `02 · ${VENUE_LABELS[venue.type]}`}
              </span>
              <span>·</span>
              <button
                onClick={() => setActiveStep('roster')}
                className="underline decoration-dotted underline-offset-4 hover:opacity-80 cursor-pointer flex items-center gap-1"
                style={{ color: 'var(--text-primary)' }}
              >
                <Users className="w-3 h-3" />
                {performers.length} Performers
              </button>
              <button
                onClick={() => {
                  if (sets[0]) useBandStore.getState().selectActiveSet(sets[0].id);
                  setActiveStep('roster');
                }}
                title="Add new band members (strictly switches to Set 1 · Opening so you place or Auto-Fill them from the start!)"
                className="px-2 py-0.5 rounded-full border text-[10px] font-extrabold cursor-pointer hover:border-[#E5482B] transition-colors"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              >
                + New Members
              </button>
            </div>

            {collisions.collidingIds.size === 0 ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3 h-3" />
                Clear Spacing
              </span>
            ) : (
              <button
                onClick={handleAutoFixCollisions}
                title="Click to gently spread overlapping performers apart"
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/35 hover:bg-red-500 hover:text-white transition-colors cursor-pointer"
              >
                <AlertTriangle className="w-3 h-3" />
                <span>{collisions.collidingIds.size} Spacing Alerts · Auto-Fix</span>
              </button>
            )}

            {/* 1-Click Whole-Show Competition Health Audit (Showdown Pro Only) */}
            {drillMode !== 'parade' && studioComplexity === 'pro' && (
              <button
                onClick={() => setShowHealthModal(true)}
                title="Run a full competition readiness audit across EVERY Set in your show!"
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>🩺 Show Health</span>
              </button>
            )}

            {/* Live 8-to-5 Step-Size / Sprint Realism Alert */}
            {strideStats.impossibleIds.length > 0 && (
              <button
                onClick={() => setSelectedPerformers(strideStats.impossibleIds)}
                title="These players have a stride faster than 5.5-to-5 (impossible sprint!). Click to select them and shorten their move or increase Set counts."
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/40 hover:bg-rose-500 hover:text-white transition-colors cursor-pointer"
              >
                <AlertTriangle className="w-3 h-3" />
                <span>{strideStats.impossibleIds.length} Sprint Alert{strideStats.impossibleIds.length > 1 ? 's' : ''}</span>
              </button>
            )}

            {/* Rehearsal Absent-Hole Indicator Pill */}
            {(() => {
              const absentIds = performers.filter((p) => p.isAbsent).map((p) => p.id);
              if (absentIds.length === 0) return null;
              return (
                <button
                  onClick={() => setSelectedPerformers(absentIds)}
                  title="Students marked Absent today (shown as dashed HOLE markers). Click to select them."
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/40 hover:bg-amber-500 hover:text-black transition-colors cursor-pointer"
                >
                  <span>{absentIds.length} Absent Hole{absentIds.length > 1 ? 's' : ''}</span>
                </button>
              );
            })()}

            {/* Live Active-Set Auto-Save / Sync Remarks Pill */}
            {syncStatus.isOpening ? (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Editing {activeSet?.name ?? 'Set 1 · Opening'} (Auto-Saved)
              </span>
            ) : (
              <div className="relative">
                <button
                  onClick={() => setShowSyncPopover((v) => !v)}
                  title={`Movement sync compared to ${syncStatus.referenceName}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      syncStatus.unmovedIds.length === 0
                        ? 'rgba(16, 185, 129, 0.14)'
                        : 'rgba(245, 158, 11, 0.14)',
                    borderColor:
                      syncStatus.unmovedIds.length === 0
                        ? 'rgba(16, 185, 129, 0.35)'
                        : 'rgba(245, 158, 11, 0.45)',
                    color: syncStatus.unmovedIds.length === 0 ? '#059669' : '#d97706',
                  }}
                >
                  {syncStatus.unmovedIds.length === 0 ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {activeSet?.name}: All {syncStatus.movedIds.size} Done!
                      </span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-3 h-3" />
                      <span>
                        {activeSet?.name}: {syncStatus.movedIds.size} Moved · {syncStatus.unmovedIds.length} Waiting
                      </span>
                    </>
                  )}
                </button>

                {showSyncPopover && (
                  <div
                    className="absolute left-0 top-8 z-50 w-64 rounded-2xl border-2 p-3.5 shadow-xl space-y-2.5 text-xs"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono-meta text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                        SYNC VS {syncStatus.referenceName}
                      </span>
                      <button
                        onClick={() => setShowSyncPopover(false)}
                        className="p-0.5 rounded-full hover:bg-black/10 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 text-center">
                      <div className="p-2 rounded-xl bg-emerald-500/12 border border-emerald-500/25">
                        <div className="text-base font-extrabold text-emerald-600 dark:text-emerald-400">
                          {syncStatus.movedIds.size}
                        </div>
                        <div className="text-[10px] font-semibold">Already Moved</div>
                      </div>
                      <div className="p-2 rounded-xl bg-amber-500/12 border border-amber-500/25">
                        <div className="text-base font-extrabold text-amber-600 dark:text-amber-400">
                          {syncStatus.unmovedIds.length}
                        </div>
                        <div className="text-[10px] font-semibold">Not Moved Yet</div>
                      </div>
                    </div>

                    <label className="flex items-center justify-between text-[11px] font-semibold cursor-pointer pt-1">
                      <span>Show Green ✓ Done Badges</span>
                      <input
                        type="checkbox"
                        checked={showDoneMarkers}
                        onChange={(e) => setShowDoneMarkers(e.target.checked)}
                        className="w-4 h-4 accent-[var(--accent-color)] cursor-pointer"
                      />
                    </label>

                    <label className="flex items-center justify-between text-[11px] font-semibold cursor-pointer">
                      <span>Show Green/Amber Ground Rings</span>
                      <input
                        type="checkbox"
                        checked={showSyncRings}
                        onChange={(e) => setShowSyncRings(e.target.checked)}
                        className="w-4 h-4 accent-[var(--accent-color)] cursor-pointer"
                      />
                    </label>

                    {syncStatus.movedIds.size > 0 && (
                      <button
                        onClick={() => {
                          resetPerformersToLastSet(Array.from(syncStatus.movedIds));
                          setShowSyncPopover(false);
                        }}
                        title={`Uncheck and reset all moved players back to ${syncStatus.referenceName}`}
                        className="w-full py-1.5 px-3 rounded-xl border text-[11px] font-bold text-red-500 border-red-500/35 hover:bg-red-500/10 cursor-pointer"
                      >
                        ↺ Reset All {syncStatus.movedIds.size} Back to {syncStatus.referenceName}
                      </button>
                    )}

                    {syncStatus.unmovedIds.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <button
                          onClick={() => {
                            setActiveQuickSection('all');
                            setSelectedPerformers(syncStatus.unmovedIds);
                            setShowSyncRings(true);
                            setShowSyncPopover(false);
                          }}
                          className="btn-tactile w-full py-1.5 px-3 rounded-xl border text-[11px] font-bold cursor-pointer"
                          style={{
                            backgroundColor: 'var(--accent-color)',
                            color: 'var(--accent-text)',
                            borderColor: 'var(--border-strong)',
                          }}
                        >
                          Select {syncStatus.unmovedIds.length} Waiting Players
                        </button>
                        <button
                          onClick={() => {
                            setPerformersAction(syncStatus.unmovedIds, 'Hold');
                            setShowSyncPopover(false);
                          }}
                          title="Mark remaining players as intentionally holding spot so this Set is 100% Done"
                          className="w-full py-1.5 px-3 rounded-xl border text-[11px] font-bold text-emerald-600 dark:text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/10 cursor-pointer"
                        >
                          ✓ Mark {syncStatus.unmovedIds.length} as Hold (Set Done)
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 1-Click Showdown ↔ Parade Roster Transfer right inside 02 Stage / 02 Parade Route! */}
            {performers.length > 0 && (
              <button
                type="button"
                onClick={async () => {
                  const targetMode = drillMode === 'parade' ? 'showdown' : 'parade';
                  const targetLabel = targetMode === 'parade' ? 'Street Parade' : 'Showdown Field';
                  const ok = await martsaGuard.confirm({
                    tag: 'ROSTER TRANSFER',
                    title: `Transfer all ${performers.length} players to ${targetLabel}?`,
                    description: `Copies every exact player (names, codes, avatars, genders, instruments, 3D uniforms & band logo) into a fresh ${targetLabel} drill. Your current "${showName}" drill stays safely saved in your library.`,
                    confirmLabel: `Transfer to ${targetLabel}`,
                    cancelLabel: 'Cancel',
                    tone: 'warning',
                  });
                  if (ok) {
                    transferRosterToMode(targetMode);
                  }
                }}
                title={
                  drillMode === 'parade'
                    ? `Copy all ${performers.length} exact players (names, codes, avatars, uniforms) into Showdown Field mode`
                    : `Copy all ${performers.length} exact players (names, codes, avatars, uniforms) into Street Parade mode`
                }
                className="px-2.5 py-0.5 rounded-full border text-[10px] font-extrabold tracking-wide cursor-pointer transition-colors hover:opacity-90"
                style={{
                  backgroundColor:
                    drillMode === 'parade'
                      ? 'rgba(14, 165, 233, 0.12)'
                      : 'rgba(245, 158, 11, 0.15)',
                  color: drillMode === 'parade' ? '#0284c7' : '#b45309',
                  borderColor:
                    drillMode === 'parade'
                      ? 'rgba(14, 165, 233, 0.45)'
                      : 'rgba(245, 158, 11, 0.5)',
                }}
              >
                {drillMode === 'parade' ? 'Transfer → Showdown' : 'Transfer → Parade'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Compact 3D / 2D Segmented Toggle */}
            <div
              className="flex items-center p-0.5 rounded-md border text-[10.5px] font-bold"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <button
                onClick={() => setStage3DMode(true)}
                className="px-2 py-0.5 rounded cursor-pointer transition-colors"
                style={{
                  backgroundColor: stage3DMode ? 'var(--accent-color)' : 'transparent',
                  color: stage3DMode ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                3D
              </button>
              <button
                onClick={() => setStage3DMode(false)}
                className="px-2 py-0.5 rounded cursor-pointer transition-colors"
                style={{
                  backgroundColor: !stage3DMode ? 'var(--text-primary)' : 'transparent',
                  color: !stage3DMode ? 'var(--bg-panel)' : 'var(--text-secondary)',
                }}
              >
                2D
              </button>
            </div>

            {/* Camera POV Dropdown */}
            <label
              className="flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-semibold"
              style={{
                backgroundColor: 'var(--bg-card)',
                borderColor: 'var(--border-color)',
              }}
              title="Change Camera POV (band keeps its facing direction)"
            >
              <Camera className="w-3 h-3" style={{ color: 'var(--text-secondary)' }} />
              <select
                value={cameraAngle}
                onChange={(e) => setCameraAngle(e.target.value as CameraAngleId)}
                className="bg-transparent outline-none cursor-pointer text-[10.5px] font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                {CAMERA_ANGLES.map((cam) => (
                  <option
                    key={cam.id}
                    value={cam.id}
                    style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                  >
                    {cam.label}
                  </option>
                ))}
              </select>
            </label>

            {/* Unified Display Popover (Lighting · Uniforms/Avatars/Codes/Names · Names & Codes Sheet) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowDisplayMenu((v) => !v)}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10.5px] font-bold cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: showDisplayMenu ? 'var(--accent-color)' : 'var(--bg-card)',
                  borderColor: showDisplayMenu ? 'var(--accent-color)' : 'var(--border-color)',
                  color: showDisplayMenu ? '#ffffff' : 'var(--text-primary)',
                }}
                title="Lighting, Node Display (Uniforms / Avatars / Codes / Names) & Names Sheet"
              >
                <ClipboardList className="w-3 h-3" />
                <span>View</span>
              </button>

              {showDisplayMenu && (
                <>
                  <div className="fixed inset-0 z-[55]" onClick={() => setShowDisplayMenu(false)} />
                  <div
                    className="fixed top-20 right-4 z-[60] w-60 rounded-md border p-2.5 space-y-2.5 shadow-2xl"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {stage3DMode && (
                      <div className="space-y-1">
                        <div className="font-mono-meta text-[9px] font-extrabold uppercase tracking-wider opacity-65">
                          3D LIGHTING
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {(
                            [
                              { id: 'golden', label: 'Golden' },
                              { id: 'midday', label: 'Midday' },
                              { id: 'night', label: 'Night' },
                            ] as Array<{ id: LightingMood; label: string }>
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setStageLightingMood(m.id)}
                              className="py-1 rounded border text-[10px] font-bold cursor-pointer"
                              style={{
                                backgroundColor: stageLightingMood === m.id ? 'var(--accent-color)' : 'var(--bg-card)',
                                borderColor: stageLightingMood === m.id ? 'var(--accent-color)' : 'var(--border-color)',
                                color: stageLightingMood === m.id ? '#ffffff' : 'var(--text-primary)',
                              }}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-1">
                      <div className="font-mono-meta text-[9px] font-extrabold uppercase tracking-wider opacity-65">
                        PERFORMER DISPLAY
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {(
                          [
                            ['uniform', 'Uniforms'],
                            ['avatar', 'Avatars'],
                            ['code', 'Codes'],
                            ['name', 'Names'],
                          ] as Array<[NodeDisplayMode, string]>
                        ).map(([mode, label]) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setNodeDisplayMode(mode)}
                            className="py-1 rounded border text-[10px] font-bold cursor-pointer"
                            style={{
                              backgroundColor: nodeDisplayMode === mode ? 'var(--accent-color)' : 'var(--bg-card)',
                              borderColor: nodeDisplayMode === mode ? 'var(--accent-color)' : 'var(--border-color)',
                              color: nodeDisplayMode === mode ? '#ffffff' : 'var(--text-primary)',
                            }}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowDisplayMenu(false);
                        setShowNamesModal(true);
                      }}
                      className="w-full py-1.5 px-2 rounded border text-[10.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:border-[#E5482B]"
                      style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-strong)' }}
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>Open Names &amp; Codes Sheet</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
        )}

        {/* Clean, Non-Redundant Parade Route Controls Strip (hidden in Focus Canvas Mode!) */}
        {drillMode === 'parade' && !focusCanvasMode && (
          <div
            className="px-3 py-1.5 border-b border-l-[3px] flex flex-wrap items-center gap-1.5 shrink-0 select-none"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-color)',
              borderLeftColor: '#f59e0b',
            }}
          >
            {/* Live Drum Major Parade March Commands (traverses City Oval, Sports Oval & City Street at real 8-to-5 BPM!) */}
            <div
              className="inline-flex rounded-lg border p-0.5 text-[10px] font-extrabold shrink-0"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'rgba(245,158,11,0.45)' }}
              title="Drum Major Parade Commands: march continuously around the Oval or Street at authentic 8-to-5 stride speed!"
            >
              {(
                [
                  { id: 'forward-march', label: '▶ Forward March', bg: '#10b981', fg: '#ffffff', whistle: 'forward-march' as const },
                  { id: 'half-step', label: '½ Half Step', bg: '#0ea5e9', fg: '#ffffff', whistle: 'attention' as const },
                  { id: 'mark-time', label: '↑ Mark Time', bg: '#f59e0b', fg: '#09090b', whistle: 'attention' as const },
                  { id: 'column-left', label: '↰ Col Left', bg: '#0284c7', fg: '#ffffff', whistle: 'turn' as const },
                  { id: 'column-right', label: '↱ Col Right', bg: '#0284c7', fg: '#ffffff', whistle: 'turn' as const },
                  { id: 'countermarch', label: '↺ Return', bg: '#8b5cf6', fg: '#ffffff', whistle: 'turn' as const },
                  { id: 'halt', label: '■ Halt', bg: '#ef4444', fg: '#ffffff', whistle: 'halt' as const },
                ] as Array<{
                  id: ParadeMarchCommand;
                  label: string;
                  bg: string;
                  fg: string;
                  whistle: 'attention' | 'forward-march' | 'salute' | 'turn' | 'halt';
                }>
              ).map((cmd) => {
                const active = paradeCommand === cmd.id;
                return (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={() => {
                      if (cmd.id !== paradeCommand) {
                        paradeCadence.playWhistle(cmd.whistle);
                      }
                      if (cmd.id === 'halt') {
                        if (
                          (paradeConfig.routeStyle === 'oval' || paradeConfig.routeStyle === 'city-oval') &&
                          Math.abs(paradeOffsetRef.current) > 0.5
                        ) {
                          const totalDelta = Math.round(paradeOffsetRef.current);
                          paradeOffsetRef.current = 0;
                          updateParadeConfig({
                            ovalOffsetYds: (paradeConfig.ovalOffsetYds ?? 0) + totalDelta,
                          });
                        } else {
                          paradeOffsetRef.current = 0;
                        }
                      } else if (cmd.id === 'column-left' || cmd.id === 'column-right' || cmd.id === 'countermarch') {
                        paradeOffsetRef.current = 0;
                      }
                      setParadeCommand(cmd.id);
                    }}
                    className="px-2 py-0.5 rounded-md cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active ? cmd.bg : 'transparent',
                      color: active ? cmd.fg : 'var(--text-secondary)',
                    }}
                  >
                    {cmd.label}
                  </button>
                );
              })}
            </div>

            {/* Built-In Street Drumline Cadence Beat */}
            <button
              type="button"
              onClick={() => setCadenceOn((v) => !v)}
              title="Play/Stop built-in Street Drumline Cadence synced to your exact Parade BPM!"
              className="px-2 py-0.5 rounded-lg border text-[10px] font-extrabold cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor: cadenceOn ? '#E5482B' : 'var(--bg-card)',
                color: cadenceOn ? '#ffffff' : 'var(--text-primary)',
                borderColor: cadenceOn ? '#b91c1c' : 'var(--border-color)',
              }}
            >
              {cadenceOn ? '■ Cadence ON' : '♪ Street Cadence'}
            </button>

            {/* 3 Parade Ground Styles: City Street · City Street Oval · Sports Oval */}
            <div
              className="inline-flex rounded-lg border p-0.5 text-[10px] font-extrabold shrink-0"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              {(
                [
                  { id: 'street', label: 'City Street', color: '#f59e0b', fg: '#09090b' },
                  { id: 'city-oval', label: 'City Oval', color: '#0ea5e9', fg: '#ffffff' },
                  { id: 'oval', label: 'Sports Oval', color: '#10b981', fg: '#ffffff' },
                ] as const
              ).map((rt) => {
                const active = (paradeConfig.routeStyle ?? 'street') === rt.id;
                return (
                  <button
                    key={rt.id}
                    type="button"
                    onClick={() => updateParadeConfig({ routeStyle: rt.id })}
                    className="px-2 py-0.5 rounded-md cursor-pointer transition-colors"
                    style={{
                      backgroundColor: active ? rt.color : 'transparent',
                      color: active ? rt.fg : 'var(--text-secondary)',
                    }}
                  >
                    {rt.label}
                  </button>
                );
              })}
            </div>

            {/* Custom Players Per Line Input (1–24) */}
            <div
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border text-[10px] font-bold shrink-0"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              title="Choose exactly how many players stand side-by-side per line (1–24)"
            >
              <span className="font-mono-meta text-[9.5px]" style={{ color: 'var(--text-secondary)' }}>
                Per Line
              </span>
              <button
                type="button"
                onClick={() =>
                  updateParadeConfig({ filesWide: Math.max(1, (paradeConfig.filesWide || 6) - 1) })
                }
                className="w-4 h-4 rounded border font-extrabold flex items-center justify-center cursor-pointer hover:border-amber-500"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
              >
                −
              </button>
              <input
                type="number"
                min={1}
                max={24}
                value={paradeConfig.filesWide}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(24, Math.floor(Number(e.target.value) || 1)));
                  updateParadeConfig({ filesWide: v });
                }}
                className="w-8 text-center font-mono-meta text-[11px] font-extrabold bg-transparent outline-none"
              />
              <button
                type="button"
                onClick={() =>
                  updateParadeConfig({ filesWide: Math.min(24, (paradeConfig.filesWide || 6) + 1) })
                }
                className="w-4 h-4 rounded border font-extrabold flex items-center justify-center cursor-pointer hover:border-amber-500"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
              >
                +
              </button>
            </div>

            {/* Rank Spacing */}
            <div
              className="inline-flex rounded-lg border p-0.5 text-[10px] font-bold shrink-0"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              {(['tight', 'normal', 'relaxed'] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => updateParadeConfig({ rankSpacing: sp })}
                  className="px-2 py-0.5 rounded-md capitalize cursor-pointer"
                  style={{
                    backgroundColor: paradeConfig.rankSpacing === sp ? 'var(--bg-panel)' : 'transparent',
                    color: paradeConfig.rankSpacing === sp ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {sp}
                </button>
              ))}
            </div>

            {/* Advance Around Oval Loop (shown on City Oval & Sports Oval) */}
            {(paradeConfig.routeStyle === 'oval' || paradeConfig.routeStyle === 'city-oval') && (
              <div
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-lg border text-[10px] font-bold shrink-0"
                style={{ backgroundColor: 'var(--bg-card)', borderColor: 'rgba(16,185,129,0.45)' }}
                title="March the entire parade block forward or backward around the Oval loop!"
              >
                <span className="font-mono-meta text-[9px] text-emerald-600 dark:text-emerald-400">
                  OVAL LOOP
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateParadeConfig({ ovalOffsetYds: (paradeConfig.ovalOffsetYds ?? 0) - 30 })
                  }
                  className="px-1.5 py-0.5 rounded border font-extrabold cursor-pointer hover:border-emerald-500"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  ◀ −30
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateParadeConfig({ ovalOffsetYds: (paradeConfig.ovalOffsetYds ?? 0) + 30 })
                  }
                  className="px-1.5 py-0.5 rounded border font-extrabold cursor-pointer hover:border-emerald-500 bg-emerald-600 text-white border-emerald-700"
                >
                  +30 ▶
                </button>
              </div>
            )}
          </div>
        )}

        {/* Main 2.5D Stadium Canvas Area (Duplicate Route Itinerary bar merged cleanly into bottom Sets strip!) */}
        <div ref={containerRef} className="relative flex-1 min-h-0 overflow-hidden">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={() => setHoveredPerformerId(null)}
            onContextMenu={handleContextMenu}
            onWheel={handleWheel}
            className="w-full h-full block touch-none"
            style={{
              cursor: isDrawingSnake
                ? 'crosshair'
                : isPanTool || isSpacePanning
                ? 'grab'
                : hoveredPerformerId
                ? 'pointer'
                : 'default',
            }}
          />

          {/* Mode-Isolated Left Studio Dock (hidden in Focus Canvas Mode!) */}
          {!focusCanvasMode && (drillMode === 'parade' ? <ParadeDock /> : <ChoreoDock />)}
          {!focusCanvasMode && <InspectorDrawer />}

          {focusCanvasMode && (
            <button
              type="button"
              onClick={() => setFocusCanvasMode(false)}
              className="absolute top-3 right-3 z-40 px-2.5 py-1 rounded-md border font-mono-meta text-[10px] font-extrabold uppercase tracking-wider shadow-lg cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              ESC · EXIT FOCUS
            </button>
          )}

          {/* Unplaced New Members Notifier Banner (appears when new band members are added mid-drill!) */}
          {(() => {
            const unplaced = performers.filter((p) => p.isUnplaced && !p.isStationary);
            if (unplaced.length === 0) return null;
            return (
              <div
                className="spring-pop absolute top-14 left-1/2 -translate-x-1/2 z-35 px-3.5 py-2 rounded-2xl border-2 shadow-xl flex flex-wrap items-center gap-2.5 text-xs font-bold select-none"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: '#f59e0b',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="text-amber-500 font-extrabold">
                  👋 {unplaced.length} New Member{unplaced.length === 1 ? '' : 's'} Unplaced
                </span>
                <span className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                  ({unplaced.slice(0, 4).map((p) => p.code).join(', ')}{unplaced.length > 4 ? '…' : ''}) — Drag onto field or:
                </span>
                {activeSetIndex > 0 && sets[0] && (
                  <button
                    onClick={() => useBandStore.getState().selectActiveSet(sets[0].id)}
                    title="Jump to Set 1 · Opening so you can place these new members from the start of the show"
                    className="btn-tactile px-2.5 py-1 rounded-full border text-[11px] font-extrabold cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    Go to Set 1
                  </button>
                )}
                <button
                  onClick={() => {
                    const count = autoFillUnplacedPerformers();
                    if (count > 0) setCaptureToast(`Auto-filled ${count} new member${count === 1 ? '' : 's'} into formation (synced from Set 1)!`);
                  }}
                  className="btn-tactile px-3 py-1 rounded-full text-[11px] font-extrabold cursor-pointer"
                  style={{ backgroundColor: '#10b981', color: '#ffffff' }}
                >
                  ✨ Auto-Fill Into Formation
                </button>
              </div>
            );
          })()}

          {/* Optional Live Sound Balance Strip (pinned bottom-right above dock — never covers left studio dock!) */}
          {showSoundCheck && performers.length > 0 && (() => {
            const report = analyzeSoundBalance(performers, instMap, venue);
            return (
              <div
                className="absolute bottom-16 right-3 z-30 max-w-[min(420px,88%)] px-3 py-1.5 rounded-lg border shadow-lg flex items-center gap-2 text-[11px] select-none"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <span
                  className="font-mono-meta text-[10px] font-extrabold px-2 py-0.5 rounded-md shrink-0"
                  style={{
                    backgroundColor: report.score >= 85 ? 'rgba(16,185,129,0.16)' : 'rgba(245,158,11,0.16)',
                    color: report.score >= 85 ? '#10b981' : '#d97706',
                  }}
                >
                  SOUND {report.score}/100
                </span>
                <span className="font-semibold truncate">{report.tips[0]}</span>
              </div>
            );
          })()}

          {/* Empty Drill Notice when no players are on the field yet */}
          {performers.length === 0 && <EmptyDrillCard context="stage" placement="floating" />}

          {/* Active "Click Anywhere on Field to Gather Selected Group" Banner */}
          {isPickingGatherSpot && selectedPerformerIds.length > 0 && (
            <div
              className="spring-pop absolute top-14 left-1/2 -translate-x-1/2 z-35 px-3.5 py-1.5 rounded-full border-2 shadow-xl flex items-center gap-2.5 text-xs font-bold select-none"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: '#10b981',
                color: 'var(--text-primary)',
              }}
            >
              <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                📍 Click ANY spot on the field to gather {selectedPerformerIds.length} players there as one group
              </span>
              <button
                type="button"
                onClick={() => setIsPickingGatherSpot(false)}
                className="px-2 py-0.5 rounded-full border text-[11px] font-bold text-rose-500 cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                Cancel
              </button>
            </div>
          )}

          {/* Active Follow Trail Floating Pill (when drawing an exact S-curve with the Leader!) */}
          {followTrailIds.length >= 2 && (
            <div
              className="spring-pop absolute top-14 left-1/2 -translate-x-1/2 z-35 px-3.5 py-1.5 rounded-full border-2 shadow-xl flex items-center gap-2.5 text-xs font-bold select-none"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: '#06b6d4',
                color: 'var(--text-primary)',
              }}
            >
              <span className="text-cyan-500 font-extrabold">
                Follow Trail ({followTrailIds.length}) — Drag cyan LEADER
              </span>
              <button
                onClick={() => reverseFollowTrail()}
                title="Swap which end is the cyan LEADER and which end is the amber TAIL"
                className="px-2 py-0.5 rounded-full border text-[11px] font-bold cursor-pointer hover:border-cyan-500"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                ⇄ Swap Leader/Tail
              </button>
              <button
                onClick={() => finishFollowTrail(false)}
                className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[11px] font-extrabold cursor-pointer"
              >
                ✓ Apply
              </button>
              <button
                onClick={() => finishFollowTrail(true)}
                title="Stop Follow Trail here and start the next Set so players can be assigned into independent drills"
                className="px-2.5 py-0.5 rounded-full bg-sky-600 text-white text-[11px] font-extrabold cursor-pointer"
              >
                🔓 Stop &amp; Free Band
              </button>
              <button
                onClick={() => cancelFollowTrail()}
                className="px-2.5 py-0.5 rounded-full border text-[11px] font-bold text-rose-500 cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                Revert
              </button>
            </div>
          )}

          {/* Clicked Marker Alignment Inspector Pill (shows who is On Line ✓ vs Slightly Off + 1-Click Snap!) */}
          {inspectedMarker && (() => {
            const near = performers.filter(
              (p) =>
                Math.abs((inspectedMarker.axis === 'x' ? p.x : p.y) - inspectedMarker.coord) <= 4.0
            );
            const onLineCount = near.filter(
              (p) =>
                Math.abs((inspectedMarker.axis === 'x' ? p.x : p.y) - inspectedMarker.coord) <= 0.65
            ).length;
            const offLineList = near.filter(
              (p) =>
                Math.abs((inspectedMarker.axis === 'x' ? p.x : p.y) - inspectedMarker.coord) > 0.65 &&
                !p.isStationary
            );
            return (
              <div
                className="absolute top-3 left-1/2 -translate-x-1/2 z-35 px-3.5 py-1.5 rounded-full border-2 shadow-xl flex items-center gap-2.5 text-xs font-bold select-none"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: '#06b6d4',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="text-cyan-500 font-extrabold">📏 {inspectedMarker.label}</span>
                <span className="text-emerald-500">{onLineCount} On Line ✓</span>
                {offLineList.length > 0 && (
                  <>
                    <span className="text-amber-500">{offLineList.length} Slightly Off</span>
                    <button
                      onClick={() => {
                        pushHistorySnapshot();
                        movePerformers(
                          offLineList.map((p) => ({
                            id: p.id,
                            x: inspectedMarker.axis === 'x' ? inspectedMarker.coord : p.x,
                            y: inspectedMarker.axis === 'y' ? inspectedMarker.coord : p.y,
                          }))
                        );
                        setCaptureToast(
                          `Aligned ${offLineList.length} player(s) directly onto ${inspectedMarker.label}!`
                        );
                      }}
                      className="px-2.5 py-0.5 rounded-full bg-cyan-500 text-black text-[11px] font-extrabold cursor-pointer hover:opacity-90"
                    >
                      Snap Near to Line
                    </button>
                  </>
                )}
                <button
                  onClick={() => setInspectedMarker(null)}
                  className="px-1.5 py-0.5 rounded-full border text-[10px] cursor-pointer hover:opacity-80"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  ✕
                </button>
              </div>
            );
          })()}

          {/* Pending Formation Confirmation Card (Prevents accidental Set overwrites!) */}
          {pendingFormation && (
            <div
              className="absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-2xl border-2 shadow-2xl flex flex-wrap items-center justify-center gap-2.5 select-none max-w-[92%]"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: '#f59e0b',
                boxShadow: '5px 6px 0px 0px #f59e0b',
                color: 'var(--text-primary)',
              }}
            >
              <div className="flex items-center gap-2 text-xs">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
                <span>
                  Previewing <strong>{pendingFormation.label}</strong> — save changes?
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    commitPendingFormation();
                    setCaptureToast(`Saved "${pendingFormation.label}" to ${activeSet?.name ?? 'Set'}`);
                  }}
                  className="btn-tactile px-3 py-1 rounded-full text-[11px] font-extrabold border bg-emerald-500 text-white cursor-pointer whitespace-nowrap"
                  style={{ borderColor: '#065f46' }}
                >
                  ✓ Save to {activeSet?.name ?? 'Set'}
                </button>
                <button
                  onClick={() => {
                    const created = commitPendingAsNewSet();
                    if (created) {
                      setCaptureToast(`Saved as new "${created.name}" (${activeSet?.name ?? 'previous Set'} kept safe!)`);
                    }
                  }}
                  className="btn-tactile px-3 py-1 rounded-full text-[11px] font-extrabold border cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--accent-color)',
                    color: 'var(--accent-text)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  + Save as Set {sets.length + 1}
                </button>
                <button
                  onClick={() => cancelPendingFormation()}
                  className="px-2.5 py-1 rounded-full text-[11px] font-bold border border-red-500/40 text-red-500 hover:bg-red-500/10 cursor-pointer whitespace-nowrap"
                >
                  ✕ Cancel
                </button>
              </div>
            </div>
          )}

          {/* Active Snake Drawing Banner OR Quick Delete Snake Path Pill */}
          {isDrawingSnake ? (
            <div
              className="absolute top-4 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-full border-2 shadow-lg flex items-center gap-2 text-xs font-bold"
              style={{
                backgroundColor: '#facc15',
                borderColor: '#18181b',
                color: '#09090b',
              }}
            >
              <Spline className="w-4 h-4" />
              <span>Drag on the turf to draw your Snake path (Esc to cancel)</span>
            </div>
          ) : (
            snakeChainIds.length >= 2 ? (
              <div
                className={`absolute ${
                  pendingFormation ? 'top-20' : 'top-14'
                } left-1/2 -translate-x-1/2 z-30 p-1 pl-3 rounded-full border-2 shadow-md flex items-center gap-1.5 text-xs font-bold select-none`}
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: '#10b981',
                  color: 'var(--text-primary)',
                }}
              >
                <Spline className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span className="whitespace-nowrap">
                  Snake ({snakeChainIds.length}) · Drag Green HEAD
                </span>
                <button
                  onClick={() => clearSnakeChain(false)}
                  title="Keep the new snake positions and disconnect the chain"
                  className="px-2.5 py-1 rounded-full bg-emerald-500 text-white text-[11px] font-extrabold cursor-pointer hover:brightness-110 whitespace-nowrap"
                >
                  ✓ Keep
                </button>
                <button
                  onClick={() => clearSnakeChain(true)}
                  title="Disconnect the snake AND return all players back to their original spots"
                  className="px-2.5 py-1 rounded-full border border-amber-500/45 text-amber-600 dark:text-amber-400 hover:bg-amber-500/15 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>↺ Disconnect &amp; Return</span>
                </button>
              </div>
            ) : (
              snakePath.length >= 2 &&
              !pendingFormation && (
                <div
                  className="absolute top-14 left-1/2 -translate-x-1/2 z-30 p-1 rounded-full border-2 shadow-md flex items-center gap-1 text-xs font-bold select-none"
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <button
                    onClick={() => {
                      undo();
                      setSnakePath([]);
                    }}
                    disabled={historyPast.length === 0}
                    title="Undo the snake movement AND remove the drawn line"
                    className="px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-35 hover:bg-amber-500/15 text-amber-600 dark:text-amber-400"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    <span>Undo Snake</span>
                  </button>
                  <span className="w-px h-4" style={{ backgroundColor: 'var(--border-color)' }} />
                  <button
                    onClick={() => setSnakePath([])}
                    title="Keep players where they are, just hide the golden line"
                    className="px-3 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-red-500/15 text-red-500"
                  >
                    <span>Delete Line Only</span>
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )
            )
          )}

          {/* Section Quick-Select Chips Strip (Top-Right inside canvas, with Solo Spotlight!) */}
          {presentSections.length > 0 && (
            <div
              className="glass-panel hidden lg:flex items-center gap-1 absolute top-4 right-4 z-20 p-1 rounded-xl select-none"
            >
              <button
                onClick={() => setSoloSectionMode((v) => !v)}
                title="Section Solo / Spotlight: dims all other sections so you can clean one section at a time!"
                className="px-2 py-1 rounded-lg text-[10px] font-mono-meta font-bold cursor-pointer transition-colors"
                style={{
                  backgroundColor: soloSectionMode ? 'var(--accent-color)' : 'transparent',
                  color: soloSectionMode ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                SOLO
              </button>
              <span className="w-px h-3.5" style={{ backgroundColor: 'var(--border-color)' }} />
              <button
                onClick={() => {
                  setActiveQuickSection('all');
                  selectByCategory('all');
                }}
                className="px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    activeQuickSection === 'all' && selectedPerformerIds.length === 0
                      ? 'var(--accent-color)'
                      : 'transparent',
                  color:
                    activeQuickSection === 'all' && selectedPerformerIds.length === 0
                      ? 'var(--accent-text)'
                      : 'var(--text-secondary)',
                }}
              >
                All ({performers.length})
              </button>
              {presentSections.map(([cat, count]) => {
                const isSelected = activeQuickSection === cat && selectedPerformerIds.length > 0;
                return (
                  <button
                    key={cat}
                    onClick={() => {
                      setActiveQuickSection(cat);
                      selectByCategory(cat);
                    }}
                    className="px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: isSelected ? SECTION_COLORS[cat] : 'transparent',
                      color: isSelected ? '#ffffff' : 'var(--text-primary)',
                    }}
                  >
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{
                        backgroundColor: isSelected ? '#ffffff' : SECTION_COLORS[cat],
                      }}
                    />
                    <span>{SECTION_LABELS[cat]}</span>
                    <span className="opacity-70">{count}</span>
                  </button>
                );
              })}

              {/* Custom Saved Named Squads (1-click select + delete) */}
              {customSquads.length > 0 && (
                <>
                  <span className="w-px h-4 mx-0.5" style={{ backgroundColor: 'var(--border-color)' }} />
                  {customSquads.map((sq) => {
                    const isSqActive =
                      selectedPerformerIds.length === sq.performerIds.length &&
                      sq.performerIds.every((id) => selectedPerformerIds.includes(id));
                    return (
                      <div
                        key={sq.id}
                        className="inline-flex items-center rounded-full text-[10px] font-extrabold transition-colors"
                        style={{
                          backgroundColor: isSqActive ? sq.color : sq.color + '22',
                          color: isSqActive ? '#ffffff' : 'var(--text-primary)',
                        }}
                      >
                        <button
                          onClick={() => {
                            setActiveQuickSection('all');
                            selectCustomSquad(sq.id);
                          }}
                          title={`Select custom squad "${sq.name}" (${sq.performerIds.length} players)`}
                          className="pl-2 pr-1 py-1 flex items-center gap-1 cursor-pointer"
                        >
                          <span>★ {sq.name}</span>
                          <span className="opacity-75">{sq.performerIds.length}</span>
                        </button>
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            const ok = await martsaGuard.confirm({
                              tag: 'DELETE SQUAD',
                              title: `Delete custom squad "${sq.name}"?`,
                              description: `Removes the saved squad shortcut (${sq.performerIds.length} players stay on the field).`,
                              tone: 'warning',
                              confirmLabel: 'Delete Squad',
                            });
                            if (!ok) return;
                            deleteCustomSquad(sq.id);
                            martsaGuard.notify({
                              tag: 'SQUAD REMOVED',
                              title: `Deleted squad "${sq.name}"`,
                              tone: 'warning',
                            });
                          }}
                          title={`Delete squad "${sq.name}"`}
                          className="pr-1.5 pl-0.5 py-1 opacity-60 hover:opacity-100 cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          )}

          {/* Flat Architectural Bottom Tool Strip (uniform h-9, single-line whitespace-nowrap buttons!) */}
          <div
            className="absolute bottom-2 left-1/2 -translate-x-1/2 h-9 flex items-center gap-0.5 px-1.5 rounded-md border shadow-md select-none whitespace-nowrap max-w-[96%]"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <button
              onClick={undo}
              disabled={historyPast.length === 0}
              title="Undo last formation, action, Hold mark, or Set change (Ctrl+Z)"
              className="h-7 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-30 hover:opacity-80 whitespace-nowrap shrink-0"
              style={{ color: 'var(--text-primary)' }}
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
            <button
              onClick={redo}
              disabled={historyFuture.length === 0}
              title="Redo (Ctrl+Y)"
              className="h-7 w-7 rounded flex items-center justify-center cursor-pointer disabled:opacity-30 hover:opacity-80 shrink-0"
              style={{ color: 'var(--text-primary)' }}
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>

            <span className="w-px h-4 mx-0.5 shrink-0" style={{ backgroundColor: 'var(--border-color)' }} />
            <button
              onClick={toggleSnapToGrid}
              title="Snap to Lines Only: players can only step strictly on the grid/yard lines"
              className="h-7 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor: snapToGrid ? 'var(--accent-color)' : 'transparent',
                color: snapToGrid ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              <Magnet className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Snap Lines</span>
            </button>

            {/* Unified Visual Layers Popover (Guides · Heatmap · Sound · Ghost · Facing) — cuts bottom-bar clutter! */}
            {(() => {
              const activeLayersCount =
                (showParadeGuides ? 1 : 0) +
                (showStepHeatmap ? 1 : 0) +
                (showSoundCheck ? 1 : 0) +
                (showGhostOnionSkin ? 1 : 0) +
                (showFacingArrows ? 1 : 0);
              return (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowLayersMenu((v) => !v)}
                    title="Visual Overlays: Alignment Guides, Step-Size Heatmap, Sound Check, Ghost Onion-Skin & Facing Arrows"
                    className="h-7 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    style={{
                      backgroundColor:
                        activeLayersCount > 0 || showLayersMenu ? '#0891b2' : 'transparent',
                      color:
                        activeLayersCount > 0 || showLayersMenu ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">
                      Layers{activeLayersCount > 0 ? ` (${activeLayersCount})` : ''}
                    </span>
                  </button>

                  {showLayersMenu && (
                    <>
                      <div
                        className="fixed inset-0 z-[55]"
                        onClick={() => setShowLayersMenu(false)}
                      />
                      <div
                        className="absolute bottom-11 left-0 z-[60] w-60 rounded-lg border p-2 space-y-1 shadow-2xl"
                        style={{
                          backgroundColor: 'var(--bg-panel)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <div
                          className="px-2 py-1 font-mono-meta text-[9px] font-extrabold uppercase tracking-wider border-b mb-1"
                          style={{ color: 'var(--text-secondary)', borderColor: 'var(--border-color)' }}
                        >
                          FIELD &amp; STREET OVERLAYS
                        </div>

                        {(
                          [
                            {
                              id: 'guides',
                              label: 'Alignment Guides',
                              hint: 'Amber files + Cyan ranks',
                              dot: '#22d3ee',
                              on: showParadeGuides,
                              toggle: () => setShowParadeGuides((v) => !v),
                            },
                            {
                              id: 'heatmap',
                              label: 'Step-Size Heatmap',
                              hint: '8-to-5 easy vs sprint paths',
                              dot: '#E5482B',
                              on: showStepHeatmap,
                              toggle: () => setShowStepHeatmap((v) => !v),
                            },
                            {
                              id: 'sound',
                              label: 'Sound Check Rings',
                              hint: 'Acoustic clusters & balance score',
                              dot: '#10b981',
                              on: showSoundCheck,
                              toggle: () => setShowSoundCheck((v) => !v),
                            },
                            {
                              id: 'ghost',
                              label: 'Ghost Onion-Skin',
                              hint: 'Prev & Next Set silhouettes',
                              dot: '#0284c7',
                              on: showGhostOnionSkin,
                              toggle: toggleGhostOnionSkin,
                            },
                            {
                              id: 'facing',
                              label: 'Facing Arrows',
                              hint: 'Foot direction indicators',
                              dot: '#f59e0b',
                              on: showFacingArrows,
                              toggle: toggleFacingArrows,
                            },
                          ] as const
                        ).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={item.toggle}
                            className="w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: item.dot }}
                              />
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold leading-tight">{item.label}</div>
                                <div className="text-[9.5px] opacity-65 truncate">{item.hint}</div>
                              </div>
                            </div>
                            <span
                              className="px-1.5 py-0.5 rounded font-mono-meta text-[9px] font-extrabold shrink-0"
                              style={{
                                backgroundColor: item.on ? item.dot : 'var(--bg-card)',
                                color: item.on ? '#ffffff' : 'var(--text-secondary)',
                              }}
                            >
                              {item.on ? 'ON' : 'OFF'}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {drillMode !== 'parade' && studioComplexity === 'pro' && (
              <button
                onClick={() => setSymmetryMirror((v) => !v)}
                title="Live Symmetry Mirror (Left ↔ Right): dragging any player on the left automatically mirrors their matching partner on the right side of the 50-yard line!"
                className="h-7 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: symmetryMirror ? '#0891b2' : 'transparent',
                  color: symmetryMirror ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Mirror</span>
              </button>
            )}

            <button
              onClick={() => setShowAttendance(true)}
              title="Rehearsal Attendance: mark absent students in 1 tap so their spot glows as an ABSENT HOLE on the field"
              className="h-7 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              style={{
                backgroundColor:
                  performers.some((p) => p.isAbsent) ? 'rgba(245,158,11,0.18)' : 'transparent',
                color: performers.some((p) => p.isAbsent) ? '#d97706' : 'var(--text-secondary)',
              }}
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">
                Attendance
                {performers.filter((p) => p.isAbsent).length > 0
                  ? ` (${performers.filter((p) => p.isAbsent).length})`
                  : ''}
              </span>
            </button>

            <button
              onClick={() => setShowResetWarning(true)}
              title="Reset current Set formation or entire show (opens confirmation card)"
              className="h-7 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer text-amber-600 dark:text-amber-400 hover:bg-amber-500/15 transition-colors whitespace-nowrap shrink-0"
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Reset</span>
            </button>

            {drillMode !== 'parade' && (
              <button
                onClick={() => addProp('backdrop')}
                title="Add a standing 3D Stage Wall prop"
                className="h-7 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-80 whitespace-nowrap shrink-0"
                style={{ color: 'var(--text-primary)' }}
              >
                <Box className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">+ Prop</span>
              </button>
            )}

            <span className="w-px h-4 mx-0.5 shrink-0" style={{ backgroundColor: 'var(--border-color)' }} />

            <button
              onClick={() => {
                setIsPanTool((p) => !p);
                setIsOrbitTool(false);
              }}
              title="Pan Camera (or hold Space + Drag)"
              className="h-7 w-7 rounded flex items-center justify-center cursor-pointer shrink-0"
              style={{
                backgroundColor: isPanTool ? 'var(--accent-color)' : 'transparent',
                color: isPanTool ? 'var(--accent-text)' : 'var(--text-primary)',
              }}
            >
              <Hand className="w-3.5 h-3.5" />
            </button>
            {stage3DMode && (
              <button
                onClick={() => {
                  setIsOrbitTool((o) => !o);
                  setIsPanTool(false);
                }}
                title="Orbit & Tilt 3D Camera (or hold Alt + Drag): drag Left/Right for side/portrait angle, Up/Down for low ground ↔ bird's-eye!"
                className="h-7 px-2 rounded text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: isOrbitTool ? 'var(--accent-color)' : 'transparent',
                  color: isOrbitTool ? '#ffffff' : 'var(--text-primary)',
                }}
              >
                <Orbit className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Orbit</span>
              </button>
            )}
            <button
              onClick={() => setCamera((c) => ({ ...c, zoom: Math.max(0.5, c.zoom / 1.18) }))}
              title="Zoom Out"
              className="p-1.5 rounded-full hover:opacity-70 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-meta text-[11px] font-semibold px-1 tabular-nums">
              {Math.round(camera.zoom * 100)}%
            </span>
            <button
              onClick={() => setCamera((c) => ({ ...c, zoom: Math.min(3.5, c.zoom * 1.2) }))}
              title="Zoom In (enlarges players, lines & names!)"
              className="p-1.5 rounded-full hover:opacity-70 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={resetCamera}
              title="Reset Camera View"
              className="px-1.5 py-1 rounded text-[10px] font-mono-meta font-bold hover:opacity-70 cursor-pointer"
            >
              1:1
            </button>
            <button
              type="button"
              onClick={() => setFocusCanvasMode((v) => !v)}
              title={focusCanvasMode ? 'Exit Focus Canvas (Esc / F)' : 'Focus Canvas Mode — Maximize 3D Stage (F)'}
              className="p-1 rounded cursor-pointer transition-colors"
              style={{
                backgroundColor: focusCanvasMode ? 'var(--accent-color)' : 'transparent',
                color: focusCanvasMode ? '#ffffff' : 'var(--text-primary)',
              }}
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Floating Capture Toast */}
          {captureToast && (
            <div
              className="absolute top-16 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-full border-2 shadow-lg flex items-center gap-2 text-xs font-bold"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: '#10b981',
                boxShadow: '4px 4px 0px 0px #10b981',
                color: 'var(--text-primary)',
              }}
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              <span>{captureToast}</span>
            </div>
          )}

          {/* Beginner-Friendly Floating Multi-Player Movement Bar (appears right when you select/drag players!) */}
          <SelectionMovementBar
            isPreviewingSelection={previewingPairIdx !== null}
            hasPreviousSet={activeSetIndex > 0}
            activeSetCounts={activeSet?.counts ?? 16}
            selectedWorstStride={selectedWorstStride}
            selectedMovedCount={
              selectedPerformerIds.filter((id) => syncStatus.movedIds.has(id)).length
            }
            onPreviewSelectionMove={() => {
              if (activeSetIndex > 0) {
                handlePreviewTransition(activeSetIndex - 1, activeSetIndex);
              }
            }}
            onStopPreview={handleStopTransitionPreview}
          />
        </div>

        {/* Unified Active-Set & Movement Strip right inside 02 Stage (hidden in Focus Canvas Mode!) */}
        {!focusCanvasMode && (
          <StageSetStrip
            previewingPairIdx={previewingPairIdx}
            onPreviewTransition={handlePreviewTransition}
            onStopPreview={handleStopTransitionPreview}
            onAddNextSet={() => {
              const created = addNextSet();
              setCaptureToast(`Created "${created.name}" — now editing & auto-saving!`);
            }}
          />
        )}
      </div>

      {/* Dedicated Bulk Names, Codes & Avatars Manager Modal */}
      <NamesCodesModal open={showNamesModal} onClose={() => setShowNamesModal(false)} />

      {/* Reset Confirmation Warning UI Card */}
      {showResetWarning && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          onClick={() => setShowResetWarning(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border-2 p-6 space-y-5 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: '#f59e0b',
              boxShadow: '6px 8px 0px 0px #f59e0b',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0 border border-amber-500/30">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <div className="font-mono-meta text-[10px] font-bold uppercase tracking-widest text-amber-500">
                  WARNING · CONFIRM RESET
                </div>
                <h3 className="font-extrabold text-lg leading-snug">
                  Reset {activeSet?.name ?? 'Current Set'}?
                </h3>
              </div>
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
                Choose whether to reset <strong style={{ color: 'var(--text-primary)' }}>only {activeSet?.name ?? 'this Set'}</strong> back into a default block (keeping all your other Sets safe), or wipe the entire show back to Set 1.
              </p>
              <p className="text-[11px] opacity-80">
                (Tip: You can always press <strong>Undo / Ctrl+Z</strong> afterwards!)
              </p>
            </div>

            <div className="space-y-2">
              <button
                onClick={() => {
                  setSnakePath([]);
                  arrangeAllInBlock();
                  setShowResetWarning(false);
                  setCaptureToast(`Reset ${activeSet?.name ?? 'Set'} to default block`);
                }}
                className="btn-tactile w-full py-2.5 px-4 rounded-full text-xs font-bold border-2 bg-amber-500 text-black cursor-pointer"
                style={{ borderColor: '#78350f' }}
              >
                Reset Only {activeSet?.name ?? 'Current Set'} (Keep Other Sets)
              </button>

              {sets.length > 1 && (
                <button
                  onClick={() => {
                    setSnakePath([]);
                    resetAllSetsToOpening();
                    setShowResetWarning(false);
                    setCaptureToast('Reset entire show back to Set 1 · Opening');
                  }}
                  className="w-full py-2 px-4 rounded-full text-xs font-bold border border-red-500/40 text-red-500 hover:bg-red-500/10 cursor-pointer"
                >
                  Reset Entire Show (Clear Sets 2–{sets.length})
                </button>
              )}

              <button
                onClick={() => setShowResetWarning(false)}
                className="w-full py-2 px-4 rounded-full text-xs font-semibold border cursor-pointer"
                style={{ borderColor: 'var(--border-color)' }}
              >
                Cancel — Keep My Formation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Whole-Show Competition Health & Readiness Audit Card */}
      {showHealthModal && (() => {
        const absentCount = performers.filter((p) => p.isAbsent).length;
        const pitCount = performers.filter((p) => p.isStationary).length;
        const setAudits = sets.map((s, idx) => {
          const hydrated: Performer[] = performers.map((p) => {
            const snap = s.performers.find((sp) => sp.id === p.id);
            return snap ? { ...p, x: snap.x, y: snap.y, facingAngle: snap.facingAngle } : p;
          });
          const col = detectCollisions(hydrated.filter((p) => !p.isStationary), props, 1.8);
          const crossings =
            idx > 0
              ? detectMidTransitionOverlaps(performers, sets[idx - 1], s, s.transitionStyle).length
              : 0;
          let sprints = 0;
          if (idx > 0) {
            const prevMap = new Map(sets[idx - 1].performers.map((sp) => [sp.id, sp]));
            for (const p of hydrated) {
              if (p.isStationary) continue;
              const st = computePerformerStride(p, prevMap.get(p.id), s.counts || 16);
              if (st.severity === 'impossible') sprints++;
            }
          }
          return {
            id: s.id,
            name: s.name,
            collisions: col.pairs.length,
            crossings,
            sprints,
            clean: col.pairs.length === 0 && crossings === 0 && sprints === 0,
          };
        });
        const totalIssues = setAudits.reduce((sum, a) => sum + a.collisions + a.crossings + a.sprints, 0);

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/18 backdrop-blur-sm"
            onClick={() => setShowHealthModal(false)}
          >
            <div
              className="w-full max-w-lg max-h-[85vh] rounded-3xl border-2 p-6 shadow-2xl flex flex-col gap-4 overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: totalIssues === 0 ? '#10b981' : '#f59e0b',
                boxShadow:
                  totalIssues === 0
                    ? '6px 6px 0px 0px #10b981'
                    : '6px 6px 0px 0px #f59e0b',
                color: 'var(--text-primary)',
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-wider text-emerald-500">
                    WHOLE-SHOW COMPETITION AUDIT
                  </div>
                  <h3 className="text-base font-extrabold">
                    {totalIssues === 0
                      ? '✓ Show is 100% Competition-Ready!'
                      : `${totalIssues} Issue(s) Found Across ${sets.length} Sets`}
                  </h3>
                </div>
                <button
                  onClick={() => setShowHealthModal(false)}
                  className="p-1.5 rounded-full border cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                <span className="px-2.5 py-1 rounded-full border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                  {performers.length} Total Players
                </span>
                <span className="px-2.5 py-1 rounded-full border" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
                  {pitCount} Stationary Pit
                </span>
                {absentCount > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 border border-amber-500/35">
                    {absentCount} Absent Hole(s)
                  </span>
                )}
              </div>

              <div className="overflow-y-auto space-y-2 pr-1">
                {setAudits.map((a) => (
                  <div
                    key={a.id}
                    className="p-3 rounded-2xl border flex items-center justify-between gap-2 text-xs"
                    style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
                  >
                    <div className="space-y-0.5">
                      <div className="font-extrabold">{a.name}</div>
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                        {a.clean ? (
                          <span className="text-emerald-500">✓ Clean Spacing · No Crossings · Safe Stride</span>
                        ) : (
                          <>
                            {a.collisions > 0 && <span className="text-rose-500">⚠ {a.collisions} Spacing</span>}
                            {a.crossings > 0 && <span className="text-amber-500">⚠ {a.crossings} Crossings</span>}
                            {a.sprints > 0 && <span className="text-rose-500">⚠ {a.sprints} Sprint(s)</span>}
                          </>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        useBandStore.getState().selectActiveSet(a.id);
                        setShowHealthModal(false);
                      }}
                      className="px-3 py-1 rounded-full border text-[11px] font-bold cursor-pointer hover:opacity-80 shrink-0"
                      style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-strong)' }}
                    >
                      Inspect
                    </button>
                  </div>
                ))}
              </div>

              <div className="text-[11px] pt-1 border-t" style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}>
                <strong>Shortcuts:</strong> Arrow keys nudge selected players by 0.5 steps (<code>Shift+Arrow</code> = 2 steps) · <code>L</code> Lock/Pit · <code>Ctrl+Z</code> Undo · <code>Esc</code> Clear.
              </div>
            </div>
          </div>
        );
      })()}

      {/* Rehearsal Attendance & Absent Hole Slide-Over Drawer */}
      <AttendanceDrawer open={showAttendance} onClose={() => setShowAttendance(false)} />

      {/* Right-Click Performer Context Menu */}
      {contextMenu && (
        <PerformerContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          targetPerformers={performers.filter((p) => contextMenu.targetIds.includes(p.id))}
          clickedPerformerId={contextMenu.clickedId}
          movedIds={syncStatus.movedIds}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  );
};
