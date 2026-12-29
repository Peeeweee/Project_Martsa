import type {
  DrillSet,
  MoveTimingConfig,
  PathWaypoint,
  Performer,
  PropObject,
  TransitionStyle,
} from '../types/band';

export interface ShowTimelineSegment {
  setIndex: number;
  setId: string;
  startSec: number;
  moveEndSec: number;
  endSec: number;
  moveDur: number;
  holdDur: number;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function easeInOut(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function legLength(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  style: TransitionStyle
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (style === 'systematic') {
    return Math.abs(dx) + Math.abs(dy);
  }
  return Math.hypot(dx, dy);
}

function evaluateLegPoint(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  legT: number,
  style: TransitionStyle,
  cx: number,
  cy: number,
  systematicOrder: 'y-first' | 'x-first' = 'y-first'
): { x: number; y: number; travelAngle: number | null } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);

  let x = x1 + dx * legT;
  let y = y1 + dy * legT;
  let travelAngle: number | null = dist > 0.3 ? Math.atan2(dy, dx) : null;

  if (style === 'systematic' && dist > 0.3) {
    // Systematic 90° L-step march: either Y-first (Back/Front -> Side) or X-first (Side -> Back/Front)!
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (systematicOrder === 'x-first') {
      const split = absX / Math.max(0.0001, absX + absY);
      if (legT <= split) {
        const subT = split > 0.001 ? legT / split : 1;
        x = x1 + dx * subT;
        y = y1;
        travelAngle = Math.abs(dx) > 0.2 ? Math.atan2(0, dx) : travelAngle;
      } else {
        const subT = 1 - split > 0.001 ? (legT - split) / (1 - split) : 1;
        x = x2;
        y = y1 + dy * subT;
        travelAngle = Math.abs(dy) > 0.2 ? Math.atan2(dy, 0) : travelAngle;
      }
    } else {
      const split = absY / Math.max(0.0001, absX + absY);
      if (legT <= split) {
        const subT = split > 0.001 ? legT / split : 1;
        x = x1;
        y = y1 + dy * subT;
        travelAngle = Math.abs(dy) > 0.2 ? Math.atan2(dy, 0) : travelAngle;
      } else {
        const subT = 1 - split > 0.001 ? (legT - split) / (1 - split) : 1;
        x = x1 + dx * subT;
        y = y2;
        travelAngle = Math.abs(dx) > 0.2 ? Math.atan2(0, dx) : travelAngle;
      }
    }
  } else if (style === 'arc' && dist > 0.5) {
    const nx = -dy / dist;
    const ny = dx / dist;
    const bow = Math.sin(legT * Math.PI) * Math.min(9, dist * 0.28);
    x += nx * bow;
    y += ny * bow;
  } else if (style === 'snake' && dist > 0.5) {
    const nx = -dy / dist;
    const ny = dx / dist;
    const wave = Math.sin(legT * Math.PI * 2) * Math.min(6, dist * 0.22);
    x += nx * wave;
    y += ny * wave;
  } else if (style === 'pinwheel') {
    const spin = Math.sin(legT * Math.PI) * (Math.PI * 0.55);
    const rx = x - cx;
    const ry = y - cy;
    x = cx + rx * Math.cos(spin) - ry * Math.sin(spin);
    y = cy + rx * Math.sin(spin) + ry * Math.cos(spin);
  }

  return { x, y, travelAngle };
}

/**
 * Applies per-player Start/End timing window (Hold / Mark Time before or after moving)
 * and Loop / Repeat count (ping-pong or cycle) to a raw 0..1 transition progress.
 */
