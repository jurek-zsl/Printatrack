import { bounds, dedupeClosed, length, radiusAt, resample, smoothClosed } from './geometry';
import { douglasPeuckerClosed, filletPath, splitSharp, violators, widenCorners } from './toyize';
import { MIN_RADIUS_MM, ROAD_WIDTH_MM } from './units';
import type { Pt, Track } from './types';

export type SimplifyResult = {
  centerline: Pt[];
  scale: number; // final mm per metre of the source track
  crossings: Pt[];
  start?: Pt; // start line in mat mm
  turns?: Pt[]; // official turns in mat mm
  crossingsBefore: number; // crossings in the source track (after fitting)
  loss: {
    cornersDropped: number;
    tightestRadiusMm: number;
    overlapMm: number; // road that runs closer to itself than one road width
    deviationMm: number; // furthest any part of the real circuit ends up from the printed road
    lengthMm: number;
    feasible: boolean;
    radiusFloorMm?: number; // the floor that finally worked (below the preferred minimum = tight bends)
    reason?: 'radius' | 'length';
  };
};

const FIT_MARGIN_MM = ROAD_WIDTH_MM / 2 + 16; // room for curbs, gravel and corner badges at the mat edge
const REAL_CROSSING_FRAC = 0.1; // an overpass joins parts of the track far apart along its length
const STEP_MM = 8;
const DP_EPS_MM = [12, 8, 3]; // coarse starting detail: bigger = fewer, longer edges = more hand-drawn
const MIN_LENGTH_MM = 600; // of 50 mm-road track: below this it is not a circuit
const CORNER_RADIUS_MM = 400;

/** Uniformly scale and centre pts so they fit the footprint minus half a road width on each side. */
function fit(pts: Pt[], w: number, h: number): { pts: Pt[]; factor: number; map: (p: Pt) => Pt } {
  const b = bounds(pts);
  const bw = Math.max(b.maxX - b.minX, 1e-9), bh = Math.max(b.maxY - b.minY, 1e-9);
  const factor = Math.min((w - 2 * FIT_MARGIN_MM) / bw, (h - 2 * FIT_MARGIN_MM) / bh);
  const ox = (w - bw * factor) / 2 - b.minX * factor;
  const oy = (h - bh * factor) / 2 - b.minY * factor;
  const map = ([x, y]: Pt): Pt => [x * factor + ox, y * factor + oy];
  return { pts: pts.map(map), factor, map };
}

export function countCorners(pts: Pt[]): number {
  const n = pts.length;
  const r = pts.map((_, i) => radiusAt(pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n]));
  let c = 0;
  for (let i = 0; i < n; i++) {
    if (r[i] < CORNER_RADIUS_MM && r[i] <= r[(i - 1 + n) % n] && r[i] < r[(i + 1) % n]) c++;
  }
  return c;
}

function segIntersect(p: Pt, p2: Pt, q: Pt, q2: Pt): Pt | null {
  const d = (p2[0] - p[0]) * (q2[1] - q[1]) - (p2[1] - p[1]) * (q2[0] - q[0]);
  if (Math.abs(d) < 1e-12) return null;
  const t = ((q[0] - p[0]) * (q2[1] - q[1]) - (q[1] - p[1]) * (q2[0] - q[0])) / d;
  const u = ((q[0] - p[0]) * (p2[1] - p[1]) - (q[1] - p[1]) * (p2[0] - p[0])) / d;
  if (t < 0 || t >= 1 || u < 0 || u >= 1) return null;
  return [p[0] + t * (p2[0] - p[0]), p[1] + t * (p2[1] - p[1])];
}

