import { describe, it, expect } from 'vitest';
import { chooseGrid, gridFootprintMm, evaluateSize, DEFAULT_SHEETS } from './budget';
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
});