function applyTimingAndLoop(
  rawLocalT: number,
  timing?: MoveTimingConfig
): { pathT: number; isMoving: boolean; isHolding: boolean } {
  const startFrac = Math.max(0, Math.min(0.95, timing?.startFrac ?? 0));
  const endFrac = Math.max(startFrac + 0.05, Math.min(1, timing?.endFrac ?? 1));
  const loopCount = Math.max(1, Math.min(4, Math.round(timing?.loopCount ?? 1)));
  const loopMode = timing?.loopMode ?? 'ping-pong';

  if (rawLocalT <= startFrac) {
    return { pathT: 0, isMoving: false, isHolding: startFrac > 0.01 };
  }
  if (rawLocalT >= endFrac) {
    return { pathT: 1, isMoving: false, isHolding: endFrac < 0.99 };
  }

  const windowT = (rawLocalT - startFrac) / Math.max(0.01, endFrac - startFrac);
  if (loopCount <= 1) {
    return { pathT: easeInOut(windowT), isMoving: true, isHolding: false };
  }

  if (loopMode === 'cycle') {
    const scaled = windowT * loopCount;
    const cycleT = windowT >= 0.999 ? 1 : scaled % 1;
    return { pathT: easeInOut(cycleT), isMoving: true, isHolding: false };
  }

  // Ping-pong: 2x = Start -> End -> Start -> End (3 trips) so performer ALWAYS finishes at End!
  const trips = loopCount * 2 - 1;
  const scaled = windowT * trips;
  const tripIdx = Math.min(trips - 1, Math.floor(scaled));
  const frac = Math.min(1, scaled - tripIdx);
  const directed = tripIdx % 2 === 0 ? frac : 1 - frac;
  return { pathT: easeInOut(directed), isMoving: true, isHolding: false };
}

function interpolateSinglePerformer(
  p: Performer,
  idx: number,
  n: number,
  a: { x: number; y: number; facingAngle: number },
  b: {
    x: number;
    y: number;
    facingAngle: number;
    moveStyle?: TransitionStyle;
    waypoints?: PathWaypoint[];
    timing?: MoveTimingConfig;
    action?: string;
  },
  clampedT: number,
  fallbackStyle: TransitionStyle,
  cx: number,
  cy: number
): Performer {
  const effectiveStyle = b.moveStyle ?? fallbackStyle;

  let localT = clampedT;
  if (effectiveStyle === 'ripple' || effectiveStyle === 'snake') {
    const stagger = (idx / n) * 0.36;
    localT = Math.max(0, Math.min(1, (clampedT - stagger * 0.55) / (1 - 0.36 * 0.55)));
  }

  const { pathT, isMoving, isHolding } = applyTimingAndLoop(localT, b.timing);

  // Build ordered multi-leg path: Start -> WP1 -> WP2 -> ... -> Final
  const waypoints = b.waypoints ?? [];
  const legs: Array<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    style: TransitionStyle;
    systematicOrder?: 'y-first' | 'x-first';
    len: number;
  }> = [];

  let curX = a.x;
  let curY = a.y;
  for (const wp of waypoints) {
    const len = legLength(curX, curY, wp.x, wp.y, wp.moveStyle);
    if (len > 0.25) {
      legs.push({
        x1: curX,
        y1: curY,
        x2: wp.x,
        y2: wp.y,
        style: wp.moveStyle,
        systematicOrder: wp.systematicOrder,
        len,
      });
      curX = wp.x;
      curY = wp.y;
    }
  }
  const finalLen = legLength(curX, curY, b.x, b.y, effectiveStyle);
  if (finalLen > 0.25 || legs.length === 0) {
    legs.push({
      x1: curX,
      y1: curY,
      x2: b.x,
      y2: b.y,
      style: effectiveStyle,
      systematicOrder: b.timing?.systematicOrder,
      len: finalLen,
    });
  }

  const totalLen = legs.reduce((s, l) => s + l.len, 0);

  let x = b.x;
  let y = b.y;
  let travelAngle = b.facingAngle;

  if (totalLen <= 0.25) {
    x = a.x + (b.x - a.x) * pathT;
    y = a.y + (b.y - a.y) * pathT;
  } else {
    const targetDist = pathT * totalLen;
    let acc = 0;
    let chosen = legs[legs.length - 1];
    let legT = 1;
    for (const leg of legs) {
      if (targetDist <= acc + leg.len || leg === legs[legs.length - 1]) {
        chosen = leg;
        legT = leg.len > 0.001 ? Math.max(0, Math.min(1, (targetDist - acc) / leg.len)) : 1;
        break;
      }
      acc += leg.len;
    }
    const res = evaluateLegPoint(
      chosen.x1,
      chosen.y1,
      chosen.x2,
      chosen.y2,
      legT,
      chosen.style,
      cx,
      cy,
      chosen.systematicOrder ?? 'y-first'
    );
    x = res.x;
    y = res.y;
    if (res.travelAngle !== null) {
      travelAngle = res.travelAngle;
    }
  }

  // Rhythmic march bob while moving, OR gentle in-place Mark Time bounce while Holding!
  const bob =
    totalLen > 0.4 && isMoving && localT > 0.02 && localT < 0.98
      ? Math.abs(Math.sin(clampedT * Math.PI * 8 + idx * 0.35)) * 0.4
      : isHolding && localT > 0.02 && localT < 0.98
      ? Math.abs(Math.sin(clampedT * Math.PI * 8 + idx * 0.35)) * 0.18
      : 0;

  const isSlideLocked = Boolean(b.timing?.lockHornFacing);
  const isSpinAction = b.action === '360° Spin';

  let facingAngle: number;
  if (isSpinAction && localT > 0.02 && localT < 0.98) {
    // Full 360° spin during the move!
    facingAngle = a.facingAngle + localT * Math.PI * 2;
  } else if (isSlideLocked) {
    // Slide / Crab Step: keep upper body & horn locked to target facing (e.g. Front Press Box) while marching!
    facingAngle = lerpAngle(a.facingAngle, b.facingAngle, localT);
  } else if (!isMoving) {
    facingAngle = pathT >= 0.99 ? b.facingAngle : a.facingAngle;
  } else {
    facingAngle =
      localT < 0.78
        ? lerpAngle(a.facingAngle, travelAngle, Math.min(1, localT / 0.22))
        : lerpAngle(travelAngle, b.facingAngle, (localT - 0.78) / 0.22);
  }

  return {
    ...p,
    x,
    y: y - bob,
    facingAngle,
    currentAction: isHolding ? b.action || 'Mark Time' : b.action,
  };
}

