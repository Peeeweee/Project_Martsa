import { describe, expect, it } from 'vitest';
import {
  autoSolveCrossingsBetweenSets,
  interpolatePerformersBetweenSets,
} from '../transitions';
import type { DrillSet, Performer } from '../../types/band';

const basePerformers: Performer[] = [
  { id: 'a', code: 'TP-1', name: 'A', instrumentId: 'trumpet', x: 40, y: 20, elevation: 0, facingAngle: Math.PI / 2 },
  { id: 'b', code: 'TP-2', name: 'B', instrumentId: 'trumpet', x: 60, y: 20, elevation: 0, facingAngle: Math.PI / 2 },
  { id: 'c', code: 'SN-1', name: 'C', instrumentId: 'snare', x: 50, y: 35, elevation: 0, facingAngle: Math.PI / 2 },
];

const setA: DrillSet = {
  id: 'set_1',
  name: 'Set 1',
  durationSeconds: 4,
  holdSeconds: 2,
  counts: 8,
  bpm: 120,
  transitionStyle: 'straight',
  notes: '',
  performers: [
    { id: 'a', x: 40, y: 20, facingAngle: Math.PI / 2 },
    { id: 'b', x: 60, y: 20, facingAngle: Math.PI / 2 },
    { id: 'c', x: 50, y: 35, facingAngle: Math.PI / 2 },
  ],
  props: [],
};

describe('transitions interpolation & 1-Click Crossing Auto-Solver', () => {
  it('interpolates straight and Early+Hold timing cleanly', () => {
    const setB: DrillSet = {
      ...setA,
      id: 'set_2',
      name: 'Set 2',
      performers: [
        { id: 'a', x: 40, y: 30, facingAngle: Math.PI / 2, timing: { startFrac: 0, endFrac: 0.5 } },
        { id: 'b', x: 60, y: 30, facingAngle: Math.PI / 2 },
        { id: 'c', x: 50, y: 35, facingAngle: Math.PI / 2 },
      ],
    };

    // At t = 0.5, player A (Early+Hold 0..0.5) has already arrived at y = 30!
    const mid = interpolatePerformersBetweenSets(basePerformers, setA, setB, 0.5, 'straight');
    const midA = mid.find((p) => p.id === 'a')!;
    const midB = mid.find((p) => p.id === 'b')!;
    expect(midA.y).toBeCloseTo(30, 2);
    expect(midB.y).toBeGreaterThan(23);
    expect(midB.y).toBeLessThan(27);
  });

  it('auto-solves same-instrument X-crossings by swapping destination spots', () => {
    // Player A (40,20 -> 60,20) and Player B (60,20 -> 40,20) collide head-on at (50,20) at t=0.5!
    const crossingSetB: DrillSet = {
      ...setA,
      id: 'set_cross',
      name: 'Set 2',
      performers: [
        { id: 'a', x: 60, y: 20, facingAngle: Math.PI / 2 },
        { id: 'b', x: 40, y: 20, facingAngle: Math.PI / 2 },
        { id: 'c', x: 50, y: 35, facingAngle: Math.PI / 2 },
      ],
    };

    const { updatedSetBPerformers, fixedCount } = autoSolveCrossingsBetweenSets(
      basePerformers,
      setA,
      crossingSetB
    );
    expect(fixedCount).toBeGreaterThanOrEqual(1);

    const fixedA = updatedSetBPerformers.find((p) => p.id === 'a')!;
    const fixedB = updatedSetBPerformers.find((p) => p.id === 'b')!;
    // Same instrument (trumpet): their destinations were cleanly swapped to untangle the X!
    expect(fixedA.x).toBe(40);
    expect(fixedB.x).toBe(60);
  });

  it('curves & staggers different-instrument crossings without breaking section grouping', () => {
    const diffSetA: DrillSet = {
      ...setA,
      performers: [
        { id: 'a', x: 40, y: 20, facingAngle: Math.PI / 2 },
        { id: 'c', x: 60, y: 20, facingAngle: Math.PI / 2 },
      ],
    };
    const diffSetB: DrillSet = {
      ...setA,
      id: 'set_diff',
      performers: [
        { id: 'a', x: 60, y: 20, facingAngle: Math.PI / 2 },
        { id: 'c', x: 40, y: 20, facingAngle: Math.PI / 2 },
      ],
    };

    const { updatedSetBPerformers, fixedCount } = autoSolveCrossingsBetweenSets(
      [basePerformers[0], basePerformers[2]],
      diffSetA,
      diffSetB
    );
    expect(fixedCount).toBe(1);
    const fixedA = updatedSetBPerformers.find((p) => p.id === 'a')!;
    const fixedC = updatedSetBPerformers.find((p) => p.id === 'c')!;
    // Trumpet stays at its intended spot (60) using an Arc, while Snare gets a gentle stagger!
    expect(fixedA.x).toBe(60);
    expect(fixedA.moveStyle).toBe('arc');
    expect(fixedC.timing?.startFrac).toBe(0.15);
  });

  it('supports flipping Systematic 90° L-turn between y-first and x-first', () => {
    const startSet: DrillSet = {
      ...setA,
      performers: [{ id: 'a', x: 50, y: 40, facingAngle: Math.PI / 2 }],
    };
    const endYFirst: DrillSet = {
      ...setA,
      id: 'set_y_first',
      performers: [{ id: 'a', x: 70, y: 20, facingAngle: Math.PI / 2, moveStyle: 'systematic' }],
    };
    const endXFirst: DrillSet = {
      ...setA,
      id: 'set_x_first',
      performers: [
        {
          id: 'a',
          x: 70,
          y: 20,
          facingAngle: Math.PI / 2,
          moveStyle: 'systematic',
          timing: { systematicOrder: 'x-first' },
        },
      ],
    };

    // At t = 0.25 (first leg): y-first stays on x=50 moving backward; x-first stays on y=40 moving right!
    const yFirstPt = interpolatePerformersBetweenSets([basePerformers[0]], startSet, endYFirst, 0.25, 'systematic')[0];
    const xFirstPt = interpolatePerformersBetweenSets([basePerformers[0]], startSet, endXFirst, 0.25, 'systematic')[0];
    expect(yFirstPt.x).toBeCloseTo(50, 2);
    expect(yFirstPt.y).toBeLessThan(40);
    expect(xFirstPt.y).toBeCloseTo(40, 2);
    expect(xFirstPt.x).toBeGreaterThan(50);
  });
});
