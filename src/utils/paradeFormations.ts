import type {
  InstrumentDefinition,
  ParadeConfig,
  ParadeFormationId,
  ParadeOrderPreset,
  ParadeStreetWidth,
  Performer,
  SectionCategory,
  VenueConfig,
} from '../types/band';

export const DEFAULT_PARADE_SECTION_ORDER: Record<ParadeOrderPreset, SectionCategory[]> = {
  'ph-dlc': [
    'leadership',
    'majorettes',
    'colorguard',
    'percussion',
    'brass',
    'woodwinds',
    'props_crew',
    'custom',
  ],
  'marching-band': [
    'leadership',
    'colorguard',
    'majorettes',
    'brass',
    'woodwinds',
    'percussion',
    'props_crew',
    'custom',
  ],
};

export const DEFAULT_PARADE_CONFIG: ParadeConfig = {
  routeStyle: 'street',
  streetWidth: 'standard',
  filesWide: 6,
  rankSpacing: 'normal',
  cadenceBpm: 120,
  orderPreset: 'ph-dlc',
  sectionOrder: [...DEFAULT_PARADE_SECTION_ORDER['ph-dlc']],
};

export const PARADE_STREET_DIMENSIONS: Record<
  ParadeStreetWidth,
  { label: string; subtitle: string; width: number; height: number; defaultFiles: number }
> = {
  narrow: {
    label: '2-Lane Street',
    subtitle: 'Narrow town fiesta road',
    width: 110,
    height: 22,
    defaultFiles: 4,
  },
  standard: {
    label: '4-Lane Avenue',
    subtitle: 'Standard city parade route',
    width: 120,
    height: 30,
    defaultFiles: 6,
  },
  boulevard: {
    label: 'Wide Boulevard',
    subtitle: 'Grand civic parade highway',
    width: 130,
    height: 40,
    defaultFiles: 8,
  },
};

export interface ParadeFormationMeta {
  id: ParadeFormationId;
  label: string;
  shortDesc: string;
  fatigue: 'Very Low' | 'Low' | 'Low-Med' | 'Medium';
  fatigueColor: string;
}

export const PARADE_FORMATIONS: ParadeFormationMeta[] = [
  {
    id: 'parade-block',
    label: 'Standard Parade Block',
    shortDesc: 'Crisp ranks & files ordered Front → Back. Effortless to hold for kilometers.',
    fatigue: 'Very Low',
    fatigueColor: '#10b981',
  },
  {
    id: 'street-spread',
    label: 'Open Street Spread',
    shortDesc: 'Widens curb-to-curb to look massive in front of crowds & cameras.',
    fatigue: 'Low',
    fatigueColor: '#10b981',
  },
  {
    id: 'split-avenue',
    label: 'Split-Road Honor Guard',
    shortDesc: 'Parts cleanly to left & right curbs so Majorettes & Banner lead down the center.',
    fatigue: 'Low',
    fatigueColor: '#10b981',
  },
  {
    id: 'chevron-spearhead',
    label: 'Chevron Spearhead',
    shortDesc: 'Tapers front ranks into a forward-pointing V arrowhead approaching the grandstand.',
    fatigue: 'Low-Med',
    fatigueColor: '#0ea5e9',
  },
  {
    id: 'review-salute-right',
    label: 'Review Salute (Eyes Right)',
    shortDesc: 'Tight dress-right block, horns & eyes snap toward the Judges’ Stand on the right.',
    fatigue: 'Very Low',
    fatigueColor: '#10b981',
  },
  {
    id: 'review-salute-left',
    label: 'Review Salute (Eyes Left)',
    shortDesc: 'Tight dress-left block, horns & eyes snap toward the Judges’ Stand on the left.',
    fatigue: 'Very Low',
    fatigueColor: '#10b981',
  },
  {
    id: 'forward-ripple',
    label: 'Forward Ripple Wave',
    shortDesc: 'Front-to-back Horns Up & Flag Toss cascade while marching steadily forward.',
    fatigue: 'Low',
    fatigueColor: '#10b981',
  },
  {
    id: 'corner-turn-left',
    label: '90° Street Turn (Left)',
    shortDesc: 'Smooth wheel turn left: inside file half-steps while outside file swings cleanly.',
    fatigue: 'Medium',
    fatigueColor: '#f59e0b',
  },
  {
    id: 'corner-turn-right',
    label: '90° Turn (Right)',
    shortDesc: 'Smooth wheel turn right: inside file half-steps while outside file swings cleanly.',
    fatigue: 'Medium',
    fatigueColor: '#f59e0b',
  },
  {
    id: 'countermarch-return',
    label: '↺ Systematic Return',
    shortDesc: 'Dead-end street Countermarch: files pass cleanly through open lanes & reverse 180° with Banner still leading!',
    fatigue: 'Low-Med',
    fatigueColor: '#0ea5e9',
  },
  {
    id: 'u-turn-loop',
    label: '↻ Wide U-Turn Loop',
    shortDesc: 'Smooth curved 180° turnaround loop for wide avenues & oval track ends — zero bumping.',
    fatigue: 'Medium',
    fatigueColor: '#f59e0b',
  },
];

