import { describe, expect, it } from 'vitest';
import { DEFAULT_INSTRUMENTS } from '../../data/instruments';
import { DEFAULT_VENUES } from '../../data/themes';
import type { Performer } from '../../types/band';
import {
  computeParadeFormation,
  DEFAULT_PARADE_CONFIG,
  getParadeTurnCoaching,
  getPerformerParadeRankFile,
  OVAL_TRACK_DIMENSIONS,
} from '../paradeFormations';

const instMap = new Map(DEFAULT_INSTRUMENTS.map((i) => [i.id, i]));

function makeSampleBand(count = 24): Performer[] {
  const ids = ['parade_banner', 'drum_major', 'majorette', 'bell_lyre', 'snare', 'cg_flag'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p_${i}`,
    code: `P-${i + 1}`,
    name: `Marcher ${i + 1}`,
    instrumentId: ids[i % ids.length],
    x: 20 + i,
    y: 12,
    facingAngle: 0,
    elevation: 0,
  }));
}

describe('Street Parade Formation Engine', () => {
  it('places Banner & Drum Major at the frontmost rank in Parade Block', () => {
    const band = makeSampleBand(24);
    const venue = DEFAULT_VENUES.parade;
    const moves = computeParadeFormation('parade-block', band, instMap, venue, DEFAULT_PARADE_CONFIG);

    expect(moves).toHaveLength(24);
    const moveMap = new Map(moves.map((m) => [m.id, m]));
    const banner = band.find((p) => p.instrumentId === 'parade_banner')!;
    const flag = band.find((p) => p.instrumentId === 'cg_flag')!;

    // Marching forward along +X: Banner must be ahead of (greater or equal X) rear Color Guard
    expect(moveMap.get(banner.id)!.x).toBeGreaterThanOrEqual(moveMap.get(flag.id)!.x);
  });

  it('keeps all 7 low-fatigue parade formations safely inside the street curbs', () => {
    const band = makeSampleBand(30);
    const venue = DEFAULT_VENUES.parade;
    const formations = [
      'parade-block',
      'street-spread',
      'split-avenue',
      'chevron-spearhead',
      'review-salute-right',
      'review-salute-left',
      'forward-ripple',
      'corner-turn-left',
      'corner-turn-right',
    ] as const;

    for (const fId of formations) {
      const moves = computeParadeFormation(fId, band, instMap, venue, DEFAULT_PARADE_CONFIG);
      expect(moves).toHaveLength(30);
      for (const m of moves) {
        expect(m.x).toBeGreaterThanOrEqual(2);
        expect(m.x).toBeLessThanOrEqual(venue.width - 2);
        expect(m.y).toBeGreaterThanOrEqual(2);
        expect(m.y).toBeLessThanOrEqual(venue.height - 2);
      }
    }
  });

  it('computes accurate Rank, File, and Front Guide for 04 Player POV', () => {
    const band = makeSampleBand(18);
    const infoRank1 = getPerformerParadeRankFile(band[0].id, band, instMap, {
      ...DEFAULT_PARADE_CONFIG,
      filesWide: 6,
    });
    expect(infoRank1.rank).toBe(1);
    expect(infoRank1.guideCode).toBeNull();
    expect(infoRank1.totalRanks).toBe(3);
  });

  it('places 300 marchers strictly ON the 260x136 Oval Track road lane (never on the green grass infield)', () => {
    const band300 = makeSampleBand(300);
    const ovalVenue = {
      ...DEFAULT_VENUES.parade,
      width: OVAL_TRACK_DIMENSIONS.width,
      height: OVAL_TRACK_DIMENSIONS.height,
    };
    const ovalConfig = {
      ...DEFAULT_PARADE_CONFIG,
      routeStyle: 'oval' as const,
      filesWide: 8,
    };

    const moves = computeParadeFormation('parade-block', band300, instMap, ovalVenue, ovalConfig);
    expect(moves).toHaveLength(300);

    // Every single marcher must lie strictly inside the dark oval track band (between inner grass radius & outer curb radius)!
    const padX = ovalVenue.width * OVAL_TRACK_DIMENSIONS.padXFrac;
    const padY = ovalVenue.height * OVAL_TRACK_DIMENSIONS.padYFrac;
    const ovW = ovalVenue.width - padX * 2;
    const ovH = ovalVenue.height - padY * 2;
    const trackW = ovalVenue.height * OVAL_TRACK_DIMENSIONS.trackThicknessFrac;
    const leftCx = padX + ovH / 2;
    const rightCx = padX + ovW - ovH / 2;
    const midY = ovalVenue.height / 2;
    const outerR = ovH / 2;
    const innerR = outerR - trackW;

    for (const m of moves) {
      // Closest point on the oval spine segment [leftCx..rightCx] at midY
      const clampedX = Math.max(leftCx, Math.min(rightCx, m.x));
      const radialDist = Math.hypot(m.x - clampedX, m.y - midY);
      expect(radialDist).toBeGreaterThanOrEqual(innerR);
      expect(radialDist).toBeLessThanOrEqual(outerR);
    }
  });

  it('keeps all 3 Parade Street Snake modes (S-Weave, DNA Braid, Slalom) strictly inside street curbs', () => {
    const venue = { ...DEFAULT_VENUES.parade, width: 120, height: 34 };
    const cfg = { ...DEFAULT_PARADE_CONFIG, routeStyle: 'street' as const, filesWide: 8 };
    const bigCorps = Array.from({ length: 128 }, (_, i) => ({
      id: `m_${i}`,
      code: `TP-${i + 1}`,
      name: '',
      instrumentId: 'trumpet',
      x: 50,
      y: 15,
      facingAngle: 0,
      elevation: 0,
    }));
    for (const snakeId of ['street-serpentine', 'dna-braid', 'street-slalom'] as const) {
      const moves = computeParadeFormation(snakeId, bigCorps, instMap, venue, cfg);
      expect(moves).toHaveLength(128);
      for (const m of moves) {
        expect(m.x).toBeGreaterThanOrEqual(2);
        expect(m.x).toBeLessThanOrEqual(venue.width - 2);
        expect(m.y).toBeGreaterThanOrEqual(2);
        expect(m.y).toBeLessThanOrEqual(venue.height - 2);
      }
    }
  });

  it('guarantees zero overlapping collisions across 48 marchers in Street Snake modes (S-Weave, DNA Braid, Slalom)', () => {
    const venue = { ...DEFAULT_VENUES.parade, width: 120, height: 34 };
    const cfg = { ...DEFAULT_PARADE_CONFIG, routeStyle: 'street' as const, filesWide: 8 };
    const corps48 = makeSampleBand(48);
    for (const snakeId of ['street-serpentine', 'dna-braid', 'street-slalom'] as const) {
      const moves = computeParadeFormation(snakeId, corps48, instMap, venue, cfg);
      let minDist = Infinity;
      for (let i = 0; i < moves.length; i++) {
        for (let j = i + 1; j < moves.length; j++) {
          const d = Math.hypot(moves[i].x - moves[j].x, moves[i].y - moves[j].y);
          if (d < minDist) minDist = d;
        }
      }
      expect(minDist).toBeGreaterThanOrEqual(1.85);
    }
  });

  it('coaches inside pivot vs outside wing students accurately during 90° Parade turns', () => {
    const pivot = getParadeTurnCoaching(1, 8, 'Seg 3 · 90° Col Left Turn');
    const wing = getParadeTurnCoaching(8, 8, 'Seg 3 · 90° Col Left Turn');
    expect(pivot?.role).toBe('INSIDE PIVOT FILE');
    expect(wing?.role).toBe('OUTSIDE WING FILE');
  });
});