/** minSepFrac: ignore crossings between parts of the path closer together (along it) than this fraction of its length: those are data glitches, not overpasses. */
export function findCrossings(pts: Pt[], minSepFrac = 0): Pt[] {
  const n = pts.length;
  const found: Pt[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // adjacent across the seam
      if (Math.min(j - i, n - (j - i)) < minSepFrac * n) continue;
      const a = pts[i], b = pts[(i + 1) % n], c = pts[j], d = pts[(j + 1) % n];
      // cheap rejection first: most segment pairs are nowhere near each other
      if (Math.max(c[0], d[0]) < Math.min(a[0], b[0]) || Math.min(c[0], d[0]) > Math.max(a[0], b[0])) continue;
      if (Math.max(c[1], d[1]) < Math.min(a[1], b[1]) || Math.min(c[1], d[1]) > Math.max(a[1], b[1])) continue;
      const x = segIntersect(a, b, c, d);
      if (x && !found.some((f) => Math.hypot(f[0] - x[0], f[1] - x[1]) < ROAD_WIDTH_MM)) found.push(x);
    }
  }
  return found;
}

/** Simplification depends on where the loop is cut, so cut at a fixed geometric point, not at the start line. */
function fromLeftmost(pts: Pt[]): Pt[] {
  const i = pts.reduce((best, p, k) => (p[0] < pts[best][0] || (p[0] === pts[best][0] && p[1] < pts[best][1]) ? k : best), 0);
  return [...pts.slice(i), ...pts.slice(0, i)];
}

/** How far the furthest part of the real (fitted) circuit is from the simplified road. */
function deviation(source: Pt[], road: Pt[]): number {
  let worst = 0;
  for (let i = 0; i < source.length; i += 2) {
    let best = Infinity;
    for (const q of road) { const d = (source[i][0] - q[0]) ** 2 + (source[i][1] - q[1]) ** 2; if (d < best) best = d; }
    if (best > worst) worst = best;
  }
  return Math.sqrt(worst);
}

function attempt(track: Track, targetW: number, targetH: number, minR: number, cut: number, widen: Widen, eps: number): SimplifyResult {
  const src = fromLeftmost(dedupeClosed(track.centerline));
  const fitted = fit(src, targetW, targetH);
  let pts = fitted.pts;
  const factor = fitted.factor;
  let scale = factor;
  const loop = resample(pts, STEP_MM);
  const k = Math.floor(cut * loop.length);
  const dense = [...loop.slice(k), ...loop.slice(0, k)];
  // Count crossings on the coarse outline so tiny kinks in the source data aren't mistaken for real overpasses.
  const crossingsBefore = findCrossings(dense, REAL_CROSSING_FRAC).length;
  const cornersBefore = countCorners(smoothClosed(dense, 3));

  // 1. keep only the corners that matter, 2. drop/split any that cannot be rounded with an arc >= minR,
  // 3. round every corner with an arc. Crossings are protected while we can.
  let poly = douglasPeuckerClosed(dense, eps);
  if (widen) poly = widenCorners(splitSharp(poly, minR), minR, widen);
  for (let guard = 0; guard < 4000 && poly.length > 3; guard++) {
    poly = splitSharp(poly, minR);
    const bad = violators(poly, minR);
    if (!bad.length) break;
    const area = (i: number) => {
      const m = poly.length, a = poly[(i - 1 + m) % m], v = poly[i], c = poly[(i + 1) % m];
      return Math.abs((v[0] - a[0]) * (c[1] - a[1]) - (v[1] - a[1]) * (c[0] - a[0])) / 2;
    };
    bad.sort((x, y) => area(x) - area(y));
    const without = (i: number) => poly.filter((_, k) => k !== i);
    const keepsCrossings = bad.find((i) => crossingsBefore === 0 || poly.length < 5 || findCrossings(without(i), REAL_CROSSING_FRAC).length >= crossingsBefore);
    poly = without(keepsCrossings ?? bad[0]);
  }
  const rounded = filletPath(poly, minR);
  pts = resample(rounded.path, STEP_MM);
  const tightest = rounded.tightest;
  const lengthMm = length(pts, true);
  let reason: 'radius' | 'length' | undefined;
  if (tightest < minR - 1) reason = 'radius';
  else if (lengthMm < MIN_LENGTH_MM) reason = 'length';

  const crossings = findCrossings(pts, REAL_CROSSING_FRAC);
  return {
    centerline: pts,
    scale,
    ...(track.start ? { start: fitted.map(track.start) } : {}),
    ...(track.turns ? { turns: track.turns.map(fitted.map) } : {}),
    crossings,
    crossingsBefore,
    loss: {
      cornersDropped: Math.max(0, cornersBefore - countCorners(pts)),
      tightestRadiusMm: tightest,
      overlapMm: roadOverlapMm(pts, crossings),
      deviationMm: Math.round(deviation(loop, pts)),
      lengthMm,
      feasible: reason === undefined,
      ...(reason ? { reason } : {}),
    },
  };
}

