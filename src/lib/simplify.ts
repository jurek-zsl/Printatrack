import { bounds, dedupeClosed, length, minRadius, radiusAt, resample, smoothClosed } from './geometry';
import { MIN_RADIUS_MM, ROAD_WIDTH_MM } from './units';
import type { Pt, Track } from './types';

export type SimplifyResult = {
  centerline: Pt[];
  scale: number; // final mm per metre of the source track
  crossings: Pt[];
  loss: {
    cornersDropped: number;
    tightestRadiusMm: number;
    lengthMm: number;
    feasible: boolean;
    reason?: 'radius' | 'length';
  };
};

const STEP_MM = 20;
const MIN_LENGTH_MM = 1000;
const CORNER_RADIUS_MM = 400;
const MAX_BATCHES = 300;
const BATCH = 5;

/** Uniformly scale and centre pts so they fit the footprint minus half a road width on each side. */
function fit(pts: Pt[], w: number, h: number): { pts: Pt[]; factor: number } {
  const b = bounds(pts);
  const bw = Math.max(b.maxX - b.minX, 1e-9), bh = Math.max(b.maxY - b.minY, 1e-9);
  const factor = Math.min((w - ROAD_WIDTH_MM) / bw, (h - ROAD_WIDTH_MM) / bh);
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

export function findCrossings(pts: Pt[]): Pt[] {
  const n = pts.length;
  const found: Pt[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // adjacent across the seam
      const x = segIntersect(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n]);
      if (x && !found.some((f) => Math.hypot(f[0] - x[0], f[1] - x[1]) < ROAD_WIDTH_MM)) found.push(x);
    }
  }
  return found;
}

export function simplifyTrack(
  track: Track,
  targetW: number,
  targetH: number,
  opts: { minRadius?: number } = {},
): SimplifyResult {
  const minR = opts.minRadius ?? MIN_RADIUS_MM;
  const src = dedupeClosed(track.centerline);
  let { pts, factor } = fit(src, targetW, targetH);
  let scale = factor;
  pts = resample(pts, STEP_MM);
  const cornersBefore = countCorners(smoothClosed(pts, 3));

  let batches = 0;
  while (minRadius(pts) < minR && batches < MAX_BATCHES) {
    pts = smoothClosed(pts, BATCH);
    const f = fit(pts, targetW, targetH);
    pts = resample(f.pts, STEP_MM);
    scale *= f.factor;
    batches++;
  }

  const tightest = minRadius(pts);
  const lengthMm = length(pts, true);
  let reason: 'radius' | 'length' | undefined;
  if (tightest < minR - 1) reason = 'radius';
  else if (lengthMm < MIN_LENGTH_MM) reason = 'length';

  return {
    centerline: pts,
    scale,
    crossings: findCrossings(pts),
    loss: {
      cornersDropped: Math.max(0, cornersBefore - countCorners(pts)),
      tightestRadiusMm: tightest,
      lengthMm,
      feasible: reason === undefined,
      ...(reason ? { reason } : {}),
    },
  };
}
