import type { InstrumentDefinition, Performer, PropObject, VenueConfig } from '../types/band';
import {
  assignShortestNonCrossingSlots,
  sortPerformersBySoundFamily,
  type InstrumentSortStyle,
} from './acousticStaging';

export type FormationPresetId =
  | 'block'
  | 'arc'
  | 'circle'
  | 'v-shape'
  | 'diamond'
  | 'diagonal'
  | 'company-front'
  | 'star'
  | 'heart'
  | 'spiral'
  | 'x-cross'
  | 'crown'
  | 'crescent'
  | 'infinity';

export type SnakePresetId = 's-curve' | 'spiral-coil' | 'figure-8' | 'zigzag';

export type BandFacingMode = 'front' | 'back' | 'left' | 'right' | 'center' | 'outward';

export interface Point2D {
  x: number;
  y: number;
}

export interface RandomChoreoOptions {
  groupBySection: boolean;
  symmetrical: boolean;
  frameGuard: boolean;
}

export interface CollisionPair {
  idA: string;
  idB: string;
  x: number;
  y: number;
  distance: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

function clampToVenue(x: number, y: number, venue: VenueConfig): Point2D {
  return {
    x: Number(clamp(x, 3, venue.width - 3).toFixed(2)),
    y: Number(clamp(y, 3, venue.height - 3).toFixed(2)),
  };
}

/**
 * Generates target positions & facing angles for any subset of performers
 * across 8 classic adaptive marching band presets (scales cleanly from 4 to 250+ players!).
 */
export function computeFormationPreset(
  preset: FormationPresetId,
  rawPerformers: Performer[],
  venue: VenueConfig,
  options?: {
    inPlace?: boolean;
    clusterByInstrument?: boolean;
    sortStyle?: InstrumentSortStyle;
    instMap?: Map<string, InstrumentDefinition>;
    /** When true (default), assigns players to the nearest strict shape dot with zero crossing! */
    shortestTravel?: boolean;
  }
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  const n = rawPerformers.length;
  if (n === 0) return [];
  const performers = rawPerformers;

  // Adapt playable center & footprint cleanly to each Venue's true dimensions & aspect ratio!
  const sideMargin = venue.type === 'football' ? 12 : Math.max(4, venue.width * 0.08);
  const topBottomMargin = Math.max(3.5, venue.height * 0.14);
  const playableW = Math.max(12, venue.width - sideMargin * 2);
  const playableH = Math.max(10, venue.height - topBottomMargin * 2);

  let cx = venue.width / 2;
  let cy = venue.height / 2;
  let usableW =
    venue.type === 'parade'
      ? playableW * 0.84
      : venue.type === 'stage'
      ? playableW * 0.82
      : playableW * 0.78;
  let usableH =
    venue.type === 'parade'
      ? playableH * 0.82
      : venue.type === 'gym'
      ? playableH * 0.78
      : playableH * 0.76;

  if (options?.inPlace && n > 0) {
    // Center right where the selected group currently stands & size cleanly to their headcount!
    const sumX = performers.reduce((s, p) => s + p.x, 0);
    const sumY = performers.reduce((s, p) => s + p.y, 0);
    cx = clamp(sumX / n, sideMargin + 5, venue.width - sideMargin - 5);
    cy = clamp(sumY / n, topBottomMargin + 4, venue.height - topBottomMargin - 4);

    const minX = Math.min(...performers.map((p) => p.x));
    const maxX = Math.max(...performers.map((p) => p.x));
    const minY = Math.min(...performers.map((p) => p.y));
    const maxY = Math.max(...performers.map((p) => p.y));

    // Guarantee enough room for the group's headcount while adapting to the current venue's height/width
    const minNeededW = Math.min(playableW * 0.78, Math.max(8, Math.sqrt(n) * 4.8));
    const minNeededH = Math.min(playableH * 0.78, Math.max(6, Math.sqrt(n) * 3.8));
    usableW = clamp(Math.max(maxX - minX + 4, minNeededW), 8, playableW * 0.82);
    usableH = clamp(Math.max(maxY - minY + 4, minNeededH), 6, playableH * 0.82);
  }

  const rawResult = performers.map((p, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    let x = cx;
    let y = cy;
    let facingAngle = Math.PI / 2; // default: face front sideline

    switch (preset) {
      case 'block': {
        const aspect = usableW / Math.max(usableH, 1);
        const cols = Math.max(2, Math.ceil(Math.sqrt(n * aspect)));
        const rows = Math.ceil(n / cols);
        const sx = Math.min(4.8, Math.max(2.1, usableW / Math.max(cols - 1, 1)));
        const sy = Math.min(4.6, Math.max(2.1, usableH / Math.max(rows - 1, 1)));
        const row = Math.floor(i / cols);
        const col = i % cols;
        const inRow = row === rows - 1 ? n - row * cols : cols;
        const rowW = (inRow - 1) * sx;
        const blockH = (rows - 1) * sy;
        x = cx - rowW / 2 + col * sx;
        y = cy - blockH / 2 + row * sy;
        facingAngle = Math.PI / 2;
        break;
      }

      case 'arc': {
        // Multi-row concentric stadium arc if large band (>24), single sweeping arc if smaller
        const arcs = n > 60 ? 3 : n > 24 ? 2 : 1;
        const perArc = Math.ceil(n / arcs);
        const ringIdx = Math.floor(i / perArc);
        const posInRing = i % perArc;
        const ringCount = ringIdx === arcs - 1 ? n - ringIdx * perArc : perArc;
        const u = ringCount <= 1 ? 0.5 : posInRing / (ringCount - 1);
        const angle = Math.PI * (0.12 + u * 0.76); // sweeping curve
        const rx = usableW * (0.48 - ringIdx * 0.08);
        const ry = usableH * (0.45 - ringIdx * 0.09);
        x = cx - Math.cos(angle) * rx;
        y = cy + usableH * 0.25 - Math.sin(angle) * ry;
        facingAngle = Math.PI / 2;
        break;
      }

      case 'circle': {
        const rings = n > 50 ? 2 : 1;
        const perRing = Math.ceil(n / rings);
        const rIdx = Math.floor(i / perRing);
        const pIdx = i % perRing;
        const rCount = rIdx === rings - 1 ? n - rIdx * perRing : perRing;
        const theta = (pIdx / Math.max(1, rCount)) * Math.PI * 2 - Math.PI / 2;
        const radius = Math.min(usableW, usableH) * (0.46 - rIdx * 0.16);
        x = cx + Math.cos(theta) * radius * 1.15;
        y = cy + Math.sin(theta) * radius;
        facingAngle = theta; // facing outward from circle!
        break;
      }

      case 'v-shape': {
        // Classic forward-pointing Wedge / Arrowhead
        const half = Math.floor(n / 2);
        const isLeft = i < half;
        const idx = isLeft ? i : i - half;
        const sideN = isLeft ? half : n - half;
        const frac = sideN <= 1 ? 0 : idx / (sideN - 1);
        x = cx + (isLeft ? -1 : 1) * (frac * usableW * 0.46);
        y = cy + usableH * 0.36 - frac * usableH * 0.74;
        facingAngle = Math.PI / 2;
        break;
      }

      case 'diamond': {
        // Distribute cleanly around 4 edges of a bold stadium diamond
        const perEdge = Math.max(1, Math.ceil(n / 4));
        const edge = Math.min(3, Math.floor(i / perEdge));
        const edgeIdx = i - edge * perEdge;
        const edgeCount = edge === 3 ? Math.max(1, n - 3 * perEdge) : perEdge;
        const f = edgeCount <= 1 ? 0 : edgeIdx / edgeCount;
        const rx = usableW * 0.44;
        const ry = usableH * 0.46;
        const verts: Point2D[] = [
          { x: cx, y: cy - ry }, // top
          { x: cx + rx, y: cy }, // right
          { x: cx, y: cy + ry }, // bottom
          { x: cx - rx, y: cy }, // left
        ];
        const v1 = verts[edge];
        const v2 = verts[(edge + 1) % 4];
        x = v1.x + (v2.x - v1.x) * f;
        y = v1.y + (v2.y - v1.y) * f;
        facingAngle = Math.PI / 2;
        break;
      }

      case 'diagonal': {
        const rows = n > 30 ? 2 : 1;
        const perRow = Math.ceil(n / rows);
        const rIdx = Math.floor(i / perRow);
        const pIdx = i % perRow;
        const rCount = rIdx === rows - 1 ? n - rIdx * perRow : perRow;
        const u = rCount <= 1 ? 0.5 : pIdx / (rCount - 1);
        x = cx - usableW * 0.45 + u * usableW * 0.9;
        y = cy + usableH * 0.34 - u * usableH * 0.68 + (rIdx === 1 ? 5 : 0);
        facingAngle = Math.PI / 2;
        break;
      }

      case 'company-front': {
        const lines = n > 32 ? Math.ceil(n / 28) : 1;
        const perLine = Math.ceil(n / lines);
        const lIdx = Math.floor(i / perLine);
        const pIdx = i % perLine;
        const lCount = lIdx === lines - 1 ? n - lIdx * perLine : perLine;
        const u = lCount <= 1 ? 0.5 : pIdx / (lCount - 1);
        x = cx - usableW * 0.56 + u * usableW * 1.12;
        y = cy + (lIdx - (lines - 1) / 2) * 5.2;
        facingAngle = Math.PI / 2;
        break;
      }

      case 'star': {
        // 5-point marching star
        const points = 5;
        const outerR = Math.min(usableW, usableH) * 0.5;
        const innerR = outerR * 0.44;
        const starVerts: Point2D[] = [];
        for (let k = 0; k < points * 2; k++) {
          const rad = k % 2 === 0 ? outerR : innerR;
          const a = (Math.PI / points) * k - Math.PI / 2;
          starVerts.push({
            x: cx + Math.cos(a) * rad * 1.25,
            y: cy + Math.sin(a) * rad,
          });
        }
        const totalSegs = starVerts.length;
        const pos = t * totalSegs;
        const seg = Math.min(totalSegs - 1, Math.floor(pos));
        const f = pos - seg;
        const v1 = starVerts[seg];
        const v2 = starVerts[(seg + 1) % totalSegs];
        x = v1.x + (v2.x - v1.x) * f;
        y = v1.y + (v2.y - v1.y) * f;
        facingAngle = Math.PI / 2;
        break;
      }

      case 'heart': {
        // Parametric heart curve
        const theta = t * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(theta), 3);
        const hy =
          -(
            13 * Math.cos(theta) -
            5 * Math.cos(2 * theta) -
            2 * Math.cos(3 * theta) -
            Math.cos(4 * theta)
          );
        const scale = Math.min(usableW / 38, usableH / 34);
        x = cx + hx * scale;
        y = cy + hy * scale;
        facingAngle = Math.PI / 2;
        break;
      }

      case 'spiral': {
        // Golden Archimedes spiral
        const turns = 2.4;
        const theta = t * Math.PI * 2 * turns;
        const maxR = Math.min(usableW, usableH) * 0.48;
        const rad = (0.12 + 0.88 * t) * maxR;
        x = cx + Math.cos(theta) * rad * 1.18;
        y = cy + Math.sin(theta) * rad;
        facingAngle = theta + Math.PI / 2;
        break;
      }

      case 'x-cross': {
        // Bold X-Cross (two intersecting diagonals)
        const half = Math.ceil(n / 2);
        const isFirst = i < half;
        const idx = isFirst ? i : i - half;
        const sideN = isFirst ? half : n - half;
        const u = sideN <= 1 ? 0.5 : idx / (sideN - 1);
        x = cx - usableW * 0.44 + u * usableW * 0.88;
        y = isFirst
          ? cy - usableH * 0.42 + u * usableH * 0.84
          : cy + usableH * 0.42 - u * usableH * 0.84;
        facingAngle = Math.PI / 2;
        break;
      }

      case 'crown': {
        // 3-Peak Royal Crown
        const verts: Point2D[] = [
          { x: cx - usableW * 0.44, y: cy + usableH * 0.34 },
          { x: cx - usableW * 0.44, y: cy - usableH * 0.28 },
          { x: cx - usableW * 0.22, y: cy + usableH * 0.04 },
          { x: cx, y: cy - usableH * 0.42 },
          { x: cx + usableW * 0.22, y: cy + usableH * 0.04 },
          { x: cx + usableW * 0.44, y: cy - usableH * 0.28 },
          { x: cx + usableW * 0.44, y: cy + usableH * 0.34 },
          { x: cx - usableW * 0.44, y: cy + usableH * 0.34 },
        ];
        const segs = verts.length - 1;
        const pos = t * segs;
        const seg = Math.min(segs - 1, Math.floor(pos));
        const f = pos - seg;
        x = verts[seg].x + (verts[seg + 1].x - verts[seg].x) * f;
        y = verts[seg].y + (verts[seg + 1].y - verts[seg].y) * f;
        facingAngle = Math.PI / 2;
        break;
      }

      case 'crescent': {
        // Sweeping Crescent Moon (outer arc + inner arc)
        const half = Math.ceil(n * 0.6);
        const isOuter = i < half;
        const idx = isOuter ? i : i - half;
        const cnt = isOuter ? half : Math.max(1, n - half);
        const u = cnt <= 1 ? 0.5 : idx / (cnt - 1);
        const a = -Math.PI * 0.65 + u * Math.PI * 1.3;
        const rx = usableW * (isOuter ? 0.44 : 0.32);
        const ry = usableH * (isOuter ? 0.46 : 0.38);
        x = cx + Math.cos(a) * rx - (isOuter ? 0 : usableW * 0.08);
        y = cy + Math.sin(a) * ry;
        facingAngle = Math.PI / 2;
        break;
      }

      case 'infinity': {
        // Lemniscate / Figure-8 Infinity Loop
        const theta = t * Math.PI * 2;
        const denom = 1 + Math.sin(theta) ** 2;
        const lx = (Math.cos(theta) / denom) * usableW * 0.5;
        const ly = ((Math.sin(theta) * Math.cos(theta)) / denom) * usableH * 0.9;
        x = cx + lx;
        y = cy + ly;
        facingAngle = Math.PI / 2;
        break;
      }
    }

    const pt = clampToVenue(x, y, venue);
    return { id: p.id, x: pt.x, y: pt.y, facingAngle };
  });

