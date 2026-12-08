import { resample } from '../src/lib/geometry';
import type { Pt } from '../src/lib/types';

export const signedArea = (pts: Pt[]) => pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** Drop vertices where the line doubles back on itself over a few metres (stitching glitches, not corners). */
export function despike(line: Pt[], maxM = 15): Pt[] {
  const out = [...line];
  for (let i = 0; i < out.length && out.length > 3; i++) {
    const n = out.length, a = out[(i - 1 + n) % n], b = out[i], c = out[(i + 1) % n];
    const ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (Math.min(lu, lv) < maxM && (ux * vx + uy * vy) / (lu * lv || 1) < -0.3) { out.splice(i, 1); i = Math.max(-1, i - 2); }
  }
  return out;
}

/** Closest point of the closed lap to p: segment index, position on it and distance. */
export function project(p: Pt, line: Pt[]): { i: number; at: Pt; d: number } {
  let best = { i: 0, at: line[0], d: Infinity };
  for (let i = 0; i < line.length; i++) {
    const a = line[i], b = line[(i + 1) % line.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const at: Pt = [a[0] + t * dx, a[1] + t * dy];
    const d = Math.hypot(p[0] - at[0], p[1] - at[1]);
    if (d < best.d) best = { i, at, d };
  }
  return best;
}

/** The lap rotated to begin exactly at the point of the road closest to p (adding a point if needed). */
export function startAt(line: Pt[], p: Pt): Pt[] {
  const { i, at } = project(p, line);
  const q: Pt = [Math.round(at[0] * 10) / 10, Math.round(at[1] * 10) / 10];
  const rest = [...line.slice(i + 1), ...line.slice(0, i + 1)].filter((v) => Math.hypot(v[0] - q[0], v[1] - q[1]) > 0.5);
  return [q, ...rest];
}

/** Swap the stretch of the lap between a side road's two ends for that road (a chicane the map stitching skipped). */
export function splice(line: Pt[], way: Pt[]): Pt[] {
  if (way.every((p) => project(p, line).d < 3)) return line; // already driven
  const ends = [way[0], way[way.length - 1]];
  if (ends.some((p) => project(p, line).d > 20)) throw new Error('spliced way does not touch the lap');
  // rotate the lap to start at one end; the other end then splits it into the short stretch and the rest
  let [from, to] = ends, part = way;
  const nearest = (pts: Pt[], p: Pt) => pts.reduce((best, q, i) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(pts[best][0] - p[0], pts[best][1] - p[1]) ? i : best), 0);
  let lap = startAt(line, from);
  let j = nearest(startAt(lap, from), to);
  if (j > lap.length / 2) {
    [from, to] = [to, from];
    part = [...way].reverse();
    lap = startAt(line, from);
    j = nearest(lap, to);
  }
  const end = part[part.length - 1];
  const rest = lap.slice(j).filter((v, i) => i > 0 || Math.hypot(v[0] - end[0], v[1] - end[1]) > 0.5);
  return [...part, ...rest];
}

const STEP_M = 5;
const MIN_ANGLE = (8 * Math.PI) / 180;

type Bend = { at: Pt; index: number; angle: number; parts: () => Bend[] };

/** Same-direction bends tighter than `radiusM`, each with its total heading change and half-angle apex. */
function bends(p: Pt[], radiusM: number): Bend[] {
  const n = p.length;
  const heading = (i: number) => Math.atan2(p[(i + 2) % n][1] - p[i][1], p[(i + 2) % n][0] - p[i][0]);
  const turn = p.map((_, i) => { let d = heading(i) - heading((i - 1 + n) % n); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; });
  const kind = turn.map((d) => (Math.abs(d) > STEP_M / radiusM ? Math.sign(d) : 0));
  const origin = Math.max(0, kind.indexOf(0)); // start scanning on a straight so no bend is cut in two
  const runs: number[][] = [];
  let run: number[] = [], sign = 0, gap = 0;
  const close = () => { if (run.length) runs.push(run); run = []; sign = 0; gap = 0; };
  for (let k = 0; k < n; k++) {
    const i = (origin + k) % n;
    if (kind[i] === 0) { if (sign && ++gap > 3) close(); continue; }
    if (sign && kind[i] !== sign) close();
    sign = kind[i]; gap = 0; run.push(i);
  }
  close();
  const bend = (r: number[]): Bend => {
    const total = r.reduce((a, i) => a + turn[i], 0);
    let acc = 0, k = 0;
    for (; k < r.length - 1; k++) { acc += turn[r[k]]; if (Math.abs(acc) >= Math.abs(total) / 2) break; }
    const index = (r[k] + 1) % n;
    return { at: p[index], index, angle: Math.abs(total), parts: () => (r.length < 4 ? [] : [bend(r.slice(0, k + 1)), bend(r.slice(k + 1))]) };
  };
  return runs.map(bend);
}

/** The `count` biggest bends of a closed lap, in driving order from pts[0]. */
export function findTurns(pts: Pt[], count: number): Pt[] {
  const p = resample(pts, STEP_M);
  let found: Bend[] = [];
  for (const radius of [150, 250, 400, 700]) {
    found = bends(p, radius).filter((b) => b.angle >= MIN_ANGLE);
    if (found.length >= count) break;
  }
  // circuits number a long corner twice (double apex), so split the biggest ones to reach the official count
  while (found.length < count) {
    const big = found.filter((b) => b.angle > (100 * Math.PI) / 180 && b.parts().length).sort((a, b) => b.angle - a.angle)[0];
    if (!big) break;
    found = [...found.filter((b) => b !== big), ...big.parts()];
  }
  return found
    .sort((a, b) => b.angle - a.angle)
    .slice(0, count)
    .sort((a, b) => a.index - b.index)
    .map((b) => [Math.round(b.at[0] * 10) / 10, Math.round(b.at[1] * 10) / 10] as Pt);
}
