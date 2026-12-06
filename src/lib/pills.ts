import { TRIM_MM } from './units';
import type { Pt } from './types';

export type Size = { w: number; h: number };
export type Rect = { x: number; y: number; w: number; h: number };
export type PillSizes = { label: Size; badge: Size; credit: Size };
export type PillPos = { x: number; y: number };

/** Road, edge lines, curbs and gravel reach about this far from the centreline. */
export const ROAD_CLEARANCE_MM = 32;
const TOP_LEFT_INSET = TRIM_MM + 3; // clear of the trim line, so the pill survives cutting
const FAR_INSET = TRIM_MM + 3; // the neighbour overlays only the last few mm, but stay well inside

function distPointRect(px: number, py: number, r: Rect): number {
  const dx = Math.max(r.x - px, 0, px - (r.x + r.w));
  const dy = Math.max(r.y - py, 0, py - (r.y + r.h));
  return Math.hypot(dx, dy);
}

/** Distance from the rectangle to the closed polyline `road` (0 if they touch). */
export function distToPath(r: Rect, road: Pt[]): number {
  let best = Infinity;
  const n = road.length;
  for (let i = 0; i < n; i++) {
    const a = road[i], b = road[(i + 1) % n];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(len / 4));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      best = Math.min(best, distPointRect(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, r));
    }
  }
  return best;
}

const overlap = (a: Rect, b: Rect) => !(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);

/**
 * Choose a corner for the sheet label, the "Printed with" badge and the map credit so they sit on grass, not road.
 * `road` is the track centreline in page-local mm. Each pill tries its preferred corner first.
 */
export function placePills(pageW: number, pageH: number, road: Pt[], sizes: PillSizes, clearance = ROAD_CLEARANCE_MM): Record<keyof PillSizes, PillPos> {
  const corners = (s: Size): Record<'TL' | 'TR' | 'BL' | 'BR', PillPos> => ({
    TL: { x: TOP_LEFT_INSET, y: TOP_LEFT_INSET },
    TR: { x: pageW - FAR_INSET - s.w, y: TOP_LEFT_INSET },
    BL: { x: TOP_LEFT_INSET, y: pageH - FAR_INSET - s.h },
    BR: { x: pageW - FAR_INSET - s.w, y: pageH - FAR_INSET - s.h },
  });
  const order: Record<keyof PillSizes, ('TL' | 'TR' | 'BL' | 'BR')[]> = {
    label: ['TL', 'TR', 'BL', 'BR'],
    badge: ['BR', 'BL', 'TR', 'TL'],
    credit: ['BL', 'BR', 'TL', 'TR'],
  };
  const placed: Rect[] = [];
  const out = {} as Record<keyof PillSizes, PillPos>;
  for (const key of ['badge', 'label', 'credit'] as const) {
    const s = sizes[key], c = corners(s);
    let best: PillPos | null = null, bestD = -1;
    for (const name of order[key]) {
      const pos = c[name];
      const rect = { ...pos, ...s };
      if (placed.some((p) => overlap(p, rect))) continue;
      const d = road.length ? distToPath(rect, road) : Infinity;
      if (d >= clearance) { best = pos; break; }
      if (d > bestD) { best = pos; bestD = d; }
    }
    best ??= c[order[key][0]];
    out[key] = best;
    placed.push({ ...best, ...s });
  }
  return out;
}
