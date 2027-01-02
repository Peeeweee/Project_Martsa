import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  Repeat,
  Video,
  Square,
  Music,
  Volume2,
  VolumeX,
  Download,
  Upload,
  Camera,
  Clock,
  FileText,
  Layers,
  Mic,
  Columns2,
  ClipboardList,
  X,
  Printer,
  ChevronDown,
  Maximize2,
  Minimize2,
  Orbit,
  ZoomIn,
  ZoomOut,
  UserCheck,
} from 'lucide-react';
import { AttendanceDrawer } from './AttendanceDrawer';
import { JiggyCamera3DIcon, JiggyExportIcon, JiggyTempoIcon } from './JiggyIcons';
import { drawTimeline3DRealView } from '../utils/firstPerson3D';
import {
  getSharedShowAudio,
  loadSharedShowAudio,
  pauseSharedAudio,
  playSharedAudio,
  seekSharedAudio,
  subscribeSharedShowAudio,
} from '../utils/showAudio';
import { AudioTimelineTrack } from './AudioTimelineTrack';
import { MusicStudioModal } from './MusicStudioModal';
import type { LightingMood } from '../three/BandScene3D';
import { useBandStore } from '../store/useBandStore';
import { EmptyDrillCard } from './EmptyDrillCard';
import { FIELD_THEMES } from '../data/themes';
import { SECTION_COLORS, SECTION_LABELS } from '../data/instruments';
import {
  drawArenaBackdrop,
  drawPerformerSprite,
  drawProjectedVenue,
  drawPropObject,
  drawSyncAndActionBadges,
  getCameraDepth,
  type ViewportTransform,
} from '../utils/stadiumRenderer';
import { interpolatePerformersAcrossShow } from '../utils/transitions';
import { applyParadeSaluteZone, computeLiveParadeTraversal } from '../utils/paradeFormations';
import { paradeCadence } from '../utils/paradeCadence';

const DirectorPacketModal = lazy(() =>
  import('./DirectorPacketModal').then((m) => ({ default: m.DirectorPacketModal }))
);
import type {
  CameraAngleId,
  Performer,
  PropObject,
  SectionCategory,
  TransitionStyle,
} from '../types/band';

const CAMERA_ANGLES: Array<{ id: CameraAngleId; label: string }> = [
  { id: 'front-press', label: 'Front Press' },
  { id: 'high-bleachers', label: 'High Bleachers' },
  { id: 'back-field', label: 'Back Field' },
  { id: 'left-sideline', label: 'Left Side' },
  { id: 'right-sideline', label: 'Right Side' },
  { id: 'top-down', label: 'Top-Down' },
];

const STYLE_LABELS: Record<TransitionStyle, string> = {
  straight: 'Straight',
  systematic: 'Systematic 90°',
  arc: 'Curved Arc',
  snake: 'Snake Wave',
  ripple: 'Ripple Peel',
  pinwheel: 'Pinwheel Spin',
};

interface TimelineSegment {
  setIndex: number;
  setId: string;
  startSec: number;
  moveEndSec: number; // end of transition into this set
  endSec: number;     // end of hold on this set
  moveDur: number;
  holdDur: number;
}

