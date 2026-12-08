import { describe, it, expect } from 'vitest';
import { despike, findTurns, signedArea, splice, startAt } from './turns';
import type { Pt } from '../src/lib/types';

/** 600 × 300 m rounded rectangle, 50 m corner radius, clockwise on screen, starting mid bottom straight. */
function roundedRect(): Pt[] {
  const out: Pt[] = [];
  const line = (a: Pt, b: Pt) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10); for (let i = 0; i < n; i++) out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); };
  const arc = (cx: number, cy: number, from: number) => { for (let i = 0; i < 8; i++) { const a = from + (i * Math.PI) / 16; out.push([cx + 50 * Math.cos(a), cy + 50 * Math.sin(a)]); } };
  line([300, 300], [50, 300]); arc(50, 250, Math.PI / 2);
  line([0, 250], [0, 50]); arc(50, 50, Math.PI);
  line([50, 0], [550, 0]); arc(550, 50, -Math.PI / 2);
  line([600, 50], [600, 250]); arc(550, 250, 0);
  line([550, 300], [300, 300]);
  return out;
}

describe('startAt', () => {
  it('starts mid-straight even when the nearest stored point is far away', () => {
    const square: Pt[] = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]];
    const lap = startAt(square, [400, 20]);
    expect(lap).toEqual([[400, 0], [1000, 0], [1000, 1000], [0, 1000], [0, 0]]);
    expect(startAt(lap, [400, 20])).toEqual(lap);
  });
});

describe('despike', () => {
  it('removes a short back-and-forth left over from stitching', () => {
    const lap: Pt[] = [[0, 0], [100, 0], [95, 0], [200, 0], [200, 200], [0, 200]];
    expect(despike(lap)).toEqual([[0, 0], [95, 0], [200, 0], [200, 200], [0, 200]]);
  });
});

describe('findTurns', () => {
  it('finds the four corners in lap order', () => {
    const t = findTurns(roundedRect(), 4);
    expect(t.length).toBe(4);
    const want: Pt[] = [[15, 285], [15, 15], [585, 15], [585, 285]];
    t.forEach((p, i) => expect(Math.hypot(p[0] - want[i][0], p[1] - want[i][1])).toBeLessThan(25));
  });
  it('keeps the sharpest when asked for fewer', () => expect(findTurns(roundedRect(), 2).length).toBe(2));
  it('never invents turns on straights', () => expect(findTurns(roundedRect(), 9).length).toBe(4));
  it('signed area is positive for a clockwise (y down) lap', () => expect(signedArea(roundedRect())).toBeGreaterThan(0));
});

describe('splice', () => {
  const square: Pt[] = [[0, 0], [100, 0], [200, 0], [300, 0], [300, 300], [0, 300]];
  const chicane: Pt[] = [[100, 0], [150, 30], [200, 0]];
  const want: Pt[] = [[100, 0], [150, 30], [200, 0], [300, 0], [300, 300], [0, 300], [0, 0]];
  it('swaps the stretch between the ends for the chicane, whichever way it is drawn', () => {
    expect(splice(square, chicane)).toEqual(want);
    expect(splice(square, [...chicane].reverse())).toEqual(want);
  });
  it('changes nothing the second time', () => expect(splice(want, chicane)).toEqual(want));
  it('refuses a way that does not touch the lap', () => expect(() => splice(square, [[100, 90], [200, 90]])).toThrow());
});
