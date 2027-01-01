import type {
  InstrumentDefinition,
  MoveTimingConfig,
  Performer,
  VenueConfig,
} from '../types/band';

export type SoundFamilyId =
  | 'lead-brass'
  | 'mid-brass'
  | 'low-brass'
  | 'woodwinds'
  | 'percussion'
  | 'guard';

export type FieldZoneId =
  | 'front'
  | 'mid'
  | 'back'
  | 'left'
  | 'right'
  | 'frame';

export type ZoneSubShape = 'block' | 'arc' | 'line' | 'wedge';
export type ZoneSpacingMode = 'tight' | 'normal' | 'wide';
export type InstrumentSortStyle = 'front-to-back' | 'left-to-right';

export type SoundLayoutPresetId =
  | 'concert-pyramid'
  | 'split-wings'
  | 'drumline-spotlight'
  | 'ph-dlc-front'
  | 'woodwind-ballad'
  | 'brass-power-wall'
  | 'symphonic-shell'
  | 'soloist-window'
  | 'percussion-corner'
  | 'guard-diagonal';

export type SectionWaveMode = 'melody-first' | 'drums-first' | 'center-out';

export interface SoundFamilyMeta {
  id: SoundFamilyId;
  label: string;
  shortLabel: string;
  color: string;
  description: string;
}

export const SOUND_FAMILIES: SoundFamilyMeta[] = [
  {
    id: 'lead-brass',
    label: 'Lead Melody (Trumpets / Lyres)',
    shortLabel: 'Lead Melody',
    color: '#f59e0b',
    description: 'Trumpets, Cornets, Bell Lyres, Drum Majors',
  },
  {
    id: 'mid-brass',
    label: 'Mid Harmony (Altos / Mellos)',
    shortLabel: 'Mid Harmony',
    color: '#fb923c',
    description: 'Mellophones, French Horns, Alto Saxes',
  },
  {
    id: 'low-brass',
    label: 'Low Brass (Trombones / Tubas)',
    shortLabel: 'Low Brass',
    color: '#dc2626',
    description: 'Trombones, Baritones, Euphoniums, Tubas, Sousaphones',
  },
  {
    id: 'woodwinds',
    label: 'Woodwinds (Flutes / Clarinets)',
    shortLabel: 'Woodwinds',
    color: '#14b8a6',
    description: 'Flutes, Piccolos, Clarinets, Tenor/Bari Saxes',
  },
  {
    id: 'percussion',
    label: 'Drums & Percussion',
    shortLabel: 'Percussion',
    color: '#ef4444',
    description: 'Snares, Tenors, Tri-Toms, Bass Drums, Bombos, Cymbals',
  },
  {
    id: 'guard',
    label: 'Color Guard & Majorettes',
    shortLabel: 'Guard & Maj',
    color: '#a855f7',
    description: 'Flags, Rifles, Sabres, Majorettes, Props Crew',
  },
];

export const SOUND_LAYOUT_PRESETS: Array<{
  id: SoundLayoutPresetId;
  label: string;
  shortHint: string;
}> = [
  { id: 'concert-pyramid', label: 'Concert Pyramid', shortHint: 'Lead front · Altos mid · Tubas back · Winds wings' },
  { id: 'split-wings', label: 'Split Wings', shortHint: 'Brass left · Woodwinds right · Drums center 50' },
  { id: 'drumline-spotlight', label: 'Drumline Spotlight', shortHint: 'Drums front wedge · Brass flanking left & right' },
  { id: 'ph-dlc-front', label: 'PH DLC Front', shortHint: 'Bell Lyres front arc · Snares mid · Bombos back' },
  { id: 'woodwind-ballad', label: 'Woodwind Ballad', shortHint: 'Woodwinds front spotlight · Soft brass arc behind' },
  { id: 'brass-power-wall', label: 'Brass Power Wall', shortHint: 'Full brass company front · Winds & drums behind' },
  { id: 'symphonic-shell', label: 'Symphonic Shell', shortHint: '3 curved concert arcs: Lead → Harmony → Bass/Drums' },
  { id: 'soloist-window', label: 'Soloist Window', shortHint: 'Open 50-yd spotlight window framed by full band' },
  { id: 'percussion-corner', label: 'Percussion Corner Break', shortHint: 'Battery front-right box · Brass curved wall · Guard left' },
  { id: 'guard-diagonal', label: 'Guard Diagonal Sweep', shortHint: 'Color Guard front diagonal wave · Hornline power wedge' },
];

