import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { martsaIdbStorage } from '../utils/idbStorage';
import { DEFAULT_INSTRUMENTS, STARTER_TEMPLATES } from '../data/instruments';
import { DEFAULT_VENUES } from '../data/themes';
import { MARKER_PRESETS, type MarkerPresetId } from '../data/drillMeta';
import {
  buildSnakeChainIds,
  computeFollowTrailPositions,
  computeSnakeFormation,
  computeSnakePassThrough,
  pullSnakeChain,
  resolveCollisions,
  snapPositionsToLines,
  type PassThroughZone,
  type SnakePresetId,
} from '../utils/formations';
import {
  assignShortestNonCrossingSlots,
  gatherPerformersAtSpot,
  type GatherOptions,
} from '../utils/acousticStaging';
import { buildTenMinuteExampleShow } from '../data/exampleShows';
import { buildParadeExampleDrill } from '../data/paradeExamples';
import {
  clearSharedShowAudio,
  exportActiveAudioConfig,
  loadPersisRehearsalTrack,
  loadSharedAudioUrl,
  restoreDrillAudioConfig,
} from '../utils/showAudio';
import { martsaGuard } from '../utils/martsaGuard';
import { autoSolveCrossingsBetweenSets } from '../utils/transitions';
import type { SharedShowPayload } from '../utils/shareDrill';
import {
  computeParadeFormation,
  DEFAULT_PARADE_CONFIG,
  DEFAULT_PARADE_SECTION_ORDER,
  OVAL_TRACK_DIMENSIONS,
  PARADE_STREET_DIMENSIONS,
} from '../utils/paradeFormations';
import type {
  CameraAngleId,
  CustomChoreo,
  DrillMode,
  ParadeConfig,
  ParadeFormationId,
  CustomSquad,
  DrillPurpose,
  DrillSet,
  FieldThemeId,
  InstrumentDefinition,
  MoveTimingConfig,
  NodeDisplayMode,
  Performer,
  PropObject,
  PropType,
  SavedBandDrill,
  SchoolColors,
  SectionCategory,
  StudioStep,
  TransitionStyle,
  UIThemeId,
  UniformColors,
  VenueConfig,
  VenueExtraSpace,
  VenueMarkersConfig,
  VenueType,
  ViewMode,
} from '../types/band';

interface HistorySnapshot {
  performers: Performer[];
  props: PropObject[];
  sets: DrillSet[];
  activeSetId: string;
}

interface BandState {
  showName: string;
  bandName: string;
  /** Separates Showdown / Field Show mode from dedicated forward-marching Street Parade mode */
  drillMode: DrillMode;
  paradeConfig: ParadeConfig;
  /** Optional uploaded School / Band Crest Logo (Data URL) stamped on 50-yd turf & DM podium */
  bandLogoUrl?: string;
  /** Optional uploaded Color Guard Flag silk design (Data URL) */
  flagImageUrl?: string;
  /** Optional uploaded Competition Backdrop wall design (Data URL) */
  backdropImageUrl?: string;
  activeDrillId: string;
  activeDrillPurpose: DrillPurpose;
  activeDrillVenueName: string;
  activeDrillDate: string;
  savedDrills: SavedBandDrill[];
  activeStep: StudioStep;
  viewMode: ViewMode;
  cameraAngle: CameraAngleId;
  customChoreos: CustomChoreo[];
  customSquads: CustomSquad[];
  sets: DrillSet[];
  activeSetId: string;
  uniformColors: UniformColors;
  copiedSpots: Array<{ dx: number; dy: number; facingAngle: number }>;
  instruments: InstrumentDefinition[];
  performers: Performer[];
  props: PropObject[];

  // Selection & Stage Tools
  selectedPerformerIds: string[];
  hoveredPreviewIds: string[]; // Live hover preview for Select Line (Row / Col) up-to-who!
  selectedPropId: string | null;
  isDrawingSnake: boolean;
  snakePath: Array<{ x: number; y: number }>;
  snakeChainIds: string[]; // Ordered Head -> Tail connected snake chain!
  snakeChainBackup: Array<{ id: string; x: number; y: number; facingAngle: number }> | null;
  snakeSpacing: number;    // Length / distance between ranks along snake
  snakeWidth: number;      // Width (1 to 4 files side-by-side)
  // True Follow-the-Leader ("Follow Trail"): players stay put & follow the exact S-curve the head draws!
  followTrailIds: string[];
  followTrailStartPoints: Array<{ x: number; y: number }>;
  followTrailDrawnPath: Array<{ x: number; y: number }>;
  lastChoreoLabel: string | null;
  transitionTick: number;

  // Pending formation preview (so clicking a shape NEVER accidentally overwrites your Set until you click Save!)
  pendingFormation: {
    label: string;
    originalSetId: string;
    backupPerformers: Performer[];
  } | null;

  // Full-snapshot Undo / Redo (covers formations, Sets, Actions, Hold marks, Snap, Props!)
  historyPast: HistorySnapshot[];
  historyFuture: HistorySnapshot[];

  // Venue & Visual Settings
  studioComplexity: 'simple' | 'pro';
  venue: VenueConfig;
  uiTheme: UIThemeId;
  schoolColors: SchoolColors;
  fieldTheme: FieldThemeId;
  nodeDisplayMode: NodeDisplayMode;
  snapToGrid: boolean;
  showFacingArrows: boolean;
  showPropLinks: boolean;
  showGhostOnionSkin: boolean;

  // Actions
  setStudioComplexity: (mode: 'simple' | 'pro') => void;
  setShowName: (name: string) => void;
  setBandName: (name: string) => void;
  setDrillMode: (mode: DrillMode, autoArrange?: boolean) => void;
  transferRosterToMode: (targetMode: DrillMode) => void;
  updateParadeConfig: (patch: Partial<ParadeConfig>, autoRearrange?: boolean) => void;
  applyParadeFormation: (formationId: ParadeFormationId, label?: string) => void;
  loadParadeExample: (presetId: string) => void;
  setBandLogoUrl: (url: string | undefined) => void;
  setFlagImageUrl: (url: string | undefined) => void;
  setBackdropImageUrl: (url: string | undefined) => void;
  updateActiveDrillMeta: (patch: {
    name?: string;
    purpose?: DrillPurpose;
    venueName?: string;
    eventDate?: string;
    notes?: string;
    markerPreset?: MarkerPresetId;
    customMarkers?: Partial<VenueMarkersConfig>;
  }) => void;
  saveCurrentDrillToLibrary: (asBackupCopy?: boolean, customName?: string) => SavedBandDrill;
  createNewDrill: (options: {
    name: string;
    purpose: DrillPurpose;
    venueName?: string;
    eventDate?: string;
    notes?: string;
    markerPreset?: MarkerPresetId;
    customMarkers?: Partial<VenueMarkersConfig>;
  }) => void;
  loadDrillFromLibrary: (drillId: string, skipAutoSave?: boolean) => void;
  archiveDrill: (drillId: string) => void;
  restoreDrill: (drillId: string) => void;
  deleteDrillPermanently: (drillId: string) => void;
  setActiveStep: (step: StudioStep) => void;
  setViewMode: (mode: ViewMode) => void;
  setCameraAngle: (angle: CameraAngleId) => void;
  saveCustomChoreo: (name: string) => void;
  deleteCustomChoreo: (id: string) => void;
  applyCustomChoreo: (id: string) => void;
  createCustomSquad: (name: string, performerIds: string[], color?: string) => void;
  deleteCustomSquad: (id: string) => void;
  selectCustomSquad: (id: string) => void;
  captureSetToTimeline: (name?: string) => DrillSet;
  addNextSet: (name?: string) => DrillSet;
  duplicateSet: (setId: string) => DrillSet | null;
  insertSetAfter: (setId: string) => DrillSet | null;
  moveSetOrder: (setId: string, direction: 'left' | 'right') => void;
  selectActiveSet: (setId: string) => void;
  updateSet: (setId: string, patch: Partial<Omit<DrillSet, 'id'>>) => void;
  updateSetSnapshot: (setId: string) => void;
  loadSetToStage: (setId: string) => void;
  deleteSet: (setId: string) => void;
  resetAllSetsToOpening: () => void;
  setUniformColors: (patch: Partial<UniformColors>) => void;
  updateVenueMarkers: (patch: Partial<VenueMarkersConfig>) => void;
  updateVenueExtraSpace: (patch: Partial<VenueExtraSpace>) => void;
  updateVenueTarp: (patch: { tarpImageUrl?: string; tarpOpacity?: number }) => void;
  selectByCategory: (category: SectionCategory | 'all') => void;
  selectSmartGroup: (mode: 'front-row' | 'back-row' | 'left-half' | 'right-half' | 'odd-col' | 'even-col') => void;
  copySelectedSpots: () => number;
  pasteCopiedSpots: () => boolean;
  mirrorCloneLeftToRight: () => number;
  loadTemplate: (templateId: string) => void;
  setInstrumentCount: (instrumentId: string, count: number) => void;
  addCustomInstrument: (
    inst: Omit<InstrumentDefinition, 'id' | 'isCustom'>,
    initialCount?: number
  ) => void;
  updateInstrument: (
    instrumentId: string,
    patch: Partial<Omit<InstrumentDefinition, 'id'>>
  ) => void;
  removeInstrument: (instrumentId: string) => void;

  // Performer actions
  updatePerformer: (id: string, patch: Partial<Performer>) => void;
  setPerformersAction: (ids: string[], action: string | undefined) => void;
  setPerformersMoveStyle: (ids: string[], moveStyle: DrillSet['transitionStyle'] | undefined) => void;
  setPerformersTiming: (ids: string[], patch: Partial<MoveTimingConfig> | undefined) => void;
  togglePerformersAbsent: (ids: string[]) => void;
  togglePerformersStationary: (ids: string[]) => void;
  placeStationaryPerformersInZone: (ids: string[], zone: 'front' | 'back' | 'left' | 'right') => void;
  arrangePitSectionLayout: (
    layout: '1-row' | '2-row' | 'arc' | '2-row-arc' | 'split-aisle',
    zone?: 'front' | 'back',
    spacing?: 'tight' | 'normal' | 'wide'
  ) => number;
  autoFixActiveSetCrossings: () => number;
  addWaypointForPerformers: (ids: string[]) => void;
  popLastWaypointForPerformers: (ids: string[]) => void;
  resetPerformersToLastSet: (ids: string[]) => void;
  movePerformers: (updates: Array<{ id: string; x: number; y: number }>) => void;
  applyFormation: (
    updates: Array<{ id: string; x: number; y: number; facingAngle?: number }>,
    label?: string
  ) => void;
  previewFormation: (
    updates: Array<{ id: string; x: number; y: number; facingAngle?: number }>,
    label: string
  ) => void;
  commitPendingFormation: () => void;
  commitPendingAsNewSet: () => DrillSet | null;
  cancelPendingFormation: () => void;
  pushHistorySnapshot: () => void;
  undo: () => void;
  redo: () => void;
  setIsDrawingSnake: (active: boolean) => void;
  setSnakePath: (path: Array<{ x: number; y: number }>) => void;
  connectSnakeChain: (mode: 'row' | 'col' | 'selection' | 'all') => number;
  pullSnakeHead: (headX: number, headY: number) => void;
  reverseSnakeChain: () => void;
  clearSnakeChain: (restoreOriginal?: boolean) => void;
  setSnakeSpacing: (spacing: number) => void;
  setSnakeWidth: (width: number) => void;
  setSelectedPerformers: (ids: string[]) => void;
  setHoveredPreviewIds: (ids: string[]) => void;
  selectByInstrument: (instrumentId: string) => void;
  clearSelection: () => void;
  arrangeAllInBlock: () => void;

  // Prop actions
  addProp: (type: PropType, label?: string) => void;
  updateProp: (id: string, patch: Partial<PropObject>) => void;
  movePropWithCrew: (id: string, newX: number, newY: number) => void;
  deleteProp: (id: string) => void;
  togglePropCrewLink: (propId: string, performerId: string) => void;
  setSelectedProp: (id: string | null) => void;

  // Venue & Theme actions
  setVenueType: (type: VenueType) => void;
  setCustomVenueSize: (width: number, height: number, unitLabel?: string) => void;
  setUITheme: (theme: UIThemeId) => void;
  toggleDarkLight: () => void;
  setSchoolColors: (colors: Partial<SchoolColors>) => void;
  setFieldTheme: (theme: FieldThemeId) => void;
  setNodeDisplayMode: (mode: NodeDisplayMode) => void;
  toggleSnapToGrid: () => void;
  toggleFacingArrows: () => void;
  togglePropLinks: () => void;
  toggleGhostOnionSkin: () => void;
  loadSharedShowPayload: (payload: SharedShowPayload) => void;
  loadTenMinuteExampleShow: (presetId: string) => void;
  autoFillUnplacedPerformers: () => number;
  startFollowTrail: (ids: string[]) => void;
  startFollowTrailByMode: (mode: 'row' | 'col') => number;
  setFollowTrailHead: (performerId: string) => void;
  setFollowTrailTail: (performerId: string) => void;
  applyFollowTrailCurve: (ids: string[], curvePath: Array<{ x: number; y: number }>, label: string) => void;
  applySnakePassThrough: (
    ids: string[],
    preset: SnakePresetId,
    zone: PassThroughZone,
    label: string,
    reverse?: boolean
  ) => void;
  straightenSelectedLine: (axis: 'row' | 'col' | 'auto', customIds?: string[]) => number;
  isPickingGatherSpot: boolean;
  setIsPickingGatherSpot: (picking: boolean) => void;
  gatherOptions: GatherOptions;
  gatherMoveStyle: TransitionStyle;
  setGatherOptions: (patch: Partial<GatherOptions>) => void;
  setGatherMoveStyle: (style: TransitionStyle) => void;
  gatherSelectedAt: (
    spot: 'front' | 'back' | 'left' | 'right' | 'center' | { x: number; y: number }
  ) => number;
  advanceFollowTrailHead: (x: number, y: number) => void;
  reverseFollowTrail: () => void;
  finishFollowTrail: (breakOutToNextSet?: boolean) => void;
  cancelFollowTrail: () => void;
}

const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;

/**
 * Arranges performers in a classic Stadium Band formation:
 * - Musicians in a clean V / Diamond-arc center block
 * - Color Guard & Majorettes framing the outer wings (just like a real marching show!)
 * - Drum Major centered at front
 */
function layoutPerformersInStadiumShow(
  performers: Performer[],
  instruments: InstrumentDefinition[],
  venue: VenueConfig
): Performer[] {
  const total = performers.length;
  if (total === 0) return performers;

  const instMap = new Map(instruments.map((i) => [i.id, i]));
  const leaders: Performer[] = [];
  const guardAndMaj: Performer[] = [];
  const musicians: Performer[] = [];

  for (const p of performers) {
    const cat = instMap.get(p.instrumentId)?.category;
    if (cat === 'leadership') leaders.push(p);
    else if (cat === 'colorguard' || cat === 'majorettes') guardAndMaj.push(p);
    else musicians.push(p);
  }

  const result: Performer[] = [];

  // 1. Place musicians in a crisp centered block
  if (musicians.length > 0) {
    const usableW = venue.width * 0.54;
    const usableH = venue.height * 0.48;
    const aspect = usableW / Math.max(usableH, 1);
    const cols = Math.max(2, Math.ceil(Math.sqrt(musicians.length * aspect)));
    const rows = Math.ceil(musicians.length / cols);

    const spacingX = Math.min(4.8, Math.max(2.0, usableW / Math.max(cols - 1, 1)));
    const spacingY = Math.min(4.8, Math.max(2.2, usableH / Math.max(rows - 1, 1)));
    const blockW = (cols - 1) * spacingX;
    const blockH = (rows - 1) * spacingY;
    const startX = (venue.width - blockW) / 2;
    const startY = venue.height * 0.28 + (usableH - blockH) / 2;

    musicians.forEach((p, idx) => {
      const row = Math.floor(idx / cols);
      const col = idx % cols;
      const itemsInRow = row === rows - 1 ? musicians.length - row * cols : cols;
      const rowOffset = ((cols - itemsInRow) * spacingX) / 2;
      result.push({
        ...p,
        x: Number((startX + rowOffset + col * spacingX).toFixed(2)),
        y: Number((startY + row * spacingY).toFixed(2)),
        facingAngle: Math.PI / 2,
      });
    });
  }

  // 2. Frame Color Guard & Majorettes symmetrically on Left & Right wings
  if (guardAndMaj.length > 0) {
    const half = Math.ceil(guardAndMaj.length / 2);
    guardAndMaj.forEach((p, idx) => {
      const isLeft = idx < half;
      const sideIdx = isLeft ? idx : idx - half;
      const sideCount = isLeft ? half : guardAndMaj.length - half;
      const t = sideCount <= 1 ? 0.5 : sideIdx / (sideCount - 1);
      const x = isLeft
        ? venue.width * (0.14 + Math.sin(t * Math.PI) * 0.06)
        : venue.width * (0.86 - Math.sin(t * Math.PI) * 0.06);
      const y = venue.height * (0.22 + t * 0.56);
      result.push({
        ...p,
        x: Number(x.toFixed(2)),
        y: Number(y.toFixed(2)),
        facingAngle: Math.PI / 2,
      });
    });
  }

  // 3. Place Drum Major(s) front-center
  leaders.forEach((p, idx) => {
    const offset = (idx - (leaders.length - 1) / 2) * 6;
    result.push({
      ...p,
      x: Number((venue.width / 2 + offset).toFixed(2)),
      y: Number((venue.height * 0.88).toFixed(2)),
      facingAngle: -Math.PI / 2,
    });
  });

  return result;
}

function buildPerformersFromCounts(
  counts: Record<string, number>,
  instruments: InstrumentDefinition[],
  venue: VenueConfig
): Performer[] {
  const list: Performer[] = [];
  for (const inst of instruments) {
    const count = counts[inst.id] ?? 0;
    for (let i = 1; i <= count; i++) {
      list.push({
        id: uid('p'),
        code: `${inst.shortCode}-${i}`,
        name: '',
        instrumentId: inst.id,
        x: venue.width / 2,
        y: venue.height / 2,
        facingAngle: Math.PI / 2,
        elevation: 0,
      });
    }
  }
  return layoutPerformersInStadiumShow(list, instruments, venue);
}

const DEFAULT_TEMPLATE = STARTER_TEMPLATES[1]; // Medium Marching Band (48 players)
const INITIAL_VENUE = DEFAULT_VENUES[DEFAULT_TEMPLATE.venue];
const INITIAL_PERFORMERS = buildPerformersFromCounts(
  DEFAULT_TEMPLATE.counts,
  DEFAULT_INSTRUMENTS,
  INITIAL_VENUE
);
const INITIAL_PROPS: PropObject[] = [
  {
    id: uid('prop'),
    label: 'Center Stage Wall',
    type: 'backdrop',
    x: 60,
    y: 16,
    width: 14,
    height: 4,
    wallHeight: 7,
    rotation: 0,
    color: '#92400e',
    linkedCrewIds: [],
  },
  {
    id: uid('prop'),
    label: 'DM Podium',
    type: 'podium',
    x: 60,
    y: 58,
    width: 4.5,
    height: 4.5,
    wallHeight: 3,
    rotation: 0,
    color: '#1e293b',
    linkedCrewIds: [],
  },
];

function createOpeningSet(performers: Performer[], props: PropObject[]): DrillSet {
  return {
    id: 'set_opening',
    name: 'Set 1 · Opening',
    durationSeconds: 0,
    counts: 0,
    bpm: 120,
    holdSeconds: 2,
    transitionStyle: 'straight',
    notes: 'Opening formation',
    performers: performers.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      facingAngle: p.facingAngle,
      action: p.currentAction,
      moveStyle: p.currentMoveStyle,
    })),
    props: props.map((pr) => ({
      id: pr.id,
      x: pr.x,
      y: pr.y,
      rotation: pr.rotation,
    })),
  };
}

const INITIAL_SETS: DrillSet[] = [createOpeningSet(INITIAL_PERFORMERS, INITIAL_PROPS)];

const PROP_DEFAULTS: Record<
  PropType,
  { width: number; height: number; wallHeight: number; color: string; label: string }
