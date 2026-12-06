import { describe, it, expect } from 'vitest';
import { douglasPeuckerClosed, violators, splitSharp, filletPath } from './toyize';
import { minRadius } from './geometry';
import type { Pt } from './types';

const circle = (r: number, n: number): Pt[] =>
  Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)] as Pt);
const hairpin: Pt[] = [[0, 0], [600, 0], [600, 40], [0, 40], [-100, 300]];

describe('toyize', () => {
  it('douglasPeuckerClosed thins a circle but keeps its shape', () => {
    const out = douglasPeuckerClosed(circle(300, 360), 3);
    expect(out.length).toBeGreaterThan(8);
    expect(out.length).toBeLessThan(60);
  });
  it('violators flags a sharp hairpin apex and not a gentle square corner', () => {
    expect(violators(hairpin, 70).length).toBeGreaterThan(0);
    expect(violators([[0, 0], [500, 0], [500, 500], [0, 500]], 70)).toHaveLength(0);
  });
  it('splitSharp turns a hairpin apex into two gentler corners', () => {
    expect(splitSharp(hairpin, 70).length).toBeGreaterThan(hairpin.length);
  });
  it('filletPath rounds a square with arcs no tighter than the minimum', () => {
    const { path, tightest } = filletPath([[0, 0], [500, 0], [500, 500], [0, 500]], 70);
    expect(tightest).toBeGreaterThanOrEqual(70);
    expect(minRadius(path)).toBeGreaterThan(70 * 0.9);
  });
});