export const TimelinePage: React.FC = () => {
  const {
    showName,
    bandName,
    drillMode,
    studioComplexity,
    paradeConfig,
    bandLogoUrl,
    flagImageUrl,
    backdropImageUrl,
    sets,
    customSquads,
    performers,
    props,
    instruments,
    venue,
    viewMode,
    cameraAngle,
    setCameraAngle,
    fieldTheme,
    uniformColors,
    nodeDisplayMode,
    showFacingArrows,
    updateSet,
    selectActiveSet,
    selectByCategory,
    selectCustomSquad,
    setActiveStep,
  } = useBandStore();

  const [showSectionLanes, setShowSectionLanes] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [showDirectorPacket, setShowDirectorPacket] = useState(false);
  const [showAttendance, setShowAttendance] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showMusicModal, setShowMusicModal] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 960, height: 380 });

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [loop, setLoop] = useState(false);
  const [speed, setSpeed] = useState<0.5 | 1 | 1.5>(1);
  const [selectedSetIdx, setSelectedSetIdx] = useState(0);
  const [timingUnit, setTimingUnit] = useState<'counts' | 'seconds'>('counts');

  // Metronome, Custom Metronome BPM, Voice Caller, Tap-Tempo, Split-Screen & Production Sheet
  const [metronomeOn, setMetronomeOn] = useState(false);
  const activeDrillBpm =
    drillMode === 'parade'
      ? (paradeConfig.cadenceBpm || sets[0]?.bpm || 120)
      : (sets[0]?.bpm || 120);
  const [customMetronomeBpm, setCustomMetronomeBpm] = useState<number | null>(null);
  const metronomeBpm = customMetronomeBpm ?? activeDrillBpm;
  const setMetronomeBpm = (bpm: number) => setCustomMetronomeBpm(bpm);
  const [voiceCallerOn, setVoiceCallerOn] = useState(false);
  const [paradeCadenceOn, setParadeCadenceOn] = useState(false);
  const [whistleOn, setWhistleOn] = useState(true);
  const [countOffOn, setCountOffOn] = useState(false);
  const [countOffBeat, setCountOffBeat] = useState<number | null>(null);
  const countOffTimerRef = useRef<number | null>(null);
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const reelsCropRafRef = useRef<number>(0);
  const [splitScreen, setSplitScreen] = useState(false);
  const [realView3D, setRealView3D] = useState(true);
  const [directorCamOn, setDirectorCamOn] = useState(false);
  const [lightingMood, setLightingMood] = useState<LightingMood>('golden');
  const [orbitYaw3D, setOrbitYaw3D] = useState(0);
  const [orbitTilt3D, setOrbitTilt3D] = useState(1);
  const [autoOrbit3D, setAutoOrbit3D] = useState(false);
  const [paradeFollowCam, setParadeFollowCam] = useState(true);
  const [timelineZoom, setTimelineZoom] = useState(1);
  const orbitDragRef = useRef<{ active: boolean; startX: number; startY: number; startYaw: number; startTilt: number }>({
    active: false,
    startX: 0,
    startY: 0,
    startYaw: 0,
    startTilt: 1,
  });
  const [showProductionSheet, setShowProductionSheet] = useState(false);
  const [tappedBpm, setTappedBpm] = useState<number | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const lastSpokenSetRef = useRef<number>(-1);
  const [audioName, setAudioName] = useState<string | null>(() => getSharedShowAudio().fileName);
  const audioRef = useRef<HTMLAudioElement | null>(getSharedShowAudio().audio);

  // Stay synced whenever music is loaded/changed from 02 Stage, Persis Showdown, or CapCut track
  useEffect(() => {
    const sync = () => {
      const shared = getSharedShowAudio();
      audioRef.current = shared.audio;
      setAudioName(shared.fileName);
    };
    sync();
    return subscribeSharedShowAudio(sync);
  }, []);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const recordDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const mediaSrcMapRef = useRef<WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>>(
    new WeakMap()
  );
  const lastBeatRef = useRef<number>(-1);

  // Video recording (.webm)
  const [isRecording, setIsRecording] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // Sync built-in Drumline Street Cadence in 03 Street Sim when toggled ON!
  useEffect(() => {
    if (drillMode === 'parade' && paradeCadenceOn) {
      paradeCadence.start(metronomeBpm || 120);
    } else {
      paradeCadence.stop();
    }
    return () => paradeCadence.stop();
  }, [drillMode, paradeCadenceOn, metronomeBpm]);

  // Avatar cache
  const avatarCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const instMap = useMemo(
    () => new Map(instruments.map((i) => [i.id, i])),
    [instruments]
  );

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

  // Compute cumulative timeline segments across all Sets
  const { segments, totalDuration } = useMemo(() => {
    const segs: TimelineSegment[] = [];
    let cursor = 0;
    sets.forEach((s, idx) => {
      const moveDur = idx === 0 ? 0 : Math.max(0.5, s.durationSeconds || 8);
      const holdDur = Math.max(0, s.holdSeconds ?? 2);
      const startSec = cursor;
      const moveEndSec = startSec + moveDur;
      const endSec = moveEndSec + holdDur;
      segs.push({
        setIndex: idx,
        setId: s.id,
        startSec,
        moveEndSec,
        endSec,
        moveDur,
        holdDur,
      });
      cursor = endSec;
    });
    return { segments: segs, totalDuration: Math.max(1, cursor) };
  }, [sets]);

  // Observe canvas container resize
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

  // Subtle Web Audio API metronome click
  const playMetronomeClick = useCallback((accent: boolean) => {
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioContext();
      }
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = accent ? 1100 : 760;
      gain.gain.setValueAtTime(accent ? 0.14 : 0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      if (recordDestRef.current) {
        gain.connect(recordDestRef.current);
      }
      osc.start();
      osc.stop(ctx.currentTime + 0.06);
    } catch {
      // ignore if audio context blocked
    }
  }, []);

  // Compute frame performers & props at any timestamp `tSec`
  const computeFrameAt = useCallback(
    (tSec: number): { framePerformers: Performer[]; frameProps: PropObject[]; activeSeg: TimelineSegment | null } => {
      if (sets.length === 0 || segments.length === 0) {
        return { framePerformers: performers, frameProps: props, activeSeg: null };
      }

      const clamped = Math.max(0, Math.min(totalDuration, tSec));
      const seg =
        segments.find((s) => clamped <= s.endSec) ?? segments[segments.length - 1];
      const targetSet = sets[seg.setIndex];

      // Multi-set performer evaluator (supports Skip/Rejoin across Sets, Waypoints, Timing, Loops!)
      const { performers: evalPerfs } = interpolatePerformersAcrossShow(
        performers,
        sets,
        segments,
        clamped
      );

      // During transition from previous set -> targetSet (interpolate props)
      if (seg.setIndex > 0 && clamped < seg.moveEndSec && seg.moveDur > 0) {
        const prevSet = sets[seg.setIndex - 1];
        const frac = (clamped - seg.startSec) / seg.moveDur;
        const prevPropMap = new Map(prevSet.props.map((pr) => [pr.id, pr]));
        const nextPropMap = new Map(targetSet.props.map((pr) => [pr.id, pr]));
        const interpProps = props.map((pr) => {
          const a = prevPropMap.get(pr.id) ?? pr;
          const b = nextPropMap.get(pr.id) ?? pr;
          return {
            ...pr,
            x: a.x + (b.x - a.x) * frac,
            y: a.y + (b.y - a.y) * frac,
            rotation: a.rotation + (b.rotation - a.rotation) * frac,
          };
        });

        return { framePerformers: evalPerfs, frameProps: interpProps, activeSeg: seg };
      }

      // Holding on targetSet
      const prMap = new Map(targetSet.props.map((pr) => [pr.id, pr]));
      const heldProps = props.map((pr) => {
        const saved = prMap.get(pr.id);
        return saved ? { ...pr, x: saved.x, y: saved.y, rotation: saved.rotation } : pr;
      });

      return { framePerformers: evalPerfs, frameProps: heldProps, activeSeg: seg };
    },
    [sets, segments, totalDuration, performers, props]
  );

  // Draw the simulation canvas at `currentTime`
  const drawAtTime = useCallback(
    (tSec: number) => {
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
      const { framePerformers, frameProps, activeSeg } = computeFrameAt(tSec);

      const renderSceneInRect = (
        ox: number,
        oy: number,
        pw: number,
        ph: number,
        sceneVp: ViewportTransform,
        label?: string
      ) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(ox, oy, pw, ph);
        ctx.clip();
        ctx.translate(ox, oy);

        drawArenaBackdrop(ctx, pw, ph, theme.outsideBg);
        drawProjectedVenue(ctx, sceneVp, theme);

        type RenderItem =
          | { kind: 'performer'; depth: number; data: Performer }
          | { kind: 'prop'; depth: number; data: PropObject };

        const items: RenderItem[] = [
          ...framePerformers.map((p) => ({
            kind: 'performer' as const,
            depth: getCameraDepth(p.x, p.y, sceneVp),
            data: p,
          })),
          ...frameProps.map((pr) => ({
            kind: 'prop' as const,
            depth: getCameraDepth(pr.x, pr.y, sceneVp),
            data: pr,
          })),
        ];
        items.sort((a, b) => a.depth - b.depth);

        for (const item of items) {
          if (item.kind === 'prop') {
            drawPropObject(ctx, item.data, sceneVp, false);
          } else {
            const p = item.data;
            const img = p.avatarUrl ? avatarCacheRef.current.get(p.avatarUrl) : undefined;
            drawPerformerSprite(
              ctx,
              p,
              instMap.get(p.instrumentId),
              sceneVp,
              false,
              nodeDisplayMode,
              showFacingArrows,
              img,
              performers.length,
              uniformColors,
              tSec
            );
          }
        }

        drawSyncAndActionBadges(ctx, framePerformers, new Set(), false, sceneVp);

        if (label) {
          ctx.font = '800 10px ui-monospace, SFMono-Regular, monospace';
          const lw = ctx.measureText(label).width + 14;
          ctx.fillStyle = 'rgba(9, 9, 11, 0.78)';
          ctx.beginPath();
          ctx.roundRect(10, 10, lw, 20, 6);
          ctx.fill();
          ctx.fillStyle = '#38bdf8';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, 17, 20);
        }
        ctx.restore();
      };

      const activeBpm = activeSeg ? sets[activeSeg.setIndex]?.bpm || 120 : 120;
      const isBandMoving =
        isPlaying &&
        (drillMode === 'parade' ||
          Boolean(activeSeg && activeSeg.setIndex > 0 && tSec < activeSeg.moveEndSec && activeSeg.moveDur > 0));

      // In Street Parade mode:
      // - On Oval tracks: march smoothly around the closed oval loop.
      // - On City Street with Follow Lead ON: march continuously down the avenue (unless in Standstill Showstop)
      //   so ranks pass through the Judges Reviewing Stand & trigger the Rank-by-Rank Passing Review Salute Wave!
      const isParadeOval =
        drillMode === 'parade' &&
        (paradeConfig.routeStyle === 'oval' || paradeConfig.routeStyle === 'city-oval');
      const activeSetObj = activeSeg ? sets[activeSeg.setIndex] : undefined;
      const isShowstopSeg = activeSetObj?.paradeAudioMode === 'showstop';
      const marchSpeedYdsPerSec = (Math.max(60, paradeConfig.cadenceBpm || activeBpm) / 60) * 0.625;
      const rawSimPerformers =
        isParadeOval && tSec > 0.05
          ? computeLiveParadeTraversal(
              framePerformers,
              instMap,
              venue,
              paradeConfig,
              'forward-march',
              tSec * marchSpeedYdsPerSec
            )
          : drillMode === 'parade' && paradeFollowCam && !isShowstopSeg && tSec > 0.05
          ? (() => {
              const span = Math.max(40, venue.width - 12);
              const shift = ((tSec * marchSpeedYdsPerSec * 1.45) % span) - span * 0.35;
              return framePerformers.map((p) => {
                let nx = p.x + shift;
                while (nx > venue.width - 3) nx -= span;
                while (nx < 3) nx += span;
                return { ...p, x: Number(nx.toFixed(2)) };
              });
            })()
          : framePerformers;
      const saluteResult =
        drillMode === 'parade'
          ? applyParadeSaluteZone(rawSimPerformers, instMap, venue, paradeConfig)
          : { performers: rawSimPerformers, salutingCount: 0 };
      const simPerformers = saluteResult.performers;
      const salutingCount = saluteResult.salutingCount;
      const followYawOffset =
        drillMode === 'parade' && paradeFollowCam && !autoOrbit3D && tSec > 0.05
          ? Math.sin(tSec * 0.35) * 11
          : 0;
      const effectiveCameraAngle: CameraAngleId =
        directorCamOn && activeSeg && sets[activeSeg.setIndex]?.cameraAngle
          ? sets[activeSeg.setIndex].cameraAngle!
          : cameraAngle;

      if (splitScreen) {
        const hw = Math.floor(size.width / 2);
        if (realView3D) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, hw, size.height);
          ctx.clip();
          drawTimeline3DRealView(
            ctx,
            hw,
            size.height,
            effectiveCameraAngle,
            simPerformers,
            instMap,
            venue,
            fieldTheme,
            uniformColors,
            tSec,
            activeBpm,
            isBandMoving,
            lightingMood,
            autoOrbit3D ? orbitYaw3D + tSec * 14 : orbitYaw3D + followYawOffset,
            orbitTilt3D,
            timelineZoom,
            frameProps,
            bandLogoUrl,
            flagImageUrl,
            backdropImageUrl,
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
              : undefined
          );
          ctx.font = '800 10px ui-monospace, SFMono-Regular, monospace';
          ctx.fillStyle = 'rgba(9, 9, 11, 0.78)';
          ctx.beginPath();
          ctx.roundRect(10, 10, 128, 20, 6);
          ctx.fill();
          ctx.fillStyle = '#34d399';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText('3D REAL VIEW · LIVE', 17, 20);
          ctx.restore();
        } else {
          renderSceneInRect(
            0,
            0,
            hw,
            size.height,
            { ...vp, width: hw, height: size.height, viewMode: 'stadium-25d', cameraAngle: effectiveCameraAngle },
            'PRESS BOX · 2.5D'
          );
        }
        renderSceneInRect(
          hw,
          0,
          size.width - hw,
          size.height,
          { ...vp, width: size.width - hw, height: size.height, viewMode: 'top-down', cameraAngle: 'top-down' },
          'TOP-DOWN · BLUEPRINT'
        );
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(hw, 0);
        ctx.lineTo(hw, size.height);
        ctx.stroke();
      } else if (realView3D) {
        drawTimeline3DRealView(
          ctx,
          size.width,
          size.height,
          effectiveCameraAngle,
          simPerformers,
          instMap,
          venue,
          fieldTheme,
          uniformColors,
          tSec,
          activeBpm,
          isBandMoving,
          lightingMood,
          autoOrbit3D ? orbitYaw3D + tSec * 14 : orbitYaw3D,
          orbitTilt3D,
          timelineZoom,
          frameProps,
          bandLogoUrl,
          flagImageUrl,
          backdropImageUrl,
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
            : undefined
        );
      } else {
        renderSceneInRect(0, 0, size.width, size.height, {
          ...vp,
          cameraAngle: effectiveCameraAngle,
          viewMode: effectiveCameraAngle === 'top-down' ? 'top-down' : 'stadium-25d',
          zoom: timelineZoom,
        });
      }

      // Live Band Director HUD: Set Name · Measure · Count / Total · BPM (baked into recorded .webm!)
      if (activeSeg) {
        const s = sets[activeSeg.setIndex];
        const bpm = s.bpm || 120;
        const totalBeatsSoFar = Math.floor(tSec * (bpm / 60));
        const measureNum = Math.floor(totalBeatsSoFar / 4) + 1;
        const beatInMeasure = (totalBeatsSoFar % 4) + 1;

        let countTag = 'HOLD';
        if (activeSeg.setIndex > 0 && tSec < activeSeg.moveEndSec && activeSeg.moveDur > 0) {
          const frac = Math.max(0, Math.min(1, (tSec - activeSeg.startSec) / activeSeg.moveDur));
          const ct = Math.min(s.counts || 16, Math.max(1, Math.floor(frac * (s.counts || 16)) + 1));
          countTag = `CT ${ct}/${s.counts || 16}`;
        }

        const audioModeTag =
          drillMode === 'parade' && s.paradeAudioMode
            ? s.paradeAudioMode === 'cadence'
              ? '  ·  🥁 CADENCE (REST BRASS)'
              : s.paradeAudioMode === 'rolloff'
              ? '  ·  ⚡ 4-CT ROLL-OFF'
              : s.paradeAudioMode === 'showstop'
              ? '  ·  🕺 SHOWSTOP'
              : '  ·  🎺 PARADE SONG'
            : '';
        const hudText = `${s.name}  ·  M.${measureNum} (B${beatInMeasure})  ·  ${countTag}  ·  ${bpm} BPM  ·  ${tSec.toFixed(1)}s${audioModeTag}`;
        ctx.font = '700 11px ui-monospace, SFMono-Regular, monospace';
        const hudW = Math.max(240, ctx.measureText(hudText).width + 26);

        ctx.fillStyle = 'rgba(9, 9, 11, 0.78)';
        ctx.beginPath();
        ctx.roundRect(14, 14, hudW, 28, 999);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(hudText, 27, 28);

        if (drillMode === 'parade' && salutingCount > 0) {
          const saluteLabel = `★ PASSING REVIEW WAVE · ${salutingCount} SALUTING JUDGES`;
          ctx.font = '800 10px ui-monospace, SFMono-Regular, monospace';
          const sw = ctx.measureText(saluteLabel).width + 22;
          ctx.fillStyle = '#09090b';
          ctx.beginPath();
          ctx.roundRect(14, 48, sw, 22, 6);
          ctx.fill();
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.fillStyle = '#fbbf24';
          ctx.fillText(saluteLabel, 25, 59.5);
        }
      }
    },
    [
      size,
      fieldTheme,
      vp,
      computeFrameAt,
      instMap,
      splitScreen,
      realView3D,
      directorCamOn,
      lightingMood,
      orbitYaw3D,
      orbitTilt3D,
      autoOrbit3D,
      paradeFollowCam,
      timelineZoom,
      cameraAngle,
      venue,
      isPlaying,
      nodeDisplayMode,
      showFacingArrows,
      performers.length,
      uniformColors,
      sets,
      drillMode,
      paradeConfig,
      bandName,
      bandLogoUrl,
      flagImageUrl,
      backdropImageUrl,
    ]
  );

  // Redraw whenever scrubbed or resized
  useEffect(() => {
    drawAtTime(currentTime);
  }, [drawAtTime, currentTime]);

  // 60 FPS Playback Loop
  useEffect(() => {
    if (!isPlaying) {
      pauseSharedAudio();
      return;
    }

    playSharedAudio(currentTime, speed);

    let rafId = 0;
    let lastNow = performance.now();
    let tCursor = currentTime;

    const tick = (now: number) => {
      const dt = ((now - lastNow) / 1000) * speed;
      lastNow = now;
      tCursor += dt;

      // Metronome beat click + Offline Voice Count-Off & Set Cue Caller!
      const activeSeg = segments.find((s) => tCursor <= s.endSec) ?? segments[segments.length - 1];
      if (metronomeOn) {
        const bpm = Math.max(40, Math.min(240, metronomeBpm || sets[activeSeg?.setIndex ?? 0]?.bpm || 120));
        const beatNum = Math.floor(tCursor * (bpm / 60));
        if (beatNum !== lastBeatRef.current) {
          lastBeatRef.current = beatNum;
          playMetronomeClick(beatNum % 4 === 0);
        }
      }
      if (voiceCallerOn && activeSeg && activeSeg.setIndex !== lastSpokenSetRef.current) {
        lastSpokenSetRef.current = activeSeg.setIndex;
        const s = sets[activeSeg.setIndex];
        if (s && typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const phrase =
            activeSeg.setIndex === 0
              ? `5, 6, 7, 8! ${s.name}. ${s.notes || ''}`
              : `${s.name}! ${s.notes || ''}`;
          const utter = new SpeechSynthesisUtterance(phrase.trim());
          utter.rate = 1.12;
          window.speechSynthesis.speak(utter);
        }
      }

      if (tCursor >= totalDuration) {
        if (isRecording) {
          tCursor = totalDuration;
          setCurrentTime(totalDuration);
          setIsPlaying(false);
          recorderRef.current?.stop();
          return;
        }
        if (loop) {
          tCursor = 0;
          if (audioRef.current) audioRef.current.currentTime = 0;
        } else {
          setCurrentTime(totalDuration);
          setIsPlaying(false);
          return;
        }
      }

      setCurrentTime(tCursor);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, speed, loop, totalDuration, metronomeOn, metronomeBpm, voiceCallerOn, isRecording]);

  // Video Recording (.webm) via MediaRecorder API — Supports 16:9 Widescreen AND 9:16 TikTok/Reels Vertical Crop!
  const handleToggleRecord = () => {
    if (isRecording) {
      if (reelsCropRafRef.current) cancelAnimationFrame(reelsCropRafRef.current);
      recorderRef.current?.stop();
      setIsRecording(false);
      setIsPlaying(false);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') return;

    let captureCanvas: HTMLCanvasElement = canvas;
    if (videoAspect === '9:16') {
      // Create a crisp 720x1280 vertical Reels/TikTok crop stream from the live 3D canvas!
      const reelsCanvas = document.createElement('canvas');
      reelsCanvas.width = 720;
      reelsCanvas.height = 1280;
      const rctx = reelsCanvas.getContext('2d');
      const pumpFrame = () => {
        if (rctx && canvas.width > 0 && canvas.height > 0) {
          const srcH = canvas.height;
          const srcW = Math.min(canvas.width, Math.round(srcH * (9 / 16)));
          const sx = Math.max(0, Math.round((canvas.width - srcW) / 2));
          rctx.fillStyle = '#09090b';
          rctx.fillRect(0, 0, 720, 1280);
          rctx.drawImage(canvas, sx, 0, srcW, srcH, 0, 0, 720, 1280);
        }
        reelsCropRafRef.current = requestAnimationFrame(pumpFrame);
      };
      reelsCropRafRef.current = requestAnimationFrame(pumpFrame);
      captureCanvas = reelsCanvas;
    }

    const videoStream = captureCanvas.captureStream(30);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

    // Mix uploaded MP3/WAV song & built-in BPM Metronome directly into the exported .webm!
    if (audioRef.current || metronomeOn) {
      try {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioContext();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const dest = ctx.createMediaStreamDestination();
        recordDestRef.current = dest;

        if (audioRef.current) {
          let srcNode = mediaSrcMapRef.current.get(audioRef.current);
          if (!srcNode) {
            srcNode = ctx.createMediaElementSource(audioRef.current);
            mediaSrcMapRef.current.set(audioRef.current, srcNode);
            srcNode.connect(ctx.destination);
          }
          srcNode.connect(dest);
        }
        tracks.push(...dest.stream.getAudioTracks());
      } catch {
        recordDestRef.current = null;
      }
    }

    const combinedStream = new MediaStream(tracks);
    const hasAudio = combinedStream.getAudioTracks().length > 0;
    const mimeType =
      hasAudio && MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';

    const recorder = new MediaRecorder(combinedStream, { mimeType });
    recordedChunksRef.current = [];

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      if (reelsCropRafRef.current) cancelAnimationFrame(reelsCropRafRef.current);
      recordDestRef.current = null;
      const blob = new Blob(recordedChunksRef.current, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const suffix = videoAspect === '9:16' ? '-reels-9x16' : '';
      a.download = `${showName.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'martsa-show'}${suffix}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setIsRecording(false);
    };

    recorderRef.current = recorder;
    setCurrentTime(0);
    setIsRecording(true);
    recorder.start();
    setIsPlaying(true);
  };

  // Upload MP3/WAV Music Track & decode real visual Audio Waveform peaks (shared with 02 Stage!)
  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const sharedAudio = loadSharedShowAudio(file);
    audioRef.current = sharedAudio;
    setAudioName(file.name);
  };

  // Export & Import JSON Show File
  const handleExportJSON = () => {
    const state = useBandStore.getState();
    const payload = {
      version: 2,
      showName: state.showName,
      venue: state.venue,
      uniformColors: state.uniformColors,
      instruments: state.instruments,
      performers: state.performers,
      props: state.props,
      sets: state.sets,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${state.showName.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'martsa-show'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && Array.isArray(parsed.performers) && Array.isArray(parsed.sets)) {
          useBandStore.setState({
            showName: parsed.showName ?? 'Imported Show',
            venue: parsed.venue ?? venue,
            uniformColors: parsed.uniformColors ?? uniformColors,
            instruments: parsed.instruments ?? instruments,
            performers: parsed.performers,
            props: parsed.props ?? [],
            sets: parsed.sets,
            activeSetId: parsed.sets[0]?.id ?? 'set_opening',
          });
          setCurrentTime(0);
        }
      } catch (err) {
        console.error('Failed to import show JSON:', err);
      }
    };
    reader.readAsText(file);
    if (jsonInputRef.current) jsonInputRef.current.value = '';
  };

  const activeEditSet = sets[selectedSetIdx] ?? sets[0];

  const handleCountsOrBpmChange = (counts: number, bpm: number) => {
    if (!activeEditSet) return;
    const safeCounts = Math.max(1, Math.min(256, counts));
    const safeBpm = Math.max(40, Math.min(240, bpm));
    const seconds = Number(((safeCounts / safeBpm) * 60).toFixed(1));
    updateSet(activeEditSet.id, { counts: safeCounts, bpm: safeBpm, durationSeconds: seconds });
  };

  // Spacebar / Click Tap-Tempo auto-detects exact BPM from rolling taps and updates the active Set!
  const handleTapTempo = () => {
    const now = performance.now();
    const taps = tapTimesRef.current;
    if (taps.length > 0 && now - taps[taps.length - 1] > 2200) {
      tapTimesRef.current = [now];
      setTappedBpm(null);
      return;
    }
    const nextTaps = [...taps, now].slice(-8);
    tapTimesRef.current = nextTaps;
    if (nextTaps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < nextTaps.length; i++) sum += nextTaps[i] - nextTaps[i - 1];
      const avgMs = sum / (nextTaps.length - 1);
      const bpm = Math.max(40, Math.min(240, Math.round(60000 / avgMs)));
      setTappedBpm(bpm);
      setMetronomeBpm(bpm);
      if (activeEditSet) {
        handleCountsOrBpmChange(activeEditSet.counts, bpm);
      }
    }
  };

  const handleSecondsChange = (seconds: number) => {
    if (!activeEditSet) return;
    const safeSec = Math.max(0.5, Math.min(120, seconds));
    const bpm = activeEditSet.bpm || 120;
    const counts = Math.max(1, Math.round((safeSec / 60) * bpm));
    updateSet(activeEditSet.id, { durationSeconds: safeSec, counts });
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden" style={{ backgroundColor: 'var(--bg-panel)' }}>
      <input ref={audioInputRef} type="file" accept="audio/*" onChange={handleAudioUpload} className="hidden" />
      <input ref={jsonInputRef} type="file" accept=".json" onChange={handleImportJSON} className="hidden" />

      {/* Flush Edge-to-Edge 3D Simulation Monitor */}
      <div
        className="flex-1 flex flex-col min-h-0 overflow-hidden border-b"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-color)',
        }}
      >
        {/* Simulation Top Bar */}
        <div
          className="px-4 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 select-none"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="flex items-center gap-2.5 font-mono-meta text-[11px] uppercase tracking-wider">
            <span style={{ color: 'var(--text-secondary)' }}>
              {drillMode === 'parade' ? '03 · STREET SIM' : '03 · SHOW SIMULATION'}
            </span>
            <span>·</span>
            <span className="font-bold">
              {currentTime.toFixed(1)}s / {totalDuration.toFixed(1)}s
            </span>
            {sets.length < 2 && (
              <button
                onClick={() => setActiveStep('stage')}
                className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-600 cursor-pointer"
              >
                + Add Set 2 on Stage to animate!
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            {/* Group 1: Camera & View */}
            <div
              className="flex items-center gap-0.5 p-0.5 rounded-full border shrink-0"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <label
                className="flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold"
                title={
                  directorCamOn && activeEditSet
                    ? `Editing camera angle for ${activeEditSet.name} (Per-Set Cam is ON)`
                    : 'Global camera angle for the entire show'
                }
              >
                <Camera
                  className="w-3.5 h-3.5"
                  style={{ color: directorCamOn ? '#10b981' : 'var(--text-secondary)' }}
                />
                {directorCamOn && activeEditSet && (
                  <span className="font-mono-meta text-[9px] font-extrabold uppercase text-emerald-600 dark:text-emerald-400">
                    S{selectedSetIdx + 1}:
                  </span>
                )}
                <select
                  value={
                    directorCamOn && activeEditSet
                      ? activeEditSet.cameraAngle ?? cameraAngle
                      : cameraAngle
                  }
                  onChange={(e) => {
                    const nextCam = e.target.value as CameraAngleId;
                    if (directorCamOn && activeEditSet) {
                      updateSet(activeEditSet.id, { cameraAngle: nextCam });
                    } else {
                      setCameraAngle(nextCam);
                    }
                  }}
                  className="bg-transparent outline-none cursor-pointer text-[11px] font-bold"
                >
                  {CAMERA_ANGLES.map((c) => (
                    <option key={c.id} value={c.id} style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <button
                onClick={() => setRealView3D((v) => !v)}
                title="True 3D Real View: realistic articulated human marchers, brass/percussion/lyre instruments, billowing silk flags & sun shadows!"
                className="px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                style={{
                  backgroundColor: realView3D ? 'var(--accent-color)' : 'transparent',
                  color: realView3D ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <JiggyCamera3DIcon size={14} />
                <span>3D Real View</span>
              </button>

              {performers.length === 0 && <EmptyDrillCard context="timeline" placement="floating" />}
          {realView3D && (
                <>
                  <button
                    onClick={() =>
                      setLightingMood((m) =>
                        m === 'golden' ? 'midday' : m === 'midday' ? 'night' : 'golden'
                      )
                    }
                    title="Cycle 3D Stadium Atmosphere: Golden Hour Sunset / Midday Sun / Friday Night Lights"
                    className="px-2 py-0.5 rounded-full text-[10px] font-mono-meta font-bold cursor-pointer hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    {lightingMood === 'golden'
                      ? '☀ Golden'
                      : lightingMood === 'midday'
                      ? '☀ Midday'
                      : '☾ Night'}
                  </button>

                  {drillMode === 'parade' && (
                    <button
                      type="button"
                      onClick={() => setParadeFollowCam((v) => !v)}
                      title="Follow Lead Camera: marches the corps continuously down the avenue through the Judges Reviewing Stand"
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: paradeFollowCam ? '#f59e0b' : 'transparent',
                        color: paradeFollowCam ? '#09090b' : 'var(--text-secondary)',
                      }}
                    >
                      <span>{paradeFollowCam ? '● Follow Lead' : 'Follow Lead'}</span>
                    </button>
                  )}

                  {studioComplexity === 'pro' && (
                    <>
                      <button
                        onClick={() => setAutoOrbit3D((v) => !v)}
                        title="360° Fly-Around Orbit: smoothly orbits 360° around the band during playback (or drag anywhere on the 3D field to look 360° + tilt!)"
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        style={{
                          backgroundColor: autoOrbit3D ? '#0284c7' : 'transparent',
                          color: autoOrbit3D ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        <Orbit className="w-3 h-3" />
                        <span className="hidden md:inline">360° Orbit</span>
                      </button>

                      <button
                        onClick={() => setDirectorCamOn((v) => !v)}
                        title={
                          directorCamOn
                            ? 'Per-Set Cam ON: each Set uses its own camera angle (pick any Set below, then change the camera dropdown on the left)'
                            : 'Per-Set Cam OFF: one camera for the whole show. Turn ON to switch camera angles per Set during playback & Record Video!'
                        }
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        style={{
                          backgroundColor: directorCamOn ? '#10b981' : 'transparent',
                          color: directorCamOn ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        <Camera className="w-3 h-3" />
                        <span className="hidden md:inline">Per-Set Cam</span>
                      </button>

                      {directorCamOn && sets.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const broadcastCycle: CameraAngleId[] = [
                              'front-press',
                              'high-bleachers',
                              'left-sideline',
                              'top-down',
                              'right-sideline',
                              'back-field',
                            ];
                            sets.forEach((s, idx) => {
                              const angle =
                                idx === 0 || idx === sets.length - 1
                                  ? 'front-press'
                                  : broadcastCycle[idx % broadcastCycle.length];
                              updateSet(s.id, { cameraAngle: angle });
                            });
                          }}
                          title="Auto-assign varied broadcast camera angles across all Sets for Record Video"
                          className="px-2 py-0.5 rounded-full text-[10px] font-extrabold cursor-pointer bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white transition-colors"
                        >
                          Auto-Mix
                        </button>
                      )}
                    </>
                  )}
                </>
              )}

              {studioComplexity === 'pro' && (
                <button
                  onClick={() => setSplitScreen((v) => !v)}
                  title="Split-Screen Mode: Press Box + Top-Down side-by-side"
                  className="px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: splitScreen ? '#10b981' : 'transparent',
                    color: splitScreen ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Split</span>
                </button>
              )}

              <button
                onClick={() => setCinemaMode((v) => !v)}
                title="Cinema Presentation Mode: expands the video preview to 90%+ of your screen!"
                className="px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                style={{
                  backgroundColor: cinemaMode ? 'var(--accent-color)' : 'transparent',
                  color: cinemaMode ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {cinemaMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span className="hidden md:inline">{cinemaMode ? 'Exit Cinema' : 'Cinema'}</span>
              </button>

              {/* Live Zoom Controls (works smoothly while the show is playing!) */}
              <div className="flex items-center gap-0.5 pl-1 border-l" style={{ borderColor: 'var(--border-color)' }}>
                <button
                  type="button"
                  onClick={() => setTimelineZoom((z) => Math.max(0.6, Number((z / 1.18).toFixed(2))))}
                  title="Zoom Out (or scroll mouse wheel on stage)"
                  className="p-1 rounded-full hover:opacity-75 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setTimelineZoom(1)}
                  title="Click to reset zoom to 100%"
                  className="font-mono-meta text-[10px] font-bold px-1 cursor-pointer tabular-nums"
                >
                  {Math.round(timelineZoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setTimelineZoom((z) => Math.min(2.8, Number((z * 1.18).toFixed(2))))}
                  title="Zoom In (works live while band is playing!)"
                  className="p-1 rounded-full hover:opacity-75 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Group 2: Audio & Tempo */}
            <div
              className="flex items-center gap-0.5 p-0.5 rounded-full border shrink-0"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <button
                onClick={() => setShowAttendance(true)}
                title="Rehearsal Attendance: toggle absent students into glowing ABSENT HOLE markers during playback"
                className="px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                style={{
                  backgroundColor: performers.some((p) => p.isAbsent)
                    ? 'rgba(245,158,11,0.18)'
                    : 'transparent',
                  color: performers.some((p) => p.isAbsent)
                    ? '#d97706'
                    : 'var(--text-secondary)',
                }}
              >
                <UserCheck className="w-3.5 h-3.5" />
                <span className="hidden md:inline">
                  Attendance
                  {performers.filter((p) => p.isAbsent).length > 0
                    ? ` (${performers.filter((p) => p.isAbsent).length})`
                    : ''}
                </span>
              </button>

              <button
                onClick={() => setShowMusicModal(true)}
                className="px-2 py-0.5 rounded-full text-[11px] font-semibold flex items-center gap-1 cursor-pointer hover:opacity-80"
                title="Open Show Audio Studio (Upload MP3/WAV, Paste YouTube/URL, or Built-in Rehearsal Track)"
              >
                <Music className="w-3.5 h-3.5 text-sky-500" />
                <span className="max-w-[96px] truncate">{audioName ?? 'Music'}</span>
              </button>

              <button
                onClick={handleTapTempo}
                title="Tap along with your music to auto-detect exact BPM for the selected Set!"
                className="px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: tappedBpm ? 'rgba(245, 158, 11, 0.16)' : 'transparent',
                  color: tappedBpm ? '#d97706' : 'var(--text-primary)',
                }}
              >
                <JiggyTempoIcon size={14} />
                <span>{tappedBpm ? `${tappedBpm} BPM` : 'Tap BPM'}</span>
              </button>

              <button
                onClick={() => {
                  setVoiceCallerOn((v) => !v);
                  lastSpokenSetRef.current = -1;
                }}
                title="Offline Voice Caller: calls out '5, 6, 7, 8!' and each Set cue aloud"
                className="px-2 py-0.5 rounded-full text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                style={{
                  backgroundColor: voiceCallerOn ? '#0284c7' : 'transparent',
                  color: voiceCallerOn ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <Mic className="w-3.5 h-3.5" />
                <span className="hidden md:inline">{voiceCallerOn ? 'Voice ON' : 'Voice'}</span>
              </button>

              {drillMode === 'parade' && (
                <>
                  <button
                    type="button"
                    onClick={() => setParadeCadenceOn((v) => !v)}
                    title="Play/Stop built-in Street Drumline Cadence (Snare + Bombo + Cymbal) synced to Parade BPM"
                    className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: paradeCadenceOn ? '#E5482B' : 'transparent',
                      color: paradeCadenceOn ? '#ffffff' : 'var(--text-primary)',
                    }}
                  >
                    {paradeCadenceOn ? '■ Cadence' : '♪ Cadence'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !whistleOn;
                      setWhistleOn(next);
                      if (next) paradeCadence.playWhistle('attention');
                    }}
                    title="Drum Major Whistle Cues: blow authentic pealess whistle signals (click to test!)"
                    className="px-2 py-0.5 rounded-full text-[10.5px] font-extrabold cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: whistleOn ? 'rgba(245, 158, 11, 0.2)' : 'transparent',
                      color: whistleOn ? '#d97706' : 'var(--text-secondary)',
                    }}
                  >
                    {whistleOn ? 'Whistle ON' : 'Whistle'}
                  </button>
                </>
              )}
            </div>

            {/* Group 3: Unified Export & Docs Menu + Record Video (strictly on 1 line!) */}
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="relative">
                <button
                  onClick={() => setShowExportMenu((v) => !v)}
                  className="px-2.5 py-1 rounded-full border text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:opacity-85 whitespace-nowrap"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <JiggyExportIcon size={13} />
                  <span>Export</span>
                  <ChevronDown className="w-3 h-3 opacity-70" />
                </button>

              {showExportMenu && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setShowExportMenu(false)} />
                  <div
                    className="absolute right-0 top-full mt-1.5 z-40 w-56 rounded-2xl border-2 p-1.5 shadow-xl space-y-1"
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        setShowDirectorPacket(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Drill Packet (PDF)</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        setShowProductionSheet(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-bold flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                    >
                      <ClipboardList className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      <span>Master Production Sheet</span>
                    </button>
                    <div className="my-1 border-t" style={{ borderColor: 'var(--border-color)' }} />
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        handleExportJSON();
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>Download .martsa JSON</span>
                    </button>
                    <button
                      onClick={() => {
                        setShowExportMenu(false);
                        jsonInputRef.current?.click();
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                      <span>Import .martsa JSON</span>
                    </button>
                  </div>
                </>
              )}
              </div>

              {/* 16:9 Widescreen vs 9:16 TikTok/Reels Vertical Export Toggle (Pro Mode) */}
              {studioComplexity === 'pro' && (
                <button
                  type="button"
                  onClick={() => setVideoAspect((v) => (v === '16:9' ? '9:16' : '16:9'))}
                  disabled={isRecording}
                  title="Switch Record Video format between 16:9 Widescreen and 9:16 Vertical TikTok/Reels!"
                  className="px-2 py-1 rounded-full border text-[10px] font-extrabold cursor-pointer whitespace-nowrap disabled:opacity-50"
                  style={{
                    backgroundColor: videoAspect === '9:16' ? '#ec4899' : 'var(--bg-card)',
                    color: videoAspect === '9:16' ? '#ffffff' : 'var(--text-primary)',
                    borderColor: videoAspect === '9:16' ? '#be185d' : 'var(--border-color)',
                  }}
                >
                  {videoAspect === '9:16' ? '9:16 Reels' : '16:9'}
                </button>
              )}

              {/* Record .webm Video */}
              <button
                onClick={handleToggleRecord}
                className="btn-tactile px-2.5 py-1 rounded-full border text-[11px] font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: isRecording ? '#ef4444' : 'var(--accent-color)',
                  color: '#ffffff',
                  borderColor: 'var(--border-strong)',
                }}
              >
                {isRecording ? <Square className="w-3 h-3" /> : <Video className="w-3 h-3" />}
                <span>{isRecording ? 'Stop & Save' : 'Record'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live 2.5D / 3D Real View Stadium Canvas (Drag anywhere in 3D Real View for full 360° Orbit + Vertical Tilt!) */}
        <div ref={containerRef} className="relative flex-1 min-h-0 overflow-hidden">
          {videoAspect === '9:16' && (
            <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
              <div
                className="h-full border-x-2 border-dashed border-pink-500/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.42)] flex items-start justify-center pt-2"
                style={{ aspectRatio: '9 / 16' }}
              >
                <span className="px-2 py-0.5 rounded-full bg-pink-600/90 text-white font-mono-meta text-[9px] font-extrabold uppercase tracking-wider">
                  9:16 REELS / TIKTOK CROP
                </span>
              </div>
            </div>
          )}
          {countOffBeat !== null && (
            <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/35">
              <div className="px-8 py-4 rounded-2xl border-2 border-amber-400 bg-zinc-950/90 text-center shadow-2xl">
                <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-widest text-amber-400">
                  COUNT-OFF · {metronomeBpm} BPM
                </div>
                <div className="font-display text-6xl font-black text-white tabular-nums leading-none mt-1">
                  {countOffBeat}
                </div>
              </div>
            </div>
          )}
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              if (!realView3D) return;
              orbitDragRef.current = {
                active: true,
                startX: e.clientX,
                startY: e.clientY,
                startYaw: orbitYaw3D,
                startTilt: orbitTilt3D,
              };
            }}
            onPointerMove={(e) => {
              if (!orbitDragRef.current.active) return;
              const dx = e.clientX - orbitDragRef.current.startX;
              const dy = e.clientY - orbitDragRef.current.startY;
              setOrbitYaw3D(orbitDragRef.current.startYaw + dx * 0.42);
              setOrbitTilt3D(Math.max(0.24, Math.min(1.9, orbitDragRef.current.startTilt + dy * 0.0045)));
            }}
            onPointerUp={() => {
              orbitDragRef.current.active = false;
            }}
            onPointerLeave={() => {
              orbitDragRef.current.active = false;
            }}
            onWheel={(e) => {
              e.preventDefault();
              const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
              setTimelineZoom((z) => Math.max(0.6, Math.min(2.8, Number((z * factor).toFixed(2)))));
            }}
            onDoubleClick={() => {
              if (realView3D) {
                setOrbitYaw3D(0);
                setOrbitTilt3D(1);
              }
              setTimelineZoom(1);
            }}
            className={`w-full h-full block ${realView3D ? 'cursor-grab active:cursor-grabbing' : ''}`}
          />
          {performers.length === 0 && <EmptyDrillCard context="timeline" placement="floating" />}
          {realView3D && (
            <div
              className="pointer-events-none absolute bottom-3 right-3 px-2.5 py-1 rounded-lg font-mono-meta text-[10px] glass-panel"
              style={{ color: 'var(--text-primary)' }}
            >
              Drag to Orbit 360° · Scroll to Zoom ({Math.round(timelineZoom * 100)}%) · Double-click to Reset
            </div>
          )}
        </div>
      </div>

      {/* Bottom Timeline Sequencer & Dual-Timer Editor (compacts to 1 slim transport row in Cinema Presentation Mode!) */}
      <div
        className={`rounded-2xl border shrink-0 shadow-sm select-none ${cinemaMode ? 'px-4 py-2.5' : 'p-3.5 space-y-2.5'}`}
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-color)',
        }}
      >
        {/* Transport Controls + Scrubber Bar */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                setIsPlaying(false);
                setCurrentTime(0);
              }}
              title="Restart Show"
              className="p-2 rounded-full border cursor-pointer"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                if (countOffTimerRef.current !== null) {
                  window.clearInterval(countOffTimerRef.current);
                  countOffTimerRef.current = null;
                  setCountOffBeat(null);
                  return;
                }
                if (isPlaying) {
                  setIsPlaying(false);
                  if (drillMode === 'parade' && whistleOn) paradeCadence.playWhistle('halt');
                  return;
                }
                if (currentTime >= totalDuration) setCurrentTime(0);
                if (!countOffOn) {
                  if (drillMode === 'parade' && whistleOn) paradeCadence.playWhistle('forward-march');
                  setIsPlaying(true);
                  return;
                }
                const beatMs = Math.round(60000 / Math.max(60, Math.min(200, metronomeBpm || 120)));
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
                    setIsPlaying(true);
                  }
                }, beatMs);
              }}
              className="btn-tactile px-4 py-2 rounded-full border-2 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent-color)',
                color: 'var(--accent-text)',
                borderColor: 'var(--border-strong)',
              }}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{countOffBeat !== null ? `Count ${countOffBeat}...` : isPlaying ? 'Pause' : 'Play Show'}</span>
            </button>
            <button
              type="button"
              onClick={() => setCountOffOn((v) => !v)}
              title="4-Count Rehearsal Count-Off (1 - 2 - 3 - 4!): plays 4 drumstick/whistle beats before playback starts"
              className="px-2.5 py-1.5 rounded-full border text-[10.5px] font-extrabold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: countOffOn ? '#f59e0b' : 'var(--bg-card)',
                color: countOffOn ? '#09090b' : 'var(--text-secondary)',
                borderColor: countOffOn ? '#d97706' : 'var(--border-color)',
              }}
            >
              {countOffOn ? '1-2-3-4 ON' : '1-2-3-4'}
            </button>
            <button
              onClick={() => setLoop((l) => !l)}
              title="Loop Show"
              className="p-2 rounded-full border cursor-pointer"
              style={{
                backgroundColor: loop ? 'var(--accent-color)' : 'var(--bg-card)',
                color: loop ? 'var(--accent-text)' : 'var(--text-secondary)',
                borderColor: 'var(--border-color)',
              }}
            >
              <Repeat className="w-4 h-4" />
            </button>
            <button
              onClick={() => setMetronomeOn((m) => !m)}
              title="Toggle Built-in BPM Metronome Click"
              className="p-2 rounded-full border cursor-pointer"
              style={{
                backgroundColor: metronomeOn ? 'var(--accent-color)' : 'var(--bg-card)',
                color: metronomeOn ? 'var(--accent-text)' : 'var(--text-secondary)',
                borderColor: 'var(--border-color)',
              }}
            >
              {metronomeOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            {/* Custom Metronome BPM Input + 1-Click Apply to All Sets */}
            <div
              className="flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-bold"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
              title="Set your own custom Metronome BPM (40–240)"
            >
              <span className="font-mono-meta text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                BPM
              </span>
              <input
                type="number"
                min={40}
                max={240}
                value={metronomeBpm}
                onChange={(e) => {
                  const next = Math.max(40, Math.min(240, Number(e.target.value) || 120));
                  setMetronomeBpm(next);
                  setTappedBpm(next);
                }}
                className="w-11 bg-transparent text-center font-mono-meta font-extrabold outline-none"
              />
              <button
                onClick={() => {
                  sets.forEach((s, idx) => {
                    if (idx === 0) return;
                    const sec = Number(((s.counts / metronomeBpm) * 60).toFixed(1));
                    updateSet(s.id, { bpm: metronomeBpm, durationSeconds: sec });
                  });
                }}
                title={`Apply ${metronomeBpm} BPM to all Sets in this show`}
                className="px-1.5 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500 hover:text-white cursor-pointer transition-colors"
              >
                All Sets
              </button>
            </div>
          </div>

          {/* Scrubber Slider */}
          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.05}
            value={currentTime}
            onChange={(e) => {
              setIsPlaying(false);
              setCurrentTime(Number(e.target.value));
            }}
            className="flex-1 min-w-[160px] accent-[var(--accent-color)] cursor-pointer"
          />

          {/* Speed Pills */}
          <div className="flex items-center gap-1 p-0.5 rounded-full border text-[11px] font-bold" style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}>
            {([0.5, 1, 1.5] as const).map((sp) => (
              <button
                key={sp}
                onClick={() => setSpeed(sp)}
                className="px-2 py-0.5 rounded-full cursor-pointer"
                style={{
                  backgroundColor: speed === sp ? 'var(--accent-color)' : 'transparent',
                  color: speed === sp ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                {sp}x
              </button>
            ))}
          </div>
        </div>

        {!cinemaMode && (
        <>
        {/* CapCut-Style Interactive Audio Waveform, Draggable Set Dividers, Beat Markers & Trim Offset */}
        {audioName && (
          <AudioTimelineTrack
            sets={sets}
            totalDuration={totalDuration}
            currentTime={currentTime}
            activeSetIdx={selectedSetIdx}
            onSeek={(t) => {
              setIsPlaying(false);
              setCurrentTime(t);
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
        )}

        <MusicStudioModal
          open={showMusicModal}
          onClose={() => setShowMusicModal(false)}
          sets={sets}
        />

        {/* Visual Timeline Track Blocks */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 flex-1">
            {segments.map((seg, idx) => {
              const s = sets[idx];
              const isSelected = selectedSetIdx === idx;
              const isNow = currentTime >= seg.startSec && currentTime <= seg.endSec;
              return (
                <button
                  key={s.id}
                  onClick={() => {
                    setSelectedSetIdx(idx);
                    setIsPlaying(false);
                    setCurrentTime(seg.moveEndSec);
                  }}
                  className="px-3.5 py-2 rounded-2xl border-2 text-left shrink-0 min-w-[140px] cursor-pointer transition-all"
                  style={{
                    backgroundColor: isSelected ? 'var(--accent-color)' : 'var(--bg-card)',
                    color: isSelected ? 'var(--accent-text)' : 'var(--text-primary)',
                    borderColor: isNow ? '#10b981' : isSelected ? 'var(--border-strong)' : 'var(--border-color)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold truncate">{s.name}</span>
                    <span className="font-mono-meta text-[10px] opacity-75">
                      {idx === 0 ? `Hold ${s.holdSeconds}s` : `${s.counts}ct · ${s.durationSeconds}s`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10px] opacity-75 mt-0.5">
                    <span className="truncate">
                      {idx === 0 ? 'Opening Formation' : `${STYLE_LABELS[s.transitionStyle]} · ${s.bpm} BPM`}
                    </span>
                    {directorCamOn && s.cameraAngle && (
                      <span className="font-mono-meta text-[9px] px-1 py-0 rounded bg-black/15 shrink-0">
                        {CAMERA_ANGLES.find((c) => c.id === s.cameraAngle)?.label ?? s.cameraAngle}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          <button
            onClick={() => setShowSectionLanes((v) => !v)}
            title="Toggle CapCut-style Section Lanes showing each section's moves, timing, loops & skips"
            className="px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
            style={{
              backgroundColor: showSectionLanes ? 'var(--accent-color)' : 'var(--bg-card)',
              color: showSectionLanes ? 'var(--accent-text)' : 'var(--text-secondary)',
              borderColor: 'var(--border-color)',
            }}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Section Lanes</span>
          </button>
        </div>

        {/* CapCut-Style Section Lanes (Visual Independent Timing, Loops, Multi-Moves & Skips!) */}
        {showSectionLanes && sets.length > 1 && (() => {
          const presentCats: Array<{ cat: SectionCategory; ids: Set<string> }> = [];
          const catMap = new Map<SectionCategory, Set<string>>();
          for (const p of performers) {
            const cat = instMap.get(p.instrumentId)?.category ?? 'custom';
            if (!catMap.has(cat)) catMap.set(cat, new Set());
            catMap.get(cat)!.add(p.id);
          }
          catMap.forEach((ids, cat) => presentCats.push({ cat, ids }));
          if (presentCats.length === 0) return null;

          return (
            <div
              className="rounded-2xl border p-2.5 space-y-1.5 overflow-x-auto"
              style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
            >
              <div className="flex items-center justify-between text-[10px] font-mono-meta uppercase tracking-wider px-1" style={{ color: 'var(--text-secondary)' }}>
                <span>SECTION CHOREOGRAPHY LANES · CLICK ANY BLOCK TO EDIT ON 02 STAGE</span>
                <span>HOLD · LOOP · SKIP → REJOIN</span>
              </div>
              <div className="space-y-1 min-w-[560px]">
                {/* Custom Named Squad Lanes (rendered right at the top!) */}
                {customSquads.map((sq) => {
                  const sqIds = new Set(sq.performerIds);
                  return (
                    <div key={sq.id} className="flex items-center gap-2">
                      <div className="w-28 shrink-0 flex items-center gap-1.5 text-[11px] font-extrabold truncate px-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sq.color }}
                        />
                        <span className="truncate">★ {sq.name}</span>
                        <span className="text-[10px] opacity-60">({sq.performerIds.length})</span>
                      </div>
                      <div
                        className="flex-1 grid gap-1.5"
                        style={{ gridTemplateColumns: `repeat(${sets.length}, minmax(105px, 1fr))` }}
                      >
                        {sets.map((s, sIdx) => {
                          const snaps = s.performers.filter((sp) => sqIds.has(sp.id));
                          const skipCount = snaps.filter((sp) => sp.timing?.skipSet).length;
                          const allSkipped = snaps.length > 0 && skipCount === snaps.length;
                          const maxLegs = snaps.reduce(
                            (m, sp) => Math.max(m, (sp.waypoints?.length ?? 0) + 1),
                            1
                          );
                          const maxLoop = snaps.reduce(
                            (m, sp) => Math.max(m, sp.timing?.loopCount ?? 1),
                            1
                          );
                          const avgStart =
                            snaps.reduce((acc, sp) => acc + (sp.timing?.startFrac ?? 0), 0) /
                            Math.max(1, snaps.length);
                          const avgEnd =
                            snaps.reduce((acc, sp) => acc + (sp.timing?.endFrac ?? 1), 0) /
                            Math.max(1, snaps.length);

                          return (
                            <button
                              key={s.id}
                              onClick={() => {
                                selectActiveSet(s.id);
                                selectCustomSquad(sq.id);
                                setActiveStep('stage');
                              }}
                              title={`Click to edit squad "${sq.name}" in ${s.name} on 02 Stage`}
                              className="relative h-7 rounded-lg border overflow-hidden cursor-pointer hover:brightness-110 transition-all text-left"
                              style={{
                                backgroundColor: 'var(--bg-panel)',
                                borderColor: allSkipped ? '#8b5cf6' : sq.color + '88',
                                borderStyle: allSkipped ? 'dashed' : 'solid',
                              }}
                            >
                              {sIdx === 0 ? (
                                <div
                                  className="h-full w-full flex items-center justify-center text-[10px] font-bold"
                                  style={{ backgroundColor: sq.color + '30', color: 'var(--text-primary)' }}
                                >
                                  Opening
                                </div>
                              ) : allSkipped ? (
                                <div className="h-full w-full flex items-center justify-center text-[10px] font-extrabold text-purple-400 bg-purple-500/10">
                                  ── SKIP →
                                </div>
                              ) : (
                                <>
                                  <div
                                    className="absolute top-0 bottom-0 rounded-md"
                                    style={{
                                      left: `${Math.round(avgStart * 100)}%`,
                                      width: `${Math.max(12, Math.round((avgEnd - avgStart) * 100))}%`,
                                      backgroundColor: sq.color + '44',
                                      borderLeft: `3px solid ${sq.color}`,
                                    }}
                                  />
                                  <div className="relative z-10 h-full px-1.5 flex items-center justify-between gap-1 text-[10px] font-bold">
                                    <span className="truncate">
                                      {maxLegs > 1
                                        ? `${maxLegs} Moves`
                                        : avgEnd < 0.95
                                        ? 'Early · Hold'
                                        : avgStart > 0.05
                                        ? 'Wait · Late'
                                        : 'Full Set'}
                                    </span>
                                    {maxLoop > 1 && (
                                      <span className="px-1 rounded bg-cyan-500/25 text-cyan-300 font-mono-meta text-[9px]">
                                        ↻{maxLoop}x
                                      </span>
                                    )}
                                  </div>
                                </>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                {presentCats.map(({ cat, ids }) => {
                  const color = SECTION_COLORS[cat];
                  return (
                    <div key={cat} className="flex items-center gap-2">
                      {/* Section label */}
                      <div className="w-28 shrink-0 flex items-center gap-1.5 text-[11px] font-bold truncate px-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: color }}
                        />
                        <span className="truncate">{SECTION_LABELS[cat]}</span>
                        <span className="text-[10px] opacity-60">({ids.size})</span>
                      </div>

                      {/* One lane cell per Set */}
                      <div className="flex-1 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${sets.length}, minmax(105px, 1fr))` }}>
                        {sets.map((s, sIdx) => {
                          const snaps = s.performers.filter((sp) => ids.has(sp.id));
                          const skipCount = snaps.filter((sp) => sp.timing?.skipSet).length;
                          const allSkipped = snaps.length > 0 && skipCount === snaps.length;
                          const someSkipped = skipCount > 0 && !allSkipped;
                          const maxLegs = snaps.reduce(
                            (m, sp) => Math.max(m, (sp.waypoints?.length ?? 0) + 1),
                            1
                          );
                          const maxLoop = snaps.reduce(
                            (m, sp) => Math.max(m, sp.timing?.loopCount ?? 1),
                            1
                          );
                          const avgStart =
                            snaps.reduce((acc, sp) => acc + (sp.timing?.startFrac ?? 0), 0) /
                            Math.max(1, snaps.length);
                          const avgEnd =
                            snaps.reduce((acc, sp) => acc + (sp.timing?.endFrac ?? 1), 0) /
                            Math.max(1, snaps.length);

                          return (
                            <button
                              key={s.id}
                              onClick={() => {
                                selectActiveSet(s.id);
                                selectByCategory(cat);
                                setActiveStep('stage');
                              }}
                              title={`Click to edit ${SECTION_LABELS[cat]} in ${s.name} on 02 Stage`}
                              className="relative h-7 rounded-lg border overflow-hidden cursor-pointer hover:brightness-110 transition-all text-left"
                              style={{
                                backgroundColor: 'var(--bg-panel)',
                                borderColor: allSkipped ? '#8b5cf6' : 'var(--border-color)',
                                borderStyle: allSkipped ? 'dashed' : 'solid',
                              }}
                            >
                              {sIdx === 0 ? (
                                <div
                                  className="h-full w-full flex items-center justify-center text-[10px] font-bold"
                                  style={{ backgroundColor: color + '28', color: 'var(--text-primary)' }}
                                >
                                  Opening
                                </div>
                              ) : allSkipped ? (
                                <div className="h-full w-full flex items-center justify-center text-[10px] font-extrabold text-purple-400 bg-purple-500/10">
                                  ── SKIP →
                                </div>
                              ) : (
                                <>
                                  {/* Active timing window bar (shows Early+Hold or Wait+Late visually!) */}
                                  <div
                                    className="absolute top-0 bottom-0 rounded-md"
                                    style={{
                                      left: `${Math.round(avgStart * 100)}%`,
                                      width: `${Math.max(12, Math.round((avgEnd - avgStart) * 100))}%`,
                                      backgroundColor: color + '44',
                                      borderLeft: `3px solid ${color}`,
                                    }}
                                  />
                                  <div className="relative z-10 h-full px-1.5 flex items-center justify-between gap-1 text-[10px] font-bold">
                                    <span className="truncate">
                                      {someSkipped
                                        ? `${skipCount} Skip`
                                        : maxLegs > 1
                                        ? `${maxLegs} Moves`
                                        : avgEnd < 0.95
                                        ? 'Early · Hold'
                                        : avgStart > 0.05
                                        ? 'Wait · Late'
                                        : 'Full Set'}
                                    </span>
                                    {maxLoop > 1 && (
                                      <span className="px-1 rounded bg-cyan-500/25 text-cyan-300 font-mono-meta text-[9px]">
                                        ↻{maxLoop}x
                                      </span>
                                    )}
                                  </div>
                                </>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Selected Set Dual-Timer & Cue Editor */}
        {activeEditSet && (
          <div
            className="p-3 rounded-2xl border flex flex-wrap items-center gap-3 text-xs"
            style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)' }}
          >
            <input
              type="text"
              value={activeEditSet.name}
              onChange={(e) => updateSet(activeEditSet.id, { name: e.target.value })}
              className="px-2.5 py-1 rounded-xl border bg-transparent font-bold w-40 outline-none"
              style={{ borderColor: 'var(--border-color)' }}
            />

            {selectedSetIdx > 0 && (
              <>
                {/* Dual Timing Mode Toggle: Counts+BPM vs Seconds */}
                <div className="flex items-center p-0.5 rounded-full border text-[10px] font-bold" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}>
                  <button
                    onClick={() => setTimingUnit('counts')}
                    className="px-2 py-0.5 rounded-full cursor-pointer"
                    style={{
                      backgroundColor: timingUnit === 'counts' ? 'var(--accent-color)' : 'transparent',
                      color: timingUnit === 'counts' ? 'var(--accent-text)' : 'var(--text-secondary)',
                    }}
                  >
                    Counts + BPM
                  </button>
                  <button
                    onClick={() => setTimingUnit('seconds')}
                    className="px-2 py-0.5 rounded-full cursor-pointer"
                    style={{
                      backgroundColor: timingUnit === 'seconds' ? 'var(--accent-color)' : 'transparent',
                      color: timingUnit === 'seconds' ? 'var(--accent-text)' : 'var(--text-secondary)',
                    }}
                  >
                    Seconds
                  </button>
                </div>

                {timingUnit === 'counts' ? (
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 opacity-60" />
                      <input
                        type="number"
                        min={1}
                        max={256}
                        value={activeEditSet.counts}
                        onChange={(e) =>
                          handleCountsOrBpmChange(Number(e.target.value), activeEditSet.bpm)
                        }
                        className="w-14 px-2 py-1 rounded-lg border bg-transparent font-bold text-center"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                      <span style={{ color: 'var(--text-secondary)' }}>cts @</span>
                    </label>
                    <label className="flex items-center gap-1">
                      <input
                        type="number"
                        min={40}
                        max={240}
                        value={activeEditSet.bpm}
                        onChange={(e) =>
                          handleCountsOrBpmChange(activeEditSet.counts, Number(e.target.value))
                        }
                        className="w-14 px-2 py-1 rounded-lg border bg-transparent font-bold text-center"
                        style={{ borderColor: 'var(--border-color)' }}
                      />
                      <span style={{ color: 'var(--text-secondary)' }}>BPM ({activeEditSet.durationSeconds}s)</span>
                    </label>
                  </div>
                ) : (
                  <label className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 opacity-60" />
                    <input
                      type="number"
                      min={0.5}
                      max={120}
                      step={0.5}
                      value={activeEditSet.durationSeconds}
                      onChange={(e) => handleSecondsChange(Number(e.target.value))}
                      className="w-16 px-2 py-1 rounded-lg border bg-transparent font-bold text-center"
                      style={{ borderColor: 'var(--border-color)' }}
                    />
                    <span style={{ color: 'var(--text-secondary)' }}>sec ({activeEditSet.counts} cts)</span>
                  </label>
                )}

                <select
                  value={activeEditSet.transitionStyle}
                  onChange={(e) =>
                    updateSet(activeEditSet.id, {
                      transitionStyle: e.target.value as TransitionStyle,
                    })
                  }
                  className="px-2.5 py-1 rounded-xl border text-xs font-semibold"
                  style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-color)' }}
                >
                  {(Object.keys(STYLE_LABELS) as TransitionStyle[]).map((st) => (
                    <option key={st} value={st}>
                      {STYLE_LABELS[st]}
                    </option>
                  ))}
                </select>
              </>
            )}

            <label className="flex items-center gap-1">
              <span style={{ color: 'var(--text-secondary)' }}>Hold</span>
              <input
                type="number"
                min={0}
                max={30}
                step={0.5}
                value={activeEditSet.holdSeconds}
                onChange={(e) =>
                  updateSet(activeEditSet.id, { holdSeconds: Math.max(0, Number(e.target.value)) })
                }
                className="w-12 px-1.5 py-1 rounded-lg border bg-transparent font-bold text-center"
                style={{ borderColor: 'var(--border-color)' }}
              />
              <span style={{ color: 'var(--text-secondary)' }}>s</span>
            </label>

            <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
              <FileText className="w-3.5 h-3.5 shrink-0 opacity-60" />
              <input
                type="text"
                placeholder="Director cue note for this Set..."
                value={activeEditSet.notes}
                onChange={(e) => updateSet(activeEditSet.id, { notes: e.target.value })}
                className="w-full px-2.5 py-1 rounded-xl border bg-transparent text-xs outline-none"
                style={{ borderColor: 'var(--border-color)' }}
              />
            </div>
          </div>
        )}
        </>
        )}
      </div>

      {/* Master Director Drill Packet (PDF / Print) Modal */}
      {showDirectorPacket && (
        <Suspense fallback={null}>
          <DirectorPacketModal
            open={showDirectorPacket}
            onClose={() => setShowDirectorPacket(false)}
          />
        </Suspense>
      )}

      {/* Pyware-Style Master Production Sheet Modal (Staff Rehearsal Script) */}
      {showProductionSheet && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/18 backdrop-blur-sm"
          onClick={() => setShowProductionSheet(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[86vh] rounded-3xl border-2 shadow-2xl flex flex-col overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-6 py-4 border-b flex items-center justify-between gap-3"
              style={{ borderColor: 'var(--border-color)' }}
            >
              <div>
                <div className="font-mono-meta text-[10px] font-extrabold uppercase tracking-widest text-sky-500">
                  MASTER PRODUCTION SHEET · {showName}
                </div>
                <h2 className="font-extrabold text-lg">
                  Staff Rehearsal Script ({sets.length} Sets · {totalDuration.toFixed(1)}s Total)
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="btn-tactile px-4 py-1.5 rounded-full text-xs font-extrabold border bg-emerald-500 text-white flex items-center gap-1.5 cursor-pointer"
                  style={{ borderColor: '#065f46' }}
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Sheet</span>
                </button>
                <button
                  onClick={() => setShowProductionSheet(false)}
                  className="p-1.5 rounded-full border cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 overflow-y-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr
                    className="border-b font-mono-meta text-[10px] uppercase"
                    style={{ borderColor: 'var(--border-color)', color: 'var(--text-secondary)' }}
                  >
                    <th className="py-2 pr-3">Set</th>
                    <th className="py-2 pr-3">Time</th>
                    <th className="py-2 pr-3">Counts / BPM</th>
                    <th className="py-2 pr-3">Transition</th>
                    <th className="py-2 pr-3">Visual Actions / Cues</th>
                    <th className="py-2">Director Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-color)' }}>
                  {sets.map((s, idx) => {
                    const seg = segments[idx];
                    const uniqueActions = Array.from(
                      new Set(s.performers.map((p) => p.action).filter(Boolean))
                    );
                    return (
                      <tr key={s.id} style={{ borderColor: 'var(--border-color)' }}>
                        <td className="py-2.5 pr-3 font-extrabold whitespace-nowrap">{s.name}</td>
                        <td className="py-2.5 pr-3 font-mono-meta whitespace-nowrap">
                          {seg ? `${seg.startSec.toFixed(1)}s – ${seg.endSec.toFixed(1)}s` : '—'}
                        </td>
                        <td className="py-2.5 pr-3 font-mono-meta whitespace-nowrap">
                          {idx === 0
                            ? `Hold ${s.holdSeconds}s`
                            : `${s.counts} cts @ ${s.bpm} BPM`}
                        </td>
                        <td className="py-2.5 pr-3 uppercase font-bold text-[11px]">
                          {idx === 0 ? 'Opening' : s.transitionStyle}
                        </td>
                        <td className="py-2.5 pr-3">
                          {uniqueActions.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {uniqueActions.map((a) => (
                                <span
                                  key={a}
                                  className="px-2 py-0.5 rounded-full bg-amber-400 text-black font-bold text-[10px]"
                                >
                                  {a}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="opacity-50">—</span>
                          )}
                        </td>
                        <td className="py-2.5" style={{ color: 'var(--text-secondary)' }}>
                          {s.notes || '—'}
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

      {/* Rehearsal Attendance & Absent Hole Drawer */}
      <AttendanceDrawer open={showAttendance} onClose={() => setShowAttendance(false)} />
    </div>
  );
};