/**
 * Computes smoothly interpolated performer positions at progress `t` (0..1)
 * between Set A and Set B using per-player styles, waypoints, timing windows, and loops.
 * Paths are 100% deterministic and wobble-free!
 */
export function interpolatePerformersBetweenSets(
  basePerformers: Performer[],
  setA: DrillSet,
  setB: DrillSet,
  rawT: number,
  style: TransitionStyle,
  _skipAvoidance = false
): Performer[] {
  void _skipAvoidance;
  const mapA = new Map(setA.performers.map((p) => [p.id, p]));
  const mapB = new Map(setB.performers.map((p) => [p.id, p]));

  const clampedT = Math.max(0, Math.min(1, rawT));
  const n = Math.max(1, basePerformers.length);

  // Compute center of Set A for pinwheel pivot
  const cx =
    setA.performers.reduce((s, p) => s + p.x, 0) / Math.max(1, setA.performers.length);
  const cy =
    setA.performers.reduce((s, p) => s + p.y, 0) / Math.max(1, setA.performers.length);

  const rawResult = basePerformers.map((p, idx) => {
    const a = mapA.get(p.id) ?? { x: p.x, y: p.y, facingAngle: p.facingAngle };
    const b = mapB.get(p.id) ?? {
      x: p.x,
      y: p.y,
      facingAngle: p.facingAngle,
      moveStyle: undefined,
      waypoints: undefined,
      timing: undefined,
      action: undefined,
    };
    return interpolateSinglePerformer(p, idx, n, a, b, clampedT, style, cx, cy);
  });

  return rawResult;
}

