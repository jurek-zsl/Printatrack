import { offsetClosed, length } from '../geometry';
import { ROAD_WIDTH_MM } from '../units';
import type { Layer } from '../scene';
import type { SimplifyResult } from '../simplify';
import type { Pt } from '../types';
import { HALF, add, arrows, corners, disc, frame, nearest, outside, outsidePath, quad, rng, startFinish, layoutStart, turnMarks, type Meta } from './dress';

type Blocker = { c: Pt; r: number };
const stripe = (fp: { w: number; h: number }, y: number, hgt: number): Pt[] => [[0, y], [fp.w, y], [fp.w, Math.min(fp.h, y + hgt)], [0, Math.min(fp.h, y + hgt)]];

export function colorLayers(s: SimplifyResult, fp: { w: number; h: number }, meta: Meta): Layer[] {
  const { path: c, halfRunMm } = layoutStart(s.centerline, s.start);
  const n = c.length;
  const step = length(c, true) / n;
  const inFp = (p: Pt, m: number) => p[0] > m && p[0] < fp.w - m && p[1] > m && p[1] < fp.h - m;
  const blockers: Blocker[] = [];
  const cyc = (i: number) => Math.min(i, n - i);

  // ---- bends: gravel + tyre walls on the outside, curbs both sides
  const cs = corners(c);
  const left = offsetClosed(c, HALF + 3), right = offsetClosed(c, -(HALF + 3));
  const curbPaths = cs.flatMap((k) => [k.idxs.map((i) => left[i]), k.idxs.map((i) => right[i])]);
  const gravel = cs.map((k) => outsidePath(c, k, HALF + 3 + 14));
  const tyres = cs.map((k) => outsidePath(c, k, HALF + 3 + 28 + 4));

  // ---- start / finish
  const { p: sp, t: st, n: sn } = frame(c, 0);
  const sf = startFinish(c, halfRunMm, { dark: '#111111', light: '#ffffff' });
  blockers.push({ c: sp, r: 70 });

  // ---- pit lane (one side) and grandstand (other side), on the start straight
  const m = Math.floor(Math.min(halfRunMm - 12, 175) / step);
  const sideClear = (sd: number, off: number) => {
    let worst = Infinity;
    for (let k = -m; k <= m; k += 4) {
      const { p, n: nn } = frame(c, (k + n) % n);
      const q = add(p, nn, sd * off);
      if (!inFp(q, 6)) return -1;
      worst = Math.min(worst, nearest(q, c, (i) => cyc(Math.abs(i)) <= m + 30) );
    }
    return worst;
  };
  const extras: Layer[] = [];
  if (m * step >= 90) {
    const cl = { 1: sideClear(1, 92), [-1]: sideClear(-1, 92) } as Record<number, number>;
    const pitSide = cl[1] >= cl[-1] ? 1 : -1;
    if (cl[pitSide] >= 40) {
      const lane: Pt[] = [], laneEdge: Pt[] = [], boxes: Pt[][] = [], doors: Pt[][] = [];
      for (let k = -m; k <= m; k++) {
        const { p, n: nn } = frame(c, (k + n) % n);
        lane.push(add(p, nn, pitSide * (HALF + 8 + 9)));
        laneEdge.push(add(p, nn, pitSide * (HALF + 8 + 18)));
      }
      const per = Math.max(3, Math.floor((m * step * 2) / 24));
      for (let b = 0; b < per; b++) {
        const k = Math.round(-m + ((b + 0.5) * (2 * m)) / per);
        const { p, t, n: nn } = frame(c, (k + n) % n);
        boxes.push(quad(add(p, nn, pitSide * (HALF + 8 + 18 + 7)), t, nn, 20, 12));
        doors.push(quad(add(p, nn, pitSide * (HALF + 8 + 18 + 2.5)), t, nn, 14, 2.2));
      }
      const mid = frame(c, 0);
      const bld = quad(add(mid.p, mid.n, pitSide * (HALF + 8 + 18 + 24)), mid.t, mid.n, m * step * 2 + 10, 16);
      extras.push(
        { id: 'pitLane', kind: 'stroke', paths: [lane], color: '#6b6f77', widthMm: 18 },
        { id: 'pitEdge', kind: 'stroke', paths: [laneEdge], color: '#ffffff', widthMm: 1 },
        { id: 'pitBoxes', kind: 'fill', paths: boxes, color: '#dfe3e8' },
        { id: 'pitDoors', kind: 'fill', paths: doors, color: '#e63946' },
        { id: 'pitBuilding', kind: 'fill', paths: [bld], color: '#2a2f36' },
      );
      for (let k = -m; k <= m; k += 12) { const { p, n: nn } = frame(c, (k + n) % n); blockers.push({ c: add(p, nn, pitSide * 60), r: 38 }); }
      const standSide = -pitSide;
      if (cl[standSide] >= 30) {
        const lenS = Math.min(m * step * 2, 230);
        const mid2 = frame(c, 0);
        const base = quad(add(mid2.p, mid2.n, standSide * (HALF + 30)), mid2.t, mid2.n, lenS, 26);
        const seat = (off: number, col: number) => quad(add(mid2.p, mid2.n, standSide * (HALF + 30 + off)), mid2.t, mid2.n, lenS - 8, 5);
        extras.push(
          { id: 'standBase', kind: 'fill', paths: [base], color: '#2a2f36' },
          { id: 'standSeatsRed', kind: 'fill', paths: [seat(-8, 0), seat(8, 0)], color: '#e63946' },
          { id: 'standSeatsWhite', kind: 'fill', paths: [seat(0, 1)], color: '#f1f3f5' },
        );
        for (let k = -m; k <= m; k += 12) { const { p, n: nn } = frame(c, (k + n) % n); blockers.push({ c: add(p, nn, standSide * 55), r: 34 }); }
      }
    }
  }

  // ---- numbered corners
  const badges: Pt[][] = [], nums: { x: number; y: number; s: string; size: number }[] = [];
  // the number is the turn's own, so a badge with no room never renumbers the rest
  for (const [i, k] of turnMarks(c, s.turns).entries()) {
    const ok = (q: Pt) => inFp(q, 10) && nearest(q, c) >= HALF + 12 && !blockers.some((b) => Math.hypot(b.c[0] - q[0], b.c[1] - q[1]) < b.r + 8);
    // as close to its own bend as there is room, outside first, so it is clear which corner it numbers
    const q = [16, -16, 24, -24, 38, -38, 54].map((d) => outside(c, k, Math.sign(d) * (HALF + Math.abs(d)))).find(ok);
    if (!q) continue;
    badges.push(disc(q, 7.5, 16));
    nums.push({ x: q[0], y: q[1], s: String(i + 1), size: 9 });
    blockers.push({ c: q, r: 12 });
  }

  // ---- title on the emptiest patch of grass
  const title: { x: number; y: number; s: string; size: number }[] = [];
  if (meta.name) {
    const name = meta.name.toUpperCase();
    const w = Math.max(name.length * 14 * 0.66, 90), h = 30;
    let best: Pt | null = null, bestD = 0;
    for (let x = w / 2 + 8; x < fp.w - w / 2 - 8; x += 20) for (let y = h / 2 + 8; y < fp.h - h / 2 - 8; y += 20) {
      let d = Infinity;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) d = Math.min(d, nearest([x + (a * w) / 2, y + (b * h) / 2], c));
      for (const bl of blockers) d = Math.min(d, Math.hypot(bl.c[0] - x, bl.c[1] - y) - bl.r - w / 2 + 10);
      if (d > bestD) { bestD = d; best = [x, y]; }
    }
    if (best && bestD >= HALF + 18) {
      title.push({ x: best[0], y: best[1] - 6, s: name, size: 14 }, { x: best[0], y: best[1] + 8, s: `${meta.lengthKm.toFixed(1)} km`, size: 7 });
      blockers.push({ c: best, r: w / 2 + 6 });
    }
  }

  // ---- trees (never near the road, pit/stands, badges, title)
  const rand = rng(meta.id);
  const treeDark: Pt[][] = [], treeLight: Pt[][] = [], placed: Blocker[] = [];
  for (let attempt = 0; attempt < 900 && placed.length < 140; attempt++) {
    const q: Pt = [10 + rand() * (fp.w - 20), 10 + rand() * (fp.h - 20)];
    const r = 5 + rand() * 4;
    if (nearest(q, c) < HALF + 40 + r) continue;
    if (blockers.some((b) => Math.hypot(b.c[0] - q[0], b.c[1] - q[1]) < b.r + r)) continue;
    if (placed.some((b) => Math.hypot(b.c[0] - q[0], b.c[1] - q[1]) < b.r + r + 1.5)) continue;
    placed.push({ c: q, r });
    treeDark.push(disc(q, r, 12));
    treeLight.push(disc([q[0] - r * 0.25, q[1] - r * 0.3], r * 0.62, 10));
  }

  const stripes: Pt[][] = [];
  for (let y = 0, i = 0; y < fp.h; y += 70, i++) if (i % 2 === 1) stripes.push(stripe(fp, y, 70));

  return [
    { id: 'background', kind: 'fill', paths: [[[0, 0], [fp.w, 0], [fp.w, fp.h], [0, fp.h]]], color: '#6aba5f' },
    { id: 'mowing', kind: 'fill', paths: stripes, color: '#74c468' },
    { id: 'treeShadows', kind: 'fill', paths: treeDark.map((p) => p.map(([x, y]) => [x + 2, y + 2.5] as Pt)), color: '#4f9a47' },
    { id: 'trees', kind: 'fill', paths: treeDark, color: '#2f7d3a' },
    { id: 'treeTops', kind: 'fill', paths: treeLight, color: '#46a04d' },
    { id: 'gravel', kind: 'stroke', paths: gravel, color: '#e3cf9d', widthMm: 28 },
    { id: 'tyres', kind: 'stroke', paths: tyres, color: '#1d2025', widthMm: 5, dash: [3.6, 2.2] },
    { id: 'road', kind: 'stroke', closed: true, paths: [c], color: '#4a4d52', widthMm: ROAD_WIDTH_MM },
    { id: 'edgeLines', kind: 'stroke', closed: true, paths: [offsetClosed(c, HALF - 1.6), offsetClosed(c, -(HALF - 1.6))], color: '#f1f1f1', widthMm: 0.9 },
    { id: 'curbsBase', kind: 'stroke', paths: curbPaths, color: '#ffffff', widthMm: 6 },
    { id: 'curbs', kind: 'stroke', paths: curbPaths, color: '#d62828', widthMm: 6, dash: [6, 6] },
    { id: 'centerline', kind: 'stroke', closed: true, paths: [c], color: '#f5f5f5', widthMm: 1.1, dash: [8, 8] },
    ...sf.filter((l) => l.id === 'grid'),
    arrows(c, '#f5f5f5', sp),
    ...sf.filter((l) => l.id === 'startFinishBase' || l.id === 'startFinish'),
    ...extras,
    ...sf.filter((l) => l.id.startsWith('gantry')),
    { id: 'cornerBadges', kind: 'fill', paths: badges, color: '#14171b' },
    { id: 'cornerNumbers', kind: 'text', paths: [], texts: nums, color: '#ffffff' },
    { id: 'title', kind: 'text', paths: [], texts: title, color: 'rgba(255,255,255,0.92)' },
  ];
}
