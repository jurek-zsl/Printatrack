import { bounds, dedupeClosed, length, radiusAt, resample, smoothClosed } from './geometry';
import { douglasPeuckerClosed, filletPath, splitSharp, violators } from './toyize';
import { MIN_RADIUS_MM, ROAD_WIDTH_MM } from './units';
import type { Pt, Track } from './types';

export type SimplifyResult = {
  centerline: Pt[];
  scale: number; // final mm per metre of the source track
  crossings: Pt[];
  crossingsBefore: number; // crossings in the source track (after fitting)
  loss: {
    cornersDropped: number;
    tightestRadiusMm: number;
    overlapMm: number; // road that runs closer to itself than one road width
    lengthMm: number;
    feasible: boolean;
    radiusFloorMm?: number; // the floor that finally worked (below the preferred minimum = tight bends)
    reason?: 'radius' | 'length';
  };
};

const FIT_MARGIN_MM = ROAD_WIDTH_MM / 2 + 16; // room for curbs, gravel and corner badges at the mat edge
const REAL_CROSSING_FRAC = 0.1; // an overpass joins parts of the track far apart along its length
const STEP_MM = 8;
const DP_EPS_MM = 12; // coarse starting detail: bigger = fewer, longer edges = more hand-drawn
const MIN_LENGTH_MM = 600; // of 50 mm-road track: below this it is not a circuit
const CORNER_RADIUS_MM = 400;

/** Uniformly scale and centre pts so they fit the footprint minus half a road width on each side. */
function fit(pts: Pt[], w: number, h: number): { pts: Pt[]; factor: number } {
  const b = bounds(pts);
  const bw = Math.max(b.maxX - b.minX, 1e-9), bh = Math.max(b.maxY - b.minY, 1e-9);
  const factor = Math.min((w - 2 * FIT_MARGIN_MM) / bw, (h - 2 * FIT_MARGIN_MM) / bh);
  const ox = (w - bw * factor) / 2 - b.minX * factor;
  const oy = (h - bh * factor) / 2 - b.minY * factor;
  return { pts: pts.map(([x, y]) => [x * factor + ox, y * factor + oy] as Pt), factor };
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
      const x = segIntersect(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n]);
      if (x && !found.some((f) => Math.hypot(f[0] - x[0], f[1] - x[1]) < ROAD_WIDTH_MM)) found.push(x);
    }
  }
  return found;
}

function attempt(track: Track, targetW: number, targetH: number, minR: number): SimplifyResult {
  const src = dedupeClosed(track.centerline);
  let { pts, factor } = fit(src, targetW, targetH);
  let scale = factor;
  const dense = resample(pts, STEP_MM);
  // Count crossings on the coarse outline so tiny kinks in the source data aren't mistaken for real overpasses.
  const crossingsBefore = findCrossings(dense, REAL_CROSSING_FRAC).length;
  const cornersBefore = countCorners(smoothClosed(dense, 3));

  // 1. keep only the corners that matter, 2. drop/split any that cannot be rounded with an arc >= minR,
  // 3. round every corner with an arc. Crossings are protected while we can.
  let poly = douglasPeuckerClosed(dense, DP_EPS_MM);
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
    const keepsCrossings = bad.find((i) => poly.length < 5 || findCrossings(without(i), REAL_CROSSING_FRAC).length >= crossingsBefore);
    poly = without(keepsCrossings ?? bad[0]);
  }
  const rounded = filletPath(poly, minR);
  pts = resample(rounded.path, STEP_MM);
  const tightest = rounded.tightest;
  const lengthMm = length(pts, true);
  let reason: 'radius' | 'length' | undefined;
  if (tightest < minR - 1) reason = 'radius';
  else if (lengthMm < MIN_LENGTH_MM) reason = 'length';

  return {
    centerline: pts,
    scale,
    crossings: findCrossings(pts, REAL_CROSSING_FRAC),
    crossingsBefore,
    loss: {
      cornersDropped: Math.max(0, cornersBefore - countCorners(pts)),
      tightestRadiusMm: tightest,
      overlapMm: roadOverlapMm(pts, findCrossings(pts, REAL_CROSSING_FRAC)),
      lengthMm,
      feasible: reason === undefined,
      ...(reason ? { reason } : {}),
    },
  };
}

/** Radius floors tried in order: preferred, then progressively tighter "push gently" bends before giving up. */
const FLOOR_LADDER = [1, 0.75, 0.55];

export function simplifyTrack(track: Track, targetW: number, targetH: number, opts: { minRadius?: number } = {}): SimplifyResult {
  const base = opts.minRadius ?? MIN_RADIUS_MM;
  let last: SimplifyResult | undefined;
  for (const f of FLOOR_LADDER) {
    last = attempt(track, targetW, targetH, base * f);
    last.loss.radiusFloorMm = base * f;
    if (last.loss.feasible) return last;
  }
  return last!;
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
      if (Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) < 0.9 * ROAD_WIDTH_MM && !nearCrossing(pts[j])) { bad++; break; }
    }
  }
  return Math.round(bad * step);
}
