import { describe, expect, it } from 'vitest';
import {
  computeFormationPreset,
  detectCollisions,
  snapPositionsToLines,
} from '../formations';
import { DEFAULT_VENUES } from '../../data/themes';
import type { Performer } from '../../types/band';

function makePerformers(count: number): Performer[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `p_${i + 1}`,
    code: `TP-${i + 1}`,
    name: `Player ${i + 1}`,
    instrumentId: 'trumpet',
    x: 20 + i * 2,
    y: 25,
    elevation: 0,
    facingAngle: Math.PI / 2,
  }));
}

describe('formations math & venue adaptation', () => {
  it('generates valid in-bounds positions for every preset across venues', () => {
    const players = makePerformers(16);
    const presets = ['block', 'arc', 'circle', 'v-shape', 'diamond', 'star'] as const;
    const venues = [DEFAULT_VENUES.football, DEFAULT_VENUES.parade, DEFAULT_VENUES.gym];

    for (const venue of venues) {
      for (const preset of presets) {
        const result = computeFormationPreset(preset, players, venue);
        expect(result).toHaveLength(players.length);
        for (const pt of result) {
          expect(Number.isFinite(pt.x)).toBe(true);
          expect(Number.isFinite(pt.y)).toBe(true);
          expect(pt.x).toBeGreaterThanOrEqual(2.5);
          expect(pt.x).toBeLessThanOrEqual(venue.width - 2.5);
          expect(pt.y).toBeGreaterThanOrEqual(2.5);
          expect(pt.y).toBeLessThanOrEqual(venue.height - 2.5);
        }
      }
    }
  });

  it('snaps players to exact marker intersections without stacking duplicates', () => {
    const venue = DEFAULT_VENUES.football;
    const positions = [
      { id: 'a', x: 59.3, y: 26.2 },
      { id: 'b', x: 59.8, y: 26.4 },
      { id: 'c', x: 64.7, y: 26.1 },
    ];
    const snapped = snapPositionsToLines(positions, venue);
    expect(snapped).toHaveLength(3);
    // No two players should be stacked onto the exact same snapped coordinate
    const keys = new Set(snapped.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`));
    expect(keys.size).toBe(3);
  });

  it('detects close spacing collisions accurately', () => {
    const p = makePerformers(3);
    p[0].x = 50;
    p[0].y = 25;
    p[1].x = 50.5;
    p[1].y = 25.2;
    p[2].x = 80;
    p[2].y = 40;
    const { pairs, collidingIds } = detectCollisions(p, [], 1.8);
    expect(pairs).toHaveLength(1);
    expect(pairs[0].idA).toBe('p_1');
    expect(pairs[0].idB).toBe('p_2');
    expect(collidingIds.has('p_1')).toBe(true);
    expect(collidingIds.has('p_2')).toBe(true);
    expect(collidingIds.has('p_3')).toBe(false);
  });
});
