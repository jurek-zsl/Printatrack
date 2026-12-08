/**
 * Adds racing direction, start line and official turns to public/tracks/*.json, using OSM data cached in OSM_DIR
 * (one <id>.json of Overpass `out geom` elements per circuit) and MultiViewer data in .cache/mv. Safe to re-run.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { FACTS } from './circuit-facts';
import { MV_CIRCUITS, alignTrace, cornerPoints, type MvCorner } from './multiviewer';
import { TRACKS } from './tracks.config';
import { despike, findTurns, project, signedArea, splice, startAt } from './turns';
import { length } from '../src/lib/geometry';
import type { Pt } from '../src/lib/types';

type LL = { lat: number; lon: number };
type El = { id?: number; type: string; tags?: Record<string, string>; geometry?: LL[]; lat?: number; lon?: number; members?: { type: string; role: string; geometry?: LL[]; lat?: number; lon?: number }[] };

const DIR = process.env.OSM_DIR ?? '.cache/osm';
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const nearestIndex = (p: Pt, pts: Pt[]) => pts.reduce((best, q, i) => (dist(p, q) < dist(p, pts[best]) ? i : best), 0);
const isPit = (t?: Record<string, string>) => /pit|ピット/i.test(`${t?.name ?? ''} ${t?.service ?? ''} ${t?.raceway ?? ''}`);

/** Project OSM coordinates into the track file's local metres by matching the track's own nodes. */
function aligner(elements: El[], line: Pt[]): (g: LL) => Pt {
  const all: LL[] = elements.flatMap((e) => [...(e.geometry ?? []), ...(e.members ?? []).flatMap((m) => m.geometry ?? [])]);
  const lat0 = all.reduce((a, p) => a + p.lat, 0) / all.length;
  const lon0 = all.reduce((a, p) => a + p.lon, 0) / all.length;
  const flat = (p: LL): Pt => [(p.lon - lon0) * Math.cos((lat0 * Math.PI) / 180) * 111320, -(p.lat - lat0) * 110574];
  const nodes = all.map(flat);
  const grid = new Set(nodes.map(([x, y]) => `${Math.round(x / 3)},${Math.round(y / 3)}`));
  const has = (x: number, y: number) => {
    const cx = Math.round(x / 3), cy = Math.round(y / 3);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (grid.has(`${cx + a},${cy + b}`)) return true;
    return false;
  };
  const samples = Array.from({ length: 40 }, (_, i) => line[Math.floor((i * line.length) / 40)]);
  let best: Pt = [0, 0], score = 0;
  for (const s of samples.filter((_, i) => i % 5 === 0)) {
    for (const node of nodes) {
      const off: Pt = [node[0] - s[0], node[1] - s[1]];
      let hit = 0;
      for (const q of samples) if (has(q[0] + off[0], q[1] + off[1])) hit++;
      if (hit > score) { score = hit; best = off; }
    }
    if (score >= 36) break;
  }
  if (score < 24) throw new Error(`could not align OSM data (${score}/40)`);
  return (g) => { const p = flat(g); return [p[0] - best[0], p[1] - best[1]]; };
}

/** Metres of one-way raceway agreeing (+) or disagreeing (-) with the current point order. */
function onewayVote(elements: El[], line: Pt[], to: (g: LL) => Pt): number {
  const n = line.length;
  let vote = 0;
  for (const e of elements) {
    const way = e.tags?.oneway;
    if (e.type !== 'way' || !e.geometry || !way || way === 'no' || isPit(e.tags)) continue;
    const pts = e.geometry.map(to);
    for (let i = 1; i < pts.length; i++) {
      const a = nearestIndex(pts[i - 1], line), b = nearestIndex(pts[i], line);
      if (a === b || dist(pts[i - 1], line[a]) > 4 || dist(pts[i], line[b]) > 4) continue;
      const forward = (b - a + n) % n < n / 2;
      vote += (forward ? 1 : -1) * (way === '-1' ? -1 : 1) * dist(pts[i - 1], pts[i]);
    }
  }
  return vote;
}

function findStart(elements: El[], line: Pt[], to: (g: LL) => Pt): { p: Pt; how: string } | null {
  const near = (p: Pt) => project(p, line).d;
  const marks: Pt[] = [];
  for (const e of elements) {
    if (e.type === 'node' && /start|finish/i.test(e.tags?.raceway ?? '') && e.lat !== undefined) marks.push(to(e as LL));
    for (const m of e.members ?? []) if (m.type === 'node' && /start|finish/i.test(m.role) && m.lat !== undefined) marks.push(to(m as LL));
  }
  const mark = marks.filter((p) => near(p) < 30).sort((a, b) => near(a) - near(b))[0];
  if (mark) return { p: mark, how: 'start marker' };
  // otherwise the middle of the longest pit lane that runs beside this track
  let best: Pt[] = [], bestLen = 0;
  const pits = elements.flatMap((e) => [
    ...(e.type === 'way' && isPit(e.tags) && e.geometry ? [e.geometry] : []),
    ...(e.members ?? []).filter((m) => /pit/i.test(m.role) && m.geometry).map((m) => m.geometry!),
  ]);
  for (const g of pits) {
    const pts = g.map(to);
    const len = pts.reduce((a, p, i) => (i ? a + dist(p, pts[i - 1]) : 0), 0);
    if (len > bestLen && near(pts[Math.floor(pts.length / 2)]) < 80) { best = pts; bestLen = len; }
  }
  if (!best.length) return null;
  let walked = 0;
  for (let i = 1; i < best.length; i++) {
    const seg = dist(best[i - 1], best[i]);
    if (walked + seg >= bestLen / 2) {
      const t = (bestLen / 2 - walked) / (seg || 1);
      return { p: [best[i - 1][0] + t * (best[i][0] - best[i - 1][0]), best[i - 1][1] + t * (best[i][1] - best[i - 1][1])], how: 'pit lane' };
    }
    walked += seg;
  }
  return null;
}