/**
 * Full multi-set show evaluator for 03 Timeline!
 * Supports per-player Skip/Rejoin across multiple Sets: if a section skips Set 2 & Set 3,
 * they glide seamlessly from Set 1 straight to Set 4 (meeting the band on beat!) while
 * the rest of the band marches Set 1 -> Set 2 -> Set 3 -> Set 4.
 */
export function interpolatePerformersAcrossShow(
  basePerformers: Performer[],
  sets: DrillSet[],
  segments: ShowTimelineSegment[],
  tSec: number
): { performers: Performer[]; activeSetIdx: number } {
  if (sets.length === 0 || segments.length === 0) {
    return { performers: basePerformers, activeSetIdx: 0 };
  }

  const seg = segments.find((s) => tSec <= s.endSec) ?? segments[segments.length - 1];
  const idx = seg.setIndex;
  const setMaps = sets.map((s) => new Map(s.performers.map((sp) => [sp.id, sp])));

  const n = Math.max(1, basePerformers.length);
  const prevSetForCenter = sets[Math.max(0, idx - 1)];
  const cx =
    prevSetForCenter.performers.reduce((s, p) => s + p.x, 0) /
    Math.max(1, prevSetForCenter.performers.length);
  const cy =
    prevSetForCenter.performers.reduce((s, p) => s + p.y, 0) /
    Math.max(1, prevSetForCenter.performers.length);

  const frame = basePerformers.map((p, pIdx) => {
    if (idx === 0) {
      const s0 = setMaps[0].get(p.id);
      return s0
        ? { ...p, x: s0.x, y: s0.y, facingAngle: s0.facingAngle, currentAction: s0.action }
        : p;
    }

    const snapCur = setMaps[idx].get(p.id);
    const snapPrev = setMaps[idx - 1].get(p.id);
    const curSkipped = Boolean(snapCur?.timing?.skipSet);
    const prevSkipped = idx > 1 && Boolean(snapPrev?.timing?.skipSet);

    // Fast path: neither current nor previous Set is skipped for this player
    if (!curSkipped && !prevSkipped) {
      const rawT =
        tSec < seg.moveEndSec && seg.moveDur > 0
          ? Math.max(0, Math.min(1, (tSec - seg.startSec) / seg.moveDur))
          : 1;
      const a = snapPrev ?? { x: p.x, y: p.y, facingAngle: p.facingAngle };
      const b = snapCur ?? { x: p.x, y: p.y, facingAngle: p.facingAngle, action: p.currentAction };
      if (rawT >= 1) {
        return {
          ...p,
          x: b.x,
          y: b.y,
          facingAngle: b.facingAngle,
          currentAction: b.action,
        };
      }
      return interpolateSinglePerformer(
        p,
        pIdx,
        n,
        a,
        b,
        rawT,
        sets[idx].transitionStyle,
        cx,
        cy
      );
    }

    // Multi-Set Skip/Rejoin path!
    // If we are on the Rejoin Set and already in its Hold phase, lock onto Rejoin Set!
    if (!curSkipped && tSec >= seg.moveEndSec) {
      const b = snapCur ?? { x: p.x, y: p.y, facingAngle: p.facingAngle, action: p.currentAction };
      return { ...p, x: b.x, y: b.y, facingAngle: b.facingAngle, currentAction: b.action };
    }

    // Find last non-skipped Set before current transition
    let anchorStartIdx = idx - 1;
    while (anchorStartIdx > 0 && setMaps[anchorStartIdx].get(p.id)?.timing?.skipSet) {
      anchorStartIdx--;
    }

    // Find next non-skipped Set at or after current index
    let anchorEndIdx = idx;
    while (anchorEndIdx < sets.length && setMaps[anchorEndIdx].get(p.id)?.timing?.skipSet) {
      anchorEndIdx++;
    }

    const startSnap = setMaps[anchorStartIdx].get(p.id) ?? {
      x: p.x,
      y: p.y,
      facingAngle: p.facingAngle,
    };

    // If no future Rejoin Set exists yet, Hold at last active Set
    if (anchorEndIdx >= sets.length) {
      return {
        ...p,
        x: startSnap.x,
        y: startSnap.y,
        facingAngle: startSnap.facingAngle,
        currentAction: 'Hold (Skipped)',
      };
    }

    const endSnap = setMaps[anchorEndIdx].get(p.id) ?? startSnap;
    const spanStartSec = segments[anchorStartIdx].endSec;
    const spanEndSec = segments[anchorEndIdx].moveEndSec;
    const spanT = Math.max(
      0,
      Math.min(1, (tSec - spanStartSec) / Math.max(0.1, spanEndSec - spanStartSec))
    );

    return interpolateSinglePerformer(
      p,
      pIdx,
      n,
      startSnap,
      endSnap,
      spanT,
      sets[anchorEndIdx].transitionStyle,
      cx,
      cy
    );
  });

  return {
    performers: frame,
    activeSetIdx: idx,
  };
}