export const FIELD_ZONE_LABELS: Record<FieldZoneId, string> = {
  front: 'Front',
  mid: 'Mid',
  back: 'Back',
  left: 'Left',
  right: 'Right',
  frame: 'Frame',
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Classifies any performer into one of the 6 core marching band acoustic voice families. */
export function classifySoundFamily(
  performer: Performer,
  instMap: Map<string, InstrumentDefinition>
): SoundFamilyId {
  const id = performer.instrumentId.toLowerCase();
  const inst = instMap.get(performer.instrumentId);
  const cat = inst?.category;

  // Guard / Majorettes / Props
  if (
    cat === 'colorguard' ||
    cat === 'majorettes' ||
    cat === 'props_crew' ||
    id.includes('guard') ||
    id.includes('flag') ||
    id.includes('majorette') ||
    id.includes('prop')
  ) {
    return 'guard';
  }

  // Lead Melody: Trumpets, Cornets, Bell Lyres, Leadership
  if (
    id.includes('trumpet') ||
    id.includes('cornet') ||
    id.includes('lyre') ||
    id.includes('glock') ||
    cat === 'leadership'
  ) {
    return 'lead-brass';
  }

  // Mid Harmony: Mellophones, Horns, Alto Sax
  if (id.includes('mello') || id.includes('horn') || id.includes('alto')) {
    return 'mid-brass';
  }

  // Low Brass: Trombone, Baritone, Euphonium, Tuba, Sousaphone
  if (
    id.includes('trombone') ||
    id.includes('baritone') ||
    id.includes('euphonium') ||
    id.includes('tuba') ||
    id.includes('sousa')
  ) {
    return 'low-brass';
  }

  // Percussion (non-lyre battery)
  if (
    cat === 'percussion' ||
    id.includes('snare') ||
    id.includes('tenor') ||
    id.includes('tom') ||
    id.includes('bass_drum') ||
    id.includes('bombo') ||
    id.includes('cymbal') ||
    id.includes('drum')
  ) {
    return 'percussion';
  }

  // Woodwinds (Flutes, Clarinets, Saxes)
  if (cat === 'woodwinds' || id.includes('flute') || id.includes('clarinet') || id.includes('sax')) {
    return 'woodwinds';
  }

  // Remaining brass defaults to lead-brass
  if (cat === 'brass') return 'lead-brass';
  return 'lead-brass';
}

/**
 * Sorts performers so identical instruments & voice families stand side-by-side
 * inside ANY of the 14 shapes!
 */
export function sortPerformersBySoundFamily(
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  style: InstrumentSortStyle = 'front-to-back'
): Performer[] {
  const order: Record<SoundFamilyId, number> =
    style === 'left-to-right'
      ? {
          'lead-brass': 0,
          'mid-brass': 1,
          'low-brass': 2,
          percussion: 3,
          woodwinds: 4,
          guard: 5,
        }
      : {
          'lead-brass': 0,
          'mid-brass': 1,
          woodwinds: 2,
          'low-brass': 3,
          percussion: 4,
          guard: 5,
        };

  return [...performers].sort((a, b) => {
    const fa = order[classifySoundFamily(a, instMap)];
    const fb = order[classifySoundFamily(b, instMap)];
    if (fa !== fb) return fa - fb;
    if (a.instrumentId !== b.instrumentId) return a.instrumentId.localeCompare(b.instrumentId);
    return a.code.localeCompare(b.code, undefined, { numeric: true });
  });
}

interface ZoneRect {
  cx: number;
  cy: number;
  width: number;
  height: number;
}

/** Places a single instrument group cleanly inside a target field zone with zero collisions. */
function layoutGroupInZone(
  members: Performer[],
  zone: ZoneRect,
  subShape: ZoneSubShape,
  spacing: ZoneSpacingMode,
  venue: VenueConfig
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  if (members.length === 0) return [];
  const stepGap = spacing === 'tight' ? 2.4 : spacing === 'wide' ? 4.4 : 3.3;
  const minX = 3.5;
  const maxX = venue.width - 3.5;
  const minY = 3.5;
  const maxY = venue.height - 3.5;

  // Sort internally by exact instrumentId & code so identical horns stay right next to each other
  const sorted = [...members].sort((a, b) => {
    if (a.instrumentId !== b.instrumentId) return a.instrumentId.localeCompare(b.instrumentId);
    return a.code.localeCompare(b.code, undefined, { numeric: true });
  });

  const n = sorted.length;
  const results: Array<{ id: string; x: number; y: number; facingAngle: number }> = [];

  if (subShape === 'line') {
    const maxPerRow = Math.max(2, Math.floor(zone.width / stepGap));
    const rows = Math.ceil(n / maxPerRow);
    const cols = Math.ceil(n / rows);
    const spanX = Math.min(zone.width, (cols - 1) * stepGap);
    const spanY = Math.min(zone.height, Math.max(0, (rows - 1) * stepGap));
    sorted.forEach((p, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const rowCount = r === rows - 1 ? n - r * cols : cols;
      const rowSpan = rowCount > 1 ? Math.min(zone.width, (rowCount - 1) * stepGap) : 0;
      const x = zone.cx + (rowCount > 1 ? (c / (rowCount - 1) - 0.5) * rowSpan : 0);
      const y = zone.cy + (rows > 1 ? (r / (rows - 1) - 0.5) * spanY : 0);
      results.push({
        id: p.id,
        x: Number(clamp(x, minX, maxX).toFixed(2)),
        y: Number(clamp(y, minY, maxY).toFixed(2)),
        facingAngle: Math.PI / 2,
      });
    });
    void spanX;
    return results;
  }

  if (subShape === 'arc') {
    const rows = n > 14 ? 2 : 1;
    const perRow = Math.ceil(n / rows);
    const arcDepth = Math.min(zone.height * 0.45, 5.5);
    sorted.forEach((p, idx) => {
      const r = Math.floor(idx / perRow);
      const c = idx % perRow;
      const countInRow = r === rows - 1 ? n - r * perRow : perRow;
      const frac = countInRow <= 1 ? 0 : (c / (countInRow - 1)) * 2 - 1; // -1..1
      const halfSpan = Math.min(zone.width / 2, Math.max(stepGap, ((countInRow - 1) * stepGap) / 2));
      const x = zone.cx + frac * halfSpan;
      // Smile arc opening toward the audience (center slightly farther back, wings forward)
      const bow = (1 - frac * frac) * arcDepth;
      const y = zone.cy - bow + r * stepGap;
      results.push({
        id: p.id,
        x: Number(clamp(x, minX, maxX).toFixed(2)),
        y: Number(clamp(y, minY, maxY).toFixed(2)),
        facingAngle: Math.PI / 2,
      });
    });
    return results;
  }

  if (subShape === 'wedge') {
    const rows = Math.max(1, Math.ceil(Math.sqrt(n * 0.7)));
    const perRow = Math.ceil(n / rows);
    const depth = Math.min(zone.height * 0.65, 8);
    sorted.forEach((p, idx) => {
      const r = Math.floor(idx / perRow);
      const c = idx % perRow;
      const countInRow = r === rows - 1 ? n - r * perRow : perRow;
      const frac = countInRow <= 1 ? 0 : (c / (countInRow - 1)) * 2 - 1;
      const halfSpan = Math.min(zone.width / 2, Math.max(stepGap, ((countInRow - 1) * stepGap) / 2));
      const x = zone.cx + frac * halfSpan;
      // Pointed V-wedge aimed toward the front sideline (+y)
      const y = zone.cy + (1 - Math.abs(frac)) * depth - r * stepGap;
      results.push({
        id: p.id,
        x: Number(clamp(x, minX, maxX).toFixed(2)),
        y: Number(clamp(y, minY, maxY).toFixed(2)),
        facingAngle: Math.PI / 2,
      });
    });
    return results;
  }

  // Default: crisp concert 'block'
  const aspect = Math.max(0.6, zone.width / Math.max(4, zone.height));
  const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * aspect))));
  const rows = Math.ceil(n / cols);
  const gapX = Math.min(stepGap, zone.width / Math.max(1, cols));
  const gapY = Math.min(stepGap, zone.height / Math.max(1, rows));

  sorted.forEach((p, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const countInRow = r === rows - 1 ? n - r * cols : cols;
    const x = zone.cx + (c - (countInRow - 1) / 2) * gapX;
    const y = zone.cy + (r - (rows - 1) / 2) * gapY;
    results.push({
      id: p.id,
      x: Number(clamp(x, minX, maxX).toFixed(2)),
      y: Number(clamp(y, minY, maxY).toFixed(2)),
      facingAngle: Math.PI / 2,
    });
  });

  return results;
}

