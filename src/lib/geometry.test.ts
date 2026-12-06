import { describe, it, expect } from 'vitest';
import { dedupeClosed, resample, smoothClosed, minRadius, bounds, length } from './geometry';
import type { Pt } from './types';

const circle = (r: number, n: number): Pt[] =>
  Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)] as Pt);

describe('geometry', () => {
  it('dedupeClosed drops duplicated final point', () => {
    const sq: Pt[] = [[0, 0], [100, 0], [100, 100], [0, 100], [0, 0]];
    expect(dedupeClosed(sq)).toHaveLength(4);
  });
  it('dedupeClosed drops consecutive duplicates', () => {
    expect(dedupeClosed([[0, 0], [0, 0], [10, 0], [10, 10]])).toHaveLength(3);
  });
  it('minRadius of circle', () => {
    expect(Math.abs(minRadius(circle(100, 72)) - 100) / 100).toBeLessThan(0.02);
  });
  it('resample spacing', () => {
    const out = resample(circle(100, 72), 10);
    const d = Math.hypot(out[1][0] - out[0][0], out[1][1] - out[0][1]);
    expect(Math.abs(d - 10) / 10).toBeLessThan(0.05);
  });
  it('length of square', () => {
    expect(length([[0, 0], [100, 0], [100, 100], [0, 100]], true)).toBeCloseTo(400);
  });
  it('bounds', () => {
    expect(bounds([[1, 2], [5, -3]])).toEqual({ minX: 1, minY: -3, maxX: 5, maxY: 2 });
  });
  it('smoothClosed keeps point count and rounds corners', () => {
    const sq: Pt[] = resample([[0, 0], [100, 0], [100, 100], [0, 100]], 5);
    const s = smoothClosed(sq, 10);
    expect(s).toHaveLength(sq.length);
    expect(minRadius(s)).toBeGreaterThan(minRadius(sq));
  });
});