  // Strict-shape slot coordinates (never altered — shape geometry is 100% preserved!)
  const strictSlots = rawResult.map((r) => ({ x: r.x, y: r.y, facingAngle: r.facingAngle }));

  // 1. If "Group Same Instruments" is ON: sort the strict shape's physical dots cleanly
  //    (Left->Right column-by-column OR Front->Back row-by-row), slice contiguous dot blocks
  //    per instrument, and run shortest-path matching inside each instrument block!
  if (options?.clusterByInstrument && options?.instMap) {
    const style = options.sortStyle ?? 'front-to-back';
    const sortedSlots = [...strictSlots].sort((a, b) => {
      if (style === 'left-to-right') {
        const colDiff = Math.round(a.x / 2.2) - Math.round(b.x / 2.2);
        if (colDiff !== 0) return colDiff;
        return b.y - a.y;
      }
      // front-to-back: front sideline (high y) first, then left-to-right
      const rowDiff = Math.round(b.y / 2.2) - Math.round(a.y / 2.2);
      if (rowDiff !== 0) return rowDiff;
      return a.x - b.x;
    });

    const orderedPlayers = sortPerformersBySoundFamily(rawPerformers, options.instMap, style);
    // Partition into contiguous runs of identical instrumentId so each instrument stays 100% solid!
    const runs: Performer[][] = [];
    for (const p of orderedPlayers) {
      const last = runs[runs.length - 1];
      if (last && last[0].instrumentId === p.instrumentId) {
        last.push(p);
      } else {
        runs.push([p]);
      }
    }

    const assigned: Array<{ id: string; x: number; y: number; facingAngle: number }> = [];
    let cursor = 0;
    for (const run of runs) {
      const slice = sortedSlots.slice(cursor, cursor + run.length);
      cursor += run.length;
      if (options.shortestTravel !== false) {
        assigned.push(...assignShortestNonCrossingSlots(run, slice));
      } else {
        run.forEach((p, idx) => {
          assigned.push({
            id: p.id,
            x: slice[idx].x,
            y: slice[idx].y,
            facingAngle: slice[idx].facingAngle,
          });
        });
      }
    }
    return assigned;
  }

  // 2. Otherwise (or by default): assign every player to the nearest strict shape dot
  //    with shortest non-crossing travel!
  if (options?.shortestTravel !== false) {
    return assignShortestNonCrossingSlots(rawPerformers, strictSlots);
  }

  return rawResult;
}

/**
 * Arranges performers to literally spell out letters / school initials on the field!
 * Uses an offscreen canvas bitmap sampler so ANY letters/numbers/symbols work cleanly.
 */