/**
 * Samples multiple time slices between Set A -> Set B to detect any mid-transition
 * path overlaps/collisions so directors can see & fix crossing issues right on 02 Stage!
 */
export function detectMidTransitionOverlaps(
  basePerformers: Performer[],
  setA: DrillSet,
  setB: DrillSet,
  style: TransitionStyle,
  minSpacing = 1.65
): Array<{ x: number; y: number; t: number }> {
  const hotspots: Array<{ x: number; y: number; t: number }> = [];
  const samples = [0.2, 0.35, 0.5, 0.65, 0.8];

  for (const t of samples) {
    const frame = interpolatePerformersBetweenSets(basePerformers, setA, setB, t, style, true);
    for (let i = 0; i < frame.length; i++) {
      for (let j = i + 1; j < frame.length; j++) {
        const d = Math.hypot(frame[i].x - frame[j].x, frame[i].y - frame[j].y);
        if (d < minSpacing) {
          hotspots.push({
            x: (frame[i].x + frame[j].x) / 2,
            y: (frame[i].y + frame[j].y) / 2,
            t,
          });
          if (hotspots.length >= 18) return hotspots;
        }
      }
    }
  }
  return hotspots;
}

/**
 * 1-Click Crossing Auto-Solver:
 * Finds pairs of performers whose paths between Set A -> Set B cross too closely
 * (< minSpacing) mid-transition, and cleanly resolves them by:
 * 1. Swapping target destinations if both players play the same instrument (instant uncross!).
 * 2. Setting one player to Curved Arc + gentle stagger if different instruments!
 */
export function autoSolveCrossingsBetweenSets(
  basePerformers: Performer[],
  setA: DrillSet,
  setB: DrillSet,
  minSpacing = 1.75
): {
  updatedSetBPerformers: DrillSet['performers'];
  fixedCount: number;
} {
  const perfMeta = new Map(basePerformers.map((p) => [p.id, p]));
  const workingB = setB.performers.map((sp) => ({
    ...sp,
    timing: sp.timing ? { ...sp.timing } : undefined,
  }));
  const mapB = new Map(workingB.map((sp) => [sp.id, sp]));
  const touched = new Set<string>();
  let fixedCount = 0;

  const samples = [0.25, 0.4, 0.5, 0.6, 0.75];
  const tempSetB: DrillSet = { ...setB, performers: workingB };

  for (const t of samples) {
    const frame = interpolatePerformersBetweenSets(
      basePerformers,
      setA,
      tempSetB,
      t,
      setB.transitionStyle,
      true
    );
    for (let i = 0; i < frame.length; i++) {
      for (let j = i + 1; j < frame.length; j++) {
        const pA = frame[i];
        const pB = frame[j];
        if (touched.has(pA.id) || touched.has(pB.id)) continue;
        const d = Math.hypot(pA.x - pB.x, pA.y - pB.y);
        if (d < minSpacing) {
          const snapA = mapB.get(pA.id);
          const snapB = mapB.get(pB.id);
          const metaA = perfMeta.get(pA.id);
          const metaB = perfMeta.get(pB.id);
          if (!snapA || !snapB || !metaA || !metaB) continue;

          if (metaA.instrumentId === metaB.instrumentId) {
            // Same instrument: cleanly swap target spots to untangle the X-crossing!
            const tmpX = snapA.x;
            const tmpY = snapA.y;
            const tmpAng = snapA.facingAngle;
            snapA.x = snapB.x;
            snapA.y = snapB.y;
            snapA.facingAngle = snapB.facingAngle;
            snapB.x = tmpX;
            snapB.y = tmpY;
            snapB.facingAngle = tmpAng;
          } else {
            // Different instruments: curve one around on an Arc + gently stagger timing!
            snapA.moveStyle = 'arc';
            snapB.timing = { ...(snapB.timing ?? {}), startFrac: 0.15, endFrac: 1 };
          }
          touched.add(pA.id);
          touched.add(pB.id);
          fixedCount++;
        }
      }
    }
  }

  return { updatedSetBPerformers: workingB, fixedCount };
}

