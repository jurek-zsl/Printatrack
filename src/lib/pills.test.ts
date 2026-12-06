import { describe, it, expect } from 'vitest';
import { placePills, distToPath } from './pills';
import type { Pt } from './types';

const sizes = { label: { w: 30, h: 7 }, badge: { w: 50, h: 7 }, credit: { w: 55, h: 6 } };

describe('placePills', () => {
  it('uses the preferred corners when the road is far away', () => {
    const road: Pt[] = [[100, 100], [110, 100]];
    const p = placePills(297, 210, road, sizes);
    expect(p.label.x).toBeLessThan(40); expect(p.label.y).toBeLessThan(40); // top-left
    expect(p.badge.x).toBeGreaterThan(200); expect(p.badge.y).toBeGreaterThan(150); // bottom-right
    expect(p.credit.x).toBeLessThan(40); expect(p.credit.y).toBeGreaterThan(150); // bottom-left
  });
  it('moves a pill off a road running through its preferred corner', () => {
    const road: Pt[] = [[0, 0], [60, 0], [60, 30], [0, 30]]; // wraps the top-left corner
    const p = placePills(297, 210, road, sizes);
    expect(distToPath({ x: p.label.x, y: p.label.y, ...sizes.label }, road)).toBeGreaterThan(25);
    expect(p.label.x).toBeGreaterThan(100); // went to the top-right instead
  });
  it('never overlaps the three pills with each other', () => {
    const road: Pt[] = [[0, 0], [297, 210]];
    const p = placePills(297, 210, road, sizes);
    const r = (k: 'label' | 'badge' | 'credit') => ({ ...p[k], ...sizes[k] });
    for (const [a, b] of [['label', 'badge'], ['label', 'credit'], ['badge', 'credit']] as const) {
      const A = r(a), B = r(b);
      expect(A.x + A.w <= B.x || B.x + B.w <= A.x || A.y + A.h <= B.y || B.y + B.h <= A.y).toBe(true);
    }
  });
  it('keeps bottom and right pills above the cut guide', () => {
    const p = placePills(297, 210, [[148, 105]], sizes);
    expect(p.badge.y + sizes.badge.h).toBeLessThanOrEqual(210 - 12);
    expect(p.badge.x + sizes.badge.w).toBeLessThanOrEqual(297 - 6);
  });
});