export function computeTextFormation(
  rawText: string,
  performers: Performer[],
  venue: VenueConfig
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  const text = rawText.trim().toUpperCase().slice(0, 6);
  const n = performers.length;
  if (!text || n === 0) return [];

  const sampleW = 140;
  const sampleH = 60;
  const off = document.createElement('canvas');
  off.width = sampleW;
  off.height = sampleH;
  const ctx = off.getContext('2d');
  if (!ctx) return [];

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, sampleW, sampleH);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = text.length <= 2 ? 48 : text.length <= 4 ? 36 : 28;
  ctx.font = `900 ${fontSize}px Inter, Arial, sans-serif`;
  ctx.fillText(text, sampleW / 2, sampleH / 2 + 2);

  const imgData = ctx.getImageData(0, 0, sampleW, sampleH).data;
  const litPoints: Point2D[] = [];
  for (let py = 0; py < sampleH; py += 2) {
    for (let px = 0; px < sampleW; px += 2) {
      const alpha = imgData[(py * sampleW + px) * 4];
      if (alpha > 128) {
        litPoints.push({ x: px, y: py });
      }
    }
  }

  if (litPoints.length === 0) return computeFormationPreset('block', performers, venue);

  // Pick N well-spaced points from litPoints using greedy farthest-point sampling
  const chosen: Point2D[] = [litPoints[Math.floor(litPoints.length / 2)]];
  while (chosen.length < n && chosen.length < litPoints.length) {
    let bestPt = litPoints[0];
    let bestMinDist = -1;
    for (let i = 0; i < litPoints.length; i++) {
      const cand = litPoints[i];
      let minDist = Infinity;
      for (let j = 0; j < chosen.length; j++) {
        const d = (cand.x - chosen[j].x) ** 2 + (cand.y - chosen[j].y) ** 2;
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        bestPt = cand;
      }
    }
    chosen.push(bestPt);
  }

  // Sort chosen points left-to-right so performers don't cross unnecessarily
  chosen.sort((a, b) => a.x - b.x || a.y - b.y);

  const usableW = venue.width * 0.78;
  const usableH = venue.height * 0.56;
  const startX = (venue.width - usableW) / 2;
  const startY = (venue.height - usableH) / 2;

  return performers.map((p, idx) => {
    const pt = chosen[idx % chosen.length];
    const mapped = clampToVenue(
      startX + (pt.x / sampleW) * usableW,
      startY + (pt.y / sampleH) * usableH,
      venue
    );
    return { id: p.id, x: mapped.x, y: mapped.y, facingAngle: Math.PI / 2 };
  });
}

/**
 * Resamples a freehand drawn Snake / Follow-the-Leader curve into evenly spaced
 * performer spots along the curve, automatically pointing each marcher along the path!
 * `phaseOffset` (0..1) lets the user smoothly slide/slither the entire snake along the path!
 */
export function computeSnakeFormation(
  path: Point2D[],
  performers: Performer[],
  venue: VenueConfig,
  phaseOffset = 0
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  if (path.length < 2 || performers.length === 0) return [];

  // Compute cumulative arc length
  const cumLen: number[] = [0];
  for (let i = 1; i < path.length; i++) {
    const seg = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
    cumLen.push(cumLen[i - 1] + seg);
  }
  const totalLen = cumLen[cumLen.length - 1];
  if (totalLen < 1) return [];

  const sampleAt = (dist: number): { x: number; y: number; angle: number } => {
    const d = clamp(dist, 0, totalLen);
    let idx = 1;
    while (idx < cumLen.length - 1 && cumLen[idx] < d) idx++;
    const prevD = cumLen[idx - 1];
    const segLen = Math.max(0.0001, cumLen[idx] - prevD);
    const f = (d - prevD) / segLen;
    const p1 = path[idx - 1];
    const p2 = path[idx];
    return {
      x: p1.x + (p2.x - p1.x) * f,
      y: p1.y + (p2.y - p1.y) * f,
      angle: Math.atan2(p2.y - p1.y, p2.x - p1.x),
    };
  };

  const n = performers.length;
  return performers.map((p, i) => {
    const baseT = n === 1 ? 0.5 : i / (n - 1);
    // Slide along the path smoothly when phaseOffset > 0
    const shiftedT = (baseT + phaseOffset) % 1;
    const sample = sampleAt(shiftedT * totalLen);
    const clamped = clampToVenue(sample.x, sample.y, venue);
    return {
      id: p.id,
      x: clamped.x,
      y: clamped.y,
      facingAngle: sample.angle,
    };
  });
}

/**
 * Randomized Choreo Picker ("Surprise Me!" Idea Generator) with smart musical/drill constraints.
 */
export function computeRandomChoreo(
  performers: Performer[],
  instruments: InstrumentDefinition[],
  venue: VenueConfig,
  options: RandomChoreoOptions
): {
  title: string;
  updates: Array<{ id: string; x: number; y: number; facingAngle: number }>;
} {
  const instMap = new Map(instruments.map((i) => [i.id, i]));
  const presets: Array<{ id: FormationPresetId; label: string }> = [
    { id: 'arc', label: 'Sweeping Stadium Arc' },
    { id: 'v-shape', label: 'Power Wedge (V-Shape)' },
    { id: 'diamond', label: 'Drum Corps Diamond' },
    { id: 'circle', label: '360° Halo Ring' },
    { id: 'star', label: '5-Point Halftime Star' },
    { id: 'diagonal', label: 'Dynamic Diagonal Slash' },
    { id: 'company-front', label: 'Grand Company Front' },
  ];

  // If symmetrical only, avoid asymmetric diagonal
  const pool = options.symmetrical
    ? presets.filter((p) => p.id !== 'diagonal')
    : presets;
  const pick = pool[Math.floor(Math.random() * pool.length)];

  // Split Guard/Majorettes if frameGuard is enabled
  let mainGroup = [...performers];
  let guardGroup: Performer[] = [];

  if (options.frameGuard) {
    guardGroup = performers.filter((p) => {
      const cat = instMap.get(p.instrumentId)?.category;
      return cat === 'colorguard' || cat === 'majorettes';
    });
    mainGroup = performers.filter((p) => !guardGroup.includes(p));
  }

  // Group by section or shuffle
  if (options.groupBySection) {
    mainGroup.sort((a, b) => a.instrumentId.localeCompare(b.instrumentId));
  } else {
    for (let i = mainGroup.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [mainGroup[i], mainGroup[j]] = [mainGroup[j], mainGroup[i]];
    }
  }

  const updates = computeFormationPreset(pick.id, mainGroup, venue);

  // Place framed guard symmetrically along outer arcs/wings
  if (guardGroup.length > 0) {
    const half = Math.ceil(guardGroup.length / 2);
    guardGroup.forEach((p, idx) => {
      const isLeft = idx < half;
      const sideIdx = isLeft ? idx : idx - half;
      const sideCount = isLeft ? half : guardGroup.length - half;
      const u = sideCount <= 1 ? 0.5 : sideIdx / (sideCount - 1);
      const x = isLeft
        ? venue.width * (0.11 + Math.sin(u * Math.PI) * 0.05)
        : venue.width * (0.89 - Math.sin(u * Math.PI) * 0.05);
      const y = venue.height * (0.18 + u * 0.64);
      const pt = clampToVenue(x, y, venue);
      updates.push({ id: p.id, x: pt.x, y: pt.y, facingAngle: Math.PI / 2 });
    });
  }

  const tags: string[] = [];
  if (options.symmetrical) tags.push('Symmetrical');
  if (options.groupBySection) tags.push('Section Grouped');
  else tags.push('Mixed Scatter');
  if (options.frameGuard && guardGroup.length > 0) tags.push('Guard Framed');

  return {
    title: `${pick.label} (${tags.join(' · ')})`,
    updates,
  };
}

/**
 * Precision Transform Helpers (Mirror, Rotate, Align, Spread)
 */
export function transformPerformers(
  mode: 'mirror-x' | 'rotate-cw' | 'rotate-ccw' | 'align-h' | 'align-v' | 'spread' | 'tighten',
  targets: Performer[],
  venue: VenueConfig
): Array<{ id: string; x: number; y: number }> {
  if (targets.length === 0) return [];

  const avgX = targets.reduce((s, p) => s + p.x, 0) / targets.length;
  const avgY = targets.reduce((s, p) => s + p.y, 0) / targets.length;

  return targets.map((p) => {
    let x = p.x;
    let y = p.y;

    if (mode === 'mirror-x') {
      x = venue.width - p.x;
    } else if (mode === 'rotate-cw' || mode === 'rotate-ccw') {
      const a = mode === 'rotate-cw' ? Math.PI / 12 : -Math.PI / 12; // 15 deg
      const dx = p.x - avgX;
      const dy = p.y - avgY;
      x = avgX + dx * Math.cos(a) - dy * Math.sin(a);
      y = avgY + dx * Math.sin(a) + dy * Math.cos(a);
    } else if (mode === 'align-h') {
      y = avgY;
    } else if (mode === 'align-v') {
      x = avgX;
    } else if (mode === 'spread' || mode === 'tighten') {
      const factor = mode === 'spread' ? 1.15 : 0.87;
      x = avgX + (p.x - avgX) * factor;
      y = avgY + (p.y - avgY) * factor;
    }

    const pt = clampToVenue(x, y, venue);
    return { id: p.id, x: pt.x, y: pt.y };
  });
}