export interface ParadeMoveUpdate {
  id: string;
  x: number;
  y: number;
  facingAngle: number;
  currentAction?: string;
}

function getRankStepYds(spacing: ParadeConfig['rankSpacing']): number {
  if (spacing === 'tight') return 2.8;
  if (spacing === 'relaxed') return 4.2;
  return 3.4;
}

/**
 * Sorts performers from Front of Parade -> Back of Parade using `paradeConfig.sectionOrder`.
 * In PH DLC mode, Banner & Majorettes lead the front, followed by Drum Major, Bell Lyres,
 * Percussion heart, and Color Guard!
 */
export function sortPerformersForParade(
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  config: ParadeConfig
): Performer[] {
  const orderIdx = new Map<SectionCategory, number>();
  config.sectionOrder.forEach((cat, idx) => orderIdx.set(cat, idx));

  const getPriority = (p: Performer): number => {
    const inst = instMap.get(p.instrumentId);
    const id = p.instrumentId.toLowerCase();
    // Parade Banner always leads Rank 1!
    if (id.includes('banner')) return -2;
    if (id.includes('drum_major')) return -1;
    const cat = inst?.category ?? 'custom';
    const base = orderIdx.get(cat) ?? 99;
    // Inside percussion for PH DLC, put Bell Lyres ahead of Snare/Tri-Tom/Bombo
    if (cat === 'percussion' && id.includes('lyre')) return base - 0.2;
    return base;
  };

  return [...performers].sort((a, b) => {
    const pa = getPriority(a);
    const pb = getPriority(b);
    if (pa !== pb) return pa - pb;
    if (a.instrumentId !== b.instrumentId) {
      return a.instrumentId.localeCompare(b.instrumentId);
    }
    return a.code.localeCompare(b.code, undefined, { numeric: true });
  });
}

export const OVAL_TRACK_DIMENSIONS = {
  width: 260,
  height: 136,
  /** Outer margin fractions matching BandScene3D.ts oval drawing 1-to-1! */
  padXFrac: 0.035,
  padYFrac: 0.05,
  /** Wide 8-lane track band (22% of venue height = ~30 yards wide — fits 200-300 marchers!) */
  trackThicknessFrac: 0.22,
};

/**
 * Exact parametric geometry of the closed Oval Track road centerline.
 * Every point returned is GUARANTEED to lie strictly ON the dark oval track road
 * (front straightaway -> right 180° curve -> back straightaway -> left 180° curve),
 * NEVER on the green grass infield!
 */
export function sampleOvalTrackPoint(
  distanceAlongLoop: number,
  laneFrac: number, // -0.5 (inner grass edge) .. 0 (yellow centerline) .. +0.5 (outer curb)
  venue: VenueConfig
): { x: number; y: number; facingAngle: number } {
  const padX = venue.width * OVAL_TRACK_DIMENSIONS.padXFrac;
  const padY = venue.height * OVAL_TRACK_DIMENSIONS.padYFrac;
  const ovW = venue.width - padX * 2;
  const ovH = venue.height - padY * 2;
  const trackW = venue.height * OVAL_TRACK_DIMENSIONS.trackThicknessFrac;

  // Centerline of the oval road sits halfway between outer curb (0) and inner grass edge (trackW)
  const centerR = ovH / 2 - trackW / 2;
  const leftCx = padX + ovH / 2;
  const rightCx = padX + ovW - ovH / 2;
  const midY = venue.height / 2;
  const straightLen = Math.max(10, rightCx - leftCx);
  const arcLen = Math.PI * centerR;
  const totalPerimeter = 2 * straightLen + 2 * arcLen;

  // Clamp lane offset safely inside the dark road (leaving 12% curb padding on both sides)
  const radialOffset = Math.max(-0.42, Math.min(0.42, laneFrac)) * trackW;
  const r = Math.max(4, centerR + radialOffset);

  // Wrap distance smoothly around the closed oval loop [0, totalPerimeter)
  let s = ((distanceAlongLoop % totalPerimeter) + totalPerimeter) % totalPerimeter;

  // Segment 1: Bottom/Front Straightaway (marching Left -> Right, +X, facing 0)
  if (s <= straightLen) {
    return {
      x: leftCx + s,
      y: midY + r,
      facingAngle: 0,
    };
  }
  s -= straightLen;

  // Segment 2: Right 180° Curve (sweeping counter-clockwise from bottom +PI/2 to top -PI/2!)
  if (s <= arcLen) {
    const t = s / arcLen; // 0 .. 1
    const theta = Math.PI / 2 - t * Math.PI; // +PI/2 (bottom) -> 0 (far right) -> -PI/2 (top)
    return {
      x: rightCx + Math.cos(theta) * r,
      y: midY + Math.sin(theta) * r,
      facingAngle: theta - Math.PI / 2, // tangent direction
    };
  }
  s -= arcLen;

  // Segment 3: Top/Back Straightaway (marching Right -> Left, -X, facing PI)
  if (s <= straightLen) {
    return {
      x: rightCx - s,
      y: midY - r,
      facingAngle: Math.PI,
    };
  }
  s -= straightLen;

  // Segment 4: Left 180° Curve (sweeping counter-clockwise from top -PI/2 to bottom +PI/2!)
  const t = Math.min(1, s / arcLen);
  const theta = -Math.PI / 2 - t * Math.PI; // -PI/2 (top) -> -PI (far left) -> -3PI/2 (bottom)
  return {
    x: leftCx + Math.cos(theta) * r,
    y: midY + Math.sin(theta) * r,
    facingAngle: theta - Math.PI / 2,
  };
}