/** Radius floors tried in order: preferred, then progressively tighter "push gently" bends. */
const FLOOR_LADDER = [1, 0.75, 0.55];
const CUTS = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];
// how tight corners are made drivable before any is dropped; each suits different circuits, so all are tried
type Widen = { spare?: number; release?: boolean } | null;
const WIDEN: Widen[] = [null, { spare: 2.15 }, { spare: 2.05 }, { spare: 2.05, release: true }];
const FAITHFUL_MM = 2 * ROAD_WIDTH_MM; // gentle bends are kept while no part of the circuit strays further than this
const FAITHFUL_OVERLAP_MM = 60; // ...and the road hardly runs over itself

const GOOD_ENOUGH_MM = ROAD_WIDTH_MM; // drivable, right crossings, no overlap, within one road width of the real shape

/** Lower is better: drivable first, then the right crossings, then closeness to the real shape and road not on itself. */
const score = (r: SimplifyResult) =>
  (r.loss.feasible ? 0 : 1e9) + Math.abs(r.crossingsBefore - r.crossings.length) * 1e6 + r.loss.deviationMm + 0.3 * r.loss.overlapMm;

export function simplifyTrack(track: Track, targetW: number, targetH: number, opts: { minRadius?: number } = {}): SimplifyResult {
  const base = opts.minRadius ?? MIN_RADIUS_MM;
  let best: SimplifyResult | undefined;
  for (const f of FLOOR_LADDER) {
    // the result depends on where the loop is cut open and how much detail is kept, so try several and keep the best
    for (const widen of WIDEN) {
      for (const eps of DP_EPS_MM) {
        for (const cut of CUTS) {
          const r = attempt(track, targetW, targetH, base * f, cut, widen, eps);
          r.loss.radiusFloorMm = base * f;
          if (!best || score(r) < score(best)) best = r;
          if (r.loss.overlapMm === 0 && score(r) <= GOOD_ENOUGH_MM) return r; // no need to search on: this keeps big mats quick
        }
      }
    }
    if (best!.loss.feasible && best!.loss.deviationMm <= FAITHFUL_MM && best!.loss.overlapMm <= FAITHFUL_OVERLAP_MM) break;
  }
  return best!;
}

/**
 * Length (mm) of road that runs closer to another, unrelated stretch of road than one road width.
 * Pairs that are near each other along the path, or near a crossing, don't count.
 */
export function roadOverlapMm(pts: Pt[], crossings: Pt[]): number {
  const n = pts.length;
  const step = length(pts, true) / n;
  const minSep = Math.ceil((6 * ROAD_WIDTH_MM) / step); // ignore neighbours along the path
  const nearCrossing = (p: Pt) => crossings.some((c) => Math.hypot(c[0] - p[0], c[1] - p[1]) < 1.5 * ROAD_WIDTH_MM);
  let bad = 0;
  for (let i = 0; i < n; i++) {
    if (nearCrossing(pts[i])) continue;
    for (let j = i + minSep; j < n; j++) {
      if (n - (j - i) < minSep) continue;
      const dx = pts[i][0] - pts[j][0], dy = pts[i][1] - pts[j][1];
      if (dx * dx + dy * dy < (0.9 * ROAD_WIDTH_MM) ** 2 && !nearCrossing(pts[j])) { bad++; break; }
    }
  }
  return Math.round(bad * step);
}
