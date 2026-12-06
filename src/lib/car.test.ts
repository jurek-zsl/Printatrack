import { describe, it, expect } from 'vitest';
import { makeRoute, cornerSpeedFactor, CAR_LENGTH_MM, CAR_WIDTH_MM } from './car';
import { ROAD_WIDTH_MM } from './units';
import type { Pt } from './types';

const square: Pt[] = [[0, 0], [100, 0], [100, 100], [0, 100]];

describe('car route', () => {
  it('a 1:64 die-cast car fits inside the 50 mm road', () => {
    expect(CAR_WIDTH_MM).toBeLessThan(ROAD_WIDTH_MM);
    expect(CAR_LENGTH_MM).toBeGreaterThan(60);
  });
  it('walks the closed path and reports heading', () => {
    const r = makeRoute(square);
    expect(r.total).toBe(400);
    const a = r.at(50);
    expect(a.x).toBeCloseTo(50); expect(a.y).toBeCloseTo(0); expect(a.angle).toBeCloseTo(0);
    const b = r.at(150);
    expect(b.x).toBeCloseTo(100); expect(b.y).toBeCloseTo(50); expect(b.angle).toBeCloseTo(90);
  });
  it('wraps around the lap', () => {
    const r = makeRoute(square);
    expect(r.at(450).x).toBeCloseTo(r.at(50).x);
    expect(r.at(-50).y).toBeCloseTo(r.at(350).y);
  });
  it('slows for tight corners and flies down straights', () => {
    expect(cornerSpeedFactor(Infinity)).toBe(1);
    expect(cornerSpeedFactor(400)).toBe(1);
    expect(cornerSpeedFactor(60)).toBeLessThan(cornerSpeedFactor(150));
    expect(cornerSpeedFactor(1)).toBeGreaterThanOrEqual(0.3);
  });
  it('reports the local corner radius along the route', () => {
    const circle: Pt[] = Array.from({ length: 72 }, (_, i) => [100 * Math.cos((i * Math.PI) / 36), 100 * Math.sin((i * Math.PI) / 36)] as Pt);
    const r = makeRoute(circle);
    expect(r.radiusAt(100)).toBeGreaterThan(90);
    expect(r.radiusAt(100)).toBeLessThan(110);
    const line: Pt[] = [...Array.from({ length: 20 }, (_, i) => [i * 10, 0] as Pt), [200, 0], [200, 5]];
    expect(makeRoute(line).radiusAt(80)).toBe(Infinity);
  });
});