> = {
  backdrop: { width: 16, height: 3.5, wallHeight: 7.5, color: '#92400e', label: 'Stage Wall' },
  podium: { width: 4.5, height: 4.5, wallHeight: 3.2, color: '#1e293b', label: 'DM Podium' },
  arch: { width: 12, height: 3.5, wallHeight: 8, color: '#7c3aed', label: 'Archway' },
  banner: { width: 10, height: 2, wallHeight: 6, color: '#d97706', label: 'Banner' },
  cart: { width: 6, height: 4, wallHeight: 3.5, color: '#475569', label: 'Prop Cart' },
  custom: { width: 8, height: 5, wallHeight: 5, color: '#059669', label: 'Custom Prop' },
};

export const useBandStore = create<BandState>()(
  persist(
    (set, get) => ({
      showName: 'Halftime Show — Untitled',
      bandName: '',
      activeDrillId: 'drill_initial_default',
      activeDrillPurpose: 'halftime',
      activeDrillVenueName: '',
      activeDrillDate: '',
      savedDrills: [],
      activeStep: 'stage',
      viewMode: 'stadium-25d',
      cameraAngle: 'front-press',
      customChoreos: [],
      customSquads: [],
      sets: INITIAL_SETS,
      activeSetId: INITIAL_SETS[0].id,
      uniformColors: {
        jacket: '#18181b',
        trousers: '#111827',
        bib: '#f8fafc',
        plume: '#ffffff',
        flag: '#a855f7',
      },
      copiedSpots: [],
      instruments: DEFAULT_INSTRUMENTS,
      performers: INITIAL_PERFORMERS,
      props: INITIAL_PROPS,

      selectedPerformerIds: [],
      hoveredPreviewIds: [],
      selectedPropId: null,
      isDrawingSnake: false,
      snakePath: [],
      snakeChainIds: [],
      snakeChainBackup: null,
      snakeSpacing: 3.2,
      snakeWidth: 1,
      followTrailIds: [],
      followTrailStartPoints: [],
      followTrailDrawnPath: [],
      isPickingGatherSpot: false,
      setIsPickingGatherSpot: (isPickingGatherSpot) => set({ isPickingGatherSpot }),
      gatherOptions: {
        shape: 'block',
        columns: 0,
        rows: 0,
        spacing: 3.0,
        shortestPath: true,
        keepInstrumentsTogether: true,
      },
      gatherMoveStyle: 'straight',
      setGatherOptions: (patch) =>
        set((state) => ({ gatherOptions: { ...state.gatherOptions, ...patch } })),
      setGatherMoveStyle: (gatherMoveStyle) => set({ gatherMoveStyle }),
      lastChoreoLabel: null,
      transitionTick: 0,
      pendingFormation: null,
      historyPast: [],
      historyFuture: [],

      venue: INITIAL_VENUE,
      studioComplexity: 'pro',
      uiTheme: 'larga-light',
      schoolColors: { primary: '#e11d48', accent: '#f59e0b' },
      fieldTheme: 'turf-green',
      nodeDisplayMode: 'uniform',
      snapToGrid: true,
      showFacingArrows: false,
      showPropLinks: true,
      showGhostOnionSkin: false,

      drillMode: 'showdown',
      paradeConfig: { ...DEFAULT_PARADE_CONFIG },
      bandLogoUrl: undefined,
      flagImageUrl: undefined,
      backdropImageUrl: undefined,
      setBandName: (bandName) => set({ bandName }),
      setDrillMode: (mode, autoArrange = true) => {
        const s = get();
        if (s.drillMode === mode) return;

        // 1. Safely save current workspace before switching modes so nothing is ever lost
        if (s.performers.length > 0 || s.sets.length > 1) {
          s.saveCurrentDrillToLibrary(false);
        }
        clearSharedShowAudio();

        const refreshed = get();
        // 2. If user already has a saved drill in the target mode, restore it cleanly!
        const existingInTarget = refreshed.savedDrills.find(
          (d) => !d.archived && (d.drillMode ?? (d.venue?.type === 'parade' ? 'parade' : 'showdown')) === mode
        );
        if (existingInTarget) {
          refreshed.loadDrillFromLibrary(existingInTarget.id, true);
          return;
        }

        // 3. Otherwise start a completely fresh, isolated workspace in the target mode (zero Showdown/Persis leakage!)
        if (mode === 'parade') {
          const built = buildParadeExampleDrill('sinulog-fiesta-dlc');
          const newId = uid('drill');
          set((state) => ({
            drillMode: 'parade',
            activeDrillId: newId,
            showName: 'Untitled Street Parade',
            activeDrillPurpose: 'parade',
            activeDrillVenueName: 'Main Fiesta Avenue',
            paradeConfig: built.paradeConfig,
            venue: built.venue,
            fieldTheme: 'street-asphalt',
            performers: autoArrange ? built.performers : [],
            props: [],
            sets: autoArrange ? [built.sets[0]] : [createOpeningSet([], [])],
            activeSetId: autoArrange ? built.sets[0].id : 'set_opening',
            selectedPerformerIds: [],
            selectedPropId: null,
            pendingFormation: null,
            historyPast: [],
            historyFuture: [],
            transitionTick: state.transitionTick + 1,
          }));
        } else {
          const newId = uid('drill');
          const opening = createOpeningSet([], []);
          set((state) => ({
            drillMode: 'showdown',
            activeDrillId: newId,
            showName: 'Untitled Band Drill',
            activeDrillPurpose: 'competition',
            activeDrillVenueName: '',
            venue: DEFAULT_VENUES.football,
            fieldTheme: 'turf-green',
            performers: [],
            props: [],
            sets: [opening],
            activeSetId: opening.id,
            selectedPerformerIds: [],
            selectedPropId: null,
            pendingFormation: null,
            historyPast: [],
            historyFuture: [],
            transitionTick: state.transitionTick + 1,
          }));
        }
      },
      transferRosterToMode: (targetMode) => {
        const s = get();
        if (s.drillMode === targetMode) return;
        if (s.performers.length === 0) {
          s.setDrillMode(targetMode, true);
          return;
        }

        // 1. Safely save 100% of current drill progress (all Sets, formations, music, notes) BEFORE transferring!
        s.saveCurrentDrillToLibrary(false);
        clearSharedShowAudio();

        const refreshed = get();
        const instMap = new Map(refreshed.instruments.map((i) => [i.id, i]));
        const cleanBaseName = refreshed.showName
          .replace(/\s*\((Parade|Showdown)\)\s*$/i, '')
          .trim() || 'Untitled Band Drill';
        const normalizeBase = (name: string) =>
          name.replace(/\s*\((Parade|Showdown)\)\s*$/i, '').trim().toLowerCase();
        const baseKey = normalizeBase(cleanBaseName);

        // 2. Check if a companion drill ALREADY exists in the target mode so we NEVER lose saved Sets/progress!
        const companion = refreshed.savedDrills.find(
          (d) =>
            !d.archived &&
            (d.drillMode ?? (d.venue?.type === 'parade' ? 'parade' : 'showdown')) === targetMode &&
            normalizeBase(d.name) === baseKey
        );

        if (companion) {
          // Restore full saved companion drill (all Sets, formations, music, notes) AND sync latest roster identity!
          const latestById = new Map(refreshed.performers.map((p) => [p.id, p]));
          const latestByCode = new Map(refreshed.performers.map((p) => [p.code, p]));
          const existingIds = new Set<string>();

          // Update existing companion performers with latest names, codes, avatars, genders, instruments
          const mergedPerformers: Performer[] = companion.performers.map((cp) => {
            const fresh = latestById.get(cp.id) ?? latestByCode.get(cp.code);
            if (fresh) {
              existingIds.add(fresh.id);
              return {
                ...cp,
                code: fresh.code,
                name: fresh.name,
                instrumentId: fresh.instrumentId,
                avatarUrl: fresh.avatarUrl,
                gender: fresh.gender,
                isStationary: fresh.isStationary,
                stationaryZone: fresh.stationaryZone,
              };
            }
            return { ...cp };
          });

          // Append any newly added performers that didn't exist in the companion drill yet
          const newcomers = refreshed.performers.filter((p) => !existingIds.has(p.id));
          let addedCount = 0;
          const mergedSets: DrillSet[] = JSON.parse(JSON.stringify(companion.sets));

          if (newcomers.length > 0) {
            addedCount = newcomers.length;
            const cVenue = companion.venue;
            newcomers.forEach((np, i) => {
              const nx =
                targetMode === 'parade'
                  ? Math.max(6, cVenue.width * 0.25 - Math.floor(i / 4) * 3)
                  : Math.min(cVenue.width - 6, Math.max(6, cVenue.width / 2 + (i - (newcomers.length - 1) / 2) * 3.5));
              const ny =
                targetMode === 'parade'
                  ? Math.min(cVenue.height - 4, Math.max(4, cVenue.height * 0.25 + (i % 4) * 4))
                  : Math.max(4, cVenue.height * 0.12);
              const fa = targetMode === 'parade' ? 0 : Math.PI / 2;
              const staged: Performer = {
                ...np,
                x: Number(nx.toFixed(2)),
                y: Number(ny.toFixed(2)),
                facingAngle: fa,
                isUnplaced: undefined,
                currentAction: undefined,
                currentMoveStyle: undefined,
              };
              mergedPerformers.push(staged);
              mergedSets.forEach((st) => {
                if (!st.performers.some((sp) => sp.id === staged.id)) {
                  st.performers.push({
                    id: staged.id,
                    x: staged.x,
                    y: staged.y,
                    facingAngle: staged.facingAngle,
                  });
                }
              });
            });
          }

          // Hydrate active set positions cleanly
          const activeSet =
            mergedSets.find((st) => st.id === companion.activeSetId) ?? mergedSets[0];
          const activeMap = new Map((activeSet?.performers ?? []).map((sp) => [sp.id, sp]));
          const hydratedPerformers = mergedPerformers.map((p) => {
            const sp = activeMap.get(p.id);
            return sp ? { ...p, x: sp.x, y: sp.y, facingAngle: sp.facingAngle } : p;
          });

          if (companion.audioConfig) {
            void restoreDrillAudioConfig(companion.audioConfig, mergedSets);
          }

          set((state) => ({
            drillMode: targetMode,
            activeDrillId: companion.id,
            showName: companion.name,
            activeDrillPurpose: companion.purpose,
            activeDrillVenueName: companion.venueName ?? '',
            activeDrillDate: companion.eventDate ?? '',
            paradeConfig: companion.paradeConfig ?? state.paradeConfig,
            venue: JSON.parse(JSON.stringify(companion.venue)),
            fieldTheme: companion.fieldTheme,
            uniformColors: { ...refreshed.uniformColors },
            instruments: refreshed.instruments.map((i) => ({ ...i })),
            performers: hydratedPerformers,
            props: JSON.parse(JSON.stringify(companion.props ?? [])),
            sets: mergedSets,
            activeSetId: activeSet?.id ?? mergedSets[0]?.id ?? 'set_opening',
            customSquads: JSON.parse(JSON.stringify(companion.customSquads ?? [])),
            customChoreos: JSON.parse(JSON.stringify(companion.customChoreos ?? [])),
            selectedPerformerIds: [],
            selectedPropId: null,
            pendingFormation: null,
            historyPast: [],
            historyFuture: [],
            transitionTick: state.transitionTick + 1,
          }));
          get().saveCurrentDrillToLibrary(false);
          martsaGuard.notify({
            tag: targetMode === 'parade' ? 'RESUMED PARADE + SYNCED' : 'RESUMED SHOWDOWN + SYNCED',
            title: `Restored "${companion.name}" (${mergedSets.length} ${targetMode === 'parade' ? 'segments' : 'sets'})`,
            description:
              addedCount > 0
                ? `Your previous ${s.drillMode === 'parade' ? 'Parade' : 'Showdown'} progress was saved. Synced all player details + added ${addedCount} new member(s)!`
                : `Your previous ${s.drillMode === 'parade' ? 'Parade' : 'Showdown'} progress was saved. All player names, avatars, uniforms & sets are intact!`,
            tone: 'success',
          });
          return;
        }

        const newId = uid('drill');

        // 3. First-time transfer: clone every performer with 100% of their exact details (id, code, name, instrumentId, avatarUrl, gender, etc.)
        const clonedPerformers: Performer[] = refreshed.performers.map((p) => ({
          ...p,
          isUnplaced: undefined,
          currentAction: undefined,
          currentMoveStyle: undefined,
        }));

        if (targetMode === 'parade') {
          const streetMeta =
            PARADE_STREET_DIMENSIONS[s.paradeConfig.streetWidth] ??
            PARADE_STREET_DIMENSIONS.standard;
          const nextRouteStyle = s.paradeConfig.routeStyle ?? 'street';
          const isOvalRoute = nextRouteStyle === 'oval' || nextRouteStyle === 'city-oval';
          const nextVenue: VenueConfig = {
            ...DEFAULT_VENUES.parade,
            width: isOvalRoute ? OVAL_TRACK_DIMENSIONS.width : streetMeta.width,
            height: isOvalRoute ? OVAL_TRACK_DIMENSIONS.height : streetMeta.height,
          };
          const paradeMoves = computeParadeFormation(
            'parade-block',
            clonedPerformers,
            instMap,
            nextVenue,
            s.paradeConfig
          );
          const moveMap = new Map(paradeMoves.map((m) => [m.id, m]));
          const arranged = clonedPerformers.map((p) => {
            const m = moveMap.get(p.id);
            return m
              ? { ...p, x: m.x, y: m.y, facingAngle: m.facingAngle }
              : { ...p, facingAngle: 0 };
          });
          const opening: DrillSet = {
            ...createOpeningSet(arranged, []),
            name: 'Seg 1 · Parade Block',
            bpm: s.paradeConfig.cadenceBpm || 120,
            notes: 'Standard Parade Block — Eyes Front, Dress Right',
          };
          const nextTitle = `${cleanBaseName} (Parade)`;
          set((state) => ({
            drillMode: 'parade',
            activeDrillId: newId,
            showName: nextTitle,
            activeDrillPurpose: 'parade',
            activeDrillVenueName: isOvalRoute ? 'Grand Parade Oval' : streetMeta.label,
            venue: nextVenue,
            fieldTheme: nextRouteStyle === 'oval' ? 'turf-green' : 'street-asphalt',
            performers: arranged,
            props: [],
            sets: [opening],
            activeSetId: opening.id,
            selectedPerformerIds: [],
            selectedPropId: null,
            pendingFormation: null,
            historyPast: [],
            historyFuture: [],
            transitionTick: state.transitionTick + 1,
          }));
          get().saveCurrentDrillToLibrary(false);
          martsaGuard.notify({
            tag: 'ROSTER TRANSFERRED → PARADE',
            title: `${arranged.length} players moved to Street Parade`,
            description: `All names, codes, avatars, genders, uniforms & logo copied into "${nextTitle}". Your Showdown drill stays safely saved!`,
            tone: 'success',
          });
        } else {
          const nextVenue: VenueConfig = DEFAULT_VENUES.football;
          const total = clonedPerformers.length;
          const cols = Math.max(1, Math.min(18, Math.ceil(Math.sqrt(total * 1.6))));
          const rows = Math.max(1, Math.ceil(total / cols));
          const stepX = Math.min(4.2, (nextVenue.width - 28) / Math.max(1, cols));
          const stepY = Math.min(4.0, (nextVenue.height - 16) / Math.max(1, rows));
          const startX = nextVenue.width / 2 - ((cols - 1) * stepX) / 2;
          const startY = nextVenue.height / 2 - ((rows - 1) * stepY) / 2;
          const arranged = clonedPerformers.map((p, idx) => {
            const r = Math.floor(idx / cols);
            const c = idx % cols;
            return {
              ...p,
              x: Number((startX + c * stepX).toFixed(2)),
              y: Number((startY + r * stepY).toFixed(2)),
              facingAngle: Math.PI / 2,
            };
          });
          const opening: DrillSet = {
            ...createOpeningSet(arranged, []),
            name: 'Set 1 · Opening',
            bpm: s.paradeConfig.cadenceBpm || 120,
            notes: 'Opening Formation — Ready on Cue',
          };
          const nextTitle = `${cleanBaseName} (Showdown)`;
          set((state) => ({
            drillMode: 'showdown',
            activeDrillId: newId,
            showName: nextTitle,
            activeDrillPurpose: 'competition',
            activeDrillVenueName: 'Competition Field',
            venue: nextVenue,
            fieldTheme: 'turf-green',
            performers: arranged,
            props: [],
            sets: [opening],
            activeSetId: opening.id,
            selectedPerformerIds: [],
            selectedPropId: null,
            pendingFormation: null,
            historyPast: [],
            historyFuture: [],
            transitionTick: state.transitionTick + 1,
          }));
          get().saveCurrentDrillToLibrary(false);
          martsaGuard.notify({
            tag: 'ROSTER TRANSFERRED → SHOWDOWN',
            title: `${arranged.length} players moved to Showdown Field`,
            description: `All names, codes, avatars, genders, uniforms & logo copied into "${nextTitle}". Your Street Parade drill stays safely saved!`,
            tone: 'success',
          });
        }
      },
      loadParadeExample: (presetId) => {
        const s = get();
        if (s.performers.length > 0 || s.sets.length > 1) {
          s.saveCurrentDrillToLibrary(false);
        }
        clearSharedShowAudio();
        const built = buildParadeExampleDrill(presetId);
        if (built.audioUrl) {
          loadSharedAudioUrl(built.audioUrl, built.audioTitle ?? built.showName);
        }
        // Reuse existing saved copy of this same example drill instead of piling up duplicates!
        const existingPresetDrill = get().savedDrills.find(
          (d) => !d.archived && d.drillMode === 'parade' && d.name === built.showName
        );
        const drillId = existingPresetDrill?.id ?? uid('drill');
        set((state) => ({
          drillMode: 'parade',
          activeDrillId: drillId,
          showName: built.showName,
          activeDrillPurpose: 'parade',
          activeDrillVenueName: PARADE_STREET_DIMENSIONS[built.paradeConfig.streetWidth].label,
          paradeConfig: built.paradeConfig,
          venue: built.venue,
          fieldTheme: 'street-asphalt',
          performers: built.performers,
          props: [],
          sets: built.sets,
          activeSetId: built.sets[0].id,
          selectedPerformerIds: [],
          selectedPropId: null,
          pendingFormation: null,
          historyPast: [],
          historyFuture: [],
          transitionTick: state.transitionTick + 1,
        }));
        get().saveCurrentDrillToLibrary(false);
        martsaGuard.notify({
          tag: 'PARADE EXAMPLE LOADED',
          title: built.showName,
          description: `${built.performers.length} marchers · ${built.sets.length} low-fatigue street segments ready!`,
          tone: 'success',
        });
      },
      updateParadeConfig: (patch, autoRearrange = true) => {
        const s = get();
        const nextPreset = patch.orderPreset ?? s.paradeConfig.orderPreset;
        const nextOrder =
          patch.sectionOrder ??
          (patch.orderPreset && patch.orderPreset !== s.paradeConfig.orderPreset
            ? [...DEFAULT_PARADE_SECTION_ORDER[nextPreset]]
            : s.paradeConfig.sectionOrder);
        const nextStreet = patch.streetWidth ?? s.paradeConfig.streetWidth;
        const streetMeta = PARADE_STREET_DIMENSIONS[nextStreet] ?? PARADE_STREET_DIMENSIONS.standard;
        const nextFiles =
          patch.filesWide ??
          (patch.streetWidth && patch.streetWidth !== s.paradeConfig.streetWidth
            ? streetMeta.defaultFiles
            : s.paradeConfig.filesWide);

        const nextRouteStyle = patch.routeStyle ?? s.paradeConfig.routeStyle ?? 'street';
        const isOvalRoute = nextRouteStyle === 'oval' || nextRouteStyle === 'city-oval';
        const nextConfig: ParadeConfig = {
          ...s.paradeConfig,
          ...patch,
          routeStyle: nextRouteStyle,
          orderPreset: nextPreset,
          sectionOrder: nextOrder,
          streetWidth: nextStreet,
          filesWide: nextFiles,
        };

        const nextVenue: VenueConfig =
          s.drillMode === 'parade'
            ? {
                ...s.venue,
                type: 'parade',
                width: isOvalRoute ? OVAL_TRACK_DIMENSIONS.width : streetMeta.width,
                height: isOvalRoute ? OVAL_TRACK_DIMENSIONS.height : streetMeta.height,
              }
            : s.venue;

        const nextFieldTheme: FieldThemeId =
          s.drillMode === 'parade'
            ? nextRouteStyle === 'oval'
              ? 'turf-green'
              : nextRouteStyle === 'city-oval'
              ? 'high-contrast'
              : 'street-asphalt'
            : s.fieldTheme;

        // Also update active Set BPM if cadence changed in Parade mode
        const nextSets =
          patch.cadenceBpm && s.sets.length > 0
            ? s.sets.map((st) => ({
                ...st,
                bpm: patch.cadenceBpm!,
                durationSeconds: Number(((st.counts / patch.cadenceBpm!) * 60).toFixed(1)),
              }))
            : s.sets;

        set({
          paradeConfig: nextConfig,
          venue: nextVenue,
          fieldTheme: nextFieldTheme,
          props: s.drillMode === 'parade' ? [] : s.props,
          sets: nextSets,
        });

        if (autoRearrange && s.drillMode === 'parade' && s.performers.length > 0) {
          get().applyParadeFormation('parade-block', 'Standard Parade Block');
        }
      },
      applyParadeFormation: (formationId, label) => {
        const s = get();
        if (s.performers.length === 0) return;
        s.pushHistorySnapshot();
        const instMap = new Map(s.instruments.map((i) => [i.id, i]));
        const moves = computeParadeFormation(
          formationId,
          s.performers,
          instMap,
          s.venue,
          s.paradeConfig
        );
        const moveMap = new Map(moves.map((m) => [m.id, m]));
        const nextPerformers = s.performers.map((p) => {
          const m = moveMap.get(p.id);
          if (!m) return p;
          return {
            ...p,
            x: m.x,
            y: m.y,
            facingAngle: m.facingAngle,
            currentAction: m.currentAction,
          };
        });
        const nextSets = s.sets.map((st) =>
          st.id === s.activeSetId
            ? {
                ...st,
                performers: nextPerformers.map((p) => ({
                  id: p.id,
                  x: p.x,
                  y: p.y,
                  facingAngle: p.facingAngle,
                  action: p.currentAction,
                  moveStyle: p.currentMoveStyle,
                  waypoints: p.currentWaypoints,
                  timing: p.currentTiming,
                })),
              }
            : st
        );
        set((state) => ({
          performers: nextPerformers,
          sets: nextSets,
          lastChoreoLabel: label ?? formationId,
          transitionTick: state.transitionTick + 1,
        }));
      },
      setBandLogoUrl: (bandLogoUrl) => set({ bandLogoUrl }),
      setFlagImageUrl: (flagImageUrl) => set({ flagImageUrl }),
      setBackdropImageUrl: (backdropImageUrl) => set({ backdropImageUrl }),
      setShowName: (name) =>
        set((state) => ({
          showName: name,
          savedDrills: state.savedDrills.map((d) =>
            d.id === state.activeDrillId ? { ...d, name, updatedAt: Date.now() } : d
          ),
        })),

      updateActiveDrillMeta: ({
        name,
        purpose,
        venueName,
        eventDate,
        notes,
        markerPreset,
        customMarkers,
      }) => {
        set((state) => {
          const nextName = name !== undefined ? name.trim() || state.showName : state.showName;
          const nextPurpose = purpose ?? state.activeDrillPurpose;
          const nextVenueName = venueName !== undefined ? venueName.trim() : state.activeDrillVenueName;
          const nextDate = eventDate !== undefined ? eventDate.trim() : state.activeDrillDate;

          const markerPatch =
            markerPreset === 'custom'
              ? customMarkers
              : markerPreset
              ? MARKER_PRESETS.find((m) => m.id === markerPreset)?.patch
              : undefined;
          const nextVenue = markerPatch
            ? {
                ...state.venue,
                markers: {
                  ...(state.venue.markers ?? DEFAULT_VENUES[state.venue.type].markers),
                  ...markerPatch,
                },
              }
            : state.venue;

          const nextSets =
            notes !== undefined && state.sets.length > 0
              ? state.sets.map((s, idx) => (idx === 0 ? { ...s, notes: notes.trim() } : s))
              : state.sets;

          return {
            showName: nextName,
            activeDrillPurpose: nextPurpose,
            activeDrillVenueName: nextVenueName,
            activeDrillDate: nextDate,
            venue: nextVenue,
            sets: nextSets,
            savedDrills: state.savedDrills.map((d) =>
              d.id === state.activeDrillId
                ? {
                    ...d,
                    name: nextName,
                    purpose: nextPurpose,
                    venueName: nextVenueName || undefined,
                    eventDate: nextDate || undefined,
                    venue: JSON.parse(JSON.stringify(nextVenue)),
                    sets: JSON.parse(JSON.stringify(nextSets)),
                    updatedAt: Date.now(),
                  }
                : d
            ),
          };
        });
      },

      saveCurrentDrillToLibrary: (asBackupCopy = false, customName) => {
        const s = get();
        const now = Date.now();
        const drillId = asBackupCopy ? uid('drill') : s.activeDrillId || uid('drill');
        const drillName =
          customName?.trim() ||
          (asBackupCopy ? `${s.showName} (Backup)` : s.showName || 'Untitled Band Drill');

        const snapshot: SavedBandDrill = {
          id: drillId,
          name: drillName,
          drillMode: s.drillMode,
          paradeConfig: JSON.parse(JSON.stringify(s.paradeConfig)),
          purpose: s.activeDrillPurpose,
          venueName: s.activeDrillVenueName || undefined,
          eventDate: s.activeDrillDate || undefined,
          createdAt: asBackupCopy
            ? now
            : s.savedDrills.find((d) => d.id === drillId)?.createdAt ?? now,
          updatedAt: now,
          archived: false,
          venue: JSON.parse(JSON.stringify(s.venue)),
          fieldTheme: s.fieldTheme,
          uniformColors: { ...s.uniformColors },
          instruments: s.instruments.map((i) => ({ ...i })),
          performers: JSON.parse(JSON.stringify(s.performers)),
          props: JSON.parse(JSON.stringify(s.props)),
          sets: JSON.parse(JSON.stringify(s.sets)),
          activeSetId: s.activeSetId,
          customSquads: JSON.parse(JSON.stringify(s.customSquads)),
          customChoreos: JSON.parse(JSON.stringify(s.customChoreos)),
          audioConfig: exportActiveAudioConfig(),
        };

        set((state) => {
          const exists = state.savedDrills.some((d) => d.id === drillId);
          return {
            activeDrillId: asBackupCopy ? state.activeDrillId : drillId,
            savedDrills: exists
              ? state.savedDrills.map((d) => (d.id === drillId ? snapshot : d))
              : [snapshot, ...state.savedDrills],
          };
        });
        return snapshot;
      },

      createNewDrill: ({
        name,
        purpose,
        venueName,
        eventDate,
        notes,
        markerPreset,
        customMarkers,
      }) => {
        // 1. Auto-save the current drill (including its audio!) into the library so nothing is ever lost!
        get().saveCurrentDrillToLibrary(false);
        // 2. Clear active audio so the brand-new drill starts with EMPTY music!
        clearSharedShowAudio();

        const stateNow = get();
        // Pick smart default venue surface, field theme & tempo based on drill purpose
        const venueType: VenueType = purpose === 'parade' ? 'parade' : 'football';
        const baseVenue = DEFAULT_VENUES[venueType];
        const markerPatch =
          markerPreset === 'custom'
            ? customMarkers
            : markerPreset
            ? MARKER_PRESETS.find((m) => m.id === markerPreset)?.patch
            : undefined;
        const venue = markerPatch
          ? {
              ...baseVenue,
              markers: { ...baseVenue.markers, ...markerPatch },
            }
          : baseVenue;
        const fieldTheme: FieldThemeId =
          purpose === 'parade'
            ? 'street-asphalt'
            : purpose === 'practice'
              ? 'blueprint'
              : 'turf-green';
        const defaultBpm =
          purpose === 'parade'
            ? 132
            : purpose === 'competition'
              ? 128
              : purpose === 'practice'
                ? 116
                : 120;

        const nextInstruments = DEFAULT_INSTRUMENTS.map((i) => ({ ...i }));
        const performers: Performer[] = [];
        const props: PropObject[] = [];
        const opening = createOpeningSet(performers, props);
        opening.bpm = defaultBpm;
        opening.notes = notes?.trim() || '';

        const newId = uid('drill');
        const cleanName = name.trim() || 'New Band Drill';
        const cleanVenueName = venueName?.trim() || '';
        const cleanDate = eventDate?.trim() || '';
        const now = Date.now();

        const newRecord: SavedBandDrill = {
          id: newId,
          name: cleanName,
          purpose,
          venueName: cleanVenueName || undefined,
          eventDate: cleanDate || undefined,
          createdAt: now,
          updatedAt: now,
          archived: false,
          venue,
          fieldTheme,
          uniformColors: { ...stateNow.uniformColors },
          instruments: nextInstruments,
          performers: [],
          props: [],
          sets: JSON.parse(JSON.stringify([opening])),
          activeSetId: opening.id,
          customSquads: [],
          customChoreos: [],
        };

        set((state) => ({
          activeDrillId: newId,
          activeDrillPurpose: purpose,
          activeDrillVenueName: cleanVenueName,
          activeDrillDate: cleanDate,
          activeStep: 'roster',
          showName: cleanName,
          venue,
          fieldTheme,
          instruments: nextInstruments,
          performers,
          props,
          sets: [opening],
          activeSetId: opening.id,
          customSquads: [],
          customChoreos: [],
          selectedPerformerIds: [],
          selectedPropId: null,
          pendingFormation: null,
          historyPast: [],
          historyFuture: [],
          savedDrills: [newRecord, ...state.savedDrills],
          transitionTick: state.transitionTick + 1,
        }));
      },

      loadDrillFromLibrary: (drillId, skipAutoSave = false) => {
        const current = get();
        if (drillId === current.activeDrillId) return;
        // Auto-save current drill before switching (skipped when switching away from a deleted/archived drill!)
        if (!skipAutoSave) {
          current.saveCurrentDrillToLibrary(false);
        }
        const target = get().savedDrills.find((d) => d.id === drillId);
        if (!target) return;

        // Restore ONLY this drill's saved audio (or leave audio empty if this drill has none!)
        void restoreDrillAudioConfig(target.audioConfig, target.sets);

        set((state) => ({
          activeDrillId: target.id,
          activeDrillPurpose: target.purpose ?? 'halftime',
          activeDrillVenueName: target.venueName ?? '',
          activeDrillDate: target.eventDate ?? '',
          showName: target.name,
          venue: JSON.parse(JSON.stringify(target.venue)),
          fieldTheme: target.fieldTheme,
          uniformColors: { ...target.uniformColors },
          instruments: target.instruments.map((i) => ({ ...i })),
          performers: JSON.parse(JSON.stringify(target.performers)),
          props: JSON.parse(JSON.stringify(target.props)),
          sets: JSON.parse(JSON.stringify(target.sets)),
          activeSetId: target.activeSetId || target.sets[0]?.id || '',
          drillMode: target.drillMode ?? (target.venue?.type === 'parade' ? 'parade' : 'showdown'),
          paradeConfig: target.paradeConfig
            ? JSON.parse(JSON.stringify(target.paradeConfig))
            : { ...DEFAULT_PARADE_CONFIG },
          customSquads: JSON.parse(JSON.stringify(target.customSquads ?? [])),
          customChoreos: JSON.parse(JSON.stringify(target.customChoreos ?? [])),
          selectedPerformerIds: [],
          selectedPropId: null,
          pendingFormation: null,
          historyPast: [],
          historyFuture: [],
          transitionTick: state.transitionTick + 1,
        }));
      },

      archiveDrill: (drillId) => {
        const s = get();
        const target = s.savedDrills.find((d) => d.id === drillId);
        if (drillId === s.activeDrillId) {
          s.saveCurrentDrillToLibrary(false);
        }
        set((state) => ({
          savedDrills: state.savedDrills.map((d) =>
            d.id === drillId ? { ...d, archived: true, updatedAt: Date.now() } : d
          ),
        }));
        martsaGuard.notify({
          tag: 'DRILL ARCHIVED',
          title: `Archived "${target?.name ?? 'Band Drill'}"`,
          description: 'Moved safely to Archived Drills — restore anytime.',
          tone: 'warning',
          actionLabel: 'Restore',
          onAction: () => get().restoreDrill(drillId),
        });
        if (drillId === get().activeDrillId) {
          const nextActive = get().savedDrills.find((d) => !d.archived && d.id !== drillId);
          if (nextActive) {
            get().loadDrillFromLibrary(nextActive.id, true);
          }
        }
      },

      restoreDrill: (drillId) => {
        const target = get().savedDrills.find((d) => d.id === drillId);
        set((state) => ({
          savedDrills: state.savedDrills.map((d) =>
            d.id === drillId ? { ...d, archived: false, updatedAt: Date.now() } : d
          ),
        }));
        martsaGuard.notify({
          tag: 'DRILL RESTORED',
          title: `Restored "${target?.name ?? 'Band Drill'}"`,
          tone: 'success',
        });
      },

      deleteDrillPermanently: (drillId) => {
        const target = get().savedDrills.find((d) => d.id === drillId);
        const wasActive = drillId === get().activeDrillId;
        set((state) => ({
          savedDrills: state.savedDrills.filter((d) => d.id !== drillId),
        }));
        martsaGuard.notify({
          tag: 'DRILL DELETED',
          title: `Deleted "${target?.name ?? 'Band Drill'}"`,
          tone: 'danger',
        });
        if (wasActive) {
          const nextActive = get().savedDrills.find((d) => !d.archived);
          if (nextActive) {
            get().loadDrillFromLibrary(nextActive.id, true);
            set({ activeStep: 'roster' });
          } else {
            // Truly wipe clean & restart at the main 01 Roster menu!
            const opening = createOpeningSet([], []);
            set((state) => ({
              activeDrillId: uid('drill'),
              activeDrillPurpose: 'halftime',
              activeDrillVenueName: '',
              activeDrillDate: '',
              activeStep: 'roster',
              showName: 'Untitled Band Drill',
              instruments: DEFAULT_INSTRUMENTS.map((i) => ({ ...i })),
              performers: [],
              props: [],
              sets: [opening],
              activeSetId: opening.id,
              customSquads: [],
              customChoreos: [],
              selectedPerformerIds: [],
              selectedPropId: null,
              pendingFormation: null,
              historyPast: [],
              historyFuture: [],
              transitionTick: state.transitionTick + 1,
            }));
          }
        }
      },
      setActiveStep: (activeStep) => set({ activeStep }),
      setViewMode: (viewMode) =>
        set({
          viewMode,
          cameraAngle: viewMode === 'top-down' ? 'top-down' : 'front-press',
        }),
      setCameraAngle: (cameraAngle) =>
        set({
          cameraAngle,
          viewMode: cameraAngle === 'top-down' ? 'top-down' : 'stadium-25d',
        }),
      saveCustomChoreo: (name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        const positions = get().performers.map((p) => ({
          id: p.id,
          x: p.x,
          y: p.y,
          facingAngle: p.facingAngle,
        }));
        const entry: CustomChoreo = {
          id: uid('choreo'),
          name: trimmed,
          positions,
          createdAt: Date.now(),
        };
        set((state) => ({
          customChoreos: [entry, ...state.customChoreos],
          lastChoreoLabel: `Saved: ${trimmed}`,
        }));
      },
      deleteCustomChoreo: (id) =>
        set((state) => ({
          customChoreos: state.customChoreos.filter((c) => c.id !== id),
        })),
      applyCustomChoreo: (id) => {
        const found = get().customChoreos.find((c) => c.id === id);
        if (!found) return;
        get().applyFormation(found.positions, `Custom: ${found.name}`);
      },
      createCustomSquad: (name, performerIds, color) => {
        const trimmed = name.trim();
        if (!trimmed || performerIds.length === 0) return;
        const palette = ['#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6', '#10b981', '#ef4444'];
        const nextColor =
          color ?? palette[get().customSquads.length % palette.length];
        const squad: CustomSquad = {
          id: uid('squad'),
          name: trimmed,
          color: nextColor,
          performerIds: Array.from(new Set(performerIds)),
        };
        set((state) => ({
          customSquads: [...state.customSquads, squad],
        }));
      },
      deleteCustomSquad: (id) =>
        set((state) => ({
          customSquads: state.customSquads.filter((sq) => sq.id !== id),
        })),
      selectCustomSquad: (id) => {
        const sq = get().customSquads.find((s) => s.id === id);
        if (!sq) return;
        const validIds = new Set(get().performers.map((p) => p.id));
        const filtered = sq.performerIds.filter((pid) => validIds.has(pid));
        set({ selectedPerformerIds: filtered, selectedPropId: null });
      },
      captureSetToTimeline: (name) => {
        return get().addNextSet(name);
      },
      addNextSet: (name) => {
        get().pushHistorySnapshot();
        const { sets, performers, props } = get();
        const setNum = sets.length + 1;
        const newSet: DrillSet = {
          id: uid('set'),
          name: name?.trim() || `Set ${setNum}`,
          durationSeconds: 8,
          counts: 16,
          bpm: 120,
          holdSeconds: 2,
          transitionStyle: 'straight',
          notes: '',
          performers: performers.map((p) => ({
            id: p.id,
            x: p.x,
            y: p.y,
            facingAngle: p.facingAngle,
            action: p.currentAction,
            moveStyle: p.currentMoveStyle,
            waypoints: undefined,
            timing: undefined,
          })),
          props: props.map((pr) => ({
            id: pr.id,
            x: pr.x,
            y: pr.y,
            rotation: pr.rotation,
          })),
        };
        set((state) => ({
          performers: state.performers.map((p) => ({
            ...p,
            currentWaypoints: undefined,
            currentTiming: undefined,
          })),
          sets: [...state.sets, newSet],
          activeSetId: newSet.id,
          lastChoreoLabel: `Editing ${newSet.name}`,
        }));
        return newSet;
      },
      selectActiveSet: (setId) => {
        const found = get().sets.find((s) => s.id === setId);
        if (!found) return;
        const perfMap = new Map(found.performers.map((p) => [p.id, p]));
        const propMap = new Map(found.props.map((pr) => [pr.id, pr]));
        set((state) => ({
          activeSetId: found.id,
          pendingFormation: null,
          transitionTick: state.transitionTick + 1,
          performers: state.performers.map((p) => {
            const saved = perfMap.get(p.id);
            return saved
              ? {
                  ...p,
                  x: saved.x,
                  y: saved.y,
                  facingAngle: saved.facingAngle,
                  currentAction: saved.action,
                  currentMoveStyle: saved.moveStyle,
                  currentWaypoints: saved.waypoints ? saved.waypoints.map((w) => ({ ...w })) : undefined,
                  currentTiming: saved.timing ? { ...saved.timing } : undefined,
                }
              : p;
          }),
          props: state.props.map((pr) => {
            const saved = propMap.get(pr.id);
            return saved ? { ...pr, x: saved.x, y: saved.y, rotation: saved.rotation } : pr;
          }),
        }));
      },
      updateSet: (setId, patch) =>
        set((state) => ({
          sets: state.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
        })),
      updateSetSnapshot: (setId) => {
        const { performers, props } = get();
        set((state) => ({
          sets: state.sets.map((s) =>
            s.id === setId
              ? {
                  ...s,
                  performers: performers.map((p) => ({
                    id: p.id,
                    x: p.x,
                    y: p.y,
                    facingAngle: p.facingAngle,
                    action: p.currentAction,
                    moveStyle: p.currentMoveStyle,
                    waypoints: p.currentWaypoints,
                    timing: p.currentTiming,
                  })),
                  props: props.map((pr) => ({
                    id: pr.id,
                    x: pr.x,
                    y: pr.y,
                    rotation: pr.rotation,
                  })),
                }
              : s
          ),
        }));
      },
      loadSetToStage: (setId) => {
        get().selectActiveSet(setId);
      },
      deleteSet: (setId) => {
        const { sets } = get();
        if (sets.length <= 1 || sets[0]?.id === setId) return;
        get().pushHistorySnapshot();
        set((state) => {
          const remaining = state.sets.filter((s) => s.id !== setId);
          const nextActiveId =
            state.activeSetId === setId
              ? remaining[remaining.length - 1].id
              : state.activeSetId;
          return {
            sets: remaining,
            activeSetId: nextActiveId,
          };
        });
      },

      duplicateSet: (setId) => {
        const { sets } = get();
        const idx = sets.findIndex((s) => s.id === setId);
        if (idx < 0) return null;
        get().pushHistorySnapshot();
        const src = sets[idx];
        const copy: DrillSet = {
          ...JSON.parse(JSON.stringify(src)),
          id: uid('set'),
          name: `${src.name.replace(' · Opening', '')} (Copy)`,
        };
        const nextSets = [...sets.slice(0, idx + 1), copy, ...sets.slice(idx + 1)];
        set({
          sets: nextSets,
          activeSetId: copy.id,
          lastChoreoLabel: `Duplicated ${src.name}`,
        });
        get().selectActiveSet(copy.id);
        return copy;
      },

      insertSetAfter: (setId) => {
        const { sets } = get();
        const idx = sets.findIndex((s) => s.id === setId);
        if (idx < 0) return null;
        get().pushHistorySnapshot();
        const prev = sets[idx];
        const next = sets[idx + 1];
        const nextMap = next ? new Map(next.performers.map((p) => [p.id, p])) : null;

        // If inserting between two Sets, place performers cleanly at the 50% midpoint!
        const midPerformers = prev.performers.map((p) => {
          const n = nextMap?.get(p.id);
          return {
            id: p.id,
            x: n ? Number(((p.x + n.x) / 2).toFixed(2)) : p.x,
            y: n ? Number(((p.y + n.y) / 2).toFixed(2)) : p.y,
            facingAngle: p.facingAngle,
            action: undefined,
            moveStyle: undefined,
            waypoints: undefined,
            timing: undefined,
          };
        });

        const inserted: DrillSet = {
          id: uid('set'),
          name: `Set ${idx + 1}.5`,
          durationSeconds: 8,
          counts: 16,
          bpm: prev.bpm || 120,
          holdSeconds: 2,
          transitionStyle: 'straight',
          notes: '',
          performers: midPerformers,
          props: prev.props.map((pr) => ({ ...pr })),
        };

        const nextSets = [...sets.slice(0, idx + 1), inserted, ...sets.slice(idx + 1)];
        set({
          sets: nextSets,
          activeSetId: inserted.id,
          lastChoreoLabel: `Inserted ${inserted.name}`,
        });
        get().selectActiveSet(inserted.id);
        return inserted;
      },

      moveSetOrder: (setId, direction) => {
        const { sets } = get();
        const idx = sets.findIndex((s) => s.id === setId);
        // Set 1 · Opening (index 0) stays anchored at the start!
        if (idx <= 0) return;
        const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
        if (targetIdx <= 0 || targetIdx >= sets.length) return;
        get().pushHistorySnapshot();
        const nextSets = [...sets];
        const [moved] = nextSets.splice(idx, 1);
        nextSets.splice(targetIdx, 0, moved);
        set({
          sets: nextSets,
          lastChoreoLabel: `Moved ${moved.name} ${direction}`,
        });
      },
      setUniformColors: (patch) =>
        set((state) => ({
          uniformColors: { ...state.uniformColors, ...patch },
        })),
      updateVenueMarkers: (patch) =>
        set((state) => ({
          venue: {
            ...state.venue,
            markers: {
              ...(state.venue.markers ?? DEFAULT_VENUES[state.venue.type].markers),
              ...patch,
            },
          },
        })),
      selectByCategory: (category) => {
        if (category === 'all') {
          set({ selectedPerformerIds: [], selectedPropId: null });
          return;
        }
        const instMap = new Map(get().instruments.map((i) => [i.id, i]));
        const ids = get()
          .performers.filter((p) => instMap.get(p.instrumentId)?.category === category)
          .map((p) => p.id);
        set({ selectedPerformerIds: ids, selectedPropId: null });
      },
      selectSmartGroup: (mode) => {
        const { performers, venue } = get();
        if (performers.length === 0) return;
        const midX = venue.width / 2;
        const sortedByY = [...performers].sort((a, b) => a.y - b.y);
        const sortedByX = [...performers].sort((a, b) => a.x - b.x);
        let ids: string[] = [];

        if (mode === 'back-row') {
          const minY = sortedByY[0].y;
          ids = performers.filter((p) => Math.abs(p.y - minY) <= 3.5).map((p) => p.id);
        } else if (mode === 'front-row') {
          const maxY = sortedByY[sortedByY.length - 1].y;
          ids = performers.filter((p) => Math.abs(p.y - maxY) <= 3.5).map((p) => p.id);
        } else if (mode === 'left-half') {
          ids = performers.filter((p) => p.x < midX).map((p) => p.id);
        } else if (mode === 'right-half') {
          ids = performers.filter((p) => p.x >= midX).map((p) => p.id);
        } else if (mode === 'odd-col') {
          ids = sortedByX.filter((_, idx) => idx % 2 === 0).map((p) => p.id);
        } else if (mode === 'even-col') {
          ids = sortedByX.filter((_, idx) => idx % 2 === 1).map((p) => p.id);
        }
        set({ selectedPerformerIds: ids, selectedPropId: null });
      },
      copySelectedSpots: () => {
        const { performers, selectedPerformerIds } = get();
        const targets =
          selectedPerformerIds.length > 0
            ? performers.filter((p) => selectedPerformerIds.includes(p.id))
            : performers;
        if (targets.length === 0) return 0;
        const avgX = targets.reduce((s, p) => s + p.x, 0) / targets.length;
        const avgY = targets.reduce((s, p) => s + p.y, 0) / targets.length;
        const relative = targets.map((p) => ({
          dx: Number((p.x - avgX).toFixed(2)),
          dy: Number((p.y - avgY).toFixed(2)),
          facingAngle: p.facingAngle,
        }));
        set({ copiedSpots: relative });
        return relative.length;
      },
      pasteCopiedSpots: () => {
        const { copiedSpots, performers, selectedPerformerIds, venue } = get();
        if (copiedSpots.length === 0) return false;
        const targets =
          selectedPerformerIds.length > 0
            ? performers.filter((p) => selectedPerformerIds.includes(p.id))
            : performers;
        if (targets.length === 0) return false;
        const avgX = targets.reduce((s, p) => s + p.x, 0) / targets.length;
        const avgY = targets.reduce((s, p) => s + p.y, 0) / targets.length;
        const updates = targets.map((p, idx) => {
          const spot = copiedSpots[idx % copiedSpots.length];
          return {
            id: p.id,
            x: Math.max(2, Math.min(venue.width - 2, avgX + spot.dx)),
            y: Math.max(2, Math.min(venue.height - 2, avgY + spot.dy)),
            facingAngle: spot.facingAngle,
          };
        });
        get().applyFormation(updates, 'Pasted Formation Shape');
        return true;
      },
      mirrorCloneLeftToRight: () => {
        const { performers, selectedPerformerIds, venue } = get();
        const targets =
          selectedPerformerIds.length > 0
            ? performers.filter((p) => selectedPerformerIds.includes(p.id))
            : performers;
        const midX = venue.width / 2;
        const leftSide = targets
          .filter((p) => p.x < midX)
          .sort((a, b) => a.y - b.y || a.x - b.x);
        const rightSide = targets
          .filter((p) => p.x >= midX)
          .sort((a, b) => a.y - b.y || b.x - a.x);
        const pairCount = Math.min(leftSide.length, rightSide.length);
        if (pairCount === 0) return 0;

        const updates = rightSide.slice(0, pairCount).map((rp, i) => {
          const lp = leftSide[i];
          return {
            id: rp.id,
            x: Number(Math.max(2, Math.min(venue.width - 2, venue.width - lp.x)).toFixed(2)),
            y: lp.y,
            facingAngle: lp.facingAngle,
          };
        });
        get().applyFormation(updates, `Mirror-Cloned L → R (${pairCount} pairs)`);
        return pairCount;
      },

      loadTemplate: (templateId) => {
        const template = STARTER_TEMPLATES.find((t) => t.id === templateId);
        if (!template) return;
        const s = get();
        const isParade = s.drillMode === 'parade';

        // In Street Parade Mode: NEVER overwrite the Parade Street/Oval venue or inject Showdown stadium props!
        const venue = isParade
          ? s.venue.type === 'parade'
            ? s.venue
            : DEFAULT_VENUES.parade
          : DEFAULT_VENUES[template.venue];
        const fieldTheme: FieldThemeId = isParade
          ? s.paradeConfig.routeStyle === 'oval'
            ? 'turf-green'
            : s.paradeConfig.routeStyle === 'city-oval'
            ? 'high-contrast'
            : 'street-asphalt'
          : template.venue === 'gym'
          ? 'hardwood-gym'
          : template.venue === 'parade'
          ? 'street-asphalt'
          : 'turf-green';

        let performers = buildPerformersFromCounts(
          template.counts,
          s.instruments,
          venue
        );

        if (isParade && performers.length > 0) {
          const instMap = new Map(s.instruments.map((i) => [i.id, i]));
          const paradeMoves = computeParadeFormation(
            'parade-block',
            performers,
            instMap,
            venue,
            s.paradeConfig
          );
          const moveMap = new Map(paradeMoves.map((m) => [m.id, m]));
          performers = performers.map((p) => {
            const m = moveMap.get(p.id);
            return m ? { ...p, x: m.x, y: m.y, facingAngle: m.facingAngle } : p;
          });
        }

        const props: PropObject[] = isParade
          ? []
          : (template.props ?? []).map((pr) => ({
              ...pr,
              wallHeight: pr.type === 'backdrop' ? 7.5 : pr.type === 'podium' ? 3.2 : 6,
              id: uid('prop'),
              linkedCrewIds: [],
            }));

        const opening = createOpeningSet(performers, props);
        set({
          venue,
          fieldTheme,
          performers,
          props,
          sets: [opening],
          activeSetId: opening.id,
          selectedPerformerIds: [],
          selectedPropId: null,
        });
      },

      setInstrumentCount: (instrumentId, rawCount) => {
        const count = Math.max(0, Math.min(120, Math.floor(rawCount)));
        const { performers, instruments, venue } = get();
        const inst = instruments.find((i) => i.id === instrumentId);
        if (!inst) return;

        const existingOfInst = performers.filter((p) => p.instrumentId === instrumentId);
        const others = performers.filter((p) => p.instrumentId !== instrumentId);

        if (count === existingOfInst.length) return;

        if (count < existingOfInst.length) {
          get().pushHistorySnapshot();
          const kept = existingOfInst.slice(0, count);
          const removedIds = new Set(existingOfInst.slice(count).map((p) => p.id));
          set((state) => ({
            performers: [...others, ...kept],
            sets: state.sets.map((s) => ({
              ...s,
              performers: s.performers.filter((sp) => !removedIds.has(sp.id)),
            })),
            customSquads: state.customSquads.map((sq) => ({
              ...sq,
              performerIds: sq.performerIds.filter((id) => !removedIds.has(id)),
            })),
            selectedPerformerIds: state.selectedPerformerIds.filter((id) => !removedIds.has(id)),
            props: state.props.map((pr) => ({
              ...pr,
              linkedCrewIds: pr.linkedCrewIds.filter((id) => !removedIds.has(id)),
            })),
          }));
        } else {
          get().pushHistorySnapshot();
          const toAdd = count - existingOfInst.length;
          const isParadeMode = get().drillMode === 'parade';
          const isStationaryInst = Boolean(inst.isStationary);
          const isMidShow = get().sets.length > 1;
          const defaultZone = inst.defaultStationaryZone ?? 'front';
          const curExtra = venue.extraSpace ?? { front: 0, back: 0, left: 0, right: 0 };
          // Auto-open Front Pit / Back Stage space for stationary instruments, OR Back Staging when adding players mid-show (Showdown only!)
          const nextExtra = isStationaryInst
            ? {
                front: defaultZone === 'front' ? Math.max(12, curExtra.front) : curExtra.front,
                back: defaultZone === 'back' ? Math.max(12, curExtra.back) : curExtra.back,
                left: defaultZone === 'left' ? Math.max(10, curExtra.left) : curExtra.left,
                right: defaultZone === 'right' ? Math.max(10, curExtra.right) : curExtra.right,
              }
            : isMidShow && !isParadeMode
            ? { ...curExtra, back: Math.max(10, curExtra.back) }
            : curExtra;
          const nextVenue =
            isStationaryInst || (isMidShow && !isParadeMode)
              ? { ...venue, extraSpace: nextExtra }
              : venue;

          const newPerformers: Performer[] = [];
          const baseIndex = existingOfInst.length;
          const existingZoneCount = performers.filter(
            (p) => p.isStationary && (p.stationaryZone ?? 'front') === defaultZone
          ).length;

          // In Parade Mode, anchor new members cleanly right behind the last player of their SAME instrument
          // (or behind the rear-most marcher if brand-new instrument), ALWAYS facing forward down the road (0 rad)!
          const sameInstSorted = [...existingOfInst].sort((a, b) => a.x - b.x || a.y - b.y);
          const paradeAnchor =
            sameInstSorted[0] ??
            [...performers].sort((a, b) => a.x - b.x)[0] ?? {
              x: venue.width * 0.45,
              y: venue.height / 2,
            };

          for (let i = 0; i < toAdd; i++) {
            const num = baseIndex + i + 1;
            let x: number;
            let y: number;
            if (isParadeMode && !isStationaryInst) {
              // Place inline directly behind/after the last player of the same instrument, inside street curbs!
              const rankStep = 3.0;
              const laneStep = 2.6;
              const filesW = Math.max(2, Math.min(12, get().paradeConfig.filesWide || 6));
              const colIdx = i % filesW;
              const rowIdx = Math.floor(i / filesW) + 1;
              const rawX = paradeAnchor.x - rowIdx * rankStep;
              const rawY =
                existingOfInst.length > 0
                  ? paradeAnchor.y + (colIdx === 0 ? 0 : (colIdx % 2 === 1 ? 1 : -1) * Math.ceil(colIdx / 2) * laneStep)
                  : venue.height / 2 + (colIdx - (Math.min(toAdd, filesW) - 1) / 2) * laneStep;
              x = Math.max(4, Math.min(venue.width - 4, rawX));
              y = Math.max(4, Math.min(venue.height - 4, rawY));
            } else if (isStationaryInst) {
              const pitIdx = existingZoneCount + i;
              const offset = (pitIdx % 2 === 0 ? 1 : -1) * Math.ceil(pitIdx / 2) * 5.5;
              if (defaultZone === 'back') {
                x = Math.min(venue.width - 6, Math.max(6, venue.width / 2 + offset));
                y = -Math.max(5, nextExtra.back * 0.52);
              } else if (defaultZone === 'left') {
                x = -Math.max(4.5, nextExtra.left * 0.52);
                y = Math.min(venue.height - 6, Math.max(6, venue.height / 2 + offset));
              } else if (defaultZone === 'right') {
                x = venue.width + Math.max(4.5, nextExtra.right * 0.52);
                y = Math.min(venue.height - 6, Math.max(6, venue.height / 2 + offset));
              } else {
                x = Math.min(venue.width - 6, Math.max(6, venue.width / 2 + offset));
                y = venue.height + Math.max(5, nextExtra.front * 0.52);
              }
            } else if (isMidShow) {
              // Industry-standard mid-show add: stage newly added players neatly in the Back Staging Area so they NEVER collide with existing formations!
              const offset = (i - (toAdd - 1) / 2) * 4.5;
              x = Math.min(venue.width - 5, Math.max(5, venue.width / 2 + offset));
              y = -Math.max(4.5, nextExtra.back * 0.5);
            } else {
              const spreadCol = (performers.length + i) % 14;
              const spreadRow = Math.floor((performers.length + i) / 14);
              x = Math.min(venue.width - 5, Math.max(5, venue.width * 0.22 + spreadCol * 4));
              y = Math.min(venue.height - 5, Math.max(5, venue.height * 0.24 + spreadRow * 4));
            }
            newPerformers.push({
              id: uid('p'),
              code: `${inst.shortCode}-${num}`,
              name: '',
              instrumentId,
              x: Number(x.toFixed(2)),
              y: Number(y.toFixed(2)),
              facingAngle: isParadeMode
                ? 0
                : isStationaryInst && defaultZone === 'front'
                ? -Math.PI / 2
                : Math.PI / 2,
              elevation: 0,
              isStationary: isStationaryInst ? true : undefined,
              stationaryZone: isStationaryInst ? defaultZone : undefined,
              isUnplaced: isMidShow && !isStationaryInst && !isParadeMode ? true : undefined,
            });
          }
          const newSnaps = newPerformers.map((p) => ({
            id: p.id,
            x: p.x,
            y: p.y,
            facingAngle: p.facingAngle,
          }));
          set((state) => {
            if (isParadeMode && !isStationaryInst) {
              // Auto-reflow the Parade Block so newly added players slot cleanly onto the last line
              // of their SAME instrument and every section behind them shifts cleanly with ZERO overlaps!
              const instMap = new Map(state.instruments.map((ins) => [ins.id, ins]));
              const allCombined = [...others, ...existingOfInst, ...newPerformers];
              const reflowed = computeParadeFormation(
                'parade-block',
                allCombined,
                instMap,
                nextVenue,
                state.paradeConfig
              );
              const reflowMap = new Map(reflowed.map((m) => [m.id, m]));
              const updatedPerfs = allCombined.map((p) => {
                const m = reflowMap.get(p.id);
                return m ? { ...p, x: m.x, y: m.y, facingAngle: m.facingAngle } : p;
              });
              const updatedSets = state.sets.map((s) => {
                const prevActionMap = new Map(s.performers.map((sp) => [sp.id, sp.action]));
                return {
                  ...s,
                  performers: updatedPerfs.map((p) => ({
                    id: p.id,
                    x: p.x,
                    y: p.y,
                    facingAngle: p.facingAngle,
                    action: prevActionMap.get(p.id),
                  })),
                };
              });
              return {
                venue: nextVenue,
                performers: updatedPerfs,
                sets: updatedSets,
                selectedPerformerIds: newPerformers.map((p) => p.id),
                transitionTick: state.transitionTick + 1,
              };
            }

            const nextSets = state.sets.map((s) => ({
              ...s,
              performers: [...s.performers, ...newSnaps],
            }));
            // STRICTLY switch to Set 1 · Opening when adding new members mid-show so you place them from Set 1!
            if (isMidShow && nextSets.length > 0) {
              const set1 = nextSets[0];
              const set1Map = new Map(set1.performers.map((sp) => [sp.id, sp]));
              const allPerfs = [...others, ...existingOfInst, ...newPerformers].map((p) => {
                const s1 = set1Map.get(p.id);
                return s1 ? { ...p, x: s1.x, y: s1.y, facingAngle: s1.facingAngle } : p;
              });
              return {
                venue: nextVenue,
                activeSetId: set1.id,
                performers: allPerfs,
                sets: nextSets,
                selectedPerformerIds: newPerformers.map((p) => p.id),
              };
            }
            return {
              venue: nextVenue,
              performers: [...others, ...existingOfInst, ...newPerformers],
              sets: nextSets,
            };
          });
        }
      },

      addCustomInstrument: (inst, initialCount = 0) => {
        const id = uid('custom');
        const newInst: InstrumentDefinition = {
          ...inst,
          id,
          shortCode: inst.shortCode.toUpperCase().slice(0, 3) || 'CU',
          isCustom: true,
        };
        set((state) => ({ instruments: [...state.instruments, newInst] }));
        if (initialCount > 0) {
          get().setInstrumentCount(id, initialCount);
        }
      },

      updateInstrument: (instrumentId, patch) => {
        const prevInst = get().instruments.find((i) => i.id === instrumentId);
        if (!prevInst) return;

        const cleanCode = patch.shortCode
          ? patch.shortCode.toUpperCase().slice(0, 3)
          : prevInst.shortCode;

        set((state) => {
          const updatedInstruments = state.instruments.map((i) =>
            i.id === instrumentId ? { ...i, ...patch, shortCode: cleanCode } : i
          );

          // If shortCode changed, re-code active performers of this instrument cleanly
          let codeIndex = 1;
          const updatedPerformers =
            cleanCode !== prevInst.shortCode
              ? state.performers.map((p) =>
                  p.instrumentId === instrumentId
                    ? { ...p, code: `${cleanCode}-${codeIndex++}` }
                    : p
                )
              : state.performers;

          return {
            instruments: updatedInstruments,
            performers: updatedPerformers,
          };
        });
      },

      removeInstrument: (instrumentId) => {
        const removedIds = new Set(
          get()
            .performers.filter((p) => p.instrumentId === instrumentId)
            .map((p) => p.id)
        );
        set((state) => ({
          instruments: state.instruments.filter((i) => i.id !== instrumentId),
          performers: state.performers.filter((p) => p.instrumentId !== instrumentId),
          selectedPerformerIds: state.selectedPerformerIds.filter((id) => !removedIds.has(id)),
          props: state.props.map((pr) => ({
            ...pr,
            linkedCrewIds: pr.linkedCrewIds.filter((id) => !removedIds.has(id)),
          })),
        }));
      },

      updatePerformer: (id, patch) => {
        set((state) => {
          const performers = state.performers.map((p) => (p.id === id ? { ...p, ...patch } : p));
          return {
            performers,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: performers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                    })),
                  }
                : s
            ),
          };
        });
      },

      setPerformersAction: (ids, action) => {
        get().pushHistorySnapshot();
        const setIds = new Set(ids);
        set((state) => {
          const performers = state.performers.map((p) =>
            setIds.has(p.id) ? { ...p, currentAction: action } : p
          );
          return {
            performers,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: performers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                    })),
                  }
                : s
            ),
          };
        });
      },

      setPerformersMoveStyle: (ids, moveStyle) => {
        get().pushHistorySnapshot();
        const setIds = new Set(ids);
        set((state) => {
          const performers = state.performers.map((p) =>
            setIds.has(p.id) ? { ...p, currentMoveStyle: moveStyle } : p
          );
          return {
            performers,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: performers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                      waypoints: p.currentWaypoints,
                      timing: p.currentTiming,
                    })),
                  }
                : s
            ),
          };
        });
      },

      setPerformersTiming: (ids, patch) => {
        if (ids.length === 0) return;
        get().pushHistorySnapshot();
        const setIds = new Set(ids);
        set((state) => {
          const performers = state.performers.map((p) => {
            if (!setIds.has(p.id)) return p;
            if (!patch) return { ...p, currentTiming: undefined };
            const merged: MoveTimingConfig = { ...(p.currentTiming ?? {}), ...patch };
            // Clean up default values so untouched players stay lean
            const isDefault =
              (merged.startFrac ?? 0) <= 0.001 &&
              (merged.endFrac ?? 1) >= 0.999 &&
              (merged.loopCount ?? 1) <= 1 &&
              !merged.skipSet &&
              !merged.lockHornFacing &&
              !merged.systematicOrder;
            return { ...p, currentTiming: isDefault ? undefined : merged };
          });
          return {
            performers,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: performers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                      waypoints: p.currentWaypoints,
                      timing: p.currentTiming,
                    })),
                  }
                : s
            ),
          };
        });
      },

      togglePerformersAbsent: (ids) => {
        if (ids.length === 0) return;
        get().pushHistorySnapshot();
        const setIds = new Set(ids);
        set((state) => {
          const selected = state.performers.filter((p) => setIds.has(p.id));
          const allCurrentlyAbsent = selected.length > 0 && selected.every((p) => p.isAbsent);
          const nextAbsent = !allCurrentlyAbsent;
          return {
            performers: state.performers.map((p) =>
              setIds.has(p.id) ? { ...p, isAbsent: nextAbsent ? true : undefined } : p
            ),
          };
        });
      },

      togglePerformersStationary: (ids) => {
        if (ids.length === 0) return;
        get().pushHistorySnapshot();
        const setIds = new Set(ids);
        set((state) => {
          const selected = state.performers.filter((p) => setIds.has(p.id));
          const allCurrentlyStationary =
            selected.length > 0 && selected.every((p) => p.isStationary);
          const nextStationary = !allCurrentlyStationary;
          return {
            performers: state.performers.map((p) =>
              setIds.has(p.id) ? { ...p, isStationary: nextStationary ? true : undefined } : p
            ),
          };
        });
      },

      placeStationaryPerformersInZone: (ids, zone) => {
        if (ids.length === 0) return;
        get().pushHistorySnapshot();
        const setIds = new Set(ids);
        set((state) => {
          const { venue } = state;
          const curExtra = venue.extraSpace ?? { front: 0, back: 0, left: 0, right: 0 };
          const nextExtra = {
            front: zone === 'front' ? Math.max(12, curExtra.front) : curExtra.front,
            back: zone === 'back' ? Math.max(12, curExtra.back) : curExtra.back,
            left: zone === 'left' ? Math.max(10, curExtra.left) : curExtra.left,
            right: zone === 'right' ? Math.max(10, curExtra.right) : curExtra.right,
          };
          const targets = state.performers.filter((p) => setIds.has(p.id));
          const posMap = new Map<string, { x: number; y: number; facingAngle: number }>();
          const spacing = 5.8;
          targets.forEach((p, idx) => {
            const centered = (idx - (targets.length - 1) / 2) * spacing;
            if (zone === 'front') {
              posMap.set(p.id, {
                x: Number(Math.max(5, Math.min(venue.width - 5, venue.width / 2 + centered)).toFixed(2)),
                y: Number((venue.height + Math.max(5, nextExtra.front * 0.52)).toFixed(2)),
                facingAngle: Math.PI / 2,
              });
            } else if (zone === 'back') {
              posMap.set(p.id, {
                x: Number(Math.max(5, Math.min(venue.width - 5, venue.width / 2 + centered)).toFixed(2)),
                y: Number((-Math.max(5, nextExtra.back * 0.52)).toFixed(2)),
                facingAngle: Math.PI / 2,
              });
            } else if (zone === 'left') {
              posMap.set(p.id, {
                x: Number((-Math.max(4.5, nextExtra.left * 0.52)).toFixed(2)),
                y: Number(Math.max(5, Math.min(venue.height - 5, venue.height / 2 + centered)).toFixed(2)),
                facingAngle: Math.PI / 2,
              });
            } else {
              posMap.set(p.id, {
                x: Number((venue.width + Math.max(4.5, nextExtra.right * 0.52)).toFixed(2)),
                y: Number(Math.max(5, Math.min(venue.height - 5, venue.height / 2 + centered)).toFixed(2)),
                facingAngle: Math.PI / 2,
              });
            }
          });

          const nextPerformers = state.performers.map((p) => {
            const np = posMap.get(p.id);
            if (!np) return p;
            return {
              ...p,
              x: np.x,
              y: np.y,
              facingAngle: np.facingAngle,
              isStationary: true,
              stationaryZone: zone,
            };
          });

          return {
            venue: { ...venue, extraSpace: nextExtra },
            performers: nextPerformers,
            sets: state.sets.map((s) => ({
              ...s,
              performers: s.performers.map((sp) => {
                const np = posMap.get(sp.id);
                return np ? { ...sp, x: np.x, y: np.y, facingAngle: np.facingAngle } : sp;
              }),
            })),
          };
        });
      },

      arrangePitSectionLayout: (layout, zone = 'front', spacing = 'normal') => {
        const { performers, venue } = get();
        // Arrange all stationary players in the chosen zone (or all stationary players if none tagged to that zone yet)
        const stationaryAll = performers.filter((p) => p.isStationary);
        if (stationaryAll.length === 0) return 0;
        const zoneFiltered = stationaryAll.filter(
          (p) => (p.stationaryZone ?? 'front') === zone
        );
        const targets = zoneFiltered.length > 0 ? zoneFiltered : stationaryAll;

        get().pushHistorySnapshot();

        // Sort so Marimbas & Table Lyres sit front-center, Synths/Glockenspiels/Timpani/Drumsets neatly grouped!
        const priority = (instId: string) => {
          if (instId === 'marimba') return 0;
          if (instId === 'table_lyre') return 1;
          if (instId === 'concert_glock') return 2;
          if (instId === 'synth_amp') return 3;
          if (instId === 'timpani') return 4;
          if (instId === 'drumset') return 5;
          return 6;
        };
        const ordered = [...targets].sort((a, b) => priority(a.instrumentId) - priority(b.instrumentId));

        const isTwoRow = layout === '2-row' || layout === '2-row-arc';
        const stepX = spacing === 'tight' ? 4.8 : spacing === 'wide' ? 7.6 : 6.0;
        const rowGap = spacing === 'tight' ? 4.4 : spacing === 'wide' ? 6.2 : 5.2;
        const neededApron = isTwoRow ? 16 : 12;

        const curExtra = venue.extraSpace ?? { front: 0, back: 0, left: 0, right: 0 };
        const nextExtra = {
          ...curExtra,
          front: zone === 'front' ? Math.max(neededApron, curExtra.front) : curExtra.front,
          back: zone === 'back' ? Math.max(neededApron, curExtra.back) : curExtra.back,
        };

        const cx = venue.width / 2;
        const isFront = zone === 'front';
        const baseY = isFront
          ? venue.height + (isTwoRow ? 4.2 : Math.max(5.2, nextExtra.front * 0.5))
          : -(isTwoRow ? 4.2 : Math.max(5.2, nextExtra.back * 0.5));
        const dirY = isFront ? 1 : -1;
        const baseFacing = isFront ? -Math.PI / 2 : Math.PI / 2;

        const posMap = new Map<string, { x: number; y: number; facingAngle: number }>();

        if (layout === '1-row') {
          ordered.forEach((p, i) => {
            const offset = (i - (ordered.length - 1) / 2) * stepX;
            posMap.set(p.id, {
              x: Number(Math.max(4, Math.min(venue.width - 4, cx + offset)).toFixed(2)),
              y: Number(baseY.toFixed(2)),
              facingAngle: baseFacing,
            });
          });
        } else if (layout === '2-row') {
          const frontCount = Math.ceil(ordered.length / 2);
          const backCount = ordered.length - frontCount;
          ordered.forEach((p, i) => {
            const inRow0 = i < frontCount;
            const rowIdx = inRow0 ? 0 : 1;
            const idxInRow = inRow0 ? i : i - frontCount;
            const countInRow = inRow0 ? frontCount : backCount;
            const offset = (idxInRow - (countInRow - 1) / 2) * stepX;
            posMap.set(p.id, {
              x: Number(Math.max(4, Math.min(venue.width - 4, cx + offset)).toFixed(2)),
              y: Number((baseY + dirY * rowIdx * rowGap).toFixed(2)),
              facingAngle: baseFacing,
            });
          });
        } else if (layout === 'arc') {
          const arcDepth = Math.min(5.5, Math.max(2.5, ordered.length * 0.45));
          ordered.forEach((p, i) => {
            const t = ordered.length <= 1 ? 0 : (i / (ordered.length - 1)) * 2 - 1; // -1..1
            const x = cx + t * ((ordered.length - 1) * stepX * 0.52);
            const curveY = (1 - t * t) * arcDepth; // bows slightly outward at center
            const angle = baseFacing + t * (isFront ? 0.35 : -0.35);
            posMap.set(p.id, {
              x: Number(Math.max(4, Math.min(venue.width - 4, x)).toFixed(2)),
              y: Number((baseY + dirY * (arcDepth - curveY) * 0.65).toFixed(2)),
              facingAngle: Number(angle.toFixed(3)),
            });
          });
        } else if (layout === '2-row-arc') {
          const frontCount = Math.ceil(ordered.length / 2);
          const backCount = ordered.length - frontCount;
          const arcDepth = 3.8;
          ordered.forEach((p, i) => {
            const inRow0 = i < frontCount;
            const rowIdx = inRow0 ? 0 : 1;
            const idxInRow = inRow0 ? i : i - frontCount;
            const countInRow = inRow0 ? frontCount : backCount;
            const t = countInRow <= 1 ? 0 : (idxInRow / (countInRow - 1)) * 2 - 1;
            const span = Math.max(1, countInRow - 1) * stepX * 0.54;
            const x = cx + t * span;
            const curveOffset = t * t * arcDepth;
            const y = baseY + dirY * (rowIdx * rowGap + curveOffset);
            const angle = baseFacing + t * (isFront ? 0.32 : -0.32);
            posMap.set(p.id, {
              x: Number(Math.max(4, Math.min(venue.width - 4, x)).toFixed(2)),
              y: Number(y.toFixed(2)),
              facingAngle: Number(angle.toFixed(3)),
            });
          });
        } else {
          // 'split-aisle': Left & Right angled wings with a clean open center aisle!
          const half = Math.ceil(ordered.length / 2);
          const aisleGap = stepX * 0.9;
          ordered.forEach((p, i) => {
            const isLeft = i < half;
            const sideIdx = isLeft ? half - 1 - i : i - half;
            const x = isLeft
              ? cx - aisleGap - sideIdx * stepX
              : cx + aisleGap + sideIdx * stepX;
            const y = baseY + dirY * (sideIdx * 1.15);
            const angle = baseFacing + (isLeft ? -0.22 : 0.22) * (isFront ? 1 : -1);
            posMap.set(p.id, {
              x: Number(Math.max(4, Math.min(venue.width - 4, x)).toFixed(2)),
              y: Number(y.toFixed(2)),
              facingAngle: Number(angle.toFixed(3)),
            });
          });
        }

        set((state) => ({
          venue: { ...state.venue, extraSpace: nextExtra },
          transitionTick: state.transitionTick + 1,
          performers: state.performers.map((p) => {
            const np = posMap.get(p.id);
            return np
              ? { ...p, x: np.x, y: np.y, facingAngle: np.facingAngle, isStationary: true, stationaryZone: zone }
              : p;
          }),
          sets: state.sets.map((s) => ({
            ...s,
            performers: s.performers.map((sp) => {
              const np = posMap.get(sp.id);
              return np ? { ...sp, x: np.x, y: np.y, facingAngle: np.facingAngle } : sp;
            }),
          })),
        }));
        return ordered.length;
      },

      autoFixActiveSetCrossings: () => {
        const { sets, activeSetId, performers } = get();
        const idx = sets.findIndex((s) => s.id === activeSetId);
        if (idx <= 0) return 0;
        const prevSet = sets[idx - 1];
        const curSet = sets[idx];
        const { updatedSetBPerformers, fixedCount } = autoSolveCrossingsBetweenSets(
          performers,
          prevSet,
          curSet
        );
        if (fixedCount === 0) return 0;
        get().pushHistorySnapshot();
        const updatedMap = new Map(updatedSetBPerformers.map((sp) => [sp.id, sp]));
        set((state) => ({
          transitionTick: state.transitionTick + 1,
          lastChoreoLabel: `Auto-Fixed ${fixedCount} Crossing${fixedCount > 1 ? 's' : ''}`,
          performers: state.performers.map((p) => {
            const u = updatedMap.get(p.id);
            return u
              ? {
                  ...p,
                  x: u.x,
                  y: u.y,
                  facingAngle: u.facingAngle,
                  currentMoveStyle: u.moveStyle,
                  currentTiming: u.timing,
                }
              : p;
          }),
          sets: state.sets.map((s) =>
            s.id === state.activeSetId ? { ...s, performers: updatedSetBPerformers } : s
          ),
        }));
        return fixedCount;
      },

      addWaypointForPerformers: (ids) => {
        if (ids.length === 0) return;
        get().pushHistorySnapshot();
        const setIds = new Set(ids);
        set((state) => {
          const performers = state.performers.map((p) => {
            if (!setIds.has(p.id)) return p;
            const existing = p.currentWaypoints ?? [];
            const lastWp = existing[existing.length - 1];
            // Avoid stacking duplicate waypoints at the exact same spot
            if (lastWp && Math.hypot(lastWp.x - p.x, lastWp.y - p.y) < 0.35) {
              return p;
            }
            const legStyle =
              p.currentMoveStyle ?? (state.snapToGrid ? 'systematic' : 'straight');
            return {
              ...p,
              currentWaypoints: [
                ...existing,
                {
                  x: p.x,
                  y: p.y,
                  moveStyle: legStyle,
                  systematicOrder: p.currentTiming?.systematicOrder,
                },
              ],
            };
          });
          return {
            performers,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: performers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                      waypoints: p.currentWaypoints,
                      timing: p.currentTiming,
                    })),
                  }
                : s
            ),
          };
        });
      },

      popLastWaypointForPerformers: (ids) => {
        if (ids.length === 0) return;
        get().pushHistorySnapshot();
        const setIds = new Set(ids);
        set((state) => {
          const performers = state.performers.map((p) => {
            if (!setIds.has(p.id)) return p;
            const existing = p.currentWaypoints ?? [];
            if (existing.length === 0) return p;
            const popped = existing[existing.length - 1];
            const remaining = existing.slice(0, -1);
            return {
              ...p,
              x: popped.x,
              y: popped.y,
              currentMoveStyle: popped.moveStyle,
              currentWaypoints: remaining.length > 0 ? remaining : undefined,
            };
          });
          return {
            transitionTick: state.transitionTick + 1,
            performers,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: performers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                      waypoints: p.currentWaypoints,
                      timing: p.currentTiming,
                    })),
                  }
                : s
            ),
          };
        });
      },

      resetPerformersToLastSet: (ids) => {
        const { sets, activeSetId } = get();
        const activeIdx = sets.findIndex((s) => s.id === activeSetId);
        const refSet = activeIdx > 0 ? sets[activeIdx - 1] : sets[0];
        if (!refSet) return;
        get().pushHistorySnapshot();
        const setIds = new Set(ids);
        const lastMap = new Map(refSet.performers.map((p) => [p.id, p]));
        set((state) => {
          const nextPerformers = state.performers.map((p) => {
            if (!setIds.has(p.id)) return p;
            const prev = lastMap.get(p.id);
            if (!prev) return p;
            return {
              ...p,
              x: prev.x,
              y: prev.y,
              facingAngle: prev.facingAngle,
              currentAction: prev.action,
              currentMoveStyle: prev.moveStyle,
              currentWaypoints: undefined,
              currentTiming: undefined,
            };
          });
          return {
            transitionTick: state.transitionTick + 1,
            lastChoreoLabel: `Reset to ${refSet.name}`,
            performers: nextPerformers,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: nextPerformers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                    })),
                  }
                : s
            ),
          };
        });
      },

      movePerformers: (updates) => {
        const map = new Map(updates.map((u) => [u.id, u]));
        const { venue } = get();
        const extra = venue.extraSpace;
        const minX = -(extra?.left ?? 0) + 1.5;
        const maxX = venue.width + (extra?.right ?? 0) - 1.5;
        const minY = -(extra?.back ?? 0) + 1.5;
        const maxY = venue.height + (extra?.front ?? 0) - 1.5;
        set((state) => {
          const stationaryMoved = new Map<string, { x: number; y: number }>();
          const newlyPlacedInShow = new Map<string, { x: number; y: number }>();
          const performers = state.performers.map((p) => {
            const u = map.get(p.id);
            if (!u) return p;
            const nx = Math.max(minX, Math.min(maxX, Number(u.x.toFixed(2))));
            const ny = Math.max(minY, Math.min(maxY, Number(u.y.toFixed(2))));
            if (p.isStationary) {
              stationaryMoved.set(p.id, { x: nx, y: ny });
            }
            const placedNow = Boolean(p.isUnplaced && ny >= 0 && ny <= venue.height);
            if (placedNow) {
              newlyPlacedInShow.set(p.id, { x: nx, y: ny });
            }
            return {
              ...p,
              x: nx,
              y: ny,
              // Once dragged onto the playable field, clear the New Member unplaced alert!
              isUnplaced: placedNow ? false : p.isUnplaced,
            };
          });
          return {
            performers,
            sets: state.sets.map((s) => {
              if (s.id === state.activeSetId) {
                return {
                  ...s,
                  performers: performers.map((p) => ({
                    id: p.id,
                    x: p.x,
                    y: p.y,
                    facingAngle: p.facingAngle,
                    action: p.currentAction,
                    moveStyle: p.currentMoveStyle,
                    waypoints: p.currentWaypoints,
                    timing: p.currentTiming,
                  })),
                };
              }
              // Sync stationary Pit players AND any newly placed mid-show newcomers still parked in staging (including Set 1!)
              if (stationaryMoved.size > 0 || newlyPlacedInShow.size > 0) {
                return {
                  ...s,
                  performers: s.performers.map((sp) => {
                    const sm = stationaryMoved.get(sp.id);
                    if (sm) return { ...sp, x: sm.x, y: sm.y };
                    const np = newlyPlacedInShow.get(sp.id);
                    if (np) {
                      return { ...sp, x: np.x, y: np.y };
                    }
                    return sp;
                  }),
                };
              }
              return s;
            }),
          };
        });
      },

      pushHistorySnapshot: () => {
        const { performers, props, sets, activeSetId } = get();
        const snap: HistorySnapshot = {
          performers: performers.map((p) => ({ ...p })),
          props: props.map((pr) => ({ ...pr, linkedCrewIds: [...pr.linkedCrewIds] })),
          sets: sets.map((s) => ({
            ...s,
            performers: s.performers.map((p) => ({ ...p })),
            props: s.props.map((pr) => ({ ...pr })),
          })),
          activeSetId,
        };
        set((state) => ({
          historyPast: [...state.historyPast.slice(-29), snap],
          historyFuture: [],
        }));
      },

      applyFormation: (updates, label) => {
        get().pushHistorySnapshot();
        const { venue, snapToGrid } = get();
        const extra = venue.extraSpace;
        const minX = -(extra?.left ?? 0) + 1.5;
        const maxX = venue.width + (extra?.right ?? 0) - 1.5;
        const minY = -(extra?.back ?? 0) + 1.5;
        const maxY = venue.height + (extra?.front ?? 0) - 1.5;
        const map = new Map(updates.map((u) => [u.id, u]));
        set((state) => {
          const desiredStyle = snapToGrid ? 'systematic' : 'straight';
          let nextPerformers = state.performers.map((p) => {
            const u = map.get(p.id);
            if (!u) return p;
            const keepSpecial =
              p.currentMoveStyle &&
              p.currentMoveStyle !== 'straight' &&
              p.currentMoveStyle !== 'systematic';
            return {
              ...p,
              x: Math.max(minX, Math.min(maxX, Number(u.x.toFixed(2)))),
              y: Math.max(minY, Math.min(maxY, Number(u.y.toFixed(2)))),
              facingAngle: u.facingAngle ?? p.facingAngle,
              currentMoveStyle: keepSpecial ? p.currentMoveStyle : desiredStyle,
            };
          });
          if (snapToGrid) {
            // Only snap players who are INSIDE the marked field; keep off-field Pit / Staging players untouched!
            const toSnap = nextPerformers.filter(
              (p) =>
                map.has(p.id) &&
                !p.isStationary &&
                p.x >= 0 &&
                p.x <= venue.width &&
                p.y >= 0 &&
                p.y <= venue.height
            );
            const snappedMoved = snapPositionsToLines(toSnap, venue);
            const snappedMap = new Map(snappedMoved.map((p) => [p.id, p]));
            nextPerformers = nextPerformers.map((p) => snappedMap.get(p.id) ?? p);
          }
          return {
            lastChoreoLabel: label ?? state.lastChoreoLabel,
            transitionTick: state.transitionTick + 1,
            performers: nextPerformers,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: nextPerformers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                      waypoints: p.currentWaypoints,
                      timing: p.currentTiming,
                    })),
                  }
                : s
            ),
          };
        });
      },

      previewFormation: (updates, label) => {
        const { performers, venue, snapToGrid, pendingFormation, activeSetId } = get();
        const backupPerformers = pendingFormation
          ? pendingFormation.backupPerformers
          : performers.map((p) => ({ ...p }));
        const originalSetId = pendingFormation ? pendingFormation.originalSetId : activeSetId;
        const map = new Map(updates.map((u) => [u.id, u]));

        const desiredStyle = snapToGrid ? 'systematic' : 'straight';
        let nextPerformers = performers.map((p) => {
          const u = map.get(p.id);
          if (!u) return p;
          const keepSpecial =
            p.currentMoveStyle &&
            p.currentMoveStyle !== 'straight' &&
            p.currentMoveStyle !== 'systematic';
          return {
            ...p,
            x: Math.max(2, Math.min(venue.width - 2, Number(u.x.toFixed(2)))),
            y: Math.max(2, Math.min(venue.height - 2, Number(u.y.toFixed(2)))),
            facingAngle: u.facingAngle ?? p.facingAngle,
            currentMoveStyle: keepSpecial ? p.currentMoveStyle : desiredStyle,
          };
        });
        if (snapToGrid) {
          // Snap every player in this shape strictly onto exact visible (Front Marker x Side Marker) intersections!
          const snappedMoved = snapPositionsToLines(
            nextPerformers.filter((p) => map.has(p.id)),
            venue
          );
          const snappedMap = new Map(snappedMoved.map((p) => [p.id, p]));
          nextPerformers = nextPerformers.map((p) => snappedMap.get(p.id) ?? p);
        }

        // Moves performers visually on stage WITHOUT overwriting the saved Set yet!
        set((state) => ({
          pendingFormation: { label, originalSetId, backupPerformers },
          lastChoreoLabel: label,
          transitionTick: state.transitionTick + 1,
          performers: nextPerformers,
        }));
      },

      commitPendingFormation: () => {
        const { pendingFormation, performers } = get();
        if (!pendingFormation) return;
        // Push the original backup into Undo history before overwriting the active Set
        const { props, sets, activeSetId } = get();
        const backupSnap: HistorySnapshot = {
          performers: pendingFormation.backupPerformers,
          props: props.map((pr) => ({ ...pr, linkedCrewIds: [...pr.linkedCrewIds] })),
          sets: sets.map((s) => ({
            ...s,
            performers: s.performers.map((p) => ({ ...p })),
            props: s.props.map((pr) => ({ ...pr })),
          })),
          activeSetId,
        };
        set((state) => ({
          historyPast: [...state.historyPast.slice(-29), backupSnap],
          historyFuture: [],
          pendingFormation: null,
          sets: state.sets.map((s) =>
            s.id === state.activeSetId
              ? {
                  ...s,
                  performers: performers.map((p) => ({
                    id: p.id,
                    x: p.x,
                    y: p.y,
                    facingAngle: p.facingAngle,
                    action: p.currentAction,
                    moveStyle: p.currentMoveStyle,
                    waypoints: p.currentWaypoints,
                    timing: p.currentTiming,
                  })),
                }
              : s
          ),
        }));
      },

      commitPendingAsNewSet: () => {
        const { pendingFormation, performers, props, sets } = get();
        if (!pendingFormation) return null;
        get().pushHistorySnapshot();
        const setNum = sets.length + 1;
        const newSet: DrillSet = {
          id: uid('set'),
          name: `Set ${setNum}`,
          durationSeconds: 8,
          counts: 16,
          bpm: 120,
          holdSeconds: 2,
          transitionStyle: 'straight',
          notes: '',
          performers: performers.map((p) => ({
            id: p.id,
            x: p.x,
            y: p.y,
            facingAngle: p.facingAngle,
            action: p.currentAction,
            moveStyle: p.currentMoveStyle,
          })),
          props: props.map((pr) => ({
            id: pr.id,
            x: pr.x,
            y: pr.y,
            rotation: pr.rotation,
          })),
        };
        // Keep the previous Set untouched and append the previewed formation as Set N+1!
        set((state) => ({
          pendingFormation: null,
          sets: [...state.sets, newSet],
          activeSetId: newSet.id,
          lastChoreoLabel: `Saved ${newSet.name}`,
        }));
        return newSet;
      },

      cancelPendingFormation: () => {
        const { pendingFormation } = get();
        if (!pendingFormation) return;
        set((state) => ({
          pendingFormation: null,
          snakePath: [],
          transitionTick: state.transitionTick + 1,
          performers: pendingFormation.backupPerformers,
        }));
      },

      undo: () => {
        const { historyPast, performers, props, sets, activeSetId } = get();
        if (historyPast.length === 0) return;
        const previous = historyPast[historyPast.length - 1];
        const currentSnap: HistorySnapshot = {
          performers: performers.map((p) => ({ ...p })),
          props: props.map((pr) => ({ ...pr, linkedCrewIds: [...pr.linkedCrewIds] })),
          sets: sets.map((s) => ({
            ...s,
            performers: s.performers.map((p) => ({ ...p })),
            props: s.props.map((pr) => ({ ...pr })),
          })),
          activeSetId,
        };
        set((state) => ({
          historyPast: state.historyPast.slice(0, -1),
          historyFuture: [currentSnap, ...state.historyFuture.slice(0, 29)],
          transitionTick: state.transitionTick + 1,
          performers: previous.performers,
          props: previous.props,
          sets: previous.sets,
          activeSetId: previous.activeSetId,
        }));
      },

      redo: () => {
        const { historyFuture, performers, props, sets, activeSetId } = get();
        if (historyFuture.length === 0) return;
        const next = historyFuture[0];
        const currentSnap: HistorySnapshot = {
          performers: performers.map((p) => ({ ...p })),
          props: props.map((pr) => ({ ...pr, linkedCrewIds: [...pr.linkedCrewIds] })),
          sets: sets.map((s) => ({
            ...s,
            performers: s.performers.map((p) => ({ ...p })),
            props: s.props.map((pr) => ({ ...pr })),
          })),
          activeSetId,
        };
        set((state) => ({
          historyPast: [...state.historyPast.slice(-29), currentSnap],
          historyFuture: state.historyFuture.slice(1),
          transitionTick: state.transitionTick + 1,
          performers: next.performers,
          props: next.props,
          sets: next.sets,
          activeSetId: next.activeSetId,
        }));
      },

      setIsDrawingSnake: (isDrawingSnake) => set({ isDrawingSnake }),
      setSnakePath: (snakePath) => set({ snakePath }),
      connectSnakeChain: (mode) => {
        const { performers, selectedPerformerIds, snakeSpacing, snakeWidth, venue, snakeChainBackup } = get();
        const ids = buildSnakeChainIds(mode, performers, selectedPerformerIds);
        if (ids.length < 2) return 0;
        const idSet = new Set(ids);
        // Save original spots before connecting so Disconnect can return everyone cleanly!
        const backup =
          snakeChainBackup ??
          performers
            .filter((p) => idSet.has(p.id))
            .map((p) => ({ id: p.id, x: p.x, y: p.y, facingAngle: p.facingAngle }));
        set({
          snakeChainIds: ids,
          snakeChainBackup: backup,
          selectedPerformerIds: ids,
          isDrawingSnake: false,
        });
        // Gently align the chain along its current head at the chosen spacing & width
        const head = performers.find((p) => p.id === ids[0]);
        if (head) {
          get().pushHistorySnapshot();
          const updates = pullSnakeChain(
            ids,
            performers,
            head.x,
            head.y,
            snakeSpacing,
            snakeWidth,
            venue
          );
          const map = new Map(updates.map((u) => [u.id, u]));
          set((state) => {
            const nextPerformers = state.performers.map((p) => {
              const u = map.get(p.id);
              return u ? { ...p, x: u.x, y: u.y, facingAngle: u.facingAngle } : p;
            });
            return {
              performers: nextPerformers,
              transitionTick: state.transitionTick + 1,
              sets: state.sets.map((s) =>
                s.id === state.activeSetId
                  ? {
                      ...s,
                      performers: nextPerformers.map((p) => ({
                        id: p.id,
                        x: p.x,
                        y: p.y,
                        facingAngle: p.facingAngle,
                        action: p.currentAction,
                        moveStyle: p.currentMoveStyle,
                      })),
                    }
                  : s
              ),
            };
          });
        }
        return ids.length;
      },
      pullSnakeHead: (headX, headY) => {
        const { snakeChainIds, performers, snakeSpacing, snakeWidth, venue } = get();
        if (snakeChainIds.length < 2) return;
        const updates = pullSnakeChain(
          snakeChainIds,
          performers,
          headX,
          headY,
          snakeSpacing,
          snakeWidth,
          venue
        );
        const map = new Map(updates.map((u) => [u.id, u]));
        set((state) => {
          const nextPerformers = state.performers.map((p) => {
            const u = map.get(p.id);
            return u ? { ...p, x: u.x, y: u.y, facingAngle: u.facingAngle } : p;
          });
          return {
            performers: nextPerformers,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: nextPerformers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                    })),
                  }
                : s
            ),
          };
        });
      },
      reverseSnakeChain: () =>
        set((state) => ({
          snakeChainIds: [...state.snakeChainIds].reverse(),
        })),
      clearSnakeChain: (restoreOriginal = true) => {
        const { snakeChainBackup } = get();
        if (restoreOriginal && snakeChainBackup && snakeChainBackup.length > 0) {
          const backupMap = new Map(snakeChainBackup.map((b) => [b.id, b]));
          set((state) => {
            const nextPerformers = state.performers.map((p) => {
              const orig = backupMap.get(p.id);
              return orig ? { ...p, x: orig.x, y: orig.y, facingAngle: orig.facingAngle } : p;
            });
            return {
              snakeChainIds: [],
              snakeChainBackup: null,
              transitionTick: state.transitionTick + 1,
              performers: nextPerformers,
              sets: state.sets.map((s) =>
                s.id === state.activeSetId
                  ? {
                      ...s,
                      performers: nextPerformers.map((p) => ({
                        id: p.id,
                        x: p.x,
                        y: p.y,
                        facingAngle: p.facingAngle,
                        action: p.currentAction,
                        moveStyle: p.currentMoveStyle,
                        waypoints: p.currentWaypoints,
                        timing: p.currentTiming,
                      })),
                    }
                  : s
              ),
            };
          });
          return;
        }
        set({ snakeChainIds: [], snakeChainBackup: null });
      },
      setSnakeSpacing: (snakeSpacing) => {
        set({ snakeSpacing });
        const { snakeChainIds, performers } = get();
        if (snakeChainIds.length >= 2) {
          const head = performers.find((p) => p.id === snakeChainIds[0]);
          if (head) get().pullSnakeHead(head.x, head.y);
        }
      },
      setSnakeWidth: (snakeWidth) => {
        set({ snakeWidth });
        const { snakeChainIds, performers } = get();
        if (snakeChainIds.length >= 2) {
          const head = performers.find((p) => p.id === snakeChainIds[0]);
          if (head) get().pullSnakeHead(head.x, head.y);
        }
      },

      gatherSelectedAt: (spot) => {
        const { performers, selectedPerformerIds, venue } = get();
        const selected = selectedPerformerIds
          .map((id) => performers.find((p) => p.id === id))
          .filter((p): p is Performer => Boolean(p && !p.isStationary));
        if (selected.length === 0) return 0;

        let tx = venue.width / 2;
        let ty = venue.height / 2;
        let label = 'Chosen Spot';
        if (typeof spot === 'string') {
          if (spot === 'front') {
            tx = venue.width * 0.5;
            ty = venue.height * 0.8;
            label = 'Front';
          } else if (spot === 'back') {
            tx = venue.width * 0.5;
            ty = venue.height * 0.2;
            label = 'Back';
          } else if (spot === 'left') {
            tx = venue.width * 0.2;
            ty = venue.height * 0.5;
            label = 'Left Side';
          } else if (spot === 'right') {
            tx = venue.width * 0.8;
            ty = venue.height * 0.5;
            label = 'Right Side';
          } else {
            tx = venue.width * 0.5;
            ty = venue.height * 0.5;
            label = 'Center 50';
          }
        } else {
          tx = spot.x;
          ty = spot.y;
        }

        get().pushHistorySnapshot();
        const { gatherOptions, gatherMoveStyle } = get();
        const updates = gatherPerformersAtSpot(selected, tx, ty, venue, gatherOptions);
        get().movePerformers(updates);
        get().setPerformersMoveStyle(
          updates.map((u) => u.id),
          gatherMoveStyle
        );
        set((state) => ({
          isPickingGatherSpot: false,
          transitionTick: state.transitionTick + 1,
          lastChoreoLabel: `Gathered ${updates.length} players (${gatherOptions.shape ?? 'block'}) at ${label}`,
        }));
        martsaGuard.notify({
          tag: 'GROUP GATHERED',
          title: `Gathered ${updates.length} players at ${label}`,
          description: 'Shortest non-crossing travel paths applied — drag any one to move as a unit!',
          tone: 'success',
          actionLabel: 'Undo',
          onAction: () => get().undo(),
        });
        return updates.length;
      },

      straightenSelectedLine: (axis, customIds) => {
        const { performers, selectedPerformerIds, followTrailIds, venue } = get();
        const sourceIds = customIds && customIds.length >= 2 ? customIds : selectedPerformerIds;
        const targets = sourceIds
          .map((id) => performers.find((p) => p.id === id))
          .filter((p): p is Performer => Boolean(p && !p.isStationary));
        if (targets.length < 2) return 0;

        get().pushHistorySnapshot();

        const extra = venue.extraSpace;
        const minX = -(extra?.left ?? 0) + 1.5;
        const maxX = venue.width + (extra?.right ?? 0) - 1.5;
        const minY = -(extra?.back ?? 0) + 1.5;
        const maxY = venue.height + (extra?.front ?? 0) - 1.5;
        const clampX = (v: number) => Math.max(minX, Math.min(maxX, Number(v.toFixed(2))));
        const clampY = (v: number) => Math.max(minY, Math.min(maxY, Number(v.toFixed(2))));

        const updates: Array<{ id: string; x: number; y: number }> = [];

        if (axis === 'row') {
          const sorted = [...targets].sort((a, b) => a.x - b.x);
          const avgY = sorted.reduce((s, p) => s + p.y, 0) / sorted.length;
          const startX = sorted[0].x;
          const endX = sorted[sorted.length - 1].x;
          const span = Math.max(endX - startX, (sorted.length - 1) * 2.5);
          const originX = endX - startX >= (sorted.length - 1) * 2.5 ? startX : (startX + endX) / 2 - span / 2;
          sorted.forEach((p, idx) => {
            const frac = sorted.length === 1 ? 0 : idx / (sorted.length - 1);
            updates.push({ id: p.id, x: clampX(originX + span * frac), y: clampY(avgY) });
          });
        } else if (axis === 'col') {
          const sorted = [...targets].sort((a, b) => a.y - b.y);
          const avgX = sorted.reduce((s, p) => s + p.x, 0) / sorted.length;
          const startY = sorted[0].y;
          const endY = sorted[sorted.length - 1].y;
          const span = Math.max(endY - startY, (sorted.length - 1) * 2.5);
          const originY = endY - startY >= (sorted.length - 1) * 2.5 ? startY : (startY + endY) / 2 - span / 2;
          sorted.forEach((p, idx) => {
            const frac = sorted.length === 1 ? 0 : idx / (sorted.length - 1);
            updates.push({ id: p.id, x: clampX(avgX), y: clampY(originY + span * frac) });
          });
        } else {
          // 'auto': Find the two farthest endpoints and evenly distribute everyone on the straight segment A -> B
          let a = targets[0];
          let b = targets[targets.length - 1];
          let bestDist = -1;
          for (let i = 0; i < targets.length; i++) {
            for (let j = i + 1; j < targets.length; j++) {
              const d = Math.hypot(targets[j].x - targets[i].x, targets[j].y - targets[i].y);
              if (d > bestDist) {
                bestDist = d;
                a = targets[i];
                b = targets[j];
              }
            }
          }
          const vx = b.x - a.x;
          const vy = b.y - a.y;
          const lenSq = Math.max(0.0001, vx * vx + vy * vy);
          const sorted = [...targets].sort(
            (p1, p2) =>
              ((p1.x - a.x) * vx + (p1.y - a.y) * vy) / lenSq -
              ((p2.x - a.x) * vx + (p2.y - a.y) * vy) / lenSq
          );
          sorted.forEach((p, idx) => {
            const frac = sorted.length === 1 ? 0 : idx / (sorted.length - 1);
            updates.push({
              id: p.id,
              x: clampX(a.x + vx * frac),
              y: clampY(a.y + vy * frac),
            });
          });
        }

        get().movePerformers(updates);
        // If a Follow Trail is currently active, sync its anchor startPoints to the straightened positions
        if (followTrailIds.length >= 2) {
          const updatedMap = new Map(updates.map((u) => [u.id, u]));
          const latestPerfs = get().performers;
          const nextStarts = followTrailIds.map((id) => {
            const u = updatedMap.get(id);
            if (u) return { x: u.x, y: u.y };
            const p = latestPerfs.find((x) => x.id === id);
            return { x: p?.x ?? venue.width / 2, y: p?.y ?? venue.height / 2 };
          });
          set({
            followTrailStartPoints: nextStarts,
            followTrailDrawnPath: [nextStarts[0]],
          });
        }
        set((state) => ({
          transitionTick: state.transitionTick + 1,
          lastChoreoLabel: `Straightened ${targets.length} players (${axis === 'row' ? 'Row —' : axis === 'col' ? 'Col |' : 'Line ⟋'})`,
        }));
        martsaGuard.notify({
          tag: 'LINE STRAIGHTENED',
          title: `Dressed ${targets.length} players (${axis === 'row' ? 'Horizontal Row' : axis === 'col' ? 'Vertical Column' : 'Straight Line'})`,
          tone: 'info',
          actionLabel: 'Undo',
          onAction: () => get().undo(),
        });
        return updates.length;
      },

      // === TRUE FOLLOW-THE-LEADER ("FOLLOW TRAIL") — PLAYERS STAY PUT & FOLLOW EXACT S-CURVE ===
      startFollowTrailByMode: (mode) => {
        const { performers, selectedPerformerIds } = get();
        const ids = buildSnakeChainIds(mode, performers, selectedPerformerIds);
        const perfMap = new Map(performers.map((p) => [p.id, p]));
        const ordered = ids
          .map((id) => perfMap.get(id))
          .filter((p): p is Performer => Boolean(p && !p.isStationary));
        if (ordered.length < 2) return 0;
        get().pushHistorySnapshot();
        const orderedIds = ordered.map((p) => p.id);
        const startPoints = ordered.map((p) => ({ x: p.x, y: p.y }));
        // Players stay 100% put in their current spots until the Leader is dragged!
        set({
          snakeChainIds: [],
          snakeChainBackup: null,
          followTrailIds: orderedIds,
          followTrailStartPoints: startPoints,
          followTrailDrawnPath: [{ x: startPoints[0].x, y: startPoints[0].y }],
          selectedPerformerIds: orderedIds,
          lastChoreoLabel: `Follow Trail ${mode === 'row' ? 'Row' : 'Col'} Connected (${orderedIds.length}) — Drag Leader!`,
        });
        return orderedIds.length;
      },

      startFollowTrail: (ids) => {
        const { performers } = get();
        const selected = ids
          .map((id) => performers.find((p) => p.id === id))
          .filter((p): p is Performer => Boolean(p && !p.isStationary));
        if (selected.length < 2) return;
        get().pushHistorySnapshot();
        // Order smoothly from leader (first selected) along nearest-neighbor chain so players stay in their exact spots!
        const ordered: Performer[] = [selected[0]];
        const remaining = selected.slice(1);
        while (remaining.length > 0) {
          const last = ordered[ordered.length - 1];
          let bestIdx = 0;
          let bestD = Infinity;
          for (let i = 0; i < remaining.length; i++) {
            const d = Math.hypot(remaining[i].x - last.x, remaining[i].y - last.y);
            if (d < bestD) {
              bestD = d;
              bestIdx = i;
            }
          }
          ordered.push(remaining.splice(bestIdx, 1)[0]);
        }
        const orderedIds = ordered.map((p) => p.id);
        const startPoints = ordered.map((p) => ({ x: p.x, y: p.y }));
        set({
          snakeChainIds: [],
          snakeChainBackup: null,
          followTrailIds: orderedIds,
          followTrailStartPoints: startPoints,
          followTrailDrawnPath: [{ x: startPoints[0].x, y: startPoints[0].y }],
          selectedPerformerIds: orderedIds,
          lastChoreoLabel: `Follow Trail Ready (${orderedIds.length}) — Drag Leader!`,
        });
      },

      setFollowTrailHead: (performerId) => {
        const { performers, followTrailIds, snakeChainIds, selectedPerformerIds } = get();
        const perfMap = new Map(performers.map((p) => [p.id, p]));
        const anchor = perfMap.get(performerId);
        if (!anchor || anchor.isStationary) return;

        // If Connected Snake is active and includes this player, re-chain Connected Snake with this player as HEAD!
        if (snakeChainIds.length >= 2 && snakeChainIds.includes(performerId)) {
          const pool = snakeChainIds
            .map((id) => perfMap.get(id))
            .filter((p): p is Performer => Boolean(p && p.id !== performerId));
          const ordered: Performer[] = [anchor];
          const remaining = [...pool];
          while (remaining.length > 0) {
            const last = ordered[ordered.length - 1];
            let bestIdx = 0;
            let bestD = Infinity;
            for (let i = 0; i < remaining.length; i++) {
              const d = Math.hypot(remaining[i].x - last.x, remaining[i].y - last.y);
              if (d < bestD) {
                bestD = d;
                bestIdx = i;
              }
            }
            ordered.push(remaining.splice(bestIdx, 1)[0]);
          }
          set({ snakeChainIds: ordered.map((p) => p.id) });
          martsaGuard.notify({
            tag: 'SNAKE HEAD SET',
            title: `${anchor.name || anchor.code} is now the Snake HEAD`,
            tone: 'info',
          });
          return;
        }

        // Otherwise build/re-chain Follow Trail with `performerId` as index 0 (cyan LEADER) — zero player movement!
        const baseIds =
          followTrailIds.length >= 2 && followTrailIds.includes(performerId)
            ? followTrailIds
            : selectedPerformerIds.length >= 2 && selectedPerformerIds.includes(performerId)
            ? selectedPerformerIds
            : performers.filter((p) => !p.isStationary).map((p) => p.id);

        const remaining = baseIds
          .filter((id) => id !== performerId)
          .map((id) => perfMap.get(id))
          .filter((p): p is Performer => Boolean(p && !p.isStationary));
        if (remaining.length === 0) return;

        const ordered: Performer[] = [anchor];
        while (remaining.length > 0) {
          const last = ordered[ordered.length - 1];
          let bestIdx = 0;
          let bestD = Infinity;
          for (let i = 0; i < remaining.length; i++) {
            const d = Math.hypot(remaining[i].x - last.x, remaining[i].y - last.y);
            if (d < bestD) {
              bestD = d;
              bestIdx = i;
            }
          }
          ordered.push(remaining.splice(bestIdx, 1)[0]);
        }

        const orderedIds = ordered.map((p) => p.id);
        const startPoints = ordered.map((p) => ({ x: p.x, y: p.y }));
        set({
          snakeChainIds: [],
          snakeChainBackup: null,
          followTrailIds: orderedIds,
          followTrailStartPoints: startPoints,
          followTrailDrawnPath: [{ x: startPoints[0].x, y: startPoints[0].y }],
          selectedPerformerIds: orderedIds,
          lastChoreoLabel: `Leader set to ${anchor.name || anchor.code} (${orderedIds.length})`,
        });
        martsaGuard.notify({
          tag: 'FOLLOW TRAIL LEADER',
          title: `${anchor.name || anchor.code} is now the cyan LEADER (Head)`,
          description: 'Drag them to lead the curve, or click Stop & Free Band for the next formation.',
          tone: 'success',
        });
      },

      setFollowTrailTail: (performerId) => {
        const { performers, followTrailIds, snakeChainIds, selectedPerformerIds } = get();
        const perfMap = new Map(performers.map((p) => [p.id, p]));
        const tailAnchor = perfMap.get(performerId);
        if (!tailAnchor || tailAnchor.isStationary) return;

        if (snakeChainIds.length >= 2 && snakeChainIds.includes(performerId)) {
          const pool = snakeChainIds
            .map((id) => perfMap.get(id))
            .filter((p): p is Performer => Boolean(p && p.id !== performerId));
          const rev: Performer[] = [tailAnchor];
          const remaining = [...pool];
          while (remaining.length > 0) {
            const last = rev[rev.length - 1];
            let bestIdx = 0;
            let bestD = Infinity;
            for (let i = 0; i < remaining.length; i++) {
              const d = Math.hypot(remaining[i].x - last.x, remaining[i].y - last.y);
              if (d < bestD) {
                bestD = d;
                bestIdx = i;
              }
            }
            rev.push(remaining.splice(bestIdx, 1)[0]);
          }
          rev.reverse(); // Now tailAnchor is strictly LAST (TAIL)!
          set({ snakeChainIds: rev.map((p) => p.id) });
          martsaGuard.notify({
            tag: 'SNAKE TAIL SET',
            title: `${tailAnchor.name || tailAnchor.code} is now the Snake TAIL`,
            tone: 'info',
          });
          return;
        }

        const baseIds =
          followTrailIds.length >= 2 && followTrailIds.includes(performerId)
            ? followTrailIds
            : selectedPerformerIds.length >= 2 && selectedPerformerIds.includes(performerId)
            ? selectedPerformerIds
            : performers.filter((p) => !p.isStationary).map((p) => p.id);

        const remaining = baseIds
          .filter((id) => id !== performerId)
          .map((id) => perfMap.get(id))
          .filter((p): p is Performer => Boolean(p && !p.isStationary));
        if (remaining.length === 0) return;

        // Chain outward from Tail, then reverse so Tail is strictly LAST and opposite end is LEADER!
        const rev: Performer[] = [tailAnchor];
        while (remaining.length > 0) {
          const last = rev[rev.length - 1];
          let bestIdx = 0;
          let bestD = Infinity;
          for (let i = 0; i < remaining.length; i++) {
            const d = Math.hypot(remaining[i].x - last.x, remaining[i].y - last.y);
            if (d < bestD) {
              bestD = d;
              bestIdx = i;
            }
          }
          rev.push(remaining.splice(bestIdx, 1)[0]);
        }
        rev.reverse();

        const orderedIds = rev.map((p) => p.id);
        const startPoints = rev.map((p) => ({ x: p.x, y: p.y }));
        set({
          snakeChainIds: [],
          snakeChainBackup: null,
          followTrailIds: orderedIds,
          followTrailStartPoints: startPoints,
          followTrailDrawnPath: [{ x: startPoints[0].x, y: startPoints[0].y }],
          selectedPerformerIds: orderedIds,
          lastChoreoLabel: `Tail set to ${tailAnchor.name || tailAnchor.code} (${orderedIds.length})`,
        });
        martsaGuard.notify({
          tag: 'FOLLOW TRAIL TAIL',
          title: `${tailAnchor.name || tailAnchor.code} is now the amber TAIL`,
          description: `${rev[0].name || rev[0].code} is now the cyan LEADER (Head).`,
          tone: 'warning',
        });
      },

      applyFollowTrailCurve: (ids, curvePath, label) => {
        const { performers, venue } = get();
        if (curvePath.length < 2) return;
        const selected = ids
          .map((id) => performers.find((p) => p.id === id))
          .filter((p): p is Performer => Boolean(p && !p.isStationary));
        if (selected.length < 2) return;

        get().pushHistorySnapshot();

        // 1. Place selected players DIRECTLY onto the exact Quick Snake Curve (S-Curve / Spiral / Figure-8 / Zig-Zag)
        //    using shortest non-crossing slot assignment so they march the shortest nearby distance onto the curve!
        const rawCurveDots = computeSnakeFormation(curvePath, selected, venue, 0);
        // Enhanced spacing pass on tight inner curves (e.g. Spiral Coil center) so zero players overlap!
        const spacedPerformers = selected.map((p, i) => ({
          ...p,
          x: rawCurveDots[i].x,
          y: rawCurveDots[i].y,
          facingAngle: rawCurveDots[i].facingAngle,
        }));
        const fixedSpacing = resolveCollisions(spacedPerformers, venue, 2.5);
        const fixedMap = new Map(fixedSpacing.map((u) => [u.id, u]));
        const curveSlots = rawCurveDots.map((d, i) => {
          const adj = fixedMap.get(selected[i].id);
          return { x: adj ? adj.x : d.x, y: adj ? adj.y : d.y, facingAngle: d.facingAngle };
        });
        const matched = assignShortestNonCrossingSlots(selected, curveSlots);

        // Order Follow Trail strictly from curve Head (slot 0) -> curve Tail (slot N-1)
        const slotIndexOf = new Map<string, number>();
        matched.forEach((m) => {
          let bestIdx = 0;
          let bestD = Infinity;
          for (let i = 0; i < curveSlots.length; i++) {
            const d = Math.hypot(m.x - curveSlots[i].x, m.y - curveSlots[i].y);
            if (d < bestD) {
              bestD = d;
              bestIdx = i;
            }
          }
          slotIndexOf.set(m.id, bestIdx);
        });
        const orderedMatched = [...matched].sort(
          (a, b) => (slotIndexOf.get(a.id) ?? 0) - (slotIndexOf.get(b.id) ?? 0)
        );

        const orderedIds = orderedMatched.map((m) => m.id);
        const startPoints = orderedMatched.map((m) => ({ x: m.x, y: m.y }));
        const poseMap = new Map(orderedMatched.map((m) => [m.id, m]));

        set((state) => {
          const nextPerformers = state.performers.map((p) => {
            const pose = poseMap.get(p.id);
            if (!pose) return p;
            return {
              ...p,
              x: pose.x,
              y: pose.y,
              facingAngle: pose.facingAngle,
              currentMoveStyle: 'straight' as const,
            };
          });
          return {
            snakeChainIds: [],
            snakeChainBackup: null,
            snakePath: [],
            followTrailIds: orderedIds,
            followTrailStartPoints: startPoints,
            followTrailDrawnPath: [{ x: startPoints[0].x, y: startPoints[0].y }],
            selectedPerformerIds: orderedIds,
            performers: nextPerformers,
            transitionTick: state.transitionTick + 1,
            lastChoreoLabel: `Follow Trail ${label} (${orderedIds.length}) — Drag cyan LEADER!`,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: nextPerformers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                      waypoints: p.currentWaypoints,
                      timing: p.currentTiming,
                    })),
                  }
                : s
            ),
          };
        });
        martsaGuard.notify({
          tag: 'FOLLOW TRAIL READY',
          title: `Formed ${label} (${orderedIds.length} players) & connected Follow Trail`,
          description: 'Drag the glowing cyan LEADER anywhere (or click Swap Leader / Tail)!',
          tone: 'success',
          actionLabel: 'Undo',
          onAction: () => get().undo(),
        });
      },

      applySnakePassThrough: (ids, preset, zone, label, reverse = false) => {
        const { performers, venue } = get();
        const selected = ids
          .map((id) => performers.find((p) => p.id === id))
          .filter((p): p is Performer => Boolean(p && !p.isStationary));
        if (selected.length < 2) return;

        get().pushHistorySnapshot();
        const { curvePath, poses } = computeSnakePassThrough(preset, zone, selected, venue, reverse);
        const poseMap = new Map(poses.map((p) => [p.id, p]));

        set((state) => {
          const nextPerformers = state.performers.map((p) => {
            const pose = poseMap.get(p.id);
            if (!pose) return p;
            return {
              ...p,
              x: pose.x,
              y: pose.y,
              facingAngle: pose.facingAngle,
              currentMoveStyle: 'straight' as const,
              currentWaypoints: pose.waypoints,
              currentTiming: {
                ...(p.currentTiming ?? {}),
                startFrac: pose.startFrac,
                endFrac: 1,
              },
            };
          });
          return {
            snakePath: curvePath,
            snakeChainIds: [],
            followTrailIds: [],
            followTrailStartPoints: [],
            followTrailDrawnPath: [],
            performers: nextPerformers,
            transitionTick: state.transitionTick + 1,
            lastChoreoLabel: `Snake Pass-Through: ${label} (${zone})`,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: nextPerformers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                      waypoints: p.currentWaypoints,
                      timing: p.currentTiming,
                    })),
                  }
                : s
            ),
          };
        });
        martsaGuard.notify({
          tag: 'SNAKE PASS-THROUGH',
          title: `Routed ${poses.length} players through ${label} (${zone})`,
          description: 'Hit Preview Set or open 03 Timeline to watch everyone stream through the snake!',
          tone: 'success',
          actionLabel: 'Undo',
          onAction: () => get().undo(),
        });
      },

      advanceFollowTrailHead: (x, y) => {
        const { followTrailIds, followTrailStartPoints, followTrailDrawnPath, venue } = get();
        if (followTrailIds.length < 2 || followTrailStartPoints.length !== followTrailIds.length) {
          return;
        }
        const lastPt = followTrailDrawnPath[followTrailDrawnPath.length - 1];
        if (lastPt && Math.hypot(x - lastPt.x, y - lastPt.y) < 0.45) return;

        const nextPath = [...followTrailDrawnPath, { x, y }];
        const poses = computeFollowTrailPositions(
          followTrailIds,
          followTrailStartPoints,
          nextPath,
          venue
        );
        const poseMap = new Map(poses.map((p) => [p.id, p]));

        set((state) => {
          const nextPerformers = state.performers.map((p) => {
            const pose = poseMap.get(p.id);
            if (!pose) return p;
            return {
              ...p,
              x: pose.x,
              y: pose.y,
              facingAngle: pose.facingAngle,
              currentMoveStyle: 'straight' as const,
              currentWaypoints: pose.waypoints,
            };
          });
          return {
            followTrailDrawnPath: nextPath,
            performers: nextPerformers,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: nextPerformers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                      waypoints: p.currentWaypoints,
                      timing: p.currentTiming,
                    })),
                  }
                : s
            ),
          };
        });
      },

      reverseFollowTrail: () => {
        const { followTrailIds, followTrailStartPoints } = get();
        if (followTrailIds.length < 2) return;
        const revIds = [...followTrailIds].reverse();
        const revStarts = [...followTrailStartPoints].reverse();
        set({
          followTrailIds: revIds,
          followTrailStartPoints: revStarts,
          followTrailDrawnPath: [{ x: revStarts[0].x, y: revStarts[0].y }],
        });
      },

      finishFollowTrail: (breakOutToNextSet = false) => {
        set({
          followTrailIds: [],
          followTrailStartPoints: [],
          followTrailDrawnPath: [],
          selectedPerformerIds: [],
          lastChoreoLabel: breakOutToNextSet
            ? 'Follow Trail Ended — Ready for Next Formation ✓'
            : 'Follow Trail Applied ✓',
        });
        if (breakOutToNextSet) {
          get().addNextSet();
        }
      },

      cancelFollowTrail: () => {
        const { followTrailIds, followTrailStartPoints } = get();
        if (followTrailIds.length === 0) return;
        const startMap = new Map(followTrailIds.map((id, i) => [id, followTrailStartPoints[i]]));
        set((state) => {
          const nextPerformers = state.performers.map((p) => {
            const st = startMap.get(p.id);
            return st ? { ...p, x: st.x, y: st.y, currentWaypoints: undefined } : p;
          });
          return {
            followTrailIds: [],
            followTrailStartPoints: [],
            followTrailDrawnPath: [],
            performers: nextPerformers,
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    performers: nextPerformers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                      waypoints: p.currentWaypoints,
                      timing: p.currentTiming,
                    })),
                  }
                : s
            ),
          };
        });
      },

      // === 10-MINUTE FULL SHOWDOWN EXAMPLE DRILL LOADER (34 SETS, ALL BAND TYPES) ===
      loadTenMinuteExampleShow: (presetId) => {
        get().saveCurrentDrillToLibrary(false);
        clearSharedShowAudio();
        const built = buildTenMinuteExampleShow(presetId);
        if (built.preset.hasPersisMusic) {
          loadPersisRehearsalTrack(built.sets);
        }
        const newId = uid('drill');
        set((state) => ({
          activeDrillId: newId,
          bandName: built.preset.bandName,
          showName: built.preset.title,
          activeDrillPurpose: built.preset.purpose,
          activeDrillVenueName: 'Competition Arena',
          venue: built.venue,
          fieldTheme: built.preset.fieldTheme,
          instruments: DEFAULT_INSTRUMENTS.map((i) => ({ ...i })),
          performers: built.performers,
          props: [],
          sets: built.sets,
          activeSetId: built.sets[0].id,
          selectedPerformerIds: [],
          selectedPropId: null,
          pendingFormation: null,
          followTrailIds: [],
          followTrailStartPoints: [],
          followTrailDrawnPath: [],
          activeStep: 'stage',
          transitionTick: state.transitionTick + 1,
          lastChoreoLabel: `Loaded 10-Min Demo: ${built.preset.title}`,
        }));
      },

      // === AUTO-FILL UNPLACED NEWCOMERS INTO MATCHING INSTRUMENT LINES (ZERO COLLISIONS) ===
      autoFillUnplacedPerformers: () => {
        const { performers, venue } = get();
        const unplaced = performers.filter((p) => p.isUnplaced && !p.isStationary);
        if (unplaced.length === 0) return 0;

        get().pushHistorySnapshot();
        const placed = performers.filter((p) => !p.isUnplaced && !p.isStationary);
        const occupied: Array<{ x: number; y: number }> = placed.map((p) => ({ x: p.x, y: p.y }));
        const slotMap = new Map<string, { x: number; y: number; facingAngle: number }>();

        const isFree = (x: number, y: number) =>
          x >= 3 &&
          x <= venue.width - 3 &&
          y >= 3 &&
          y <= venue.height - 3 &&
          occupied.every((o) => Math.hypot(o.x - x, o.y - y) >= 2.6);

        for (const newcomer of unplaced) {
          const peers = placed.filter((p) => p.instrumentId === newcomer.instrumentId);
          const pool = peers.length > 0 ? peers : placed;
          const anchor =
            pool.length > 0
              ? pool.reduce((best, p) => (p.x > best.x ? p : best), pool[0])
              : { x: venue.width / 2, y: venue.height / 2, facingAngle: Math.PI / 2 };

          const candidates = [
            { x: anchor.x + 3.5, y: anchor.y },
            { x: anchor.x - 3.5, y: anchor.y },
            { x: anchor.x, y: anchor.y - 3.5 },
            { x: anchor.x, y: anchor.y + 3.5 },
            { x: anchor.x + 7.0, y: anchor.y },
            { x: anchor.x - 7.0, y: anchor.y },
            { x: anchor.x + 3.5, y: anchor.y - 3.5 },
            { x: anchor.x - 3.5, y: anchor.y - 3.5 },
          ];
          let chosen = candidates.find((c) => isFree(c.x, c.y));
          if (!chosen) {
            for (let gy = 8; gy <= venue.height - 8 && !chosen; gy += 4) {
              for (let gx = 8; gx <= venue.width - 8 && !chosen; gx += 4) {
                if (isFree(gx, gy)) chosen = { x: gx, y: gy };
              }
            }
          }
          const finalSpot = chosen ?? { x: venue.width / 2, y: venue.height / 2 };
          occupied.push(finalSpot);
          slotMap.set(newcomer.id, {
            x: Number(finalSpot.x.toFixed(2)),
            y: Number(finalSpot.y.toFixed(2)),
            facingAngle: anchor.facingAngle ?? Math.PI / 2,
          });
        }

        set((state) => {
          const nextPerformers = state.performers.map((p) => {
            const slot = slotMap.get(p.id);
            return slot
              ? { ...p, x: slot.x, y: slot.y, facingAngle: slot.facingAngle, isUnplaced: false }
              : p;
          });
          return {
            performers: nextPerformers,
            transitionTick: state.transitionTick + 1,
            lastChoreoLabel: `Auto-Filled ${slotMap.size} New Member${slotMap.size === 1 ? '' : 's'} ✓`,
            sets: state.sets.map((s) => ({
              ...s,
              performers: s.performers.map((sp) => {
                const slot = slotMap.get(sp.id);
                if (!slot) return sp;
                // Sync newcomer's placed field spot across EVERY Set (Set 1 through Set N) so there is zero phantom travel from staging!
                return { ...sp, x: slot.x, y: slot.y, facingAngle: slot.facingAngle };
              }),
            })),
          };
        });
        return slotMap.size;
      },

      setSelectedPerformers: (ids) =>
        set({ selectedPerformerIds: ids, hoveredPreviewIds: [], selectedPropId: null }),
      setHoveredPreviewIds: (hoveredPreviewIds) => set({ hoveredPreviewIds }),

      selectByInstrument: (instrumentId) => {
        const ids = get()
          .performers.filter((p) => p.instrumentId === instrumentId)
          .map((p) => p.id);
        set({ selectedPerformerIds: ids, selectedPropId: null });
      },

      clearSelection: () => set({ selectedPerformerIds: [], selectedPropId: null }),

      resetAllSetsToOpening: () => {
        get().pushHistorySnapshot();
        const { performers, instruments, props, venue, snapToGrid } = get();
        let arranged = layoutPerformersInStadiumShow(performers, instruments, venue);
        if (snapToGrid) arranged = snapPositionsToLines(arranged, venue);
        const opening = createOpeningSet(arranged, props);
        set((state) => ({
          transitionTick: state.transitionTick + 1,
          performers: arranged,
          sets: [opening],
          activeSetId: opening.id,
          selectedPerformerIds: [],
          selectedPropId: null,
          lastChoreoLabel: 'Reset Entire Show',
        }));
      },

      arrangeAllInBlock: () => {
        get().pushHistorySnapshot();
        const { performers, instruments, venue, snapToGrid } = get();
        let arranged = layoutPerformersInStadiumShow(performers, instruments, venue);
        if (snapToGrid) arranged = snapPositionsToLines(arranged, venue);
        set((state) => ({
          transitionTick: state.transitionTick + 1,
          performers: arranged,
          sets: state.sets.map((s) =>
            s.id === state.activeSetId
              ? {
                  ...s,
                  performers: arranged.map((p) => ({
                    id: p.id,
                    x: p.x,
                    y: p.y,
                    facingAngle: p.facingAngle,
                    action: p.currentAction,
                    moveStyle: p.currentMoveStyle,
                    waypoints: p.currentWaypoints,
                    timing: p.currentTiming,
                  })),
                }
              : s
          ),
        }));
      },

      addProp: (type, label) => {
        const def = PROP_DEFAULTS[type];
        const { venue, props } = get();
        // Stagger new props cleanly so they never pile directly on top of each other
        const offsetX = ((props.length % 5) - 2) * 8;
        const offsetY = Math.floor(props.length / 5) * 6;
        const newProp: PropObject = {
          id: uid('prop'),
          label: label || `${def.label} ${props.length + 1}`,
          type,
          x: Number(Math.max(8, Math.min(venue.width - 8, venue.width / 2 + offsetX)).toFixed(1)),
          y: Number(Math.max(8, Math.min(venue.height - 8, venue.height * 0.22 + offsetY)).toFixed(1)),
          width: def.width,
          height: def.height,
          wallHeight: def.wallHeight,
          rotation: 0,
          color: def.color,
          linkedCrewIds: [],
        };
        set((state) => ({
          props: [...state.props, newProp],
          selectedPropId: newProp.id,
          selectedPerformerIds: [],
        }));
      },

      updateProp: (id, patch) => {
        set((state) => ({
          props: state.props.map((pr) => (pr.id === id ? { ...pr, ...patch } : pr)),
        }));
      },

      movePropWithCrew: (id, newX, newY) => {
        const { props, venue } = get();
        const target = props.find((pr) => pr.id === id);
        if (!target) return;

        const extra = venue.extraSpace;
        const minX = -(extra?.left ?? 0) + 2;
        const maxX = venue.width + (extra?.right ?? 0) - 2;
        const minY = -(extra?.back ?? 0) + 2;
        const maxY = venue.height + (extra?.front ?? 0) - 2;

        const clampedX = Math.max(minX, Math.min(maxX, Number(newX.toFixed(2))));
        const clampedY = Math.max(minY, Math.min(maxY, Number(newY.toFixed(2))));
        const dx = clampedX - target.x;
        const dy = clampedY - target.y;
        const linkedSet = new Set(target.linkedCrewIds);

        set((state) => {
          const nextProps = state.props.map((pr) =>
            pr.id === id ? { ...pr, x: clampedX, y: clampedY } : pr
          );
          const nextPerformers =
            linkedSet.size === 0
              ? state.performers
              : state.performers.map((p) =>
                  linkedSet.has(p.id)
                    ? {
                        ...p,
                        x: Math.max(minX, Math.min(maxX, Number((p.x + dx).toFixed(2)))),
                        y: Math.max(minY, Math.min(maxY, Number((p.y + dy).toFixed(2)))),
                      }
                    : p
                );
          return {
            props: nextProps,
            performers: nextPerformers,
            // Keyframe Prop & Linked Crew positions inside the Active Set so Props smoothly roll across Sets!
            sets: state.sets.map((s) =>
              s.id === state.activeSetId
                ? {
                    ...s,
                    props: nextProps.map((pr) => ({
                      id: pr.id,
                      x: pr.x,
                      y: pr.y,
                      rotation: pr.rotation,
                    })),
                    performers: nextPerformers.map((p) => ({
                      id: p.id,
                      x: p.x,
                      y: p.y,
                      facingAngle: p.facingAngle,
                      action: p.currentAction,
                      moveStyle: p.currentMoveStyle,
                      waypoints: p.currentWaypoints,
                      timing: p.currentTiming,
                    })),
                  }
                : s
            ),
          };
        });
      },

      deleteProp: (id) => {
        set((state) => ({
          props: state.props.filter((pr) => pr.id !== id),
          selectedPropId: state.selectedPropId === id ? null : state.selectedPropId,
        }));
      },

      togglePropCrewLink: (propId, performerId) => {
        set((state) => ({
          props: state.props.map((pr) => {
            if (pr.id !== propId) return pr;
            const exists = pr.linkedCrewIds.includes(performerId);
            return {
              ...pr,
              linkedCrewIds: exists
                ? pr.linkedCrewIds.filter((id) => id !== performerId)
                : [...pr.linkedCrewIds, performerId],
            };
          }),
        }));
      },

      setSelectedProp: (id) => set({ selectedPropId: id, selectedPerformerIds: [] }),

      updateVenueExtraSpace: (patch) =>
        set((state) => {
          const cur = state.venue.extraSpace ?? { front: 0, back: 0, left: 0, right: 0 };
          return {
            venue: {
              ...state.venue,
              extraSpace: {
                front: Math.max(0, Math.min(30, patch.front ?? cur.front)),
                back: Math.max(0, Math.min(30, patch.back ?? cur.back)),
                left: Math.max(0, Math.min(30, patch.left ?? cur.left)),
                right: Math.max(0, Math.min(30, patch.right ?? cur.right)),
              },
            },
          };
        }),

      updateVenueTarp: (patch) =>
        set((state) => ({
          venue: {
            ...state.venue,
            tarpImageUrl:
              'tarpImageUrl' in patch ? patch.tarpImageUrl : state.venue.tarpImageUrl,
            tarpOpacity:
              patch.tarpOpacity !== undefined
                ? Math.max(0.1, Math.min(1, patch.tarpOpacity))
                : state.venue.tarpOpacity,
          },
        })),

      setVenueType: (type) => {
        const oldVenue = get().venue;
        const nextVenue = {
          ...DEFAULT_VENUES[type],
          markers: {
            ...DEFAULT_VENUES[type].markers,
            // Preserve user's chosen Front/Side Marker preferences across venue switches!
            frontMarkerMax: oldVenue.markers?.frontMarkerMax ?? 50,
            frontMarkerPosition: oldVenue.markers?.frontMarkerPosition ?? 'inside',
            sideMarkerMax: oldVenue.markers?.sideMarkerMax ?? 45,
          },
        };
        const scaleX = nextVenue.width / Math.max(1, oldVenue.width);
        const scaleY = nextVenue.height / Math.max(1, oldVenue.height);
        const clampX = (x: number) =>
          Number(Math.max(2, Math.min(nextVenue.width - 2, x * scaleX)).toFixed(2));
        const clampY = (y: number) =>
          Number(Math.max(2, Math.min(nextVenue.height - 2, y * scaleY)).toFixed(2));

        // Auto-match natural field surface theme when switching venues
        const naturalTheme: FieldThemeId =
          type === 'gym'
            ? 'hardwood-gym'
            : type === 'parade'
            ? 'street-asphalt'
            : type === 'stage'
            ? 'blueprint'
            : 'turf-green';

        set((state) => ({
          venue: nextVenue,
          fieldTheme: naturalTheme,
          transitionTick: state.transitionTick + 1,
          performers: state.performers.map((p) => ({
            ...p,
            x: clampX(p.x),
            y: clampY(p.y),
            currentWaypoints: p.currentWaypoints?.map((w) => ({
              ...w,
              x: clampX(w.x),
              y: clampY(w.y),
            })),
          })),
          props: state.props.map((pr) => ({
            ...pr,
            x: Number(Math.max(3, Math.min(nextVenue.width - 3, pr.x * scaleX)).toFixed(2)),
            y: Number(Math.max(3, Math.min(nextVenue.height - 3, pr.y * scaleY)).toFixed(2)),
          })),
          sets: state.sets.map((s) => ({
            ...s,
            performers: s.performers.map((sp) => ({
              ...sp,
              x: clampX(sp.x),
              y: clampY(sp.y),
              waypoints: sp.waypoints?.map((w) => ({
                ...w,
                x: clampX(w.x),
                y: clampY(w.y),
              })),
            })),
            props: s.props.map((pr) => ({
              ...pr,
              x: Number(Math.max(3, Math.min(nextVenue.width - 3, pr.x * scaleX)).toFixed(2)),
              y: Number(Math.max(3, Math.min(nextVenue.height - 3, pr.y * scaleY)).toFixed(2)),
            })),
          })),
        }));
      },

      setCustomVenueSize: (width, height, unitLabel = 'steps') => {
        const oldVenue = get().venue;
        const w = Math.max(20, Math.min(300, width));
        const h = Math.max(20, Math.min(200, height));
        const scaleX = w / Math.max(1, oldVenue.width);
        const scaleY = h / Math.max(1, oldVenue.height);
        const clampX = (x: number) => Number(Math.max(2, Math.min(w - 2, x * scaleX)).toFixed(2));
        const clampY = (y: number) => Number(Math.max(2, Math.min(h - 2, y * scaleY)).toFixed(2));
        const curMarkers = oldVenue.markers ?? DEFAULT_VENUES.custom.markers;

        set((state) => ({
          venue: { type: 'custom', width: w, height: h, unitLabel, markers: curMarkers },
          transitionTick: state.transitionTick + 1,
          performers: state.performers.map((p) => ({
            ...p,
            x: clampX(p.x),
            y: clampY(p.y),
            currentWaypoints: p.currentWaypoints?.map((wp) => ({
              ...wp,
              x: clampX(wp.x),
              y: clampY(wp.y),
            })),
          })),
          props: state.props.map((pr) => ({
            ...pr,
            x: Number(Math.max(3, Math.min(w - 3, pr.x * scaleX)).toFixed(2)),
            y: Number(Math.max(3, Math.min(h - 3, pr.y * scaleY)).toFixed(2)),
          })),
          sets: state.sets.map((s) => ({
            ...s,
            performers: s.performers.map((sp) => ({
              ...sp,
              x: clampX(sp.x),
              y: clampY(sp.y),
              waypoints: sp.waypoints?.map((wp) => ({
                ...wp,
                x: clampX(wp.x),
                y: clampY(wp.y),
              })),
            })),
            props: s.props.map((pr) => ({
              ...pr,
              x: Number(Math.max(3, Math.min(w - 3, pr.x * scaleX)).toFixed(2)),
              y: Number(Math.max(3, Math.min(h - 3, pr.y * scaleY)).toFixed(2)),
            })),
          })),
        }));
      },

      setStudioComplexity: (studioComplexity) => set({ studioComplexity }),
      setUITheme: (uiTheme) => set({ uiTheme }),
      toggleDarkLight: () =>
        set((state) => ({
          uiTheme: state.uiTheme === 'larga-dark' ? 'larga-light' : 'larga-dark',
        })),
      setSchoolColors: (colors) =>
        set((state) => ({
          schoolColors: { ...state.schoolColors, ...colors },
          uiTheme: 'custom-school',
        })),
      setFieldTheme: (fieldTheme) => set({ fieldTheme }),
      setNodeDisplayMode: (nodeDisplayMode) => set({ nodeDisplayMode }),
      toggleSnapToGrid: () => {
        // Pure versatile toggle: never alters players you already moved!
        // Players dragged while Snap is ON record snapped lines + Systematic 90°;
        // players dragged while Snap is OFF record abstract/diagonal positions + Straight.
        set((state) => ({ snapToGrid: !state.snapToGrid }));
      },
      toggleFacingArrows: () => set((state) => ({ showFacingArrows: !state.showFacingArrows })),
      togglePropLinks: () => set((state) => ({ showPropLinks: !state.showPropLinks })),
      toggleGhostOnionSkin: () =>
        set((state) => ({ showGhostOnionSkin: !state.showGhostOnionSkin })),

      loadSharedShowPayload: (payload) =>
        set({
          showName: payload.showName,
          venue: payload.venue,
          fieldTheme: payload.fieldTheme,
          uniformColors: payload.uniformColors,
          instruments: payload.instruments,
          performers: payload.performers,
          props: payload.props,
          sets: payload.sets,
          activeSetId: payload.sets[0]?.id ?? null,
          activeStep: 'pov',
          selectedPerformerIds: [],
          selectedPropId: null,
        }),
    }),
    {
      name: 'project-banda-v2-storage',
      storage: createJSONStorage(() => martsaIdbStorage),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        // Auto-merge any newly added built-in instruments (Marimba, Table Lyre, Drumset, Glockenspiel, etc.)
        // into existing saved rosters so users immediately see them without losing their saved drills!
        const existingIds = new Set(state.instruments.map((i) => i.id));
        const missingDefaults = DEFAULT_INSTRUMENTS.filter((d) => !existingIds.has(d.id));
        if (missingDefaults.length > 0) {
          state.instruments = [...state.instruments, ...missingDefaults];
        }
        // Ensure existing saved shows always have Set 1 · Opening and a valid activeSetId!
        if (!state.sets || state.sets.length === 0) {
          const opening = createOpeningSet(state.performers, state.props);
          state.sets = [opening];
          state.activeSetId = opening.id;
        } else if (!state.sets.some((s) => s.id === state.activeSetId)) {
          state.activeSetId = state.sets[0].id;
        }
        // Auto-restore the currently open drill's saved audio on page refresh!
        const activeRecord = state.savedDrills.find((d) => d.id === state.activeDrillId);
        if (activeRecord?.audioConfig) {
          void restoreDrillAudioConfig(activeRecord.audioConfig, state.sets);
        }
      },
      partialize: (state) => ({
        bandName: state.bandName,
        drillMode: state.drillMode,
        paradeConfig: state.paradeConfig,
        bandLogoUrl: state.bandLogoUrl,
        flagImageUrl: state.flagImageUrl,
        backdropImageUrl: state.backdropImageUrl,
        showName: state.showName,
        activeDrillId: state.activeDrillId,
        activeDrillPurpose: state.activeDrillPurpose,
        activeDrillVenueName: state.activeDrillVenueName,
        activeDrillDate: state.activeDrillDate,
        savedDrills: state.savedDrills,
        activeStep: state.activeStep,
        viewMode: state.viewMode,
        cameraAngle: state.cameraAngle,
        customChoreos: state.customChoreos,
        customSquads: state.customSquads,
        sets: state.sets,
        activeSetId: state.activeSetId,
        uniformColors: state.uniformColors,
        instruments: state.instruments,
        performers: state.performers,
        props: state.props,
        venue: state.venue,
        studioComplexity: state.studioComplexity,
        uiTheme: state.uiTheme,
        schoolColors: state.schoolColors,
        fieldTheme: state.fieldTheme,
        nodeDisplayMode: state.nodeDisplayMode,
        snapToGrid: state.snapToGrid,
        showFacingArrows: state.showFacingArrows,
        showPropLinks: state.showPropLinks,
      }),
    }
  )
);