/** Places Guard / Frame group symmetrically split on left & right outer edges! */
function layoutFrameGroup(
  members: Performer[],
  venue: VenueConfig,
  spacing: ZoneSpacingMode
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  if (members.length === 0) return [];
  const half = Math.ceil(members.length / 2);
  const leftMembers = members.slice(0, half);
  const rightMembers = members.slice(half);
  const leftZone: ZoneRect = {
    cx: venue.width * 0.14,
    cy: venue.height * 0.56,
    width: venue.width * 0.16,
    height: venue.height * 0.62,
  };
  const rightZone: ZoneRect = {
    cx: venue.width * 0.86,
    cy: venue.height * 0.56,
    width: venue.width * 0.16,
    height: venue.height * 0.62,
  };
  return [
    ...layoutGroupInZone(leftMembers, leftZone, 'arc', spacing, venue),
    ...layoutGroupInZone(rightMembers, rightZone, 'arc', spacing, venue),
  ];
}

function getZoneRect(zoneId: FieldZoneId, venue: VenueConfig): ZoneRect {
  const w = venue.width;
  const h = venue.height;
  switch (zoneId) {
    case 'front':
      return { cx: w * 0.5, cy: h * 0.76, width: w * 0.52, height: h * 0.22 };
    case 'mid':
      return { cx: w * 0.5, cy: h * 0.5, width: w * 0.5, height: h * 0.24 };
    case 'back':
      return { cx: w * 0.5, cy: h * 0.24, width: w * 0.52, height: h * 0.22 };
    case 'left':
      return { cx: w * 0.24, cy: h * 0.52, width: w * 0.28, height: h * 0.44 };
    case 'right':
      return { cx: w * 0.76, cy: h * 0.52, width: w * 0.28, height: h * 0.44 };
    case 'frame':
    default:
      return { cx: w * 0.5, cy: h * 0.84, width: w * 0.78, height: h * 0.16 };
  }
}

export interface CustomZoneAssignment {
  zone: FieldZoneId;
  subShape: ZoneSubShape;
}

export const DEFAULT_ZONE_ASSIGNMENTS: Record<SoundFamilyId, CustomZoneAssignment> = {
  'lead-brass': { zone: 'front', subShape: 'arc' },
  'mid-brass': { zone: 'mid', subShape: 'block' },
  'low-brass': { zone: 'back', subShape: 'block' },
  woodwinds: { zone: 'left', subShape: 'block' },
  percussion: { zone: 'right', subShape: 'block' },
  guard: { zone: 'frame', subShape: 'arc' },
};

/** Applies the user's custom Whiteboard 6-Zone Mapper assignments cleanly with zero overlaps! */
export function computeCustomSoundZones(
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  assignments: Record<SoundFamilyId, CustomZoneAssignment>,
  spacing: ZoneSpacingMode,
  venue: VenueConfig
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  const mobile = performers.filter((p) => !p.isStationary);
  const grouped = new Map<SoundFamilyId, Performer[]>();
  for (const p of mobile) {
    const fam = classifySoundFamily(p, instMap);
    const list = grouped.get(fam) ?? [];
    list.push(p);
    grouped.set(fam, list);
  }

  // Group families that share the same zone so they stack side-by-side without overlapping!
  const byZone = new Map<FieldZoneId, Array<{ fam: SoundFamilyId; members: Performer[]; subShape: ZoneSubShape }>>();
  for (const [fam, members] of grouped.entries()) {
    const cfg = assignments[fam] ?? DEFAULT_ZONE_ASSIGNMENTS[fam];
    const list = byZone.get(cfg.zone) ?? [];
    list.push({ fam, members, subShape: cfg.subShape });
    byZone.set(cfg.zone, list);
  }

  const updates: Array<{ id: string; x: number; y: number; facingAngle: number }> = [];

  for (const [zoneId, entries] of byZone.entries()) {
    if (zoneId === 'frame') {
      const allFrame = entries.flatMap((e) => e.members);
      updates.push(...layoutFrameGroup(allFrame, venue, spacing));
      continue;
    }
    const baseRect = getZoneRect(zoneId, venue);
    if (entries.length === 1) {
      updates.push(...layoutGroupInZone(entries[0].members, baseRect, entries[0].subShape, spacing, venue));
    } else {
      // Subdivide the shared zone horizontally so multiple families in the same zone sit neatly side-by-side!
      const sliceW = baseRect.width / entries.length;
      entries.forEach((entry, idx) => {
        const subRect: ZoneRect = {
          cx: baseRect.cx - baseRect.width / 2 + sliceW * (idx + 0.5),
          cy: baseRect.cy,
          width: Math.max(8, sliceW - 2.5),
          height: baseRect.height,
        };
        updates.push(...layoutGroupInZone(entry.members, subRect, entry.subShape, spacing, venue));
      });
    }
  }

  return updates;
}