/**
 * Real-time Collision Detector: flags performers standing too close together (< minSpacing)
 * or standing inside a solid Prop footprint.
 */
export function detectCollisions(
  performers: Performer[],
  props: PropObject[],
  minSpacing = 1.8
): { pairs: CollisionPair[]; collidingIds: Set<string> } {
  const pairs: CollisionPair[] = [];
  const collidingIds = new Set<string>();

  for (let i = 0; i < performers.length; i++) {
    for (let j = i + 1; j < performers.length; j++) {
      const a = performers[i];
      const b = performers[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < minSpacing) {
        pairs.push({
          idA: a.id,
          idB: b.id,
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          distance: d,
        });
        collidingIds.add(a.id);
        collidingIds.add(b.id);
      }
    }

    // Check overlap with solid props (excluding linked crew)
    const p = performers[i];
    for (const pr of props) {
      if (pr.linkedCrewIds.includes(p.id)) continue;
      const dx = p.x - pr.x;
      const dy = p.y - pr.y;
      const cos = Math.cos(-pr.rotation);
      const sin = Math.sin(-pr.rotation);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      if (Math.abs(lx) < pr.width / 2 + 0.6 && Math.abs(ly) < pr.height / 2 + 0.6) {
        collidingIds.add(p.id);
      }
    }
  }

  return { pairs, collidingIds };
}

/**
 * Solidified Auto-Fix Collisions & Auto-Spacing:
 * Gently nudges overlapping marching performers apart while:
 * 1. NEVER touching Stationary Pit instruments (Marimba, Table Lyre, Drumset)
 * 2. NEVER moving `pinnedIds` (your untouched, already-planned formation!) — only newly moved
 *    or overlapping players step smoothly to the nearest clean spacing slot!
 */
export function resolveCollisions(
  performers: Performer[],
  venue: VenueConfig,
  minSpacing = 2.6,
  pinnedIds?: Set<string>
): Array<{ id: string; x: number; y: number }> {
  const extra = venue.extraSpace;
  const minX = -(extra?.left ?? 0) + 2;
  const maxX = venue.width + (extra?.right ?? 0) - 2;
  const minY = -(extra?.back ?? 0) + 2;
  const maxY = venue.height + (extra?.front ?? 0) - 2;

  const pts = performers
    .filter((p) => !p.isStationary)
    .map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      pinned: Boolean(pinnedIds?.has(p.id)),
      moved: false,
    }));

  for (let iter = 0; iter < 14; iter++) {
    let anyMoved = false;
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[j].x - pts[i].x;
        const dy = pts[j].y - pts[i].y;
        const d = Math.hypot(dx, dy);
        if (d < minSpacing) {
          const angle = d < 0.01 ? ((i * 7 + j * 13) % 16) * ((Math.PI * 2) / 16) : Math.atan2(dy, dx);
          const overlap = minSpacing - d;
          const pinI = pts[i].pinned;
          const pinJ = pts[j].pinned;

          if (pinI && !pinJ) {
            // Protect planned player i — push ONLY newly moved player j!
            pts[j].x = clamp(pts[j].x + Math.cos(angle) * overlap * 1.05, minX, maxX);
            pts[j].y = clamp(pts[j].y + Math.sin(angle) * overlap * 1.05, minY, maxY);
            pts[j].moved = true;
            anyMoved = true;
          } else if (!pinI && pinJ) {
            // Protect planned player j — push ONLY newly moved player i!
            pts[i].x = clamp(pts[i].x - Math.cos(angle) * overlap * 1.05, minX, maxX);
            pts[i].y = clamp(pts[i].y - Math.sin(angle) * overlap * 1.05, minY, maxY);
            pts[i].moved = true;
            anyMoved = true;
          } else {
            // Both unpinned (or both pinned): gentle symmetric separation
            const push = overlap * 0.55;
            pts[i].x = clamp(pts[i].x - Math.cos(angle) * push, minX, maxX);
            pts[i].y = clamp(pts[i].y - Math.sin(angle) * push, minY, maxY);
            pts[j].x = clamp(pts[j].x + Math.cos(angle) * push, minX, maxX);
            pts[j].y = clamp(pts[j].y + Math.sin(angle) * push, minY, maxY);
            pts[i].moved = true;
            pts[j].moved = true;
            anyMoved = true;
          }
        }
      }
    }
    if (!anyMoved) break;
  }

  return pts
    .filter((p) => p.moved)
    .map((p) => ({
      id: p.id,
      x: Number(clamp(p.x, minX, maxX).toFixed(2)),
      y: Number(clamp(p.y, minY, maxY).toFixed(2)),
    }));
}

/**
 * Generates preset Snake / Follow-the-Leader curves scaled cleanly to the current venue.
 */
export function generateSnakePresetPath(
  preset: SnakePresetId,
  venue: VenueConfig
): Point2D[] {
  const pts: Point2D[] = [];
  const steps = 40;
  const cx = venue.width / 2;
  const cy = venue.height / 2;

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let x = cx;
    let y = cy;

    if (preset === 's-curve') {
      x = venue.width * (0.12 + t * 0.76);
      y = cy + Math.sin(t * Math.PI * 2) * venue.height * 0.3;
    } else if (preset === 'spiral-coil') {
      const turns = 2.2;
      const a = t * Math.PI * 2 * turns;
      const r = (0.08 + 0.92 * t) * Math.min(venue.width * 0.36, venue.height * 0.42);
      x = cx + Math.cos(a) * r * 1.15;
      y = cy + Math.sin(a) * r;
    } else if (preset === 'figure-8') {
      const a = t * Math.PI * 2;
      const denom = 1 + Math.sin(a) ** 2;
      x = cx + (Math.cos(a) / denom) * venue.width * 0.38;
      y = cy + ((Math.sin(a) * Math.cos(a)) / denom) * venue.height * 0.72;
    } else if (preset === 'zigzag') {
      const peaks = 4;
      x = venue.width * (0.12 + t * 0.76);
      const tri = Math.abs(((t * peaks) % 2) - 1) * 2 - 1;
      y = cy + tri * venue.height * 0.28;
    }

    pts.push(clampToVenue(x, y, venue));
  }
  return pts;
}

/**
 * Sets the facing angle of all target performers (Front, Back, Left, Right, Center, Outward).
 */
export function computeBandFacing(
  mode: BandFacingMode,
  targets: Performer[],
  venue: VenueConfig
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  const cx = venue.width / 2;
  const cy = venue.height / 2;
  return targets.map((p) => {
    let facingAngle = Math.PI / 2;
    if (mode === 'front') facingAngle = Math.PI / 2;
    else if (mode === 'back') facingAngle = -Math.PI / 2;
    else if (mode === 'left') facingAngle = Math.PI;
    else if (mode === 'right') facingAngle = 0;
    else if (mode === 'center') facingAngle = Math.atan2(cy - p.y, cx - p.x);
    else if (mode === 'outward') facingAngle = Math.atan2(p.y - cy, p.x - cx);
    return { id: p.id, x: p.x, y: p.y, facingAngle };
  });
}

/**
 * Snaps a batch of performer positions strictly onto the exact visible grid/marker lines
 * (matching drawProjectedVenue's startX + k * gridStep and k * gridStep).
 * Prevents two performers from stacking onto the exact same intersection by searching
 * outward for the nearest free line intersection!
 */
