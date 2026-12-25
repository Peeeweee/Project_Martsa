import { describe, expect, it } from 'vitest';
import { deoverlapLabels, type ProjectedLabel } from '../../three/BandScene3D';

describe('3D HUD Label De-Overlapping Solver', () => {
  it('separates stacked labels vertically when bandmates stand in the same file', () => {
    const stacked: ProjectedLabel[] = [
      { id: 'tb1', text: 'TB-1', sx: 200, sy: 150, depth: 8, kind: 'neighbor' },
      { id: 'tb2', text: 'TB-2', sx: 202, sy: 152, depth: 14, kind: 'bandmate' },
      { id: '__next__', text: 'NEXT SPOT', sx: 200, sy: 151, depth: 18, kind: 'next-spot' },
    ];

    const resolved = deoverlapLabels(stacked);
    expect(resolved).toHaveLength(3);

    // Every pair of resolved labels must be vertically separated by at least 18px!
    for (let i = 0; i < resolved.length; i++) {
      for (let j = i + 1; j < resolved.length; j++) {
        expect(Math.abs(resolved[i].sy - resolved[j].sy)).toBeGreaterThanOrEqual(18);
      }
    }
  });
});