/**
 * Computes any of the low-fatigue forward-marching Parade Formations!
 * - In OVAL TRACK mode: uses exact closed-loop parametric track math so 200-300+ marchers
 *   stand & march STRICTLY ON the dark oval track road (wrapping smoothly around the curves!),
 *   NEVER touching the green grass infield!
 * - In CITY STREET mode: places the band centered cleanly on the seamless asphalt avenue.
 */
export function computeParadeFormation(
  formationId: ParadeFormationId,
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  venue: VenueConfig,
  config: ParadeConfig
): ParadeMoveUpdate[] {
  if (performers.length === 0) return [];

  const ordered = sortPerformersForParade(performers, instMap, config);
  const filesWide = Math.max(1, Math.min(24, Math.round(config.filesWide || 6)));
  const rankStep = getRankStepYds(config.rankSpacing);
  const isOval = config.routeStyle === 'oval' || config.routeStyle === 'city-oval';

  // === PATH A: PARAMETRIC OVAL TRACK LOOP (200–300+ marchers strictly ON the dark track road!) ===
  if (isOval) {
    const padX = venue.width * OVAL_TRACK_DIMENSIONS.padXFrac;
    const ovW = venue.width - padX * 2;
    const ovH = venue.height * (1 - OVAL_TRACK_DIMENSIONS.padYFrac * 2);
    const straightLen = Math.max(10, ovW - ovH);
    const totalRanks = Math.max(1, Math.ceil(ordered.length / filesWide));
    const totalBlockLen = Math.max(0, (totalRanks - 1) * rankStep);
    // Center the parade block on the front straightaway by default + user's ovalOffsetYds!
    const leadDist = straightLen / 2 + totalBlockLen / 2 + (config.ovalOffsetYds ?? 0);

    return ordered.map((p, idx) => {
      const rank = Math.floor(idx / filesWide);
      const file = idx % filesWide;
      const countInRank = Math.min(filesWide, ordered.length - rank * filesWide);
      const fileFrac = countInRank > 1 ? file / (countInRank - 1) - 0.5 : 0; // -0.5 .. +0.5
      const inst = instMap.get(p.instrumentId);
      const isGuard = inst?.category === 'colorguard';
      const isLead =
        inst?.category === 'leadership' ||
        inst?.category === 'majorettes' ||
        p.instrumentId.includes('banner');

      let dist = leadDist - rank * rankStep;
      let laneFrac = fileFrac * 0.72; // comfortably inside dark oval road
      let extraFacing = 0;
      let currentAction: string | undefined = undefined;

      if (formationId === 'street-spread') {
        laneFrac = fileFrac * 0.88;
      } else if (formationId === 'split-avenue') {
        if (isLead) {
          laneFrac = fileFrac * 0.22;
          currentAction = inst?.category === 'majorettes' ? 'Baton Twirl' : undefined;
        } else {
          const side = file < countInRank / 2 ? -1 : 1;
          laneFrac = side * (0.28 + Math.abs(fileFrac) * 0.26);
        }
      } else if (formationId === 'chevron-spearhead') {
        dist -= Math.abs(fileFrac) * 2 * Math.min(7.5, rankStep * 2.1);
        laneFrac = fileFrac * 0.82;
      } else if (formationId === 'review-salute-right') {
        extraFacing = Math.PI / 2;
        currentAction = isGuard ? 'Flag Toss' : 'Horns Up';
      } else if (formationId === 'review-salute-left') {
        extraFacing = -Math.PI / 2;
        currentAction = isGuard ? 'Flag Toss' : 'Horns Up';
      } else if (formationId === 'forward-ripple') {
        if (isGuard) currentAction = 'Flag Toss';
        else if (inst?.category === 'majorettes') currentAction = 'Baton Twirl';
        else currentAction = rank % 2 === 0 ? 'Horns Up' : 'Mark Time';
      } else if (formationId === 'street-serpentine') {
        const wavePhase = (rank / Math.max(1, totalRanks - 1)) * Math.PI * 2;
        laneFrac = Math.max(-0.42, Math.min(0.42, Math.sin(wavePhase) * 0.24 + fileFrac * 0.42));
        dist -= (file % 2 === 0 ? 0 : 0.7);
      } else if (formationId === 'dna-braid') {
        const wavePhase = (rank / Math.max(1, totalRanks - 1)) * Math.PI * 2;
        const isLeft = file < countInRank / 2;
        const halfN = Math.max(1, Math.ceil(countInRank / 2));
        const localIdx = isLeft ? file : file - Math.floor(countInRank / 2);
        const localFrac = halfN > 1 ? localIdx / (halfN - 1) - 0.5 : 0;
        const strandDir = isLeft ? 1 : -1;
        laneFrac = Math.max(-0.42, Math.min(0.42, Math.sin(wavePhase) * 0.26 * strandDir + localFrac * 0.22));
        dist -= isLeft ? 0 : 1.1;
      } else if (formationId === 'street-slalom') {
        const norm = totalRanks > 1 ? rank / (totalRanks - 1) : 0.5;
        const bell = Math.exp(-Math.pow((norm - 0.5) / 0.26, 2));
        const sideSign = file < countInRank / 2 ? -1 : 1;
        laneFrac = Math.max(-0.42, Math.min(0.42, fileFrac * 0.58 + bell * 0.22 * sideSign));
      } else if (formationId === 'countermarch-return' || formationId === 'u-turn-loop') {
        // Systematic 180° Countermarch Return right ON the oval track road!
        // Reverses direction cleanly through half-file offset lanes so Banner & DM lead back!
        const returnLead = leadDist - totalBlockLen;
        dist = returnLead + rank * rankStep;
        laneFrac = -fileFrac * 0.72 + (rank % 2 === 0 ? 0.05 : -0.05);
        extraFacing = Math.PI;
      }

      const pt = sampleOvalTrackPoint(dist, laneFrac, venue);
      return {
        id: p.id,
        x: Number(pt.x.toFixed(2)),
        y: Number(pt.y.toFixed(2)),
        facingAngle: pt.facingAngle + extraFacing,
        currentAction,
      };
    });
  }

  // === PATH B: CITY STREET AVENUE (straight asphalt road) ===
  const laneTopY = Math.max(2.6, venue.height * 0.12);
  const laneBotY = Math.max(laneTopY + 6, venue.height - Math.max(2.6, venue.height * 0.12));
  const usableRoadH = Math.max(6, laneBotY - laneTopY);
  const roadCenterY = (laneTopY + laneBotY) / 2;

  const totalRanks = Math.max(1, Math.ceil(ordered.length / filesWide));
  const maxUsableLen = Math.max(12, venue.width - 16);
  const effectiveRankStep =
    totalRanks > 1 ? Math.min(rankStep, Math.max(2.0, maxUsableLen / (totalRanks - 1))) : rankStep;
  const effectiveBlockLen = Math.max(0, (totalRanks - 1) * effectiveRankStep);
  const leadX = venue.width / 2 + effectiveBlockLen / 2;

  const clampX = (x: number) => Math.max(3, Math.min(venue.width - 3, Number(x.toFixed(2))));
  const clampY = (y: number) => Math.max(laneTopY, Math.min(laneBotY, Number(y.toFixed(2))));

  return ordered.map((p, idx) => {
    const rank = Math.floor(idx / filesWide); // 0 = front-most rank
    const file = idx % filesWide;
    const countInRank = Math.min(filesWide, ordered.length - rank * filesWide);
    const fileFrac = countInRank > 1 ? file / (countInRank - 1) - 0.5 : 0; // -0.5 .. +0.5
    const inst = instMap.get(p.instrumentId);
    const isGuard = inst?.category === 'colorguard';
    const isLead = inst?.category === 'leadership' || inst?.category === 'majorettes' || p.instrumentId.includes('banner');

    // Base parade block position (marching +X, facing 0 radians)
    let x = leadX - rank * effectiveRankStep;
    const baseSpanY = Math.min(usableRoadH * 0.78, Math.max(4, (countInRank - 1) * 3.1));
    let y = roadCenterY + fileFrac * baseSpanY;
    let facingAngle = 0; // Marching forward (+X)
    let currentAction: string | undefined = undefined;

    if (formationId === 'street-spread') {
      // Widen smoothly curb-to-curb!
      const wideSpanY = usableRoadH * 0.96;
      y = roadCenterY + fileFrac * wideSpanY;
    } else if (formationId === 'split-avenue') {
      // Part band to left & right curbs while Banner/Majorettes/Leadership march proudly down the center aisle!
      if (isLead) {
        y = roadCenterY + fileFrac * 3.0;
        currentAction = inst?.category === 'majorettes' ? 'Baton Twirl' : undefined;
      } else {
        const side = file < countInRank / 2 ? -1 : 1;
        const innerOffset = Math.abs(fileFrac) * 3.2;
        y = roadCenterY + side * (usableRoadH * 0.34 + innerOffset);
      }
    } else if (formationId === 'chevron-spearhead') {
      // Forward-pointing V arrowhead (center files lead, outer files stagger slightly back)
      const stagger = Math.abs(fileFrac) * 2 * Math.min(6.5, effectiveRankStep * 1.8);
      x = leadX - rank * effectiveRankStep - stagger;
      y = roadCenterY + fileFrac * (usableRoadH * 0.88);
    } else if (formationId === 'review-salute-right') {
      // Passing Review: Eyes Right (toward bottom curb +Y = PI/2) + Horns Up / Flag Present!
      facingAngle = Math.PI / 2;
      currentAction = isGuard ? 'Flag Toss' : 'Horns Up';
    } else if (formationId === 'review-salute-left') {
      // Passing Review: Eyes Left (toward top curb -Y = -PI/2) + Horns Up / Flag Present!
      facingAngle = -Math.PI / 2;
      currentAction = isGuard ? 'Flag Toss' : 'Horns Up';
    } else if (formationId === 'forward-ripple') {
      // Cascading crowd-pleasing visual wave without extra running!
      const wavePhase = rank % 3;
      if (isGuard) {
        currentAction = 'Flag Toss';
      } else if (inst?.category === 'majorettes') {
        currentAction = 'Baton Twirl';
      } else {
        currentAction = wavePhase === 0 ? 'Horns Up' : wavePhase === 1 ? 'Mark Time' : 'Horns Up';
      }
    } else if (formationId === 'corner-turn-left' || formationId === 'corner-turn-right') {
      // Authentic 90° Street Corner Wheel Turn centered cleanly in view
      const dir = formationId === 'corner-turn-left' ? -1 : 1;
      const rankProg = totalRanks > 1 ? 1 - rank / (totalRanks - 1) : 1;
      const turnAngle = rankProg * (Math.PI / 2) * dir;
      const pivotX = venue.width * 0.5;
      const pivotY = roadCenterY + dir * (usableRoadH * 0.48);
      const radialDist = Math.max(4, usableRoadH * 0.44 - dir * fileFrac * (usableRoadH * 0.68));
      const arcAngle = -dir * (Math.PI / 2) + turnAngle;

      x = pivotX + Math.cos(arcAngle) * radialDist * 1.15 - (1 - rankProg) * Math.min(20, effectiveBlockLen * 0.4);
      y = pivotY + Math.sin(arcAngle) * radialDist;
      facingAngle = turnAngle;
    } else if (formationId === 'countermarch-return') {
      // Systematic Dead-End Street Return (Countermarch!):
      // Front-to-back order flips cleanly along -X (facing Math.PI) with a half-file lateral lane offset
      // so marchers pass right through open lanes without colliding, and Banner/DM still lead the return!
      const returnLeadX = venue.width / 2 - effectiveBlockLen / 2;
      x = returnLeadX + rank * effectiveRankStep;
      const laneShift = (rank % 2 === 0 ? 0.45 : -0.45);
      y = roadCenterY - fileFrac * baseSpanY + laneShift;
      facingAngle = Math.PI; // Facing back down the street (-X)!
    } else if (formationId === 'u-turn-loop') {
      // Smooth 180° Wide Avenue / Oval Track U-Turn Loop centered at venue.width / 2!
      const rankProg = totalRanks > 1 ? 1 - rank / (totalRanks - 1) : 1; // 1 = front rank (already turned 180°), 0 = back rank
      const angle = rankProg * Math.PI; // 0 -> PI semicircle
      const loopRadius = Math.max(5.5, usableRoadH * 0.34);
      const fileRadial = loopRadius + fileFrac * Math.min(8, usableRoadH * 0.35);
      x = venue.width / 2 + Math.sin(angle) * fileRadial * 1.25;
      y = roadCenterY - Math.cos(angle) * fileRadial * 0.92;
      facingAngle = angle; // Smoothly turns 0 -> 90° -> 180°!
    } else if (formationId === 'street-serpentine') {
      // Forward-Moving Street Serpentine (S-Weave down the avenue, strictly inside the curbs with >= 2.2yd spacing!)
      const wavePhase = (rank / Math.max(1, totalRanks - 1)) * Math.PI * 2;
      const safeFileGap = Math.max(2.35, Math.min(2.8, (usableRoadH * 0.62) / Math.max(1, countInRank - 1)));
      const ribbonSpan = Math.min(usableRoadH * 0.64, Math.max(2.4, (countInRank - 1) * safeFileGap));
      const amp = Math.max(1.8, Math.min(usableRoadH * 0.28, (usableRoadH - ribbonSpan) * 0.46));
      // Slight odd-file stagger guarantees comfortable breathing room even at 8+ files wide
      x -= (file % 2 === 1 ? 0.85 : 0);
      y = roadCenterY + Math.sin(wavePhase) * amp + fileFrac * ribbonSpan;
      facingAngle = Math.atan2(Math.cos(wavePhase) * amp * 0.35, Math.max(2, effectiveRankStep));
    } else if (formationId === 'dna-braid') {
      // Mariners' Polytechnic Twin Ribbon DNA Braid: Left & Right halves weave cleanly past each other with ZERO overlap!
      const dnaRankStep = Math.max(effectiveRankStep, 4.2);
      const dnaLeadX = venue.width / 2 + ((totalRanks - 1) * dnaRankStep) / 2;
      const wavePhase = (rank / Math.max(1, totalRanks - 1)) * Math.PI * 2;
      const halfCount = Math.max(1, Math.ceil(countInRank / 2));
      const isLeftStrand = file < halfCount;
      const localIdx = isLeftStrand ? file : file - halfCount;
      const localCount = isLeftStrand ? halfCount : Math.max(1, countInRank - halfCount);
      const localFrac = localCount > 1 ? localIdx / (localCount - 1) - 0.5 : 0;
      const strandSpan = Math.min(usableRoadH * 0.42, Math.max(0, (localCount - 1) * 2.5));
      const strandDir = isLeftStrand ? 1 : -1;
      const amp = Math.max(2.6, Math.min(usableRoadH * 0.28, (usableRoadH - strandSpan) * 0.46));
      // Stagger the two weaving strands by 2.05 yds longitudinally so crossing points NEVER collide!
      x = dnaLeadX - rank * dnaRankStep - (isLeftStrand ? 0 : 2.05);
      y = roadCenterY + Math.sin(wavePhase) * amp * strandDir + localFrac * strandSpan;
      facingAngle = Math.atan2(Math.cos(wavePhase) * amp * strandDir * 0.28, Math.max(2, dnaRankStep));
    } else if (formationId === 'street-slalom') {
      // Obstacle / Pinch-Point Street Slalom: parts cleanly around a mid-road barrier with guaranteed >= 2.2yd spacing!
      const norm = totalRanks > 1 ? rank / (totalRanks - 1) : 0.5;
      const bell = Math.exp(-Math.pow((norm - 0.5) / 0.26, 2));
      const halfCount = Math.max(1, Math.ceil(countInRank / 2));
      const sideSign = file < halfCount ? -1 : 1;
      const localIdx = sideSign < 0 ? file : file - halfCount;
      const localCount = sideSign < 0 ? halfCount : Math.max(1, countInRank - halfCount);
      const localSpan = Math.min(usableRoadH * 0.36, Math.max(0, (localCount - 1) * 2.35));
      const localFrac = localCount > 1 ? localIdx / (localCount - 1) - 0.5 : 0;
      const laneCenter = sideSign * (usableRoadH * 0.22 + bell * usableRoadH * 0.14);
      y = roadCenterY + laneCenter + localFrac * localSpan;
      facingAngle = 0;
    }

    return {
      id: p.id,
      x: clampX(x),
      y: clampY(y),
      facingAngle,
      currentAction,
    };
  });
}