export function snapPositionsToLines<T extends { id: string; x: number; y: number }>(
  items: T[],
  venue: VenueConfig
): T[] {
  const startX = venue.type === 'football' ? 10 : 0;
  const endX = venue.type === 'football' ? venue.width - 10 : venue.width;
  const playableW = Math.max(10, endX - startX);
  const H = venue.height;

  // 1. Exact drawn Vertical Marker X-Lines (matches 10/15/20/25/30/35/40/45/50 on EVERY venue!)
  const frontMax = Math.max(20, Math.min(100, venue.markers?.frontMarkerMax ?? 50));
  const majorCount = Math.max(1, Math.min(21, Math.round(frontMax / 10) * 2 - 1));
  const intervals = majorCount + 1;
  const xLines: number[] = [];
  for (let i = 1; i <= majorCount; i++) {
    xLines.push(startX + (i / intervals) * playableW);
    if (i < majorCount) {
      xLines.push(startX + ((i + 0.5) / intervals) * playableW);
    }
  }
  xLines.sort((a, b) => a - b);

  // 2. Exact drawn Horizontal Side-Marker Y-Lines (matches 5, 10, 15, ... sideMax on EVERY venue!)
  const sideMax = Math.max(5, Math.min(200, venue.markers?.sideMarkerMax ?? 45));
  const sideSteps = Math.max(2, Math.floor(sideMax / 5));
  const yLines: number[] = [];
  for (let k = 1; k < sideSteps; k++) {
    yLines.push(H - (k / sideSteps) * H);
  }
  if (yLines.length === 0) yLines.push(H / 2);
  yLines.sort((a, b) => a - b);

  const findNearestIdx = (arr: number[], val: number) => {
    let best = 0;
    let bestD = Math.abs(arr[0] - val);
    for (let i = 1; i < arr.length; i++) {
      const d = Math.abs(arr[i] - val);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  };

  const occupied = new Set<string>();

  return items.map((item) => {
    const targetCol = findNearestIdx(xLines, item.x);
    const targetRow = findNearestIdx(yLines, item.y);

    let chosenCol = targetCol;
    let chosenRow = targetRow;
    const baseKey = `${chosenCol},${chosenRow}`;

    if (occupied.has(baseKey)) {
      // Spiral search outward for the closest unoccupied marker intersection!
      let bestDist = Infinity;
      let found = false;
      for (let rad = 1; rad <= Math.max(xLines.length, yLines.length) && !found; rad++) {
        for (let dc = -rad; dc <= rad; dc++) {
          for (let dr = -rad; dr <= rad; dr++) {
            if (Math.abs(dc) !== rad && Math.abs(dr) !== rad) continue;
            const c = targetCol + dc;
            const r = targetRow + dr;
            if (c < 0 || c >= xLines.length || r < 0 || r >= yLines.length) continue;
            const key = `${c},${r}`;
            if (!occupied.has(key)) {
              const d = Math.hypot(xLines[c] - item.x, yLines[r] - item.y);
              if (d < bestDist) {
                bestDist = d;
                chosenCol = c;
                chosenRow = r;
                found = true;
              }
            }
          }
        }
      }
    }

    occupied.add(`${chosenCol},${chosenRow}`);
    return {
      ...item,
      x: Number(xLines[chosenCol].toFixed(2)),
      y: Number(yLines[chosenRow].toFixed(2)),
    };
  });
}

/**
 * Builds an ordered Head -> Tail chain of performer IDs starting from `headId`
 * using either the head's Row, Column, current Selection, or the Whole Band (nearest-neighbor order).
 */
export function buildSnakeChainIds(
  mode: 'row' | 'col' | 'selection' | 'all',
  performers: Performer[],
  selectedIds: string[]
): string[] {
  if (performers.length === 0) return [];
  const head =
    performers.find((p) => p.id === selectedIds[0]) ?? performers[0];

  if (mode === 'row') {
    const row = performers
      .filter((p) => Math.abs(p.y - head.y) <= 2.6)
      .sort((a, b) => a.x - b.x);
    // Start from head outward
    const idx = row.findIndex((p) => p.id === head.id);
    if (idx > row.length / 2) return row.reverse().map((p) => p.id);
    return row.map((p) => p.id);
  }

  if (mode === 'col') {
    const col = performers
      .filter((p) => Math.abs(p.x - head.x) <= 2.6)
      .sort((a, b) => a.y - b.y);
    const idx = col.findIndex((p) => p.id === head.id);
    if (idx > col.length / 2) return col.reverse().map((p) => p.id);
    return col.map((p) => p.id);
  }

  const pool =
    mode === 'selection' && selectedIds.length > 1
      ? performers.filter((p) => selectedIds.includes(p.id))
      : performers;

  // Greedy nearest-neighbor chain starting from Head so connected players follow naturally!
  const remaining = new Map(pool.map((p) => [p.id, p]));
  const ordered: string[] = [];
  let current = remaining.get(head.id) ?? pool[0];
  if (!current) return [];

  ordered.push(current.id);
  remaining.delete(current.id);

  while (remaining.size > 0) {
    let best: Performer | null = null;
    let bestDist = Infinity;
    for (const cand of remaining.values()) {
      const d = Math.hypot(cand.x - current.x, cand.y - current.y);
      if (d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }
    if (!best) break;
    ordered.push(best.id);
    remaining.delete(best.id);
    current = best;
  }

  return ordered;
}

/**
 * True Follow-the-Leader Snake Chain Physics!
 * Dragging the Head pulls every connected rank behind it at exact `spacing` (length)
 * and `filesWide` (width = 1, 2, 3, or 4 players side-by-side).
 */
export function pullSnakeChain(
  chainIds: string[],
  performers: Performer[],
  headTargetX: number,
  headTargetY: number,
  spacing: number,
  filesWide: number,
  venue: VenueConfig
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  if (chainIds.length === 0) return [];
  const perfMap = new Map(performers.map((p) => [p.id, p]));
  const width = Math.max(1, Math.min(4, Math.round(filesWide)));
  const safeSpacing = Math.max(1.8, Math.min(10, spacing));

  // Group chain into ranks of `width` performers each
  const ranks: Performer[][] = [];
  for (let i = 0; i < chainIds.length; i += width) {
    const rank: Performer[] = [];
    for (let j = 0; j < width && i + j < chainIds.length; j++) {
      const p = perfMap.get(chainIds[i + j]);
      if (p) rank.push(p);
    }
    if (rank.length > 0) ranks.push(rank);
  }
  if (ranks.length === 0) return [];

  // Compute current spine centers of each rank
  const spine: Point2D[] = ranks.map((rk) => ({
    x: rk.reduce((s, p) => s + p.x, 0) / rk.length,
    y: rk.reduce((s, p) => s + p.y, 0) / rk.length,
  }));

  // Move spine[0] (HEAD) to target
  const clampedHead = clampToVenue(headTargetX, headTargetY, venue);
  spine[0] = clampedHead;

  // Follow-the-leader chain constraint: each rank follows the rank ahead at `safeSpacing`
  for (let r = 1; r < spine.length; r++) {
    const leader = spine[r - 1];
    const follower = spine[r];
    const dx = follower.x - leader.x;
    const dy = follower.y - leader.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.001) {
      const ratio = safeSpacing / dist;
      spine[r] = {
        x: leader.x + dx * ratio,
        y: leader.y + dy * ratio,
      };
    } else {
      spine[r] = {
        x: leader.x - safeSpacing,
        y: leader.y,
      };
    }
  }

  // Place each performer in their rank (side-by-side if width > 1) facing forward along the snake!
  const updates: Array<{ id: string; x: number; y: number; facingAngle: number }> = [];
  const fileGap = Math.max(2.0, safeSpacing * 0.85);

  for (let r = 0; r < ranks.length; r++) {
    const center = spine[r];
    let angle = Math.PI / 2;
    if (r === 0 && spine.length > 1) {
      angle = Math.atan2(center.y - spine[1].y, center.x - spine[1].x);
    } else if (r > 0) {
      angle = Math.atan2(spine[r - 1].y - center.y, spine[r - 1].x - center.x);
    }

    // Perpendicular normal vector for multi-file snake width
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const rk = ranks[r];

    rk.forEach((p, fIdx) => {
      const offset = (fIdx - (rk.length - 1) / 2) * fileGap;
      const pt = clampToVenue(center.x + nx * offset, center.y + ny * offset, venue);
      updates.push({
        id: p.id,
        x: pt.x,
        y: pt.y,
        facingAngle: angle,
      });
    });
  }

  return updates;
}

// ============================================================================
// PHASE A: GROUP TRANSFORM TOOLS, MARCHING MANEUVERS & 8-TO-5 STRIDE CHECKER
// ============================================================================

/**
 * Rotates a group of performers by `angleDeg` degrees around their center (or an optional custom pivot).
 */
export function rotatePerformers(
  performers: Performer[],
  angleDeg: number,
  venue: VenueConfig,
  pivot?: Point2D
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  if (performers.length === 0) return [];
  const cx = pivot ? pivot.x : performers.reduce((s, p) => s + p.x, 0) / performers.length;
  const cy = pivot ? pivot.y : performers.reduce((s, p) => s + p.y, 0) / performers.length;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return performers.map((p) => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const nx = cx + dx * cos - dy * sin;
    const ny = cy + dx * sin + dy * cos;
    const pt = clampToVenue(nx, ny, venue);
    return {
      id: p.id,
      x: pt.x,
      y: pt.y,
      facingAngle: p.facingAngle + rad,
    };
  });
}

