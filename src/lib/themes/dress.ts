import { cornerRuns, length } from '../geometry';
import { ROAD_WIDTH_MM } from '../units';
import type { Layer } from '../scene';
import type { Pt } from '../types';

export const HALF = ROAD_WIDTH_MM / 2;
type V = [number, number];

export type Meta = { id: string; name: string; lengthKm: number };

/** Small deterministic RNG so a track always gets the same trees. */
export function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const add = (p: Pt, t: V, d: number): Pt => [p[0] + t[0] * d, p[1] + t[1] * d];

export function frame(path: Pt[], i: number): { p: Pt; t: V; n: V } {
  const m = path.length;
  const a = path[(i - 1 + m) % m], b = path[(i + 1) % m];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const t: V = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  return { p: path[i], t, n: [-t[1], t[0]] };
}

/** Oriented rectangle centred at c: `len` along t, `wid` along n. */
export function quad(c: Pt, t: V, n: V, len: number, wid: number): Pt[] {
  const hl = len / 2, hw = wid / 2;
  return [
    [c[0] - t[0] * hl - n[0] * hw, c[1] - t[1] * hl - n[1] * hw],
    [c[0] + t[0] * hl - n[0] * hw, c[1] + t[1] * hl - n[1] * hw],
    [c[0] + t[0] * hl + n[0] * hw, c[1] + t[1] * hl + n[1] * hw],
    [c[0] - t[0] * hl + n[0] * hw, c[1] - t[1] * hl + n[1] * hw],
  ];
}
export function disc(c: Pt, r: number, k = 12): Pt[] {
  return Array.from({ length: k }, (_, i) => [c[0] + r * Math.cos((2 * Math.PI * i) / k), c[1] + r * Math.sin((2 * Math.PI * i) / k)] as Pt);
}

/** Rotate the closed path so index 0 is the middle of its longest straight. Returns the straight's half length in mm. */
export function startOnStraight(path: Pt[]): { path: Pt[]; halfRunMm: number } {
  const n = path.length;
  const step = length(path, true) / n;
  const span = 5;
  const straight = path.map((_, i) => {
    const a = path[(i - span + n) % n], b = path[i], c = path[(i + span) % n];
    const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
    const ab = dist(a, b), bc = dist(b, c), ca = dist(c, a);
    return cross < 1e-9 || (ab * bc * ca) / (2 * cross) > 900;
  });
  let best = 0, bestStart = 0;
  for (let s = 0; s < n; s++) {
    if (!straight[s] || straight[(s - 1 + n) % n]) continue;
    let l = 0;
    while (l < n && straight[(s + l) % n]) l++;
    if (l > best) { best = l; bestStart = s; }
  }
  const mid = best >= 8 ? (bestStart + Math.floor(best / 2)) % n : 0;
  return { path: [...path.slice(mid), ...path.slice(0, mid)], halfRunMm: (best / 2) * step };
}

const nearestIndex = (p: Pt, path: Pt[]) => path.reduce((best, q, i) => (dist(p, q) < dist(p, path[best]) ? i : best), 0);

/** Rotate so index 0 is the real start line; without one, fall back to the longest straight. */
export function layoutStart(path: Pt[], start?: Pt): { path: Pt[]; halfRunMm: number } {
  if (!start) return startOnStraight(path);
  const i = nearestIndex(start, path);
  const rot = [...path.slice(i), ...path.slice(0, i)];
  const n = rot.length;
  // straight road available both sides of the line (for the grid, pits and stand)
  const run = (dir: 1 | -1) => {
    const a = frame(rot, 0).t;
    let k = 1;
    while (k < n / 2) { const b = frame(rot, (dir * k + n) % n).t; if (a[0] * b[0] + a[1] * b[1] < 0.97) break; k++; }
    return k;
  };
  return { path: rot, halfRunMm: Math.min(run(1), run(-1)) * (length(rot, true) / n) };
}

export function nearest(p: Pt, pts: Pt[], skip?: (i: number) => boolean): number {
  let m = Infinity;
  for (let i = 0; i < pts.length; i++) { if (skip?.(i)) continue; const d = dist(p, pts[i]); if (d < m) m = d; }
  return m;
}

export type Dressing = { layers: Layer[]; keepOut: { c: Pt; r: number }[] };