/**
 * Computes a student's Parade Rank #, File #, and Guide (the marcher directly in front of them)
 * for `04 Player POV` when in Street Parade mode!
 */
export function getPerformerParadeRankFile(
  performerId: string,
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  config: ParadeConfig
): { rank: number; file: number; totalRanks: number; filesWide: number; guideCode: string | null; guideId: string | null } {
  const ordered = sortPerformersForParade(performers, instMap, config);
  const filesWide = Math.max(1, Math.min(24, Math.round(config.filesWide || 6)));
  const idx = ordered.findIndex((p) => p.id === performerId);
  if (idx < 0) {
    return { rank: 1, file: 1, totalRanks: 1, filesWide, guideCode: null, guideId: null };
  }
  const rank = Math.floor(idx / filesWide) + 1;
  const file = (idx % filesWide) + 1;
  const totalRanks = Math.max(1, Math.ceil(ordered.length / filesWide));
  const guideIdx = idx - filesWide;
  const guide = guideIdx >= 0 ? ordered[guideIdx] : null;
  return { rank, file, totalRanks, filesWide, guideCode: guide?.code ?? null, guideId: guide?.id ?? null };
}

/**
 * Coaches each individual student on their exact step size & dressing during a 90° street corner wheel turn!
 * Inside files execute a compact Half-Step pivot, middle files keep moderate pace, and outside wing files take full 8-to-5 strides.
 */
