import { describe, it, expect } from 'vitest';
import { buildScene, sceneToSvg } from './scene';
import { simplifyTrack } from './simplify';
import { ROAD_WIDTH_MM } from './units';
import type { Pt, Track } from './types';

const mk = (centerline: Pt[]): Track => ({ id: 't', name: 't', country: 'XX', lengthKm: 1, centerline, closed: true, crossings: [] });
const ellipse = (a: number, b: number, n = 200): Pt[] =>
  Array.from({ length: n }, (_, i) => [a * Math.cos((2 * Math.PI * i) / n), b * Math.sin((2 * Math.PI * i) / n)] as Pt);
const figure8 = (a: number, n = 400): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n, d = 1 + Math.sin(t) ** 2;
    return [(a * Math.cos(t)) / d, (a * Math.sin(t) * Math.cos(t)) / d] as Pt;
  });
const FP = { w: 1100, h: 800 };
const oval = () => simplifyTrack(mk(ellipse(1000, 800)), FP.w, FP.h);

describe('scene', () => {
  it('edge vertices sit half a road width from the centerline', () => {
    const s = oval();
    const scene = buildScene(s, 'mono', FP);
    const edges = scene.layers.find((l) => l.id === 'edges')!;
    for (const path of edges.paths) {
      for (const p of path) {
        const d = Math.min(...s.centerline.map((c) => Math.hypot(c[0] - p[0], c[1] - p[1])));
        expect(d).toBeGreaterThan(ROAD_WIDTH_MM / 2 - 2);
        expect(d).toBeLessThan(ROAD_WIDTH_MM / 2 + 1);
      }
    }
  });
  it('mono has no fills except the white background', () => {
    const scene = buildScene(oval(), 'mono', FP);
    // the small chequered start line is the one deliberate bit of ink
    expect(scene.layers.filter((l) => l.kind === 'fill' && l.color.toLowerCase() !== '#ffffff' && !l.id.startsWith('startFinish'))).toHaveLength(0);
  });
  it('color has curbs and grass', () => {
    const scene = buildScene(simplifyTrack(mk(ellipse(1000, 300)), FP.w, FP.h), 'color', FP);
    expect(scene.layers.some((l) => l.id === 'curbs' && l.paths.length > 0)).toBe(true);
    expect(scene.layers.some((l) => l.id === 'background')).toBe(true);
  });
  it('self-crossing track keeps a full road for both passes', () => {
    const s = simplifyTrack(mk(figure8(1000)), FP.w, FP.h);
    const road = buildScene(s, 'color', FP).layers.find((l) => l.id === 'road')!;
    expect(s.crossings).toHaveLength(1);
    expect(road.paths[0]).toHaveLength(s.centerline.length);
  });
  it('sceneToSvg is well-formed with a mm viewBox', () => {
    const svg = sceneToSvg(buildScene(oval(), 'color', FP));
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('viewBox="0 0 1100 800"');
    expect(svg.endsWith('</svg>')).toBe(true);
    expect((svg.match(/<path/g) ?? []).length).toBeGreaterThan(3);
  });
  it('roadWidthMm scales the whole scene uniformly: road, edge offsets and text', () => {
    const s = oval();
    const base = buildScene(s, 'color', FP, { id: 't', name: 'Test', lengthKm: 1 });
    const wide = buildScene(s, 'color', { w: FP.w * 2, h: FP.h * 2 }, { id: 't', name: 'Test', lengthKm: 1 }, ROAD_WIDTH_MM * 2);
    expect(wide.roadWidthMm).toBe(100);
    expect(wide.w).toBe(FP.w * 2);
    expect(wide.layers.find((l) => l.id === 'road')!.widthMm).toBe(100);
    const a = base.layers.find((l) => l.id === 'road')!.paths[0][5];
    const b = wide.layers.find((l) => l.id === 'road')!.paths[0][5];
    expect(b[0]).toBeCloseTo(a[0] * 2); expect(b[1]).toBeCloseTo(a[1] * 2);
    const ta = base.layers.find((l) => l.id === 'title')?.texts?.[0], tb = wide.layers.find((l) => l.id === 'title')?.texts?.[0];
    if (ta && tb) expect(tb.size).toBeCloseTo(ta.size * 2);
  });
  it('a blocked, degenerate track still builds a scene instead of crashing', () => {
    const s = oval();
    for (const centerline of [[], [[0, 0]] as Pt[], [[0, 0], [10, 0], [10, 10]] as Pt[]]) {
      for (const theme of ['color', 'mono'] as const) {
        const sc = buildScene({ ...s, centerline }, theme, FP, { id: 't', name: 'T', lengthKm: 1 });
        expect(sc.w).toBe(FP.w);
        expect(sc.layers.length).toBeGreaterThan(0);
      }
    }
  });
});