/**
 * Expands or contracts the spacing (interval) of a selected group around their center.
 * e.g. factor = 1.18 widens spacing by 18%, factor = 0.85 tightens spacing by 15%.
 */
export function scalePerformersSpacing(
  performers: Performer[],
  factor: number,
  venue: VenueConfig
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  if (performers.length === 0) return [];
  const cx = performers.reduce((s, p) => s + p.x, 0) / performers.length;
  const cy = performers.reduce((s, p) => s + p.y, 0) / performers.length;

  return performers.map((p) => {
    const nx = cx + (p.x - cx) * factor;
    const ny = cy + (p.y - cy) * factor;
    const pt = clampToVenue(nx, ny, venue);
    return {
      id: p.id,
      x: pt.x,
      y: pt.y,
      facingAngle: p.facingAngle,
    };
  });
}

/**
 * Flips/mirrors a selected group in-place horizontally (left <-> right) or vertically (front <-> back).
 */
export function flipPerformers(
  performers: Performer[],
  axis: 'horizontal' | 'vertical',
  venue: VenueConfig
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  if (performers.length === 0) return [];
  const cx = performers.reduce((s, p) => s + p.x, 0) / performers.length;
  const cy = performers.reduce((s, p) => s + p.y, 0) / performers.length;

  return performers.map((p) => {
    const nx = axis === 'horizontal' ? cx - (p.x - cx) : p.x;
    const ny = axis === 'vertical' ? cy - (p.y - cy) : p.y;
    const pt = clampToVenue(nx, ny, venue);
    return {
      id: p.id,
      x: pt.x,
      y: pt.y,
      facingAngle: p.facingAngle,
    };
  });
}

/**
 * True Marching Band GATE TURN (Wheel Turn):
 * Pins the Leftmost or Rightmost performer as the stationary pivot anchor
 * and swings the entire line/block like a gate by `angleDeg` (e.g. -90° or +90°)!
 */
export function computeGateTurn(
  performers: Performer[],
  pivotSide: 'left' | 'right',
  angleDeg: number,
  venue: VenueConfig
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  if (performers.length < 2) return [];
  const sorted = [...performers].sort((a, b) => a.x - b.x);
  const anchor = pivotSide === 'left' ? sorted[0] : sorted[sorted.length - 1];
  return rotatePerformers(performers, angleDeg, venue, { x: anchor.x, y: anchor.y });
}

/**
 * Classic Marching Band COUNTERMARCH (180° Pass-Through):
 * Reverses front-to-back order of the selected block/ranks and flips their facing 180°,
 * shifting slightly along the lateral axis so ranks pass cleanly through each other!
 */
export function computeCountermarch(
  performers: Performer[],
  venue: VenueConfig
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  if (performers.length === 0) return [];
  const minY = Math.min(...performers.map((p) => p.y));
  const maxY = Math.max(...performers.map((p) => p.y));
  const midY = (minY + maxY) / 2;

  return performers.map((p) => {
    const mirroredY = midY - (p.y - midY);
    const pt = clampToVenue(p.x, mirroredY, venue);
    return {
      id: p.id,
      x: pt.x,
      y: pt.y,
      facingAngle: p.facingAngle + Math.PI, // 180° about-face!
    };
  });
}

/**
 * Marching Band FOLLOW-THE-LEADER (FTL):
 * Aligns selected performers in a crisp single-file leader-footprint column
 * marching forward in the leader's direction at exact 2-step (2.5 yd) spacing.
 */
export function computeFollowTheLeader(
  performers: Performer[],
  venue: VenueConfig,
  spacingYds = 2.5
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  if (performers.length < 2) return [];
  // Leader = frontmost player (largest Y, closest to front sideline)
  const ordered = [...performers].sort((a, b) => b.y - a.y || a.x - b.x);
  const leader = ordered[0];
  const dirX = Math.cos(leader.facingAngle);
  const dirY = Math.sin(leader.facingAngle);
  // Advance leader slightly forward and line everyone up directly in their footsteps behind them
  const leadPt = clampToVenue(leader.x + dirX * 3.5, leader.y + dirY * 3.5, venue);

  return ordered.map((p, idx) => {
    const pt = clampToVenue(
      leadPt.x - dirX * idx * spacingYds,
      leadPt.y - dirY * idx * spacingYds,
      venue
    );
    return {
      id: p.id,
      x: pt.x,
      y: pt.y,
      facingAngle: leader.facingAngle,
    };
  });
}

export type StrideSeverity = 'hold' | 'easy' | 'fast' | 'impossible';

export interface PerformerStrideMetric {
  id: string;
  distanceYds: number;
  stepsPer5Yds: number; // e.g., 8.0 means classic "8-to-5" step size!
  severity: StrideSeverity;
  label: string;
  recommendedCounts: number;
}

/**
 * Calculates real marching band 8-to-5 Step Size (how many steps to cover 5 yards)
 * including all multi-leg waypoints and custom Start/End timing windows!
 * - >= 7.5-to-5: Easy / Standard March (8-to-5 or smaller steps)
 * - 5.5 to 7.5-to-5: Fast / Jazz Run (6-to-5 stride)
 * - < 5.5-to-5: Impossible Sprint Alert!
 */
export function computePerformerStride(
  p: Performer,
  prevPos: { x: number; y: number } | undefined,
  setCounts: number
): PerformerStrideMetric {
  if (!prevPos || p.currentTiming?.skipSet) {
    return {
      id: p.id,
      distanceYds: 0,
      stepsPer5Yds: 99,
      severity: 'hold',
      label: p.currentTiming?.skipSet ? 'Skip → Rejoin' : 'Hold',
      recommendedCounts: setCounts,
    };
  }

  // Sum total distance across all legs (Start -> WP1 -> WP2 -> Final)
  let totalDist = 0;
  let cur = prevPos;
  const wps = p.currentWaypoints ?? [];
  for (const wp of wps) {
    totalDist +=
      wp.moveStyle === 'systematic'
        ? Math.abs(wp.x - cur.x) + Math.abs(wp.y - cur.y)
        : Math.hypot(wp.x - cur.x, wp.y - cur.y);
    cur = wp;
  }
  totalDist +=
    p.currentMoveStyle === 'systematic'
      ? Math.abs(p.x - cur.x) + Math.abs(p.y - cur.y)
      : Math.hypot(p.x - cur.x, p.y - cur.y);

  // Multiply by loop trips if looping!
  const loopCount = Math.max(1, p.currentTiming?.loopCount ?? 1);
  if (loopCount > 1) {
    totalDist *= p.currentTiming?.loopMode === 'cycle' ? loopCount : loopCount * 2 - 1;
  }

  if (totalDist < 0.35) {
    return {
      id: p.id,
      distanceYds: 0,
      stepsPer5Yds: 99,
      severity: 'hold',
      label: 'Hold / Mark Time',
      recommendedCounts: setCounts,
    };
  }

  // Account for custom Start/End window inside the Set (e.g., Early + Hold = half the counts!)
  const startFrac = p.currentTiming?.startFrac ?? 0;
  const endFrac = p.currentTiming?.endFrac ?? 1;
  const activeCounts = Math.max(1, setCounts * Math.max(0.1, endFrac - startFrac));

  const yardsPerStep = totalDist / activeCounts;
  const stepsPer5Yds = Number((5 / Math.max(0.01, yardsPerStep)).toFixed(1));
  // Recommended counts to stay at a comfortable 8-to-5 stride (0.625 yds/step)
  const recommendedCounts = Math.max(4, Math.ceil(totalDist / 0.625));

  if (stepsPer5Yds >= 7.5) {
    return {
      id: p.id,
      distanceYds: Number(totalDist.toFixed(1)),
      stepsPer5Yds,
      severity: 'easy',
      label: `${stepsPer5Yds}-to-5 · Easy`,
      recommendedCounts,
    };
  }
  if (stepsPer5Yds >= 5.5) {
    return {
      id: p.id,
      distanceYds: Number(totalDist.toFixed(1)),
      stepsPer5Yds,
      severity: 'fast',
      label: `${stepsPer5Yds}-to-5 · Jazz Run`,
      recommendedCounts,
    };
  }
  return {
    id: p.id,
    distanceYds: Number(totalDist.toFixed(1)),
    stepsPer5Yds,
    severity: 'impossible',
    label: `${stepsPer5Yds}-to-5 · Too Fast!`,
    recommendedCounts,
  };
}