/** Computes any of the 8 championship Acoustic Sound Staging presets! */
export function computeSoundLayoutPreset(
  presetId: SoundLayoutPresetId,
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  venue: VenueConfig
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  const mobile = performers.filter((p) => !p.isStationary);
  if (mobile.length === 0) return [];

  const byFam: Record<SoundFamilyId, Performer[]> = {
    'lead-brass': [],
    'mid-brass': [],
    'low-brass': [],
    woodwinds: [],
    percussion: [],
    guard: [],
  };
  for (const p of mobile) {
    byFam[classifySoundFamily(p, instMap)].push(p);
  }

  const w = venue.width;
  const h = venue.height;

  switch (presetId) {
    case 'concert-pyramid': {
      // Classic Championship Concert Pyramid:
      // Trumpets/Lyres Front-Center, Altos Mid-Front, Percussion Center Listening Triangle,
      // Tubas Back-Center, Woodwinds Left & Right Wings, Guard Framing Outer Edges
      const wwHalf = Math.ceil(byFam.woodwinds.length / 2);
      return [
        ...layoutGroupInZone(byFam['lead-brass'], { cx: w * 0.5, cy: h * 0.74, width: w * 0.42, height: h * 0.16 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(byFam['mid-brass'], { cx: w * 0.5, cy: h * 0.56, width: w * 0.36, height: h * 0.14 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(byFam.percussion, { cx: w * 0.5, cy: h * 0.38, width: w * 0.32, height: h * 0.14 }, 'block', 'tight', venue),
        ...layoutGroupInZone(byFam['low-brass'], { cx: w * 0.5, cy: h * 0.2, width: w * 0.38, height: h * 0.14 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(byFam.woodwinds.slice(0, wwHalf), { cx: w * 0.24, cy: h * 0.62, width: w * 0.2, height: h * 0.34 }, 'block', 'normal', venue),
        ...layoutGroupInZone(byFam.woodwinds.slice(wwHalf), { cx: w * 0.76, cy: h * 0.62, width: w * 0.2, height: h * 0.34 }, 'block', 'normal', venue),
        ...layoutFrameGroup(byFam.guard, venue, 'wide'),
      ];
    }

    case 'split-wings': {
      const allBrass = [...byFam['lead-brass'], ...byFam['mid-brass'], ...byFam['low-brass']];
      return [
        ...layoutGroupInZone(allBrass, { cx: w * 0.26, cy: h * 0.54, width: w * 0.32, height: h * 0.48 }, 'block', 'normal', venue),
        ...layoutGroupInZone(byFam.woodwinds, { cx: w * 0.74, cy: h * 0.54, width: w * 0.32, height: h * 0.48 }, 'block', 'normal', venue),
        ...layoutGroupInZone(byFam.percussion, { cx: w * 0.5, cy: h * 0.42, width: w * 0.18, height: h * 0.36 }, 'wedge', 'tight', venue),
        ...layoutGroupInZone(byFam.guard, { cx: w * 0.5, cy: h * 0.8, width: w * 0.68, height: h * 0.12 }, 'arc', 'wide', venue),
      ];
    }

    case 'drumline-spotlight': {
      const allBrass = [...byFam['lead-brass'], ...byFam['mid-brass'], ...byFam['low-brass']];
      const bHalf = Math.ceil(allBrass.length / 2);
      return [
        ...layoutGroupInZone(byFam.percussion, { cx: w * 0.5, cy: h * 0.7, width: w * 0.34, height: h * 0.24 }, 'wedge', 'normal', venue),
        ...layoutGroupInZone(allBrass.slice(0, bHalf), { cx: w * 0.24, cy: h * 0.52, width: w * 0.24, height: h * 0.4 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(allBrass.slice(bHalf), { cx: w * 0.76, cy: h * 0.52, width: w * 0.24, height: h * 0.4 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(byFam.woodwinds, { cx: w * 0.5, cy: h * 0.24, width: w * 0.44, height: h * 0.18 }, 'arc', 'normal', venue),
        ...layoutFrameGroup(byFam.guard, venue, 'wide'),
      ];
    }

    case 'ph-dlc-front': {
      // Authentic Philippine Drum & Lyre Corps (Sinulog / Musikahan):
      // Bell Lyres / Lead Front Arc -> Snares & Tri-Toms Mid -> Bombos/Low Back -> Majorettes & Guard Framing
      const snaresAndToms = byFam.percussion.filter(
        (p) => !p.instrumentId.includes('bass') && !p.instrumentId.includes('bombo') && !p.instrumentId.includes('cymbal')
      );
      const bombosAndCymbals = byFam.percussion.filter(
        (p) => p.instrumentId.includes('bass') || p.instrumentId.includes('bombo') || p.instrumentId.includes('cymbal')
      );
      return [
        ...layoutGroupInZone([...byFam['lead-brass'], ...byFam['mid-brass']], { cx: w * 0.5, cy: h * 0.74, width: w * 0.56, height: h * 0.18 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(snaresAndToms, { cx: w * 0.5, cy: h * 0.52, width: w * 0.42, height: h * 0.16 }, 'line', 'normal', venue),
        ...layoutGroupInZone([...bombosAndCymbals, ...byFam['low-brass']], { cx: w * 0.5, cy: h * 0.3, width: w * 0.44, height: h * 0.16 }, 'line', 'normal', venue),
        ...layoutGroupInZone(byFam.woodwinds, { cx: w * 0.5, cy: h * 0.16, width: w * 0.4, height: h * 0.12 }, 'line', 'normal', venue),
        ...layoutFrameGroup(byFam.guard, venue, 'wide'),
      ];
    }

    case 'woodwind-ballad': {
      const allBrass = [...byFam['lead-brass'], ...byFam['mid-brass'], ...byFam['low-brass']];
      return [
        ...layoutGroupInZone(byFam.woodwinds, { cx: w * 0.5, cy: h * 0.74, width: w * 0.46, height: h * 0.2 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(allBrass, { cx: w * 0.5, cy: h * 0.46, width: w * 0.56, height: h * 0.24 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(byFam.percussion, { cx: w * 0.5, cy: h * 0.2, width: w * 0.32, height: h * 0.14 }, 'line', 'tight', venue),
        ...layoutFrameGroup(byFam.guard, venue, 'wide'),
      ];
    }

    case 'brass-power-wall': {
      const allBrass = [...byFam['lead-brass'], ...byFam['mid-brass'], ...byFam['low-brass']];
      return [
        ...layoutGroupInZone(allBrass, { cx: w * 0.5, cy: h * 0.74, width: w * 0.76, height: h * 0.18 }, 'line', 'tight', venue),
        ...layoutGroupInZone(byFam.woodwinds, { cx: w * 0.5, cy: h * 0.5, width: w * 0.62, height: h * 0.16 }, 'line', 'normal', venue),
        ...layoutGroupInZone(byFam.percussion, { cx: w * 0.5, cy: h * 0.28, width: w * 0.38, height: h * 0.14 }, 'block', 'tight', venue),
        ...layoutFrameGroup(byFam.guard, venue, 'wide'),
      ];
    }

    case 'symphonic-shell': {
      // Triple Curved Concert Shell: Front Arc (Lead) -> Mid Arc (Mid + Winds) -> Back Arc (Low Brass + Perc)
      return [
        ...layoutGroupInZone(byFam['lead-brass'], { cx: w * 0.5, cy: h * 0.74, width: w * 0.56, height: h * 0.14 }, 'arc', 'normal', venue),
        ...layoutGroupInZone([...byFam['mid-brass'], ...byFam.woodwinds], { cx: w * 0.5, cy: h * 0.52, width: w * 0.68, height: h * 0.18 }, 'arc', 'normal', venue),
        ...layoutGroupInZone([...byFam['low-brass'], ...byFam.percussion], { cx: w * 0.5, cy: h * 0.28, width: w * 0.64, height: h * 0.18 }, 'arc', 'normal', venue),
        ...layoutFrameGroup(byFam.guard, venue, 'wide'),
      ];
    }

    case 'soloist-window': {
      // Opens a clean center 50-yd spotlight window for the first 1–2 lead players while framing everyone around them!
      const soloists =
        byFam['lead-brass'].length > 0
          ? byFam['lead-brass'].slice(0, Math.min(2, byFam['lead-brass'].length))
          : mobile.slice(0, 1);
      const soloIds = new Set(soloists.map((p) => p.id));
      const restLeft: Performer[] = [];
      const restRight: Performer[] = [];
      const restBack: Performer[] = [];

      const orderedRest = sortPerformersBySoundFamily(
        mobile.filter((p) => !soloIds.has(p.id) && classifySoundFamily(p, instMap) !== 'guard'),
        instMap,
        'left-to-right'
      );
      orderedRest.forEach((p, idx) => {
        const mod = idx % 3;
        if (mod === 0) restLeft.push(p);
        else if (mod === 1) restRight.push(p);
        else restBack.push(p);
      });

      return [
        ...layoutGroupInZone(soloists, { cx: w * 0.5, cy: h * 0.76, width: w * 0.12, height: h * 0.1 }, 'line', 'wide', venue),
        ...layoutGroupInZone(restLeft, { cx: w * 0.24, cy: h * 0.54, width: w * 0.26, height: h * 0.44 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(restRight, { cx: w * 0.76, cy: h * 0.54, width: w * 0.26, height: h * 0.44 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(restBack, { cx: w * 0.5, cy: h * 0.24, width: w * 0.46, height: h * 0.18 }, 'arc', 'normal', venue),
        ...layoutFrameGroup(byFam.guard, venue, 'wide'),
      ];
    }

    case 'percussion-corner': {
      // Las Piñas Band Competition Style: Battery breaks out into front-right feature corner,
      // Brass + Woodwinds project in a curved diagonal arc left-center, Color Guard frames left wing!
      const horns = [...byFam['lead-brass'], ...byFam['mid-brass'], ...byFam.woodwinds];
      return [
        ...layoutGroupInZone(byFam.percussion, { cx: w * 0.76, cy: h * 0.76, width: w * 0.22, height: h * 0.22 }, 'block', 'tight', venue),
        ...layoutGroupInZone(horns, { cx: w * 0.44, cy: h * 0.52, width: w * 0.44, height: h * 0.28 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(byFam['low-brass'], { cx: w * 0.38, cy: h * 0.25, width: w * 0.38, height: h * 0.16 }, 'arc', 'normal', venue),
        ...layoutGroupInZone(byFam.guard, { cx: w * 0.18, cy: h * 0.68, width: w * 0.18, height: h * 0.38 }, 'line', 'wide', venue),
      ];
    }

    case 'guard-diagonal': {
      // Sweeping Color Guard front-right diagonal wave framing a tight acoustic Brass/Percussion wedge behind!
      const frontBrass = [...byFam['lead-brass'], ...byFam['mid-brass']];
      const backSupport = [...byFam['low-brass'], ...byFam.woodwinds, ...byFam.percussion];
      return [
        ...layoutGroupInZone(byFam.guard, { cx: w * 0.66, cy: h * 0.74, width: w * 0.46, height: h * 0.26 }, 'line', 'wide', venue),
        ...layoutGroupInZone(frontBrass, { cx: w * 0.42, cy: h * 0.52, width: w * 0.38, height: h * 0.22 }, 'wedge', 'normal', venue),
        ...layoutGroupInZone(backSupport, { cx: w * 0.38, cy: h * 0.26, width: w * 0.42, height: h * 0.18 }, 'arc', 'normal', venue),
      ];
    }
  }
}

/**
 * "Cluster In Place":
 * Keeps EVERY exact dot `(x, y)` of the current formation untouched, and smartly swaps
 * which performer stands on which dot so same instruments end up standing right next to each other!
 */
export function clusterPerformersInPlace(
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  style: InstrumentSortStyle = 'front-to-back'
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  const mobile = performers.filter((p) => !p.isStationary);
  if (mobile.length < 2) return [];

  // Sort the existing physical dots on the field either front-to-back (high y -> low y) or left-to-right (low x -> high x)
  const slots = mobile
    .map((p) => ({ x: p.x, y: p.y, facingAngle: p.facingAngle }))
    .sort((a, b) => {
      if (style === 'left-to-right') {
        const bx = Math.round(a.x / 4) - Math.round(b.x / 4);
        if (bx !== 0) return bx;
        return b.y - a.y;
      }
      // front-to-back: front sideline (high y) first, sweeping left-to-right
      const by = Math.round(b.y / 4) - Math.round(a.y / 4);
      if (by !== 0) return by;
      return a.x - b.x;
    });

  const sortedPlayers = sortPerformersBySoundFamily(mobile, instMap, style);

  return sortedPlayers.map((p, idx) => ({
    id: p.id,
    x: slots[idx].x,
    y: slots[idx].y,
    facingAngle: slots[idx].facingAngle,
  }));
}

export interface SoundClusterSummary {
  family: SoundFamilyId;
  label: string;
  color: string;
  count: number;
  cx: number;
  cy: number;
  radius: number;
  avgSpread: number;
  isTight: boolean;
}

export interface SoundBalanceReport {
  clusters: SoundClusterSummary[];
  score: number; // 0..100 acoustic staging score
  tips: string[];
}

/**
 * Analyzes the current field positions to compute acoustic section cluster rings
 * and plain-English trainer tips for the live "Sound Check" overlay on 02 Stage!
 */
export function analyzeSoundBalance(
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  venue: VenueConfig
): SoundBalanceReport {
  const mobile = performers.filter((p) => !p.isStationary && !p.isAbsent);
  const grouped = new Map<SoundFamilyId, Performer[]>();
  for (const p of mobile) {
    const fam = classifySoundFamily(p, instMap);
    const list = grouped.get(fam) ?? [];
    list.push(p);
    grouped.set(fam, list);
  }

  const metaMap = new Map(SOUND_FAMILIES.map((f) => [f.id, f]));
  const clusters: SoundClusterSummary[] = [];
  const tips: string[] = [];
  let penalties = 0;

  for (const [fam, list] of grouped.entries()) {
    if (list.length === 0) continue;
    const meta = metaMap.get(fam)!;
    const cx = list.reduce((s, p) => s + p.x, 0) / list.length;
    const cy = list.reduce((s, p) => s + p.y, 0) / list.length;
    const dists = list.map((p) => Math.hypot(p.x - cx, p.y - cy));
    const maxR = Math.max(3.2, ...dists) + 1.8;
    const avgSpread = dists.reduce((s, d) => s + d, 0) / list.length;
    const isTight = fam === 'guard' ? true : avgSpread <= venue.width * 0.2;

    clusters.push({
      family: fam,
      label: meta.shortLabel,
      color: meta.color,
      count: list.length,
      cx,
      cy,
      radius: maxR,
      avgSpread,
      isTight,
    });

    if (fam === 'percussion' && list.length >= 3 && avgSpread > venue.width * 0.22) {
      penalties += 18;
      tips.push('Drums are spread wide — cluster Percussion closer to the 50-yd line for tighter tempo.');
    } else if (fam !== 'guard' && list.length >= 4 && !isTight) {
      penalties += 12;
      tips.push(`${meta.shortLabel} (${list.length}) are scattered — try "Cluster In Place" to tighten their sound.`);
    }
  }

  // Acoustic projection check: are Woodwinds stuck behind loud Brass?
  const ww = clusters.find((c) => c.family === 'woodwinds');
  const lead = clusters.find((c) => c.family === 'lead-brass');
  const low = clusters.find((c) => c.family === 'low-brass');
  if (ww && lead && ww.cy < lead.cy - 6 && Math.abs(ww.cx - lead.cx) < venue.width * 0.22) {
    penalties += 15;
    tips.push(`Woodwinds (${ww.count}) are behind Lead Brass — move them to a Wing or Front Pocket for clearer tone.`);
  }
  if (low && lead && low.cy > lead.cy + 6) {
    penalties += 10;
    tips.push('Low Brass are standing in front of Lead Melody — try Concert Pyramid so Trumpets project cleanly.');
  }

  if (tips.length === 0 && clusters.length > 0) {
    tips.push(`Clean Sound Balance: All ${clusters.length} instrument sections are clearly grouped!`);
  }

  return {
    clusters,
    score: Math.max(25, Math.min(100, 100 - penalties)),
    tips,
  };
}

/**
 * Generates per-player staggered `delayCounts` timing so sections move in musical waves!
 */
export function computeSectionWaveTiming(
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  mode: SectionWaveMode,
  totalCounts: number,
  venue: VenueConfig
): Map<string, MoveTimingConfig> {
  const result = new Map<string, MoveTimingConfig>();

  const rankByFamily: Record<SoundFamilyId, number> =
    mode === 'drums-first'
      ? {
          percussion: 0,
          'low-brass': 1,
          'lead-brass': 2,
          'mid-brass': 2,
          woodwinds: 3,
          guard: 3,
        }
      : {
          'lead-brass': 0,
          'mid-brass': 1,
          woodwinds: 1,
          'low-brass': 2,
          percussion: 2,
          guard: 3,
        };

  for (const p of performers) {
    if (p.isStationary) continue;
    let rank = 0;
    if (mode === 'center-out') {
      const distFrom50 = Math.abs(p.x - venue.width / 2);
      rank = Math.min(3, Math.floor((distFrom50 / (venue.width / 2)) * 3.5));
    } else {
      rank = rankByFamily[classifySoundFamily(p, instMap)];
    }
    const stepFrac = Math.min(0.18, Math.max(0.08, 2 / Math.max(8, totalCounts)));
    const startFrac = Number(Math.min(0.6, rank * stepFrac).toFixed(2));
    result.set(p.id, {
      startFrac,
      endFrac: 1,
    });
  }

  return result;
}

export type GatherShapeId = 'block' | 'line' | 'arc' | 'wedge' | 'circle' | 'diamond';

export interface GatherOptions {
  shape?: GatherShapeId;
  /** Exact number of columns (0 or undefined = Auto balanced rectangle) */
  columns?: number;
  /** Exact number of rows (used when columns is 0/Auto) */
  rows?: number;
  /** Distance between adjacent players in yards/feet (default 3.0) */
  spacing?: number;
  /** When true (default), assigns players to shortest non-crossing travel paths! */
  shortestPath?: boolean;
  /** When true, keeps same instruments clustered together while still minimizing travel */
  keepInstrumentsTogether?: boolean;
}

/**
 * 2-Opt Crossing Untangler + Shortest-Path Slot Matcher:
 * Assigns each performer to a target slot so total marching distance is minimized
 * and crossing paths are untangled cleanly!
 */
export function assignShortestNonCrossingSlots(
  performers: Performer[],
  slots: Array<{ x: number; y: number; facingAngle: number }>
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  const n = Math.min(performers.length, slots.length);
  if (n === 0) return [];

  // 1. Greedy nearest-slot assignment (prioritize farthest-from-centroid first so outliers claim outer edges)
  const cx = slots.reduce((s, p) => s + p.x, 0) / n;
  const cy = slots.reduce((s, p) => s + p.y, 0) / n;
  const order = performers
    .slice(0, n)
    .map((p, i) => ({ p, i, dist: Math.hypot(p.x - cx, p.y - cy) }))
    .sort((a, b) => b.dist - a.dist);

  const used = new Array<boolean>(n).fill(false);
  const assignedSlotIdx = new Array<number>(n).fill(0);

  for (const item of order) {
    let bestSlot = -1;
    let bestDist = Infinity;
    for (let s = 0; s < n; s++) {
      if (used[s]) continue;
      const d = Math.hypot(item.p.x - slots[s].x, item.p.y - slots[s].y);
      if (d < bestDist) {
        bestDist = d;
        bestSlot = s;
      }
    }
    used[bestSlot] = true;
    assignedSlotIdx[item.i] = bestSlot;
  }

  // 2. Local 2-opt pairwise swap pass: eliminates X-crossings & shortens total travel distance!
  for (let pass = 0; pass < 4; pass++) {
    let improved = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const pi = performers[i];
        const pj = performers[j];
        const si = slots[assignedSlotIdx[i]];
        const sj = slots[assignedSlotIdx[j]];
        const curCost =
          Math.hypot(pi.x - si.x, pi.y - si.y) + Math.hypot(pj.x - sj.x, pj.y - sj.y);
        const swapCost =
          Math.hypot(pi.x - sj.x, pi.y - sj.y) + Math.hypot(pj.x - si.x, pj.y - si.y);
        if (swapCost + 0.05 < curCost) {
          const tmp = assignedSlotIdx[i];
          assignedSlotIdx[i] = assignedSlotIdx[j];
          assignedSlotIdx[j] = tmp;
          improved = true;
        }
      }
    }
    if (!improved) break;
  }

  return performers.slice(0, n).map((p, i) => {
    const sl = slots[assignedSlotIdx[i]];
    return {
      id: p.id,
      x: sl.x,
      y: sl.y,
      facingAngle: sl.facingAngle,
    };
  });
}

/**
 * Gathers ANY scattered selection of performers into ONE neat, customizable formation
 * centered right at `(targetX, targetY)` with custom shape, columns/rows, spacing,
 * and Shortest-Path Non-Crossing travel assignment!
 */
export function gatherPerformersAtSpot(
  selectedPerformers: Performer[],
  targetX: number,
  targetY: number,
  venue: VenueConfig,
  spacingOrOptions: number | GatherOptions = 3.0
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  const opts: GatherOptions =
    typeof spacingOrOptions === 'number'
      ? { spacing: spacingOrOptions }
      : spacingOrOptions;

  const mobile = selectedPerformers.filter((p) => !p.isStationary);
  const n = mobile.length;
  if (n === 0) return [];

  const shape: GatherShapeId = opts.shape ?? 'block';
  const spacing = Math.max(1.8, Math.min(7, opts.spacing ?? 3.0));
  const shortestPath = opts.shortestPath !== false;

  // 1. Build clean local target slots around (0, 0) for the chosen shape & cols/rows
  const rawOffsets: Array<{ dx: number; dy: number }> = [];

  if (shape === 'line') {
    const cols = opts.columns && opts.columns > 0 ? Math.min(n, opts.columns) : n;
    const rows = Math.ceil(n / cols);
    for (let idx = 0; idx < n; idx++) {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const rowCount = r === rows - 1 ? n - r * cols : cols;
      rawOffsets.push({
        dx: (c - (rowCount - 1) / 2) * spacing,
        dy: (r - (rows - 1) / 2) * spacing,
      });
    }
  } else if (shape === 'arc') {
    const rows = opts.rows && opts.rows > 0 ? Math.min(n, opts.rows) : n > 12 ? 2 : 1;
    const perRow = Math.ceil(n / rows);
    const arcDepth = Math.min(6, Math.max(2.5, perRow * 0.45));
    for (let idx = 0; idx < n; idx++) {
      const r = Math.floor(idx / perRow);
      const c = idx % perRow;
      const countInRow = r === rows - 1 ? n - r * perRow : perRow;
      const frac = countInRow <= 1 ? 0 : (c / (countInRow - 1)) * 2 - 1;
      const halfSpan = ((countInRow - 1) * spacing) / 2;
      rawOffsets.push({
        dx: frac * halfSpan,
        dy: -(1 - frac * frac) * arcDepth + (r - (rows - 1) / 2) * spacing,
      });
    }
  } else if (shape === 'wedge') {
    const rows = opts.rows && opts.rows > 0 ? Math.min(n, opts.rows) : Math.max(1, Math.ceil(Math.sqrt(n * 0.75)));
    const perRow = Math.ceil(n / rows);
    const depth = Math.min(9, Math.max(3, perRow * 0.65));
    for (let idx = 0; idx < n; idx++) {
      const r = Math.floor(idx / perRow);
      const c = idx % perRow;
      const countInRow = r === rows - 1 ? n - r * perRow : perRow;
      const frac = countInRow <= 1 ? 0 : (c / (countInRow - 1)) * 2 - 1;
      const halfSpan = ((countInRow - 1) * spacing) / 2;
      rawOffsets.push({
        dx: frac * halfSpan,
        dy: (1 - Math.abs(frac)) * depth - r * spacing,
      });
    }
  } else if (shape === 'circle') {
    const radius = Math.max(spacing * 1.1, (n * spacing) / (2 * Math.PI));
    for (let idx = 0; idx < n; idx++) {
      const angle = (idx / n) * Math.PI * 2 - Math.PI / 2;
      rawOffsets.push({
        dx: Math.cos(angle) * radius,
        dy: Math.sin(angle) * radius,
      });
    }
  } else if (shape === 'diamond') {
    const perSide = Math.max(1, Math.ceil(n / 4));
    const rx = Math.max(spacing * 1.4, perSide * spacing * 0.72);
    const ry = Math.max(spacing * 1.1, perSide * spacing * 0.56);
    for (let idx = 0; idx < n; idx++) {
      const side = Math.floor((idx / n) * 4) % 4;
      const t = ((idx / n) * 4) % 1;
      let dx = 0;
      let dy = 0;
      if (side === 0) {
        dx = rx * t;
        dy = -ry * (1 - t);
      } else if (side === 1) {
        dx = rx * (1 - t);
        dy = ry * t;
      } else if (side === 2) {
        dx = -rx * t;
        dy = ry * (1 - t);
      } else {
        dx = -rx * (1 - t);
        dy = -ry * t;
      }
      rawOffsets.push({ dx, dy });
    }
  } else {
    // 'block' with exact user-chosen columns or rows (or Auto balanced rectangle!)
    let cols: number;
    if (opts.columns && opts.columns > 0) {
      cols = Math.max(1, Math.min(n, Math.round(opts.columns)));
    } else if (opts.rows && opts.rows > 0) {
      const targetRows = Math.max(1, Math.min(n, Math.round(opts.rows)));
      cols = Math.ceil(n / targetRows);
    } else {
      cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * 1.45))));
    }
    const rows = Math.ceil(n / cols);
    for (let idx = 0; idx < n; idx++) {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const countInRow = r === rows - 1 ? n - r * cols : cols;
      rawOffsets.push({
        dx: (c - (countInRow - 1) / 2) * spacing,
        dy: (r - (rows - 1) / 2) * spacing,
      });
    }
  }

  // Clamp center so the entire gathered shape stays cleanly inside the field!
  const minDx = Math.min(...rawOffsets.map((o) => o.dx));
  const maxDx = Math.max(...rawOffsets.map((o) => o.dx));
  const minDy = Math.min(...rawOffsets.map((o) => o.dy));
  const maxDy = Math.max(...rawOffsets.map((o) => o.dy));

  const minCx = 3.5 - minDx;
  const maxCx = Math.max(minCx, venue.width - 3.5 - maxDx);
  const minCy = 3.5 - minDy;
  const maxCy = Math.max(minCy, venue.height - 3.5 - maxDy);

  const cx = clamp(targetX, minCx, maxCx);
  const cy = clamp(targetY, minCy, maxCy);

  const slots = rawOffsets.map((o) => ({
    x: Number(clamp(cx + o.dx, 3, venue.width - 3).toFixed(2)),
    y: Number(clamp(cy + o.dy, 3, venue.height - 3).toFixed(2)),
    facingAngle: Math.PI / 2,
  }));

  if (shortestPath && !opts.keepInstrumentsTogether) {
    return assignShortestNonCrossingSlots(mobile, slots);
  }

  if (shortestPath && opts.keepInstrumentsTogether) {
    // Group by instrumentId, assign each instrument subgroup to a contiguous spatial slice of slots,
    // AND run shortest-path assignment inside each instrument group so there are ZERO crossings!
    const orderedSlots = [...slots].sort((a, b) => {
      const rowDiff = Math.round(a.y / Math.max(1.5, spacing)) - Math.round(b.y / Math.max(1.5, spacing));
      if (rowDiff !== 0) return rowDiff;
      return a.x - b.x;
    });
    const byInst = new Map<string, Performer[]>();
    for (const p of mobile) {
      const list = byInst.get(p.instrumentId) ?? [];
      list.push(p);
      byInst.set(p.instrumentId, list);
    }
    const instGroups = [...byInst.values()].sort((a, b) => {
      const ay = a.reduce((s, p) => s + p.y, 0) / a.length;
      const by = b.reduce((s, p) => s + p.y, 0) / b.length;
      return ay - by;
    });
    const results: Array<{ id: string; x: number; y: number; facingAngle: number }> = [];
    let cursor = 0;
    for (const grp of instGroups) {
      const slice = orderedSlots.slice(cursor, cursor + grp.length);
      cursor += grp.length;
      results.push(...assignShortestNonCrossingSlots(grp, slice));
    }
    return results;
  }

  // Fallback: roster order
  const sorted = [...mobile].sort((a, b) => {
    if (a.instrumentId !== b.instrumentId) return a.instrumentId.localeCompare(b.instrumentId);
    return a.code.localeCompare(b.code, undefined, { numeric: true });
  });
  return sorted.map((p, idx) => ({
    id: p.id,
    x: slots[idx].x,
    y: slots[idx].y,
    facingAngle: slots[idx].facingAngle,
  }));
}
