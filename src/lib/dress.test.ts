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

describe('real start line and official turns', () => {
  // ellipse in source order: start at the bottom (index 50), turns at right, top, left
  const track = (): Track => ({ ...mk(ellipse(1000, 450)), start: [0, 450], turns: [[-1000, 0], [0, -450], [1000, 0]] });
  const build = (theme: 'color' | 'mono') => { const r = simplifyTrack(track(), FP.w, FP.h); return { r, s: buildScene(r, theme, FP, meta) }; };
  const centre = (l: { paths: Pt[][] }) => { const all = l.paths.flat(); return [all.reduce((a, p) => a + p[0], 0) / all.length, all.reduce((a, p) => a + p[1], 0) / all.length]; };

  for (const theme of ['color', 'mono'] as const) {
    it(`${theme}: puts the chequered line at the start point, not on the longest straight`, () => {
      const { r, s } = build(theme);
      const [x, y] = centre(layer(s, 'startFinish')!);
      expect(Math.hypot(x - r.start![0], y - r.start![1])).toBeLessThan(15);
    });
    it(`${theme}: numbers exactly the official turns, in order, next to their positions`, () => {
      const { r, s } = build(theme);
      const texts = layer(s, 'cornerNumbers')!.texts!;
      expect(texts.map((t) => t.s)).toEqual(['1', '2', '3']);
      texts.forEach((t, i) => expect(Math.hypot(t.x - r.turns![i][0], t.y - r.turns![i][1])).toBeLessThan(130));
    });
  }
  it('arrows point the way the source points run', () => {
    const { r, s } = build('color');
    const mid: Pt = [FP.w / 2, FP.h / 2];
    // source ellipse runs clockwise on screen (y down), so every arrow tip leads its tail clockwise
    for (const [l, tip, rr] of layer(s, 'arrows')!.paths) {
      const tail: Pt = [(l[0] + rr[0]) / 2, (l[1] + rr[1]) / 2];
      const cross = (tail[0] - mid[0]) * (tip[1] - tail[1]) - (tail[1] - mid[1]) * (tip[0] - tail[0]);
      expect(cross).toBeGreaterThan(0);
    }
    expect(r.start).toBeTruthy();
  });
});