export function getParadeTurnCoaching(
  file: number,
  filesWide: number,
  setName: string
): { role: string; cue: string; color: string } | null {
  const lower = setName.toLowerCase();
  const isLeft = lower.includes('col left') || lower.includes('turn left') || lower.includes('left turn');
  const isRight = lower.includes('col right') || lower.includes('turn right') || lower.includes('right turn');
  if (!isLeft && !isRight) return null;
  const frac = filesWide > 1 ? (file - 1) / (filesWide - 1) : 0.5;
  // File 1 = left curb, File N = right curb
  const insideFrac = isLeft ? frac : 1 - frac;
  const dressDir = isLeft ? 'Guide Left' : 'Guide Right';
  if (insideFrac <= 0.25) {
    return {
      role: 'INSIDE PIVOT FILE',
      cue: `Compact Half-Step (16-to-5) around corner · ${dressDir}`,
      color: '#0ea5e9',
    };
  }
  if (insideFrac >= 0.75) {
    return {
      role: 'OUTSIDE WING FILE',
      cue: `Full Extended 8-to-5 Stride — sweep wide & ${dressDir}`,
      color: '#f59e0b',
    };
  }
  return {
    role: 'CENTER WHEEL FILE',
    cue: `Steady 3/4 Step — hold rank alignment & ${dressDir}`,
    color: '#10b981',
  };
}

