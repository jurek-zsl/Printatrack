import { cornerRuns, offsetClosed } from '../geometry';
import { ROAD_WIDTH_MM } from '../units';
import type { Layer } from '../scene';
import type { SimplifyResult } from '../simplify';

const CURB_RADIUS_MM = 400;

/** Full colour: grass, gravel traps, asphalt, red/white curbs, dashed centre line, chequered start. */
export function colorLayers(s: SimplifyResult, fp: { w: number; h: number }): Layer[] {
  const half = ROAD_WIDTH_MM / 2;
  const c = s.centerline;
  const runs = cornerRuns(c, CURB_RADIUS_MM);
  const left = offsetClosed(c, half + 3), right = offsetClosed(c, -(half + 3));
  const curbPaths = runs.flatMap((r) => [r.map((i) => left[i]), r.map((i) => right[i])]);
  const gravelPaths = runs.map((r) => r.map((i) => c[i]));
  const a = c[0], b = c[1];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
  const line: [number, number][] = [[a[0] + nx * half, a[1] + ny * half], [a[0] - nx * half, a[1] - ny * half]];
  return [
    { id: 'background', kind: 'fill', paths: [[[0, 0], [fp.w, 0], [fp.w, fp.h], [0, fp.h]]], color: '#7bc96f' },
    { id: 'gravel', kind: 'stroke', paths: gravelPaths, color: '#e6d3a3', widthMm: ROAD_WIDTH_MM + 50 },
    { id: 'road', kind: 'stroke', closed: true, paths: [c], color: '#4a4d52', widthMm: ROAD_WIDTH_MM },
    { id: 'curbsBase', kind: 'stroke', paths: curbPaths, color: '#ffffff', widthMm: 6 },
    { id: 'curbs', kind: 'stroke', paths: curbPaths, color: '#d62828', widthMm: 6, dash: [6, 6] },
    { id: 'centerline', kind: 'stroke', closed: true, paths: [c], color: '#f5f5f5', widthMm: 1.2, dash: [8, 8] },
    { id: 'startLineBase', kind: 'stroke', paths: [line], color: '#ffffff', widthMm: 7 },
    { id: 'startLine', kind: 'stroke', paths: [line], color: '#111111', widthMm: 7, dash: [3.5, 3.5] },
  ];
}