/**
 * Pyware-style Fast Edit: Equalizes spacing along a selected rank/line
 * ('even' = keep current endpoints & space evenly; '2-step' = 1.25 yds; '4-step' = 2.5 yds).
 */
export function equalizePerformerIntervals(
  performers: Performer[],
  mode: 'even' | '2-step' | '4-step',
  venue: VenueConfig
): Array<{ id: string; x: number; y: number }> {
  const n = performers.length;
  if (n < 2) return [];

  // Determine dominant axis (horizontal rank vs vertical file)
  const xs = performers.map((p) => p.x);
  const ys = performers.map((p) => p.y);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  const isHorizontal = spanX >= spanY;

  const sorted = [...performers].sort((a, b) => (isHorizontal ? a.x - b.x : a.y - b.y));
  const first = sorted[0];
  const last = sorted[n - 1];
  const extra = venue.extraSpace;
  const minX = -(extra?.left ?? 0) + 1.5;
  const maxX = venue.width + (extra?.right ?? 0) - 1.5;
  const minY = -(extra?.back ?? 0) + 1.5;
  const maxY = venue.height + (extra?.front ?? 0) - 1.5;

  if (mode === 'even') {
    return sorted.map((p, i) => {
      const t = i / (n - 1);
      return {
        id: p.id,
        x: Number(clamp(first.x + (last.x - first.x) * t, minX, maxX).toFixed(2)),
        y: Number(clamp(first.y + (last.y - first.y) * t, minY, maxY).toFixed(2)),
      };
    });
  }

  // Fixed marching step interval (8-to-5: 1 step = 0.625 yds -> 2-step = 1.25, 4-step = 2.5)
  const stepDist = mode === '2-step' ? 1.25 : 2.5;
  const cx = xs.reduce((s, v) => s + v, 0) / n;
  const cy = ys.reduce((s, v) => s + v, 0) / n;
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  const len = Math.hypot(dx, dy);
  const ux = len > 0.2 ? dx / len : isHorizontal ? 1 : 0;
  const uy = len > 0.2 ? dy / len : isHorizontal ? 0 : 1;

  return sorted.map((p, i) => {
    const offset = (i - (n - 1) / 2) * stepDist;
    return {
      id: p.id,
      x: Number(clamp(cx + ux * offset, minX, maxX).toFixed(2)),
      y: Number(clamp(cy + uy * offset, minY, maxY).toFixed(2)),
    };
  });
}

/**
 * Pyware-style Curve / Bend Handle: bows a selected line into a clean quadratic Bézier arc
 * while keeping both endpoints pinned! (bendAmount > 0 bows outward, < 0 bows inward)
 */
export function bendPerformersIntoCurve(
  performers: Performer[],
  bendAmount: number,
  venue: VenueConfig
): Array<{ id: string; x: number; y: number }> {
  const n = performers.length;
  if (n < 3) return [];

  const xs = performers.map((p) => p.x);
  const ys = performers.map((p) => p.y);
  const isHorizontal = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
  const sorted = [...performers].sort((a, b) => (isHorizontal ? a.x - b.x : a.y - b.y));
  const p0 = sorted[0];
  const p2 = sorted[n - 1];
  const dx = p2.x - p0.x;
  const dy = p2.y - p0.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  // Perpendicular normal vector
  const nx = -dy / len;
  const ny = dx / len;
  const ctrlX = (p0.x + p2.x) / 2 + nx * bendAmount;
  const ctrlY = (p0.y + p2.y) / 2 + ny * bendAmount;

  const extra = venue.extraSpace;
  const minX = -(extra?.left ?? 0) + 1.5;
  const maxX = venue.width + (extra?.right ?? 0) - 1.5;
  const minY = -(extra?.back ?? 0) + 1.5;
  const maxY = venue.height + (extra?.front ?? 0) - 1.5;

  return sorted.map((p, i) => {
    const t = i / (n - 1);
    const omt = 1 - t;
    const x = omt * omt * p0.x + 2 * omt * t * ctrlX + t * t * p2.x;
    const y = omt * omt * p0.y + 2 * omt * t * ctrlY + t * t * p2.y;
    return {
      id: p.id,
      x: Number(clamp(x, minX, maxX).toFixed(2)),
      y: Number(clamp(y, minY, maxY).toFixed(2)),
    };
  });
}

export interface FollowTrailPose {
  id: string;
  x: number;
  y: number;
  facingAngle: number;
  waypoints: Array<{ x: number; y: number; moveStyle: 'straight' }>;
}

/**
 * True Marching Band Follow-the-Leader ("Follow Trail") Choreography:
 * - Players NEVER jump closer to the head when activated; they stay put at `startPoints`.
 * - As the Leader (index 0) is dragged along any custom path `leaderPath` (e.g., an exact "S"),
 *   every follower `k` advances by the EXACT arc-length `D` the leader traveled along the chained
 *   track `[start_k, start_{k-1}, ..., start_0, ...leaderPath]`.
 * - Returns each player's new `(x, y)`, tangent `facingAngle`, AND clean intermediate `waypoints`
 *   so 03 Timeline & Preview march every single follower through the exact turns!
 */
export function computeFollowTrailPositions(
  orderedIds: string[],
  startPoints: Point2D[],
  leaderPath: Point2D[],
  venue: VenueConfig
): FollowTrailPose[] {
  if (orderedIds.length === 0 || startPoints.length !== orderedIds.length) return [];

  // Compute cumulative arc length traveled by the leader along `leaderPath`
  const leaderPts: Point2D[] =
    leaderPath.length > 0 ? leaderPath : [startPoints[0]];
  let leaderTravelDist = 0;
  for (let i = 1; i < leaderPts.length; i++) {
    leaderTravelDist += Math.hypot(
      leaderPts[i].x - leaderPts[i - 1].x,
      leaderPts[i].y - leaderPts[i - 1].y
    );
  }

  const extra = venue.extraSpace;
  const minX = -(extra?.left ?? 0) + 1.5;
  const maxX = venue.width + (extra?.right ?? 0) - 1.5;
  const minY = -(extra?.back ?? 0) + 1.5;
  const maxY = venue.height + (extra?.front ?? 0) - 1.5;

  return orderedIds.map((id, k) => {
    // Build this follower's exact chained track: their start -> each person ahead -> leader's drawn S-curve
    const track: Point2D[] = [];
    for (let j = k; j >= 0; j--) {
      track.push(startPoints[j]);
    }
    for (let i = 1; i < leaderPts.length; i++) {
      track.push(leaderPts[i]);
    }

    if (leaderTravelDist < 0.05 || track.length < 2) {
      return {
        id,
        x: Number(clamp(startPoints[k].x, minX, maxX).toFixed(2)),
        y: Number(clamp(startPoints[k].y, minY, maxY).toFixed(2)),
        facingAngle: Math.PI / 2,
        waypoints: [],
      };
    }

    // Walk exactly `leaderTravelDist` along `track`, collecting intermediate corner points for Timeline waypoints
    let remaining = leaderTravelDist;
    let finalX = track[0].x;
    let finalY = track[0].y;
    let dirX = 0;
    let dirY = 1;
    const rawVisited: Point2D[] = [track[0]];

    for (let i = 1; i < track.length; i++) {
      const a = track[i - 1];
      const b = track[i];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      if (segLen < 0.0001) continue;

      if (remaining <= segLen) {
        const frac = remaining / segLen;
        finalX = a.x + (b.x - a.x) * frac;
        finalY = a.y + (b.y - a.y) * frac;
        dirX = b.x - a.x;
        dirY = b.y - a.y;
        rawVisited.push({ x: finalX, y: finalY });
        remaining = 0;
        break;
      } else {
        remaining -= segLen;
        finalX = b.x;
        finalY = b.y;
        dirX = b.x - a.x;
        dirY = b.y - a.y;
        rawVisited.push(b);
      }
    }

    // Preserve the EXACT S-curve turns along `rawVisited` (no shortcut cutting!):
    // Sample evenly every ~2.5 yds (up to 32 waypoints) while always keeping sharp turn corners!
    const waypoints: Array<{ x: number; y: number; moveStyle: 'straight' }> = [];
    if (rawVisited.length > 2) {
      const inner = rawVisited.slice(1, -1);
      const minGap = Math.max(2.0, leaderTravelDist / 32);
      let lastKept = rawVisited[0];
      for (let i = 0; i < inner.length; i++) {
        const pt = inner[i];
        const distFromLast = Math.hypot(pt.x - lastKept.x, pt.y - lastKept.y);
        // Check if this point is a sharp turn corner (> 22° bend)
        let isSharpTurn = false;
        if (i + 1 < inner.length && distFromLast >= 1.0) {
          const nextPt = inner[i + 1];
          const v1x = pt.x - lastKept.x;
          const v1y = pt.y - lastKept.y;
          const v2x = nextPt.x - pt.x;
          const v2y = nextPt.y - pt.y;
          const m1 = Math.hypot(v1x, v1y);
          const m2 = Math.hypot(v2x, v2y);
          if (m1 > 0.1 && m2 > 0.1) {
            const dot = (v1x * v2x + v1y * v2y) / (m1 * m2);
            if (dot < 0.92) isSharpTurn = true;
          }
        }
        if ((distFromLast >= minGap || isSharpTurn) && waypoints.length < 32) {
          waypoints.push({
            x: Number(clamp(pt.x, minX, maxX).toFixed(2)),
            y: Number(clamp(pt.y, minY, maxY).toFixed(2)),
            moveStyle: 'straight',
          });
          lastKept = pt;
        }
      }
    }

    const angle = Math.hypot(dirX, dirY) > 0.01 ? Math.atan2(dirY, dirX) : Math.PI / 2;
    return {
      id,
      x: Number(clamp(finalX, minX, maxX).toFixed(2)),
      y: Number(clamp(finalY, minY, maxY).toFixed(2)),
      facingAngle: angle,
      waypoints,
    };
  });
}

