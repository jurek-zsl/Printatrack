import { offsetClosed } from '../geometry';
import type { Layer } from '../scene';
import type { SimplifyResult } from '../simplify';
import type { Pt } from '../types';
import { HALF, arrows, corners, disc, frame, nearest, outside, startFinish, startOnStraight, type Meta } from './dress';

/** Ink-saver: white page, thin black line art, start line, arrows and numbered corners. */
export function monoLayers(s: SimplifyResult, fp: { w: number; h: number }, meta: Meta): Layer[] {
  const { path: c, halfRunMm } = startOnStraight(s.centerline);
  const sf = startFinish(c, halfRunMm, { dark: '#111111', light: '#ffffff' });
  const { p: sp } = frame(c, 0);
  const rings: Pt[][] = [], nums: { x: number; y: number; s: string; size: number }[] = [];
  let num = 0;
  for (const k of corners(c)) {
    const ok = (q: Pt) => q[0] > 10 && q[0] < fp.w - 10 && q[1] > 10 && q[1] < fp.h - 10 && nearest(q, c) >= HALF + 9;
    let q = outside(c, k, HALF + 22);
    if (!ok(q)) q = outside(c, k, -(HALF + 22));
    if (!ok(q)) continue;
    num++;
    rings.push([...disc(q, 7, 16), disc(q, 7, 16)[0]]);
    nums.push({ x: q[0], y: q[1], s: String(num), size: 8.5 });
  }
  return [
    { id: 'background', kind: 'fill', paths: [[[0, 0], [fp.w, 0], [fp.w, fp.h], [0, fp.h]]], color: '#ffffff' },
    { id: 'edges', kind: 'stroke', closed: true, paths: [offsetClosed(c, HALF), offsetClosed(c, -HALF)], color: '#111111', widthMm: 1.2 },
    { id: 'centerline', kind: 'stroke', closed: true, paths: [c], color: '#111111', widthMm: 0.5, dash: [6, 6] },
    arrows(c, '#111111', sp),
    ...sf.filter((l) => l.id === 'grid' || l.id === 'startFinishBase' || l.id === 'startFinish'),
    { id: 'cornerRings', kind: 'stroke', paths: rings, color: '#111111', widthMm: 0.8 },
    { id: 'cornerNumbers', kind: 'text', paths: [], texts: nums, color: '#111111' },
    ...(meta.name ? [{ id: 'title', kind: 'text' as const, paths: [], texts: [{ x: fp.w / 2, y: fp.h - 14, s: `${meta.name.toUpperCase()}  ·  ${meta.lengthKm.toFixed(1)} km`, size: 8 }], color: '#111111' }] : []),
  ];
}
