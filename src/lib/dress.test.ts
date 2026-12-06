import { describe, it, expect } from 'vitest';
import { buildScene, sceneToSvg } from './scene';
import { simplifyTrack } from './simplify';
import { ROAD_WIDTH_MM } from './units';
import type { Pt, Track } from './types';

const mk = (centerline: Pt[]): Track => ({ id: 'oval', name: 'Test Ring', country: 'XX', lengthKm: 4.2, centerline, closed: true, crossings: [] });
const ellipse = (a: number, b: number, n = 200): Pt[] =>
  Array.from({ length: n }, (_, i) => [a * Math.cos((2 * Math.PI * i) / n), b * Math.sin((2 * Math.PI * i) / n)] as Pt);
const FP = { w: 1100, h: 800 };
const simp = () => simplifyTrack(mk(ellipse(1000, 450)), FP.w, FP.h);
const meta = { id: 'oval', name: 'Test Ring', lengthKm: 4.2 };
const layer = (scene: ReturnType<typeof buildScene>, id: string) => scene.layers.find((l) => l.id === id);

describe('track dressing', () => {
  it('color scene has a chequered start/finish line and a gantry', () => {
    const s = buildScene(simp(), 'color', FP, meta);
    expect(layer(s, 'startFinish')!.paths.length).toBeGreaterThanOrEqual(10);
    expect(layer(s, 'gantry')).toBeTruthy();
  });
  it('mono scene also has a start/finish line', () => {
    const s = buildScene(simp(), 'mono', FP, meta);
    expect(layer(s, 'startFinish')!.paths.length).toBeGreaterThanOrEqual(10);
  });
  it('has direction arrows and numbered corners', () => {
    const s = buildScene(simp(), 'color', FP, meta);
    expect(layer(s, 'arrows')!.paths.length).toBeGreaterThan(2);
    const nums = layer(s, 'cornerNumbers')!;
    expect(nums.kind).toBe('text');
    expect(nums.texts!.length).toBeGreaterThanOrEqual(2);
    expect(nums.texts![0].s).toBe('1');
  });
  it('shows the circuit name and length as text', () => {
    const s = buildScene(simp(), 'color', FP, meta);
    const title = layer(s, 'title');
    expect(title?.texts?.map((t) => t.s).join(' ')).toMatch(/TEST RING/);
    expect(title?.texts?.map((t) => t.s).join(' ')).toMatch(/4\.2 km/);
  });
  it('trees never sit on the road', () => {
    const r = simp();
    const s = buildScene(r, 'color', FP, meta);
    const trees = layer(s, 'trees')!;
    expect(trees.paths.length).toBeGreaterThan(10);
    for (const poly of trees.paths) {
      const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
      const d = Math.min(...r.centerline.map((c) => Math.hypot(c[0] - cx, c[1] - cy)));
      expect(d).toBeGreaterThan(ROAD_WIDTH_MM / 2 + 25);
    }
  });
  it('dressing is deterministic per track', () => {
    const a = sceneToSvg(buildScene(simp(), 'color', FP, meta));
    const b = sceneToSvg(buildScene(simp(), 'color', FP, meta));
    expect(a).toBe(b);
  });
  it('svg contains text for labels', () => {
    expect(sceneToSvg(buildScene(simp(), 'color', FP, meta))).toContain('<text');
  });
});
