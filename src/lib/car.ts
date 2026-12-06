import type { Pt } from './types';
import { radiusAt } from './geometry';

/** A Hot Wheels / Matchbox 1:64 car is about 72 × 30 mm from above. */
export const CAR_LENGTH_MM = 72;
export const CAR_WIDTH_MM = 30;

export type CarScale = '1:43' | '1:64' | '1:87' | '1:160';
export type CarSpec = { scale: CarScale; label: string; lengthMm: number; widthMm: number };
export const CAR_SCALES: CarScale[] = ['1:43', '1:64', '1:87', '1:160']; // biggest car first
const SPECS: Record<CarScale, CarSpec> = {
  '1:43': { scale: '1:43', label: '1:43 · Dinky / Corgi', lengthMm: 100, widthMm: 42 },
  '1:64': { scale: '1:64', label: '1:64 · Hot Wheels / Matchbox', lengthMm: CAR_LENGTH_MM, widthMm: CAR_WIDTH_MM },
  '1:87': { scale: '1:87', label: '1:87 · HO / Wiking', lengthMm: 52, widthMm: 22 },
  '1:160': { scale: '1:160', label: '1:160 · N scale', lengthMm: 28, widthMm: 12 },
};
export const carSpec = (s: CarScale): CarSpec => SPECS[s];

/** A road narrower than this does not leave a car room to steer: it is wall art, not a track. */
export const minDrivableRoadMm = (c: CarSpec) => c.widthMm * 1.2;
/** Tightest bend a car of this size can follow (about 55% of its length: 40 mm for a 1:64 car). */
export const carMinRadiusMm = (c: CarSpec) => (c.lengthMm * 40) / CAR_LENGTH_MM;

export type LanePreset = 'thin' | 'one' | 'two' | 'three' | 'five';
const LANE_FACTOR: Record<LanePreset, number> = { thin: 2 / 3, one: 5 / 3, two: 3, three: 13 / 3, five: 7 }; // × car width: 20/50/90/130/210 mm at 1:64
export const LANE_PRESETS: { id: LanePreset; label: string }[] = [
  { id: 'thin', label: 'Thin · art' }, { id: 'one', label: '1 car' }, { id: 'two', label: '2 lanes' }, { id: 'three', label: '3 lanes' }, { id: 'five', label: '5 lanes' },
];
export const roadForLanes = (c: CarSpec, p: LanePreset) => Math.round(c.widthMm * LANE_FACTOR[p]);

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
  // Corner radius per vertex, smoothed over a few neighbours so one noisy vertex doesn't stop the car.
  const rad = path.map((_, i) => {
    const rs = [-2, -1, 0, 1, 2].map((k) => radiusAt(path[(i + k - 1 + n * 4) % n], path[(i + k + n * 4) % n], path[(i + k + 1 + n * 4) % n]));
    return rs.sort((a, b) => a - b)[2]; // median
  });
  const radiusAtDist = (d: number): number => {
    const t = ((d % total) + total) % total;
    let lo = 0, hi = n - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cum[mid] <= t) lo = mid; else hi = mid - 1; }
    return rad[lo];
  };
  return { total, at, radiusAt: radiusAtDist };
}

/** Fraction of cruising speed a toy car can hold through a bend of radius r (mm). */
export function cornerSpeedFactor(r: number): number {
  return Math.max(0.3, Math.min(1, Math.sqrt(r / 160)));
}
