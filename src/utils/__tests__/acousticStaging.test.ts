import { describe, expect, it } from 'vitest';
import { DEFAULT_INSTRUMENTS } from '../../data/instruments';
import { DEFAULT_VENUES } from '../../data/themes';
import type { Performer } from '../../types/band';
import {
  analyzeSoundBalance,
  classifySoundFamily,
  clusterPerformersInPlace,
  computeCustomSoundZones,
  computeSectionWaveTiming,
  computeSoundLayoutPreset,
  DEFAULT_ZONE_ASSIGNMENTS,
  gatherPerformersAtSpot,
  SOUND_LAYOUT_PRESETS,
} from '../acousticStaging';
import { computeFormationPreset } from '../formations';

const instMap = new Map(DEFAULT_INSTRUMENTS.map((i) => [i.id, i]));
const venue = DEFAULT_VENUES.football;

function makeSampleBand(): Performer[] {
  const specs: Array<[string, number, boolean?]> = [
    ['trumpet', 6],
    ['mellophone', 4],
    ['tuba', 4],
    ['flute', 4],
    ['snare', 4],
    ['color_guard', 4],
    ['marimba', 2, true], // stationary Front Pit!
  ];
  const list: Performer[] = [];
  let idx = 1;
  for (const [instrumentId, count, isStationary] of specs) {
    for (let i = 1; i <= count; i++) {
      list.push({
        id: `p_${idx++}`,
        code: `${instrumentId.slice(0, 2).toUpperCase()}-${i}`,
        name: '',
        instrumentId,
        x: 20 + ((idx * 13) % 80),
        y: 10 + ((idx * 7) % 40),
        facingAngle: Math.PI / 2,
        elevation: 0,
        isStationary: Boolean(isStationary),
      });
    }
  }
  return list;
}

describe('Acoustic Instrument Staging & Sound Layouts', () => {
  it('classifies instruments into their correct acoustic voice families', () => {
    const band = makeSampleBand();
    expect(classifySoundFamily(band.find((p) => p.instrumentId === 'trumpet')!, instMap)).toBe('lead-brass');
    expect(classifySoundFamily(band.find((p) => p.instrumentId === 'mellophone')!, instMap)).toBe('mid-brass');
    expect(classifySoundFamily(band.find((p) => p.instrumentId === 'tuba')!, instMap)).toBe('low-brass');
    expect(classifySoundFamily(band.find((p) => p.instrumentId === 'flute')!, instMap)).toBe('woodwinds');
    expect(classifySoundFamily(band.find((p) => p.instrumentId === 'snare')!, instMap)).toBe('percussion');
    expect(classifySoundFamily(band.find((p) => p.instrumentId === 'color_guard')!, instMap)).toBe('guard');
  });

  it('generates all 8 Sound Layout Presets cleanly while protecting stationary Front Pit players', () => {
    const band = makeSampleBand();
    const mobileCount = band.filter((p) => !p.isStationary).length;

    for (const preset of SOUND_LAYOUT_PRESETS) {
      const updates = computeSoundLayoutPreset(preset.id, band, instMap, venue);
      expect(updates.length).toBe(mobileCount);
      // No stationary pit players moved
      expect(updates.some((u) => band.find((p) => p.id === u.id)?.isStationary)).toBe(false);
      // Every coordinate inside field bounds
      for (const u of updates) {
        expect(u.x).toBeGreaterThanOrEqual(3);
        expect(u.x).toBeLessThanOrEqual(venue.width - 3);
        expect(u.y).toBeGreaterThanOrEqual(3);
        expect(u.y).toBeLessThanOrEqual(venue.height - 3);
      }
    }
  });

  it('Cluster In Place preserves every exact field dot while grouping matching instruments together', () => {
    const band = makeSampleBand();
    const mobile = band.filter((p) => !p.isStationary);
    const origSlots = mobile.map((p) => `${p.x},${p.y}`).sort();

    const clustered = clusterPerformersInPlace(band, instMap, 'front-to-back');
    const newSlots = clustered.map((u) => `${u.x},${u.y}`).sort();
    expect(newSlots).toEqual(origSlots);

    // Trumpets should now sit closer to the front (higher y) than Tubas
    const avgY = (instId: string) => {
      const pts = clustered.filter((u) => band.find((p) => p.id === u.id)?.instrumentId === instId);
      return pts.reduce((s, p) => s + p.y, 0) / pts.length;
    };
    expect(avgY('trumpet')).toBeGreaterThan(avgY('tuba'));
  });

  it('supports Custom 6-Zone Mapper, Group Same Instruments in shapes, Sound Check, and Section Waves', () => {
    const band = makeSampleBand();
    const zoneUpdates = computeCustomSoundZones(band, instMap, DEFAULT_ZONE_ASSIGNMENTS, 'normal', venue);
    expect(zoneUpdates.length).toBe(band.filter((p) => !p.isStationary).length);

    const shapeUpdates = computeFormationPreset('arc', band.filter((p) => !p.isStationary), venue, {
      clusterByInstrument: true,
      sortStyle: 'front-to-back',
      instMap,
    });
    expect(shapeUpdates.length).toBe(band.filter((p) => !p.isStationary).length);

    // Apply Concert Pyramid and verify Sound Balance Analyzer scores high
    const pyramid = computeSoundLayoutPreset('concert-pyramid', band, instMap, venue);
    const posMap = new Map(pyramid.map((u) => [u.id, u]));
    const stagedBand = band.map((p) => {
      const u = posMap.get(p.id);
      return u ? { ...p, x: u.x, y: u.y } : p;
    });
    const report = analyzeSoundBalance(stagedBand, instMap, venue);
    expect(report.score).toBeGreaterThanOrEqual(80);
    expect(report.clusters.length).toBe(6);

    const wave = computeSectionWaveTiming(band, instMap, 'melody-first', 16, venue);
    const trumpetStart = wave.get(band.find((p) => p.instrumentId === 'trumpet')!.id)?.startFrac ?? -1;
    const guardStart = wave.get(band.find((p) => p.instrumentId === 'color_guard')!.id)?.startFrac ?? -1;
    expect(trumpetStart).toBe(0);
    expect(guardStart).toBeGreaterThan(trumpetStart);
  });

  it('gathers scattered players with shortest non-crossing travel paths and custom columns/shape', () => {
    const band = makeSampleBand().filter((p) => p.instrumentId === 'trumpet');
    // Place trumpets in reverse left-to-right order so naive assignment would cross everyone!
    band.forEach((p, idx) => {
      p.x = 100 - idx * 14;
      p.y = 48;
    });

    const shortPath = gatherPerformersAtSpot(band, 60, 14, venue, {
      shape: 'block',
      columns: 3,
      spacing: 3,
      shortestPath: true,
    });
    const naivePath = gatherPerformersAtSpot(band, 60, 14, venue, {
      shape: 'block',
      columns: 3,
      spacing: 3,
      shortestPath: false,
    });

    const totalDist = (updates: typeof shortPath) =>
      updates.reduce((sum, u) => {
        const orig = band.find((p) => p.id === u.id)!;
        return sum + Math.hypot(u.x - orig.x, u.y - orig.y);
      }, 0);

    expect(shortPath.length).toBe(band.length);
    expect(totalDist(shortPath)).toBeLessThan(totalDist(naivePath));
  });
});
