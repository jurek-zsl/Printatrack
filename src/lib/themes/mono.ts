import { offsetClosed } from '../geometry';
import { ROAD_WIDTH_MM } from '../units';
import type { Layer } from '../scene';
import type { SimplifyResult } from '../simplify';

/** Ink-saver: white page, thin black line art only. */
export function monoLayers(s: SimplifyResult, fp: { w: number; h: number }): Layer[] {
  const half = ROAD_WIDTH_MM / 2;
  const c = s.centerline;
  const a = c[0], b = c[1];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
  return [
    { id: 'background', kind: 'fill', paths: [[[0, 0], [fp.w, 0], [fp.w, fp.h], [0, fp.h]]], color: '#ffffff' },
    { id: 'edges', kind: 'stroke', closed: true, paths: [offsetClosed(c, half), offsetClosed(c, -half)], color: '#111111', widthMm: 1.2 },
    { id: 'centerline', kind: 'stroke', closed: true, paths: [c], color: '#111111', widthMm: 0.5, dash: [6, 6] },
    { id: 'startLine', kind: 'stroke', paths: [[[a[0] + nx * half, a[1] + ny * half], [a[0] - nx * half, a[1] - ny * half]]], color: '#111111', widthMm: 3 },
  ];
}