/**
 * Smoothly interpolates Standing Props (Backdrops, Arches, Carts, Podiums)
 * rolling across the field between Set A and Set B!
 */
export function interpolatePropsBetweenSets(
  baseProps: PropObject[],
  setA: DrillSet,
  setB: DrillSet,
  t: number
): PropObject[] {
  const clampedT = Math.max(0, Math.min(1, t));
  const eased = easeInOut(clampedT);
  const mapA = new Map((setA.props ?? []).map((pr) => [pr.id, pr]));
  const mapB = new Map((setB.props ?? []).map((pr) => [pr.id, pr]));

  return baseProps.map((pr) => {
    const a = mapA.get(pr.id);
    const b = mapB.get(pr.id);
    if (!a && !b) return pr;
    const from = a ?? b!;
    const to = b ?? a!;
    return {
      ...pr,
      x: from.x + (to.x - from.x) * eased,
      y: from.y + (to.y - from.y) * eased,
      rotation: lerpAngle(from.rotation, to.rotation, eased),
    };
  });
}

export function interpolatePropsAcrossShow(
  baseProps: PropObject[],
  sets: DrillSet[],
  segments: ShowTimelineSegment[],
  elapsedSec: number
): PropObject[] {
  if (sets.length === 0 || baseProps.length === 0 || segments.length === 0) return baseProps;
  const timeline = segments;
  if (sets.length === 1) {
    const map0 = new Map((sets[0].props ?? []).map((pr) => [pr.id, pr]));
    return baseProps.map((pr) => {
      const s = map0.get(pr.id);
      return s ? { ...pr, x: s.x, y: s.y, rotation: s.rotation } : pr;
    });
  }

  for (let i = 0; i < timeline.length; i++) {
    const seg = timeline[i];
    if (elapsedSec <= seg.endSec || i === timeline.length - 1) {
      if (i === 0) {
        const map0 = new Map((sets[0].props ?? []).map((pr) => [pr.id, pr]));
        return baseProps.map((pr) => {
          const s = map0.get(pr.id);
          return s ? { ...pr, x: s.x, y: s.y, rotation: s.rotation } : pr;
        });
      }
      if (elapsedSec <= seg.moveEndSec && seg.moveDur > 0) {
        const t = Math.max(0, Math.min(1, (elapsedSec - seg.startSec) / seg.moveDur));
        return interpolatePropsBetweenSets(baseProps, sets[i - 1], sets[i], t);
      }
      const mapCur = new Map((sets[i].props ?? []).map((pr) => [pr.id, pr]));
      return baseProps.map((pr) => {
        const s = mapCur.get(pr.id);
        return s ? { ...pr, x: s.x, y: s.y, rotation: s.rotation } : pr;
      });
    }
  }
  return baseProps;
}
