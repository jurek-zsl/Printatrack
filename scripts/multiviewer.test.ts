import { describe, expect, it } from 'vitest';
import { alignTrace, cornerPoints } from './multiviewer';
import type { Pt } from '../src/lib/types';

// an irregular loop in map metres (y south), so only one alignment can fit it
const line: Pt[] = Array.from({ length: 120 }, (_, i) => {
  const a = (i / 120) * Math.PI * 2;
  const r = 300 + 90 * Math.sin(a * 2 + 0.4) + 40 * Math.cos(a * 3);
  return [r * Math.cos(a), r * Math.sin(a)];
});
// the same loop as MultiViewer sends it: decimetres, y north, rotated, shifted, starting elsewhere
const toTrace = ([x, y]: Pt): Pt => {
  const c = Math.cos(1.1), s = Math.sin(1.1);
  return [(x * c + y * s) * 10 + 5000, (x * s - y * c) * 10 - 2000];
};
const trace = [...line.slice(30), ...line.slice(0, 30)].map(toTrace);

describe('MultiViewer alignment', () => {
  it('maps a rotated, scaled, y-up trace back onto the map line', () => {
    const fit = alignTrace(trace, line);
    expect(fit.rmsM).toBeLessThan(3);
    expect(fit.sameDirection).toBe(true);
    const [x, y] = fit.map(toTrace(line[70]));
    expect(Math.hypot(x - line[70][0], y - line[70][1])).toBeLessThan(5);
  });

  it('reports a line that runs the other way', () => {
    expect(alignTrace(trace, [...line].reverse()).sameDirection).toBe(false);
  });

  it('returns numbered corners only, skipping lettered extras', () => {
    const corner = (number: number, i: number, letter?: string) => {
      const [x, y] = toTrace(line[i]);
      return { number, letter, trackPosition: { x, y } };
    };
    const pts = cornerPoints([corner(2, 60), corner(1, 20), corner(1, 25, 'A')], alignTrace(trace, line), line);
    expect(pts).toHaveLength(2);
    expect(Math.hypot(pts[0][0] - line[20][0], pts[0][1] - line[20][1])).toBeLessThan(5);
  });
});