/** Official turns as mapped in OSM (ways tagged ref=1.. or named "Turn 1"), when complete, on this layout and in lap order. */
function mappedTurns(elements: El[], line: Pt[], to: (g: LL) => Pt, expected: number): Pt[] | null {
  const byNumber = new Map<number, Pt[]>();
  for (const e of elements) {
    if (e.type !== 'way' || !e.geometry || isPit(e.tags)) continue;
    const m = (e.tags?.ref ?? '').match(/^T?(\d+)$/) ?? (e.tags?.name ?? '').match(/^Turn (\d+)$/);
    const pts = e.geometry.map(to);
    if (!m || project(pts[Math.floor(pts.length / 2)], line).d > 12) continue;
    byNumber.set(Number(m[1]), [...(byNumber.get(Number(m[1])) ?? []), ...pts]);
  }
  let count = 0;
  while (byNumber.has(count + 1)) count++;
  if (count < expected - 1 || count > expected + 1) return null;
  const turns = Array.from({ length: count }, (_, i) => {
    const pts = byNumber.get(i + 1)!;
    return project(pts[Math.floor(pts.length / 2)], line).at;
  });
  // distance from the start line must increase with the turn number
  const along = turns.map((t) => {
    const { i, at } = project(t, line);
    return line.slice(1, i + 1).reduce((a, p, k) => a + dist(p, line[k]), 0) + dist(at, line[i]);
  });
  if (along.some((v, i) => i && v <= along[i - 1])) return null;
  return turns.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10] as Pt);
}

const manifest = JSON.parse(readFileSync('public/tracks/manifest.json', 'utf8')) as { id: string; lengthKm: number }[];
for (const { id } of manifest) {
  const file = `public/tracks/${id}.json`;
  const track = JSON.parse(readFileSync(file, 'utf8'));
  const fact = FACTS[id];
  if (!fact || !existsSync(`${DIR}/${id}.json`)) { console.log(`✗ ${id}: no ${fact ? 'OSM data' : 'facts'}`); continue; }
  const elements = JSON.parse(readFileSync(`${DIR}/${id}.json`, 'utf8')) as El[];
  let line = despike(track.centerline as Pt[]);
  let to: (g: LL) => Pt;
  try { to = aligner(elements, line); } catch (e) { console.log(`✗ ${id}: ${(e as Error).message}`); continue; }
  for (const wayId of TRACKS.find((c) => c.id === id)?.splice ?? []) {
    line = splice(line, elements.find((e) => e.id === wayId)!.geometry!.map(to));
  }
  const mv = MV_CIRCUITS[id];
  if (mv && !existsSync(`.cache/mv/${id}.json`)) { console.log(`✗ ${id}: no MultiViewer data (run fetch-multiviewer)`); continue; }
  const official = mv ? (JSON.parse(readFileSync(`.cache/mv/${id}.json`, 'utf8')) as { x: number[]; y: number[]; corners: MvCorner[] }) : null;

  // direction: the known lap direction wins; OSM one-way tags decide figure-8s and are reported when they disagree
  const vote = onewayVote(elements, line, to);
  const cw = signedArea(line) > 0; // y points south, so a positive area is clockwise on the map
  const flip = fact.dir === 'figure8' ? vote < 0 : cw !== (fact.dir === 'cw');
  const osm = vote === 0 ? 'no one-way data' : (vote < 0) === flip ? 'OSM agrees' : 'OSM DISAGREES';
  if (flip) line = [...line].reverse();

  let start = findStart(elements, line, to);
  if (start) line = startAt(line, start.p);

  let officialTurns: Pt[] | null = null;
  let note = '';
  if (official) {
    const trace = official.x.map((x, i): Pt => [x, official.y[i]]);
    const fit = alignTrace(trace, line);
    // a timing line far from our start means the pit-lane guess picked the wrong straight
    const lap = length(line, true);
    const hit = project(fit.map(trace[0]), line);
    const along = length([...line.slice(0, hit.i + 1), hit.at], false);
    if (Math.min(along, lap - along) > 500) {
      line = startAt(line, hit.at);
      start = { p: line[0], how: 'MultiViewer timing line' };
    }
    officialTurns = cornerPoints(official.corners, fit, line);
    note = `, fit ${fit.rmsM.toFixed(0)} m${fit.sameDirection ? '' : ', MULTIVIEWER RUNS THE OTHER WAY'}`;
  }

  const mapped = officialTurns ? null : mappedTurns(elements, line, to, fact.turns);
  const turns = officialTurns ?? mapped ?? findTurns(line, fact.turns);
  const lengthKm = Math.round(length(line, true)) / 1000;
  writeFileSync(file, JSON.stringify({ ...track, lengthKm, centerline: line, ...(start ? { start: line[0] } : {}), turns }));
  const entry = manifest.find((m) => m.id === id)!;
  entry.lengthKm = lengthKm;
  console.log(`✓ ${id}: ${flip ? 'reversed' : 'kept'} (${osm}, ${Math.round(vote)} m), start from ${start?.how ?? 'NOTHING'}, ${turns.length}/${fact.turns} turns (${officialTurns ? 'MultiViewer' : mapped ? 'mapped' : 'estimated'}${note})`);
}
writeFileSync('public/tracks/manifest.json', JSON.stringify(manifest, null, 2));
