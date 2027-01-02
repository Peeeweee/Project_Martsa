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
  /** Stationary Front/Back Ensemble instruments (Marimba, Table Lyre, Drumset, Glockenspiel) stay fixed during whole-band shapes! */
  isStationary?: boolean;
  defaultStationaryZone?: 'front' | 'back' | 'left' | 'right';
}

export interface PathWaypoint {
  x: number;
  y: number;
  moveStyle: TransitionStyle;
  systematicOrder?: 'y-first' | 'x-first';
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
  /** Systematic 90° L-turn order: 'y-first' = Back/Front first then Left/Right (default); 'x-first' = Left/Right first then Back/Front! */
  systematicOrder?: 'y-first' | 'x-first';
}

export interface Performer {
  id: string;
  code: string;
  name: string;
  instrumentId: string;
  gender?: 'male' | 'female';
  avatarUrl?: string;
  x: number;
  y: number;
  facingAngle: number;
  elevation: number;
  currentAction?: string; // e.g., "Horns Up", "Flag Toss", "Jazz Run", "Hold 4"
  currentMoveStyle?: TransitionStyle; // optional per-player transition override
  currentWaypoints?: PathWaypoint[]; // multi-leg chained moves inside a single Set
  currentTiming?: MoveTimingConfig; // per-player start/end timing, loop, or skip-to-rejoin
  isAbsent?: boolean; // Rehearsal Attendance: dims player into a dashed "ABSENT HOLE" without deleting their drill!
  isStationary?: boolean; // Stationary Front Pit / Fixed Spot (e.g., Marimba, Table Lyre, Drumset) — stays locked during whole-band shapes!
  stationaryZone?: 'front' | 'back' | 'left' | 'right';
  /** Flagged true when a brand-new member is added after Sets already exist — highlights them on 02 Stage until dragged or auto-filled! */
  isUnplaced?: boolean;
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
  /** Physical 2.5D marker element style at each sideline marker (Painted, Yard Tent like 10/20/30, Sports Disc Cone, or Pylon) */
  markerStyle?: 'painted' | 'tent' | 'cone' | 'pylon';
  /** Custom color for Tent / Cone / Pylon marker elements */
  markerElementColor?: string;
  /** Distinct Center (50 / middle) marker style (e.g. Tall Traffic Cone so everyone spots the exact center!) */
  centerMarkerStyle?: 'same' | 'tall-cone' | 'tent' | 'cone' | 'pylon';
  /** Custom color for the Center marker (e.g., High-Vis Orange, Neon Green, Yellow, Pink) */
  centerMarkerColor?: string;
}

export interface VenueExtraSpace {
  front: number; // Front Pit space outside the 0 sideline (Marimba / Table Lyre)
  back: number;  // Back Backdrop & Staging space behind the back sideline
  left: number;  // Left Wing staging / prop entry space
  right: number; // Right Wing staging / prop entry space
}

export interface VenueConfig {
  type: VenueType;
  width: number;
  height: number;
  unitLabel: string;
  markers: VenueMarkersConfig;
  extraSpace?: VenueExtraSpace;
  /** Optional custom Floor Tarp / School Court Logo image (Data URL) overlaid on the arena surface */
  tarpImageUrl?: string;
  /** Opacity of the Floor Tarp overlay (0.15 .. 1, default 0.55) */
  tarpOpacity?: number;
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
  /** Optional per-Set broadcast camera angle for 03 Timeline Director Cam & Video Export */
  cameraAngle?: CameraAngleId;
  /** Parade Mode per-segment audio & chop-recovery tag: Drum Cadence (Rest Brass), 4-Count Roll-Off, Main Song, or Standstill Showstop */
  paradeAudioMode?: 'cadence' | 'rolloff' | 'song' | 'showstop';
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

export type DrillMode = 'showdown' | 'parade';

export type ParadeStreetWidth = 'narrow' | 'standard' | 'boulevard';

export type ParadeRouteStyle = 'street' | 'city-oval' | 'oval';

export type ParadeMarchCommand =
  | 'halt'
  | 'forward-march'
  | 'half-step'
  | 'mark-time'
  | 'column-left'
  | 'column-right'
  | 'countermarch';

export type ParadeOrderPreset = 'ph-dlc' | 'marching-band';

export type ParadeFormationId =
  | 'parade-block'
  | 'street-spread'
  | 'split-avenue'
  | 'chevron-spearhead'
  | 'review-salute-right'
  | 'review-salute-left'
  | 'forward-ripple'
  | 'corner-turn-left'
  | 'corner-turn-right'
  | 'countermarch-return'
  | 'u-turn-loop'
  | 'street-serpentine'
  | 'dna-braid'
  | 'street-slalom';

export interface ParadeConfig {
  routeStyle?: ParadeRouteStyle;
  streetWidth: ParadeStreetWidth;
  filesWide: number; // 1..24 columns across the street/track
  rankSpacing: 'tight' | 'normal' | 'relaxed';
  cadenceBpm: number; // 116 (Relaxed), 120 (Standard), 128 (Brisk DLC)
  orderPreset: ParadeOrderPreset;
  sectionOrder: SectionCategory[];
  /** Distance offset (in yards) around the Oval Track loop so directors can advance the corps around curves! */
  ovalOffsetYds?: number;
  /** Optional 3D Roadside Judges' Reviewing Stand landmark for timing Eyes Right / Eyes Left salutes */
  judgesStand?: 'none' | 'right' | 'left';
  /** Optional Street Crosswalk / Intersection landmark for practicing Half Step & Mark Time holds */
  showCrosswalk?: boolean;
  /** Optional 3D Street Pinch-Point / Narrow Bridge barrier markers for practicing 8→4 file compression */
  showPinchPoint?: boolean;
  /** Optional 3D Lead Escort Vehicle ahead of the corps (Fiesta Float, School Banner Jeep, or Sound Truck) */
  leadVehicle?: 'none' | 'banner-jeep' | 'fiesta-float' | 'sound-truck';
  /** Custom 3D Horizontal Band Banner text (defaults to bandName) */
  bannerText?: string;
  /** Custom uploaded 3D Horizontal Band Banner artwork (Data URL) */
  bannerImageUrl?: string;
  /** Banner width multiplier (0.6 .. 2.0, default 1.0) */
  bannerWidthScale?: number;
  /** Banner height multiplier (0.6 .. 1.8, default 1.0) */
  bannerHeightScale?: number;
}

export type DrillPurpose =
  | 'competition'
  | 'parade'
  | 'practice'
  | 'halftime'
  | 'exhibition'
  | 'draft';

export interface DrillAudioConfig {
  kind: 'file' | 'youtube' | 'url' | 'rehearsal';
  title: string;
  sourceUrl?: string;
  rehearsalMode?: 'persis' | 'cadence';
  localFileKey?: string;
  offsetSeconds?: number;
  beatMarkers?: number[];
}

export interface SavedBandDrill {
  id: string;
  name: string;
  drillMode?: DrillMode;
  paradeConfig?: ParadeConfig;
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
  /** Per-drill saved music track (YouTube URL, direct URL, built-in rehearsal synth, or cached local MP3/WAV) */
  audioConfig?: DrillAudioConfig;
  /** Optional uploaded School / Band Crest Logo (Data URL) stamped on 50-yd turf & DM podium */
  bandLogoUrl?: string;
  /** Optional uploaded Color Guard Flag silk design (Data URL) */
  flagImageUrl?: string;
  /** Optional uploaded Competition Backdrop wall design (Data URL) */
  backdropImageUrl?: string;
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