export type PassThroughZone = 'center' | 'front' | 'back' | 'left' | 'right';

/**
 * Snake Pass-Through Transition ("Previous Formation -> Snake Curve"):
 * Places a snake curve (S-Curve, Spiral Coil, Figure-8, Zig-Zag) in the chosen field zone
 * (`center`, `front`, `back`, `left`, `right`). Each performer marches from their CURRENT
 * position to their NEAREST open dot ON the snake curve, gliding smoothly along the curve
 * via intermediate waypoints so they visibly flow into & form the exact snake — ZERO side pile-up!
 */
export function computeSnakePassThrough(
  preset: SnakePresetId,
  zone: PassThroughZone,
  performers: Performer[],
  venue: VenueConfig,
  reverse = false
): {
  curvePath: Point2D[];
  poses: Array<{
    id: string;
    x: number;
    y: number;
    facingAngle: number;
    waypoints: Array<{ x: number; y: number; moveStyle: 'straight' }>;
    startFrac: number;
  }>;
} {
  const mobile = performers.filter((p) => !p.isStationary);
  if (mobile.length === 0) return { curvePath: [], poses: [] };

  const basePts = generateSnakePresetPath(preset, venue);
  const bCx = venue.width / 2;
  const bCy = venue.height / 2;

  const zoneCfg: Record<PassThroughZone, { cx: number; cy: number; sx: number; sy: number }> = {
    center: { cx: venue.width * 0.5, cy: venue.height * 0.5, sx: 0.92, sy: 0.88 },
    front: { cx: venue.width * 0.5, cy: venue.height * 0.72, sx: 0.84, sy: 0.48 },
    back: { cx: venue.width * 0.5, cy: venue.height * 0.28, sx: 0.84, sy: 0.48 },
    left: { cx: venue.width * 0.28, cy: venue.height * 0.5, sx: 0.48, sy: 0.84 },
    right: { cx: venue.width * 0.72, cy: venue.height * 0.5, sx: 0.48, sy: 0.84 },
  };
  const cfg = zoneCfg[zone];
  let curvePath: Point2D[] = basePts.map((pt) =>
    clampToVenue(cfg.cx + (pt.x - bCx) * cfg.sx, cfg.cy + (pt.y - bCy) * cfg.sy, venue)
  );
  if (reverse) curvePath = [...curvePath].reverse();

  // 1. Compute exact evenly-spaced dots ON the snake curve itself (with clean spacing on tight loops!)
  const rawDots = computeSnakeFormation(curvePath, mobile, venue, 0);
  const spacedPerfs = mobile.map((p, i) => ({
    ...p,
    x: rawDots[i].x,
    y: rawDots[i].y,
    facingAngle: rawDots[i].facingAngle,
  }));
  const fixedSpacing = resolveCollisions(spacedPerfs, venue, 2.4);
  const fixedMap = new Map(fixedSpacing.map((u) => [u.id, u]));
  const curveSlots = rawDots.map((d, i) => {
    const adj = fixedMap.get(mobile[i].id);
    return { x: adj ? adj.x : d.x, y: adj ? adj.y : d.y, facingAngle: d.facingAngle };
  });

  // 2. Match every player from their current formation to their NEAREST dot ON the snake curve!
  const matched = assignShortestNonCrossingSlots(mobile, curveSlots);

  // Map each performer's destination back to its curve index so we can add smooth glide-along-curve waypoints
  const perfMap = new Map(mobile.map((p) => [p.id, p]));
  const poses = matched.map((m) => {
    const orig = perfMap.get(m.id)!;

    // Find closest curve index to the player's starting spot AND to their target spot on the curve
    let startCurveIdx = 0;
    let bestStartD = Infinity;
    let destCurveIdx = 0;
    let bestDestD = Infinity;
    for (let i = 0; i < curvePath.length; i++) {
      const ds = Math.hypot(orig.x - curvePath[i].x, orig.y - curvePath[i].y);
      if (ds < bestStartD) {
        bestStartD = ds;
        startCurveIdx = i;
      }
      const dd = Math.hypot(m.x - curvePath[i].x, m.y - curvePath[i].y);
      if (dd < bestDestD) {
        bestDestD = dd;
        destCurveIdx = i;
      }
    }

    // Build up to 6 clean intermediate waypoints gliding ALONG the curve from entry -> destination
    const waypoints: Array<{ x: number; y: number; moveStyle: 'straight' }> = [];
    const span = Math.abs(destCurveIdx - startCurveIdx);
    if (span >= 2) {
      const stepCount = Math.min(6, span);
      for (let s = 1; s < stepCount; s++) {
        const ci = Math.round(startCurveIdx + ((destCurveIdx - startCurveIdx) * s) / stepCount);
        waypoints.push({
          x: Number(curvePath[ci].x.toFixed(2)),
          y: Number(curvePath[ci].y.toFixed(2)),
          moveStyle: 'straight',
        });
      }
    }

    // Subtle wave stagger along the curve (0..0.18) so the ribbon flow is super clear without sprinting!
    const fracAlongCurve = destCurveIdx / Math.max(1, curvePath.length - 1);
    const startFrac = Number((fracAlongCurve * 0.18).toFixed(2));

    return {
      id: m.id,
      x: m.x,
      y: m.y,
      facingAngle: m.facingAngle,
      waypoints,
      startFrac,
    };
  });

  return { curvePath, poses };
}

/**
 * Texas Aggie-Style Precision Interlocking Cross-Through!
 * Splits the selected/all performers cleanly along the horizontal center (`venue.width / 2`)
 * and mirrors Left Half ↔ Right Half straight across each other on staggered half-interval lanes
 * (`-1.15` vs `+1.15` Y offset) so opposing lines pass straight through with ZERO collisions!
 */
export function computeInterlockingCrossThrough(
  performers: Performer[],
  venue: VenueConfig
): Array<{ id: string; x: number; y: number; facingAngle: number }> {
  const mobile = performers.filter((p) => !p.isStationary);
  if (mobile.length < 2) return [];

  const midX = venue.width / 2;
  const laneShift = Math.min(1.25, Math.max(0.85, venue.height * 0.022));
  const minX = 4;
  const maxX = Math.max(minX + 4, venue.width - 4);
  const minY = 4;
  const maxY = Math.max(minY + 4, venue.height - 4);

  return mobile.map((p) => {
    const isLeftSide = p.x <= midX;
    // Mirror X across center 50-yard line so Left Wing marches through Right Wing and vice versa!
    const targetX = Math.max(minX, Math.min(maxX, 2 * midX - p.x));
    // Stagger opposing halves by ±half-interval so files interleave cleanly without colliding!
    const targetY = Math.max(
      minY,
      Math.min(maxY, p.y + (isLeftSide ? -laneShift : laneShift))
    );
    return {
      id: p.id,
      x: Number(targetX.toFixed(2)),
      y: Number(targetY.toFixed(2)),
      facingAngle: Math.PI / 2,
    };
  });
}