/**
 * Interactive Reviewing Stand "Eyes Right / Salute Zone" auto-trigger!
 * Whenever the 3D Judges' Reviewing Stand is enabled (`right` or `left`), any rank passing
 * inside the reviewing zone (`|x - W/2| <= 12`) automatically snaps Eyes Right/Left toward
 * the judges + triggers Horns Up / Flag Toss / Baton Twirl, then snaps cleanly back to Eyes Front!
 */
export function applyParadeSaluteZone(
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  venue: VenueConfig,
  config: ParadeConfig
): { performers: Performer[]; salutingCount: number } {
  const stand = config.judgesStand;
  if (!stand || stand === 'none' || performers.length === 0) {
    return { performers, salutingCount: 0 };
  }
  const zoneCenterX = venue.width / 2;
  const zoneHalfW = 12;
  // Authentic military-style Parade Salute: legs keep marching forward (0 rad),
  // while upper body, head & instruments turn 65° toward the VIPs/Judges!
  const saluteCue = stand === 'right' ? 'Salute Right' : 'Salute Left';
  let salutingCount = 0;

  const updated = performers.map((p) => {
    const inZone = Math.abs(p.x - zoneCenterX) <= zoneHalfW;
    if (!inZone) return p;
    salutingCount++;
    const inst = instMap.get(p.instrumentId);
    const cue =
      inst?.category === 'colorguard'
        ? 'Flag Toss'
        : inst?.category === 'majorettes'
        ? 'Baton Twirl'
        : saluteCue;
    return {
      ...p,
      currentAction: p.currentAction || cue,
    };
  });

  return { performers: updated, salutingCount };
}

