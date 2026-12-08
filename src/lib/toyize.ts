import type { Pt } from './types';

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const THETA_MIN = 0.02; // rad; below this a vertex is effectively straight
const SHARP = 1.9; // rad (~109°): corners sharper than this get split into two gentler ones
const R_PREF_FACTOR = 2.5; // preferred arc radius = this × the minimum

function distToSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Closed-loop Douglas–Peucker: keeps only the points that matter at tolerance eps (mm). */
export function douglasPeuckerClosed(pts: Pt[], eps: number): Pt[] {
  const n = pts.length;
  let far = 0, fd = -1;
  for (let i = 1; i < n; i++) { const d = dist(pts[0], pts[i]); if (d > fd) { fd = d; far = i; } }
  const keep = new Array<boolean>(n).fill(false);
  keep[0] = keep[far] = true;
  const rec = (a: number, b: number) => {
    let idx = -1, md = eps;
    for (let i = a + 1; i < b; i++) { const d = distToSeg(pts[i % n], pts[a % n], pts[b % n]); if (d > md) { md = d; idx = i; } }
    if (idx >= 0) { keep[idx % n] = true; rec(a, idx); rec(idx, b); }
  };
  rec(0, far);
  rec(far, n);
  return pts.filter((_, i) => keep[i]);
}

export function turnAngle(prev: Pt, cur: Pt, next: Pt): number {
  const ux = cur[0] - prev[0], uy = cur[1] - prev[1], vx = next[0] - cur[0], vy = next[1] - cur[1];
  return Math.atan2(Math.abs(ux * vy - uy * vx), ux * vx + uy * vy);
}

function room(poly: Pt[], i: number): number {
  const n = poly.length;
  return 0.5 * Math.min(dist(poly[(i - 1 + n) % n], poly[i]), dist(poly[i], poly[(i + 1) % n]));
}

/** Indices of corners that cannot be rounded with an arc of at least minR inside their edges. */
export function violators(poly: Pt[], minR: number): number[] {
  const n = poly.length;
  const bad: number[] = [];
  for (let i = 0; i < n; i++) {
    const th = turnAngle(poly[(i - 1 + n) % n], poly[i], poly[(i + 1) % n]);
    if (th > THETA_MIN && room(poly, i) < minR * Math.tan(th / 2) - 1e-9) bad.push(i);
  }
  return bad;
}

/**
 * Make room for tight corners by widening them instead of deleting them: any edge too short for the arcs at its
 * ends is stretched (a narrow hairpin fattens), while a weak pull keeps every corner near where it really is.
 */
export function widenCorners(poly: Pt[], minR: number, { spare = 2.15, release = false } = {}, rounds = 200): Pt[] {
  const n = poly.length;
  const p = poly.map((v): Pt => [v[0], v[1]]);
  const arc = (i: number) => minR * Math.tan(Math.min(turnAngle(p[(i - 1 + n) % n], p[i], p[(i + 1) % n]), SHARP) / 2);
  for (let round = 0; round < rounds; round++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const need = spare * Math.max(arc(i), arc(j)); // 2 is enough; the extra offsets the pull back
      const len = dist(p[i], p[j]);
      if (len >= need || len === 0) continue;
      moved = true;
      const push = ((need - len) / len) * 0.25;
      const dx = (p[j][0] - p[i][0]) * push, dy = (p[j][1] - p[i][1]) * push;
      p[i] = [p[i][0] - dx, p[i][1] - dy];
      p[j] = [p[j][0] + dx, p[j][1] + dy];
    }
    if (!moved) break;
    if (release && round >= rounds / 2) continue; // let go and only widen
    for (let i = 0; i < n; i++) p[i] = [p[i][0] + (poly[i][0] - p[i][0]) * 0.03, p[i][1] + (poly[i][1] - p[i][1]) * 0.03];
  }
  return p;
}

/** Replace very sharp corners (hairpins) by two gentler ones when the edges are long enough. */
export function splitSharp(poly: Pt[], minR: number): Pt[] {
  const n = poly.length;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = poly[(i - 1 + n) % n], v = poly[i], b = poly[(i + 1) % n];
    const th = turnAngle(a, v, b);
    const lin = dist(a, v), lout = dist(v, b);
    const s = Math.min(0.5 * lin, 0.5 * lout, 1.4 * minR);
    if (th > SHARP && s >= 0.8 * minR) {
      out.push([v[0] - ((v[0] - a[0]) / lin) * s, v[1] - ((v[1] - a[1]) / lin) * s]);
      out.push([v[0] + ((b[0] - v[0]) / lout) * s, v[1] + ((b[1] - v[1]) / lout) * s]);
    } else out.push(v);
  }
  return out;
}

/** Round every corner with a circular arc (radius ≥ minR where feasible). Returns the path and the tightest radius used. */
export function filletPath(poly: Pt[], minR: number): { path: Pt[]; tightest: number } {
  const n = poly.length;
  const rPref = minR * R_PREF_FACTOR;
  const path: Pt[] = [];
  let tightest = Infinity;
  for (let i = 0; i < n; i++) {
    const a = poly[(i - 1 + n) % n], v = poly[i], b = poly[(i + 1) % n];
    const th = turnAngle(a, v, b);
    if (th <= THETA_MIN) { path.push(v); continue; }
    const tanH = Math.tan(th / 2);
    const t = Math.min(rPref * tanH, room(poly, i));
    const r = t / tanH;
    tightest = Math.min(tightest, r);
    const lin = dist(a, v), lout = dist(v, b);
    const ux = (v[0] - a[0]) / lin, uy = (v[1] - a[1]) / lin;
    const vx = (b[0] - v[0]) / lout, vy = (b[1] - v[1]) / lout;
    const s = Math.sign(ux * vy - uy * vx) || 1; // +1 left turn
    const t1: Pt = [v[0] - ux * t, v[1] - uy * t];
    const c: Pt = [t1[0] - s * uy * r, t1[1] + s * ux * r];
    const a0x = t1[0] - c[0], a0y = t1[1] - c[1];
    const steps = Math.max(2, Math.ceil((th * r) / 6));
    for (let k = 0; k <= steps; k++) {
      const phi = s * (k / steps) * th;
      path.push([c[0] + a0x * Math.cos(phi) - a0y * Math.sin(phi), c[1] + a0x * Math.sin(phi) + a0y * Math.cos(phi)]);
    }
  }
  return { path, tightest };
}
