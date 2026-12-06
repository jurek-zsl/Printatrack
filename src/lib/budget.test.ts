import { describe, it, expect } from 'vitest';
import { chooseGrid, gridFootprintMm, evaluateSize, DEFAULT_SHEETS, MIN_DRIVABLE_ROAD_MM } from './budget';
import type { Pt, Track } from './types';

const mk = (centerline: Pt[]): Track => ({ id: 't', name: 't', country: 'XX', lengthKm: 1, centerline, closed: true, crossings: [] });
const ellipse = (a: number, b: number, n = 200): Pt[] =>
  Array.from({ length: n }, (_, i) => [a * Math.cos((2 * Math.PI * i) / n), b * Math.sin((2 * Math.PI * i) / n)] as Pt);
const star = (n: number): Pt[] =>
  Array.from({ length: n * 2 }, (_, i) => {
    const r = i % 2 === 0 ? 1000 : 400;
    const t = (Math.PI * i) / n;
    return [r * Math.cos(t), r * Math.sin(t)] as Pt;
  });

describe('budget', () => {
  it('default 10 A4 sheets for an oval is ok', () => {
    expect(evaluateSize(mk(ellipse(1000, 800)), DEFAULT_SHEETS, 'A4').verdict).toBe('ok');
  });
  it('very few sheets warns', () => {
    const r = evaluateSize(mk(ellipse(1000, 800)), 5, 'A4');
    expect(r.verdict).toBe('warn');
    expect(r.messages.join(' ')).toMatch(/\d+ corner/);
    expect(evaluateSize(mk(ellipse(1000, 800)), 5, 'A4').verdict).toBe('warn');
    expect(evaluateSize(mk(ellipse(1000, 800)), 6, 'A4').verdict).toBe('ok');
  });
  it('40 sheets warns with floor size in cm', () => {
    const r = evaluateSize(mk(ellipse(1000, 800)), 40, 'A4');
    expect(r.verdict).toBe('warn');
    expect(r.messages.join(' ')).toMatch(/\d+ × \d+ cm/);
  });
  it('infeasible star blocks', () => {
    expect(evaluateSize(mk(star(20)), 1, 'A4').verdict).toBe('block');
  });
  it('chooseGrid follows aspect and stays within budget', () => {
    const g = chooseGrid(3, 14, 'A4');
    expect(g.cols * g.rows).toBeLessThanOrEqual(14);
    expect(g.cols / g.rows).toBeGreaterThan(2);
  });
  it('Letter footprint differs from A4', () => {
    const g = { cols: 4, rows: 3, orientation: 'landscape' as const };
    expect(gridFootprintMm(g, 'Letter')).not.toEqual(gridFootprintMm(g, 'A4'));
  });
  it('road width defaults to 50 mm and scales the track with it', () => {
    const t = mk(ellipse(1000, 800));
    expect(evaluateSize(t, DEFAULT_SHEETS, 'A4').roadWidthMm).toBe(50);
    expect(evaluateSize(t, DEFAULT_SHEETS, 'A4', 100).scale).toBe(2);
  });
  it('a wider road on the same mat is harder: 5 lanes on 10 sheets blocks or warns, 2 lanes on 40 sheets is fine', () => {
    const t = mk(ellipse(1000, 800));
    expect(evaluateSize(t, 10, 'A4', 210).verdict).not.toBe('ok');
    expect(evaluateSize(t, 40, 'A4', 90).simplified.loss.feasible).toBe(true);
  });
  it('a thin road keeps more of the circuit than a 50 mm one on the same mat', () => {
    const t = mk(star(8));
    const thin = evaluateSize(t, 4, 'A4', 20).simplified.loss.cornersDropped;
    const normal = evaluateSize(t, 4, 'A4', 50).simplified.loss.cornersDropped;
    expect(thin).toBeLessThanOrEqual(normal);
  });
  it('a road thinner than a car warns that it is for wall art only', () => {
    const r = evaluateSize(mk(ellipse(1000, 800)), DEFAULT_SHEETS, 'A4', MIN_DRIVABLE_ROAD_MM - 10);
    expect(r.verdict).toBe('warn');
    expect(r.messages.join(' ')).toMatch(/narrower than a 1:64 car/i);
  });
  it('messages report radii in real mm', () => {
    const r = evaluateSize(mk(star(20)), 1, 'A4', 100);
    expect(r.verdict).toBe('block');
    expect(r.messages.join(' ')).toMatch(/at least 80 mm/);
  });
  it('a 20 mm road is drivable for 1:160 cars but only wall art for 1:64', () => {
    const t = mk(ellipse(1000, 800));
    expect(evaluateSize(t, DEFAULT_SHEETS, 'A4', 20, '1:64').messages.join(' ')).toMatch(/narrower than a 1:64 car/);
    expect(evaluateSize(t, DEFAULT_SHEETS, 'A4', 20, '1:160').messages.join(' ')).not.toMatch(/narrower than/);
  });
});
