import { describe, it, expect } from 'vitest';
import { simplifyTrack } from './simplify';
import { bounds } from './geometry';
import { MIN_RADIUS_MM } from './units';
import type { Pt, Track } from './types';

const mk = (id: string, centerline: Pt[]): Track => ({ id, name: id, country: 'XX', lengthKm: 1, centerline, closed: true, crossings: [] });
const ellipse = (a: number, b: number, n = 200): Pt[] =>
  Array.from({ length: n }, (_, i) => [a * Math.cos((2 * Math.PI * i) / n), b * Math.sin((2 * Math.PI * i) / n)] as Pt);
const figure8 = (a: number, n = 400): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const t = (2 * Math.PI * i) / n;
    const d = 1 + Math.sin(t) ** 2;
    return [(a * Math.cos(t)) / d, (a * Math.sin(t) * Math.cos(t)) / d] as Pt;
  });
const star = (n: number): Pt[] =>
  Array.from({ length: n * 2 }, (_, i) => {
    const r = i % 2 === 0 ? 1000 : 400;
    const t = (Math.PI * i) / n;
    return [r * Math.cos(t), r * Math.sin(t)] as Pt;
  });

describe('simplifyTrack', () => {
  it('oval at 1100x800 is feasible with radius >= the minimum', () => {
    const r = simplifyTrack(mk('oval', ellipse(1000, 800)), 1100, 800);
    expect(r.loss.feasible).toBe(true);
    expect(r.loss.tightestRadiusMm).toBeGreaterThanOrEqual(MIN_RADIUS_MM - 1);
  });
  it('20-corner star squeezed into 200x200 is infeasible', () => {
    const r = simplifyTrack(mk('star', star(20)), 200, 200);
    expect(r.loss.feasible).toBe(false);
    expect(['radius', 'length']).toContain(r.loss.reason);
  });
  it('figure-8 keeps exactly one crossing near the center', () => {
    const r = simplifyTrack(mk('f8', figure8(1000)), 1100, 800);
    const b = bounds(r.centerline);
    const cx = (b.minX + b.maxX) / 2, cy = (b.minY + b.maxY) / 2;
    expect(r.crossings).toHaveLength(1);
    expect(Math.hypot(r.crossings[0][0] - cx, r.crossings[0][1] - cy)).toBeLessThan(15);
  });
  it('3:1 elongated oval fits inside target, aspect preserved', () => {
    const r = simplifyTrack(mk('long', ellipse(3000, 1000)), 3000, 1000);
    const b = bounds(r.centerline);
    expect(b.minX).toBeGreaterThanOrEqual(0);
    expect(b.minY).toBeGreaterThanOrEqual(0);
    expect(b.maxX).toBeLessThanOrEqual(3000);
    expect(b.maxY).toBeLessThanOrEqual(1000);
    const ratio = (b.maxX - b.minX) / (b.maxY - b.minY);
    expect(ratio).toBeGreaterThan(2.7);
    expect(ratio).toBeLessThan(3.3);
  });
});

import { roadOverlapMm } from './simplify';
import { resample } from './geometry';

describe('roadOverlapMm', () => {
  it('is zero for a roomy loop', () => {
    const loop = resample([[0, 0], [600, 0], [600, 300], [0, 300]], 8);
    expect(roadOverlapMm(loop, [])).toBe(0);
  });
  it('flags a loop whose two sides are closer than a road width', () => {
    const thin = resample([[0, 0], [600, 0], [600, 30], [0, 30]], 8);
    expect(roadOverlapMm(thin, [])).toBeGreaterThan(200);
  });
  it('ignores the unavoidable overlap right at a crossing', () => {
    const bowtie = resample([[0, 0], [600, 400], [600, 0], [0, 400]], 8);
    expect(roadOverlapMm(bowtie, [[300, 200]])).toBe(0);
  });
});

import { findCrossings } from './simplify';

describe('findCrossings', () => {
  it('ignores a tiny local kink but keeps a real overpass', () => {
    const kinked = ellipse(1000, 800, 200);
    [kinked[50], kinked[51]] = [kinked[51], kinked[50]]; // local glitch: segments cross within a few points
    expect(findCrossings(kinked).length).toBeGreaterThanOrEqual(1);
    expect(findCrossings(kinked, 0.1)).toHaveLength(0);
    expect(findCrossings(figure8(1000), 0.1)).toHaveLength(1);
  });
});

import { violators, widenCorners } from './toyize';

describe('widenCorners', () => {
  it('fattens a hairpin too narrow to drive instead of losing its length', () => {
    const hairpin: Pt[] = [[0, 0], [300, 0], [300, 500], [340, 500], [340, 0], [640, 0], [640, -200], [0, -200]];
    expect(violators(hairpin, 40).length).toBeGreaterThan(0);
    const wide = widenCorners(hairpin, 40);
    expect(violators(wide, 40)).toHaveLength(0);
    expect(wide[2][1]).toBeGreaterThan(470);
    expect(wide[3][0] - wide[2][0]).toBeGreaterThanOrEqual(79);
  });
});
