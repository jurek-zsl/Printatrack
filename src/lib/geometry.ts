import type { Pt } from './types';

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function dedupeClosed(pts: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) if (!out.length || dist(out[out.length - 1], p) > 1e-9) out.push(p);
  while (out.length > 1 && dist(out[0], out[out.length - 1]) <= 1e-9) out.pop();
  return out;
}

export function length(pts: Pt[], closed = true): number {
  let l = 0;
  for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) l += dist(pts[i], pts[(i + 1) % pts.length]);
  return l;
}

export function resample(pts: Pt[], stepMm: number): Pt[] {
  const total = length(pts, true);
  const n = Math.max(3, Math.round(total / stepMm));
  const step = total / n;
  const out: Pt[] = [];
  let seg = 0;
  let segStart = 0;
  for (let k = 0; k < n; k++) {
    const target = k * step;
    for (;;) {
      const a = pts[seg % pts.length];
      const b = pts[(seg + 1) % pts.length];
      const l = dist(a, b);
      if (target <= segStart + l || seg >= pts.length - 1) {
        const t = l === 0 ? 0 : Math.min(1, (target - segStart) / l);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        break;
      }
      segStart += l;
      seg++;
    }
  }
  return out;
}

/** Closed Laplacian smoothing; keeps point count. */
export function smoothClosed(pts: Pt[], iterations: number): Pt[] {
  let cur = pts;
  for (let it = 0; it < iterations; it++) {
    const n = cur.length;
    cur = cur.map((p, i) => {
      const a = cur[(i - 1 + n) % n];
      const b = cur[(i + 1) % n];
      return [p[0] * 0.5 + (a[0] + b[0]) * 0.25, p[1] * 0.5 + (a[1] + b[1]) * 0.25] as Pt;
    });
  }
  return cur;
}

export function radiusAt(a: Pt, b: Pt, c: Pt): number {
  const ab = dist(a, b), bc = dist(b, c), ca = dist(c, a);
  const cross = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  return cross < 1e-12 ? Infinity : (ab * bc * ca) / (2 * cross);
}

export function minRadius(pts: Pt[]): number {
  const n = pts.length;
  let m = Infinity;
  for (let i = 0; i < n; i++) m = Math.min(m, radiusAt(pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n]));
  return m;
}

export function bounds(pts: Pt[]) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

/** Offset a closed polyline by d (positive = left of travel). Same point count. */
export function offsetClosed(pts: Pt[], d: number): Pt[] {
  const n = pts.length;
  return pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const tx = b[0] - a[0], ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    return [p[0] - (ty / l) * d, p[1] + (tx / l) * d] as Pt;
  });
}

/** Index ranges (as index lists) of consecutive points whose local radius is below maxRadius. */
export function cornerRuns(pts: Pt[], maxRadius: number): number[][] {
  const n = pts.length;
  const tight = pts.map((_, i) => radiusAt(pts[(i - 1 + n) % n], pts[i], pts[(i + 1) % n]) < maxRadius);
  const start = tight.findIndex((t) => !t);
  if (start === -1) return [Array.from({ length: n }, (_, i) => i)];
  const runs: number[][] = [];
  let cur: number[] = [];
  for (let k = 1; k <= n; k++) {
    const i = (start + k) % n;
    if (tight[i]) cur.push(i);
    else if (cur.length) { runs.push(cur); cur = []; }
  }
  if (cur.length) runs.push(cur);
  return runs.filter((r) => r.length >= 3);
}