/** Start/finish chequer, painted grid slots, gantry with lights. Built at path[0] facing along the path. */
export function startFinish(path: Pt[], halfRunMm: number, ink: { dark: string; light: string }): Layer[] {
  const { p, t, n } = frame(path, 0);
  const sq = ROAD_WIDTH_MM / 10; // 10 columns × 2 rows
  const black: Pt[][] = [];
  for (let col = 0; col < 10; col++) for (let row = 0; row < 2; row++) {
    if ((col + row) % 2 === 0) black.push(quad(add(add(p, n, (col + 0.5) * sq - HALF), t, (row + 0.5) * sq - sq), t, n, sq, sq));
  }
  const layers: Layer[] = [
    { id: 'startFinishBase', kind: 'fill', paths: [quad(p, t, n, 2 * sq, ROAD_WIDTH_MM)], color: ink.light },
    { id: 'startFinish', kind: 'fill', paths: black, color: ink.dark },
  ];
  if (halfRunMm >= 130) {
    const slots: Pt[][] = [];
    for (let k = 0; k < 6; k++) {
      const c = add(add(p, t, -(22 + k * 19)), n, k % 2 === 0 ? -9 : 9);
      slots.push([...quad(c, t, n, 14, 9), quad(c, t, n, 14, 9)[0]]);
    }
    layers.push({ id: 'grid', kind: 'stroke', paths: slots, color: ink.light, widthMm: 0.9 });
  }
  const gp = add(p, t, 9);
  layers.push({
    id: 'gantry', kind: 'stroke', paths: [[add(gp, n, -(HALF + 4)), add(gp, n, HALF + 4)]], color: '#1c1f24', widthMm: 2.4,
  });
  layers.push({ id: 'gantryPosts', kind: 'fill', paths: [quad(add(gp, n, -(HALF + 4)), t, n, 6, 6), quad(add(gp, n, HALF + 4), t, n, 6, 6)], color: '#1c1f24' });
  layers.push({
    id: 'gantryLights', kind: 'fill', paths: Array.from({ length: 5 }, (_, k) => disc(add(add(gp, n, (k - 2) * 8), t, 0.2), 1.9, 8)), color: '#ff2a2a',
  });
  return layers;
}

/** Chevrons painted on the road every ~350 mm, pointing in the direction of travel. */
export function arrows(path: Pt[], ink: string, skipNear: Pt): Layer {
  const n = path.length;
  const step = length(path, true) / n;
  const every = Math.max(1, Math.round(350 / step));
  const paths: Pt[][] = [];
  for (let i = every; i < n; i += every) {
    const { p, t, n: nn } = frame(path, i);
    if (dist(p, skipNear) < 90) continue;
    const tip = add(p, t, 7), l = add(add(p, t, -6), nn, 9), r = add(add(p, t, -6), nn, -9);
    paths.push([l, tip, r]);
  }
  return { id: 'arrows', kind: 'stroke', paths, color: ink, widthMm: 2.2 };
}

export type Corner = { index: number; idxs: number[]; sign: 1 | -1 };

/** Numbered corners, in driving order from the start line. */
export function corners(path: Pt[]): Corner[] {
  const runs = cornerRuns(path, 400).filter((r) => r.length >= 6);
  const n = path.length;
  return runs
    .map((idxs) => {
      const a = path[idxs[0]], b = path[idxs[Math.floor(idxs.length / 2)]], c = path[idxs[idxs.length - 1]];
      const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      return { index: idxs[Math.floor(idxs.length / 2)], idxs, sign: (cross >= 0 ? 1 : -1) as 1 | -1 };
    })
    .filter((c) => c.index < n)
    .sort((x, y) => x.index - y.index);
}

/** Bends to number: the circuit's official turns when known, otherwise every detected bend. */
export function turnMarks(path: Pt[], turns?: Pt[]): Corner[] {
  if (!turns?.length) return corners(path);
  const n = path.length;
  return turns.map((q) => {
    const index = nearestIndex(q, path);
    const a = path[(index - 5 + n) % n], b = path[index], c = path[(index + 5) % n];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    return { index, idxs: [index], sign: (cross >= 0 ? 1 : -1) as 1 | -1 };
  });
}

/** Position `d` mm to the outside of the bend at path[idx]. */
export function outside(path: Pt[], c: Corner, d: number): Pt {
  const { p, n } = frame(path, c.index);
  return add(p, n, -c.sign * d); // inside is +sign·n; outside is the opposite
}
export function outsidePath(path: Pt[], c: Corner, d: number): Pt[] {
  return c.idxs.map((i) => { const { p, n } = frame(path, i); return add(p, n, -c.sign * d); });
}
