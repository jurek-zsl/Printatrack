/**
 * Official F1 corner numbers from MultiViewer (https://multiviewer.app), an unofficial third-party source.
 * Its coordinates are the F1 timing frame (decimetres, y north, arbitrary origin), so each lap trace is fitted
 * onto our own centerline before the corners are carried across.
 */
import { project } from './turns';
import type { Pt } from '../src/lib/types';

/** Our circuit id -> MultiViewer circuit key and the newest season that has corner data. */
export const MV_CIRCUITS: Record<string, { key: number; year: number }> = {
  'albert-park': { key: 10, year: 2022 },
  bahrain: { key: 63, year: 2022 },
  barcelona: { key: 15, year: 2023 },
  cota: { key: 9, year: 2021 },
  hungaroring: { key: 4, year: 2021 },
  imola: { key: 6, year: 2022 },
  interlagos: { key: 14, year: 2023 },
  mexico: { key: 65, year: 2021 },
  monaco: { key: 22, year: 2022 },
  montreal: { key: 23, year: 2022 },
  monza: { key: 39, year: 2021 },
  'nurburgring-gp': { key: 72, year: 2020 },
  'paul-ricard': { key: 28, year: 2022 },
  'red-bull-ring': { key: 19, year: 2022 },
  shanghai: { key: 49, year: 2019 },
  silverstone: { key: 2, year: 2022 },
  spa: { key: 7, year: 2021 },
  suzuka: { key: 46, year: 2025 },
  'yas-marina': { key: 70, year: 2021 },
  zandvoort: { key: 55, year: 2021 },
};

export type MvCorner = { number: number; letter?: string; trackPosition: { x: number; y: number } };
export type Fit = { rmsM: number; sameDirection: boolean; map: (p: Pt) => Pt };

const N = 240;

/** N points evenly spaced by distance around a closed loop. */
function resample(pts: Pt[]): Pt[] {
  const seg = pts.map((p, i) => Math.hypot(pts[(i + 1) % pts.length][0] - p[0], pts[(i + 1) % pts.length][1] - p[1]));
  const total = seg.reduce((a, b) => a + b, 0);
  const out: Pt[] = [];
  let i = 0, walked = 0;
  for (let k = 0; k < N; k++) {
    const m = (k * total) / N;
    while (walked + seg[i] < m) walked += seg[i++];
    const t = (m - walked) / (seg[i] || 1);
    const a = pts[i], b = pts[(i + 1) % pts.length];
    out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
  }
  return out;
}

const centre = (pts: Pt[]): Pt => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];

/** Least-squares rotation, scale and shift of the (y-flipped) trace onto the line, over every lap offset both ways. */
export function alignTrace(trace: Pt[], line: Pt[]): Fit {
  const src = resample(trace.map(([x, y]) => [x, -y]));
  const dst = resample(line);
  const sm = centre(src), dm = centre(dst);
  const p = src.map(([x, y]): Pt => [x - sm[0], y - sm[1]]);
  const q = dst.map(([x, y]): Pt => [x - dm[0], y - dm[1]]);
  const pp = p.reduce((a, [x, y]) => a + x * x + y * y, 0);
  const qq = q.reduce((a, [x, y]) => a + x * x + y * y, 0);
  let best = { err: Infinity, a: 1, b: 0, sameDirection: true };
  for (const dir of [1, -1]) {
    for (let offset = 0; offset < N; offset++) {
      let re = 0, im = 0;
      for (let i = 0; i < N; i++) {
        const [x, y] = p[i];
        const [u, v] = q[(offset + dir * i + N * 2) % N];
        re += x * u + y * v;
        im += x * v - y * u;
      }
      const err = qq - (re * re + im * im) / pp;
      if (err < best.err) best = { err, a: re / pp, b: im / pp, sameDirection: dir === 1 };
    }
  }
  return {
    rmsM: Math.sqrt(Math.max(0, best.err) / N),
    sameDirection: best.sameDirection,
    map: ([x, y]) => {
      const u = x - sm[0], v = -y - sm[1];
      return [best.a * u - best.b * v + dm[0], best.b * u + best.a * v + dm[1]];
    },
  };
}

/** Numbered corners (lettered ones like 1A are not counted officially) as points on our line, in turn order. */
export function cornerPoints(corners: MvCorner[], fit: Fit, line: Pt[]): Pt[] {
  return corners
    .filter((c) => !c.letter)
    .sort((a, b) => a.number - b.number)
    .map((c) => {
      const [x, y] = project(fit.map([c.trackPosition.x, c.trackPosition.y]), line).at;
      return [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as Pt;
    });
}
