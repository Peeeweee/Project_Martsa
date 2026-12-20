export type SectionCategory =
  | 'brass'
  | 'woodwinds'
  | 'percussion'
  | 'colorguard'
  | 'majorettes'
  | 'props_crew'
  | 'leadership'
  | 'custom';

export type NodeShape =
  | 'circle'
  | 'diamond'
  | 'square'
  | 'star'
  | 'hexagon'
  | 'triangle'
  | 'shield'
  | 'box';

export interface InstrumentDefinition {
  id: string;
  name: string;
  shortCode: string;
  category: SectionCategory;
  defaultColor: string;
  shape: NodeShape;
  symbol: string;
  isCustom?: boolean;
}

export interface PathWaypoint {
  x: number;
  y: number;
  moveStyle: TransitionStyle;
}

export interface MoveTimingConfig {
  /** Fraction of Set duration when player starts moving (0..0.95, default 0) */
  startFrac?: number;
  /** Fraction of Set duration when player finishes moving (0.05..1, default 1; earlier = Hold/Mark Time) */
  endFrac?: number;
  /** Repeat/loop count inside this Set (1 = normal once, 2..4 = loop) */
  loopCount?: number;
  /** Loop style: ping-pong marches back-and-forth smoothly without teleporting */
  loopMode?: 'ping-pong' | 'cycle';
  /** Skip this Set: player glides continuously across this Set straight to their next non-skipped Set to rejoin the band! */
  skipSet?: boolean;
  /** Lock Horn Facing (Slide / Crab Step): legs march along the path while upper body & horn stay locked to facingAngle (e.g., Front Press Box)! */
  lockHornFacing?: boolean;
}

export interface Performer {
  id: string;
  code: string;
  name: string;
  instrumentId: string;
  avatarUrl?: string;
  x: number;
  y: number;
  facingAngle: number;
  elevation: number;
  currentAction?: string; // e.g., "Horns Up", "Flag Toss", "Jazz Run", "Hold 4"
  currentMoveStyle?: TransitionStyle; // optional per-player transition override
  currentWaypoints?: PathWaypoint[]; // multi-leg chained moves inside a single Set
  currentTiming?: MoveTimingConfig; // per-player start/end timing, loop, or skip-to-rejoin
}

export type PropType = 'backdrop' | 'podium' | 'arch' | 'banner' | 'cart' | 'custom';

export interface PropObject {
  id: string;
  label: string;
  type: PropType;
  x: number;
  y: number;
  width: number;
  height: number;
  wallHeight?: number; // vertical 2.5D / 3D height
  rotation: number;
  color: string;
  linkedCrewIds: string[];
}

export type VenueType = 'football' | 'parade' | 'gym' | 'stage' | 'custom';

export interface VenueMarkersConfig {
  showGrid: boolean;
  gridStep: number;
  showNumbers: boolean;
  markerCount: number; // customizable count of numbered markers across ANY venue
  frontMarkerMax?: number; // beginner-friendly center max for front markers (e.g., 30, 40, 50, 60, 100)
  frontMarkerPosition?: 'inside' | 'on-zero' | 'outside'; // where front markers sit relative to the 0 sideline!
  showMidMarkers: boolean; // PH-style 15/25/35/45 mid-yard markers in a 2nd color
  midMarkerColor: string;
  showSideMarkers: boolean; // Side markers along left & right edges (e.g., 0 - 45)
  sideMarkerMax: number;
  sideMarkerStep: number;
  showHashes: boolean;
  showCenterMark: boolean;
}

export interface VenueConfig {
  type: VenueType;
  width: number;
  height: number;
  unitLabel: string;
  markers: VenueMarkersConfig;
}

export interface UniformColors {
  jacket: string;
  trousers: string;
  bib: string;
  plume: string;
  flag: string;
}

export type TransitionStyle =
  | 'straight'
  | 'systematic'
  | 'arc'
  | 'snake'
  | 'ripple'
  | 'pinwheel';

export interface DrillSet {
  id: string;
  name: string;
  durationSeconds: number;
  counts: number;
  bpm: number;
  holdSeconds: number;
  transitionStyle: TransitionStyle;
  notes: string;
  performers: Array<{
    id: string;
    x: number;
    y: number;
    facingAngle: number;
    action?: string;
    moveStyle?: TransitionStyle;
    waypoints?: PathWaypoint[];
    timing?: MoveTimingConfig;
  }>;
  props: Array<{ id: string; x: number; y: number; rotation: number }>;
}

export type UIThemeId =
  | 'larga-light'
  | 'larga-dark'
  | 'midnight-navy'
  | 'custom-school';

export type FieldThemeId =
  | 'turf-green'
  | 'hardwood-gym'
  | 'street-asphalt'
  | 'blueprint'
  | 'high-contrast';

export type ViewMode = 'stadium-25d' | 'top-down';

export type CameraAngleId =
  | 'front-press'
  | 'high-bleachers'
  | 'back-field'
  | 'left-sideline'
  | 'right-sideline'
  | 'top-down';

export interface CustomChoreo {
  id: string;
  name: string;
  positions: Array<{ id: string; x: number; y: number; facingAngle: number }>;
  createdAt: number;
}

export interface CustomSquad {
  id: string;
  name: string;
  color: string;
  performerIds: string[];
}

export type DrillPurpose =
  | 'competition'
  | 'parade'
  | 'practice'
  | 'halftime'
  | 'exhibition'
  | 'draft';

export interface SavedBandDrill {
  id: string;
  name: string;
  purpose?: DrillPurpose;
  venueName?: string;
  eventDate?: string;
  createdAt: number;
  updatedAt: number;
  archived: boolean;
  venue: VenueConfig;
  fieldTheme: FieldThemeId;
  uniformColors: UniformColors;
  instruments: InstrumentDefinition[];
  performers: Performer[];
  props: PropObject[];
  sets: DrillSet[];
  activeSetId: string;
  customSquads: CustomSquad[];
  customChoreos: CustomChoreo[];
}

export type StudioStep = 'roster' | 'stage' | 'timeline' | 'pov';

export type NodeDisplayMode = 'uniform' | 'avatar' | 'code' | 'name';

export interface SchoolColors {
  primary: string;
  accent: string;
}

export interface StarterTemplate {
  id: string;
  name: string;
  description: string;
  badge: string;
  venue: VenueType;
  counts: Record<string, number>;
  props?: Omit<PropObject, 'id' | 'linkedCrewIds'>[];
}
