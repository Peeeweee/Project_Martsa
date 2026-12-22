import { describe, expect, it } from 'vitest';
import { formatMarchingCoordinate } from '../coordinates';
import { DEFAULT_VENUES } from '../../data/themes';

describe('formatMarchingCoordinate (8-to-5 Marching Math)', () => {
  const football = DEFAULT_VENUES.football;

  it('places the exact center of the football field on the 50-yd line', () => {
    const coord = formatMarchingCoordinate(football.width / 2, football.height * 0.65, football);
    expect(coord.sideLabel).toBe('Center (50)');
    expect(coord.sideToSide).toBe('On 50-yd line');
    expect(coord.frontToBack).toContain('Front Hash');
  });

  it('distinguishes Side 1 (Left) and Side 2 (Right) accurately', () => {
    // 10 yards left of 50 = Left 40-yd line
    const left = formatMarchingCoordinate(football.width / 2 - 10, football.height * 0.5, football);
    expect(left.sideLabel).toBe('Side 1 (Left)');
    expect(left.sideToSide).toBe('On L 40-yd line');

    // 15 yards right of 50 = Right 35-yd line
    const right = formatMarchingCoordinate(football.width / 2 + 15, football.height * 0.5, football);
    expect(right.sideLabel).toBe('Side 2 (Right)');
    expect(right.sideToSide).toBe('On R 35-yd line');
  });

  it('converts offsets into 8-to-5 steps (0.625 yards per step)', () => {
    // 2.5 yards = 4.0 steps inside Left 45-yd line (47.5 yd line = 2.5 yds left of 50)
    const c = formatMarchingCoordinate(football.width / 2 - 2.5, football.height, football);
    expect(c.sideToSide).toContain('4 steps');
    expect(c.frontToBack).toContain('Front Sideline');
  });

  it('formats non-football venues like Indoor Gym cleanly', () => {
    const gym = DEFAULT_VENUES.gym;
    const coord = formatMarchingCoordinate(gym.width / 2, gym.height / 2, gym);
    expect(coord.shortSummary.length).toBeGreaterThan(0);
  });
});
