import type { VenueConfig } from '../types/band';

export interface MarchingCoordinate {
  /** e.g., "Side 1 (Left)" | "Side 2 (Right)" | "Center (50)" */
  sideLabel: string;
  /** e.g., "2.5 steps outside Left 45-yd line" or "On 50-yd line" */
  sideToSide: string;
  /** e.g., "4.0 steps behind Front Hash" or "On Front Sideline" */
  frontToBack: string;
  /** Concise combined 1-line string for tables & Dot Books */
  shortSummary: string;
}

/**
 * Translates raw (x, y) venue coordinates into authentic marching band
 * yard-line & hash-mark instructions measured in standard 8-to-5 steps (0.625 yds/step)!
 */
export function formatMarchingCoordinate(
  x: number,
  y: number,
  venue: VenueConfig
): MarchingCoordinate {
  const halfW = venue.width / 2;

  if (venue.type === 'football') {
    // 1 standard 8-to-5 marching step = 5 yards / 8 = 0.625 yards
    const YARDS_PER_STEP = 0.625;
    const distFromCenter = x - halfW; // negative = Side 1 (Left), positive = Side 2 (Right)
    const absFromCenter = Math.abs(distFromCenter);

    // Yard line value (50 at center, decreasing by 5 every 5 yards toward 0/endzone)
    const exactYard = Math.max(0, 50 - absFromCenter);
    const nearest5 = Math.round(exactYard / 5) * 5;
    const deltaYdsFromLine = exactYard - nearest5; // positive = closer to 50 (inside), negative = closer to endzone (outside)
    const stepsFromLine = Number((Math.abs(deltaYdsFromLine) / YARDS_PER_STEP).toFixed(1));

    const sideLabel =
      absFromCenter < 0.35
        ? 'Center (50)'
        : distFromCenter < 0
        ? 'Side 1 (Left)'
        : 'Side 2 (Right)';

    let sideToSide: string;
    if (nearest5 === 50 && stepsFromLine < 0.3) {
      sideToSide = 'On 50-yd line';
    } else if (stepsFromLine < 0.3) {
      sideToSide = `On ${distFromCenter < 0 ? 'L' : 'R'} ${nearest5}-yd line`;
    } else {
      const inOut = deltaYdsFromLine > 0 ? 'inside' : 'outside';
      const sidePrefix = nearest5 === 50 ? '' : distFromCenter < 0 ? 'L ' : 'R ';
      sideToSide = `${stepsFromLine} steps ${inOut} ${sidePrefix}${nearest5}-yd line`;
    }

    // Front-to-back landmarks:
    // y = venue.height -> Front Sideline (audience)
    // y = venue.height * 0.65 -> Front Hash
    // y = venue.height * 0.35 -> Back Hash
    // y = 0 -> Back Sideline
    const landmarks = [
      { name: 'Front Sideline', y: venue.height },
      { name: 'Front Hash', y: venue.height * 0.65 },
      { name: 'Back Hash', y: venue.height * 0.35 },
      { name: 'Back Sideline', y: 0 },
    ];
    let best = landmarks[0];
    let bestDist = Math.abs(y - best.y);
    for (const lm of landmarks) {
      const d = Math.abs(y - lm.y);
      if (d < bestDist) {
        best = lm;
        bestDist = d;
      }
    }
    const fbSteps = Number((bestDist / YARDS_PER_STEP).toFixed(1));
    let frontToBack: string;
    if (fbSteps < 0.3) {
      frontToBack = `On ${best.name}`;
    } else {
      // Smaller y = farther back (behind); larger y = closer to audience (in front of)
      const dir = y < best.y ? 'behind' : 'in front of';
      frontToBack = `${fbSteps} steps ${dir} ${best.name}`;
    }

    return {
      sideLabel,
      sideToSide,
      frontToBack,
      shortSummary: `${sideToSide} · ${frontToBack}`,
    };
  }

  // Non-football venues (Gym, Stage, Parade Street, Custom)
  const dx = x - halfW;
  const fromFront = Math.max(0, venue.height - y);
  const sideLabel =
    Math.abs(dx) < 0.5 ? 'Center' : dx < 0 ? 'Stage Left' : 'Stage Right';
  const sideToSide =
    Math.abs(dx) < 0.5
      ? 'On Center Line'
      : `${Math.abs(dx).toFixed(1)} ${venue.unitLabel} ${dx < 0 ? 'Left' : 'Right'} of Center`;
  const frontToBack = `${fromFront.toFixed(1)} ${venue.unitLabel} from Front`;

  return {
    sideLabel,
    sideToSide,
    frontToBack,
    shortSummary: `${sideToSide} · ${frontToBack}`,
  };
}