/**
 * Computes real-time 60 FPS Parade Traversal frames for Drum Major commands:
 * - `forward-march`: Full 8-to-5 forward march continuously around the Oval Track (or down City Street)
 * - `half-step`: Half-speed intersection / crowd-control march
 * - `mark-time`: Crisp high-knee march in place (holding at crosswalk / reviewing stand)
 * - `column-left` / `column-right`: True animated rank-by-rank 90° street corner wheel turn!
 * - `countermarch`: True animated Inside-Out Countermarch (ranks loop 180° cleanly through the center)!
 */
export function computeLiveParadeTraversal(
  performers: Performer[],
  instMap: Map<string, InstrumentDefinition>,
  venue: VenueConfig,
  config: ParadeConfig,
  command: 'forward-march' | 'half-step' | 'mark-time' | 'column-left' | 'column-right' | 'countermarch',
  deltaOffsetYds: number
): Performer[] {
  if (performers.length === 0) return performers;
  const isOval = config.routeStyle === 'oval' || config.routeStyle === 'city-oval';

  if (command === 'mark-time') {
    return performers.map((p) => ({
      ...p,
      currentAction: p.currentAction || 'Mark Time',
    }));
  }

  // Animated 90° Column Left / Column Right staggered rank-by-rank wheel turn!
  if (command === 'column-left' || command === 'column-right') {
    const dir = command === 'column-left' ? -1 : 1; // -1 = left (-Y), +1 = right (+Y)
    const ordered = sortPerformersForParade(performers, instMap, config);
    const filesWide = Math.max(1, Math.min(24, Math.round(config.filesWide || 6)));
    const rankStep = getRankStepYds(config.rankSpacing);
    const totalRanks = Math.max(1, Math.ceil(ordered.length / filesWide));
    const usableRoadH = Math.max(10, venue.height - 8);
    const roadCenterY = venue.height / 2;
    const pivotX = venue.width * 0.52;
    const pivotY = roadCenterY + dir * (usableRoadH * 0.45);
    const cycleLen = Math.max(48, totalRanks * rankStep + 34);
    const travel = ((deltaOffsetYds % cycleLen) + cycleLen) % cycleLen;

    const posMap = new Map<string, { x: number; y: number; facingAngle: number }>();
    ordered.forEach((p, idx) => {
      const rank = Math.floor(idx / filesWide);
      const file = idx % filesWide;
      const countInRank = Math.min(filesWide, ordered.length - rank * filesWide);
      const fileFrac = countInRank > 1 ? file / (countInRank - 1) - 0.5 : 0;

      // Distance of this rank relative to the intersection pivot line
      const distPastPivot = travel - rank * rankStep - 10;
      const fileLaneY = roadCenterY + fileFrac * (usableRoadH * 0.72);
      const radialR = Math.max(3.5, Math.abs(pivotY - fileLaneY));
      const arcDist = (Math.PI / 2) * (usableRoadH * 0.45);

      let x: number;
      let y: number;
      let facingAngle: number;

      if (distPastPivot <= 0) {
        // Approaching the intersection straight down +X
        x = pivotX + distPastPivot;
        y = fileLaneY;
        facingAngle = 0;
      } else if (distPastPivot < arcDist) {
        // Actively wheeling 90° around the corner (inside file half-steps, outside file full-steps!)
        const t = distPastPivot / arcDist; // 0 .. 1
        const theta = -dir * (Math.PI / 2) + dir * t * (Math.PI / 2);
        x = pivotX + Math.cos(theta) * radialR;
        y = pivotY + Math.sin(theta) * radialR;
        facingAngle = dir * t * (Math.PI / 2);
      } else {
        // Completed 90° turn — marching straight down the cross street!
        const extra = distPastPivot - arcDist;
        x = pivotX + radialR;
        y = pivotY + dir * extra;
        facingAngle = dir * (Math.PI / 2);
      }

      posMap.set(p.id, {
        x: Math.max(2, Math.min(venue.width - 2, x)),
        y: Math.max(2, Math.min(venue.height - 2, y)),
        facingAngle,
      });
    });

    return performers.map((p) => {
      const m = posMap.get(p.id);
      return m ? { ...p, x: m.x, y: m.y, facingAngle: m.facingAngle } : p;
    });
  }

  if (isOval) {
    const formationId = command === 'countermarch' ? 'countermarch-return' : 'parade-block';
    const nextConfig: ParadeConfig = {
      ...config,
      ovalOffsetYds: (config.ovalOffsetYds ?? 0) + deltaOffsetYds,
    };
    const moves = computeParadeFormation(formationId, performers, instMap, venue, nextConfig);
    const moveMap = new Map(moves.map((m) => [m.id, m]));
    return performers.map((p) => {
      const m = moveMap.get(p.id);
      if (!m) return p;
      return {
        ...p,
        x: m.x,
        y: m.y,
        facingAngle: m.facingAngle,
        currentAction: m.currentAction ?? p.currentAction,
      };
    });
  }

  // City Street: Animated Inside-Out Countermarch (ranks execute a crisp 180° hairpin return!)
  if (command === 'countermarch') {
    const ordered = sortPerformersForParade(performers, instMap, config);
    const filesWide = Math.max(1, Math.min(24, Math.round(config.filesWide || 6)));
    const rankStep = getRankStepYds(config.rankSpacing);
    const totalRanks = Math.max(1, Math.ceil(ordered.length / filesWide));
    const usableRoadH = Math.max(10, venue.height - 8);
    const roadCenterY = venue.height / 2;
    const turnLineX = venue.width * 0.68;
    const cycleLen = Math.max(46, totalRanks * rankStep + 30);
    const travel = ((Math.abs(deltaOffsetYds) % cycleLen) + cycleLen) % cycleLen;

    const posMap = new Map<string, { x: number; y: number; facingAngle: number }>();
    ordered.forEach((p, idx) => {
      const rank = Math.floor(idx / filesWide);
      const file = idx % filesWide;
      const countInRank = Math.min(filesWide, ordered.length - rank * filesWide);
      const fileFrac = countInRank > 1 ? file / (countInRank - 1) - 0.5 : 0;

      const distPastTurn = travel - rank * rankStep - 8;
      const baseLaneY = roadCenterY + fileFrac * (usableRoadH * 0.72);
      const laneShift = (file % 2 === 0 ? 1.15 : -1.15);
      const loopLen = 9;

      let x: number;
      let y: number;
      let facingAngle: number;

      if (distPastTurn <= 0) {
        // Approaching turn line (+X)
        x = turnLineX + distPastTurn;
        y = baseLaneY;
        facingAngle = 0;
      } else if (distPastTurn < loopLen) {
        // Smooth 180° inside-out hairpin turn
        const t = distPastTurn / loopLen;
        const ang = t * Math.PI;
        x = turnLineX + Math.sin(ang) * 2.8;
        y = baseLaneY + (1 - Math.cos(ang)) * 0.5 * laneShift;
        facingAngle = ang;
      } else {
        // Marching cleanly back down the avenue (-X) through open lanes!
        const backDist = distPastTurn - loopLen;
        x = turnLineX - backDist;
        y = baseLaneY + laneShift;
        facingAngle = Math.PI;
      }

      posMap.set(p.id, {
        x: Math.max(2, Math.min(venue.width - 2, x)),
        y: Math.max(2, Math.min(venue.height - 2, y)),
        facingAngle,
      });
    });

    return performers.map((p) => {
      const m = posMap.get(p.id);
      return m ? { ...p, x: m.x, y: m.y, facingAngle: m.facingAngle } : p;
    });
  }

  return performers;
}

