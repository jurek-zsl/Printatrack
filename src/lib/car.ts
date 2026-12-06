import type { Pt } from './types';

/** A Hot Wheels / Matchbox 1:64 car is about 72 × 30 mm from above. */
export const CAR_LENGTH_MM = 72;
export const CAR_WIDTH_MM = 30;

export type CarPose = { x: number; y: number; angle: number }; // angle in degrees, 0 = +x

/** Arc-length parameterised closed route; `at(d)` wraps around the lap. */
export function makeRoute(path: Pt[]) {
  const n = path.length;
  const cum: number[] = [0];
  for (let i = 0; i < n; i++) {
    const a = path[i], b = path[(i + 1) % n];
    cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[n];
  const at = (d: number): CarPose => {
    const t = ((d % total) + total) % total;
    let lo = 0, hi = n - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cum[mid] <= t) lo = mid; else hi = mid - 1; }
    const a = path[lo], b = path[(lo + 1) % n];
    const seg = cum[lo + 1] - cum[lo] || 1;
    const k = (t - cum[lo]) / seg;
    return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
  };
  return { total, at };
}
