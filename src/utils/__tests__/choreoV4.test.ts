import { describe, expect, it } from 'vitest';
import { DEFAULT_VENUES } from '../../data/themes';
import { buildTenMinuteExampleShow, TEN_MIN_SHOW_PRESETS } from '../../data/exampleShows';
import { computeFollowTrailPositions } from '../formations';

describe('Martsa! V4 Follow Trail & 10-Min Demo Shows', () => {
  it('builds complete ~10-minute (34-Set) example shows for all band types', () => {
    for (const preset of TEN_MIN_SHOW_PRESETS) {
      const built = buildTenMinuteExampleShow(preset.id);
      expect(built.sets.length).toBe(34);
      expect(built.performers.length).toBeGreaterThanOrEqual(40);
      const totalSec = built.sets.reduce(
        (sum, s, i) => sum + (i === 0 ? s.holdSeconds : s.durationSeconds + s.holdSeconds),
        0
      );
      expect(totalSec).toBeGreaterThan(500);
      expect(totalSec).toBeLessThan(700);
    }
  });

  it('keeps Follow Trail followers in place at start and preserves exact S-curve turns with dense waypoints', () => {
    const venue = DEFAULT_VENUES.football;
    const ids = ['p1', 'p2', 'p3'];
    const starts = [
      { x: 40, y: 30 },
      { x: 35, y: 30 },
      { x: 30, y: 30 },
    ];

    const atRest = computeFollowTrailPositions(ids, starts, [{ x: 40, y: 30 }], venue);
    expect(atRest[0].x).toBe(40);
    expect(atRest[1].x).toBe(35);
    expect(atRest[2].x).toBe(30);

    // Leader draws a wide S-curve
    const sPath = [
      { x: 40, y: 30 },
      { x: 46, y: 30 },
      { x: 50, y: 35 },
      { x: 46, y: 40 },
      { x: 40, y: 40 },
      { x: 36, y: 45 },
      { x: 42, y: 50 },
    ];
    const moved = computeFollowTrailPositions(ids, starts, sPath, venue);
    expect(moved[0].x).toBeCloseTo(42, 1);
    expect(moved[0].y).toBeCloseTo(50, 1);
    // Leader & followers preserve exact curve turns (no shortcut cutting!)
    expect(moved[0].waypoints.length).toBeGreaterThanOrEqual(4);
    expect(moved[1].waypoints.length).toBeGreaterThanOrEqual(4);
  });
});
