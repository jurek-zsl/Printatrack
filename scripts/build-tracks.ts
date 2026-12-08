import { writeFileSync, mkdirSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import { TRACKS, type TrackConfig } from './tracks.config';
import { dedupeClosed, length } from '../src/lib/geometry';
import { findCrossings } from '../src/lib/simplify';
import type { Pt } from '../src/lib/types';

type OsmWay = { nodes: number[]; geometry: { lat: number; lon: number }[]; tags?: Record<string, string> };

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

let uid = 1e9;
async function fetchWays(c: TrackConfig): Promise<OsmWay[]> {
  if (c.relation) {
    const rel = await overpass(`[out:json][timeout:90];relation(${c.relation});out geom;`);
    const members = (rel[0] as unknown as { members: { type: string; ref: number; role: string; geometry?: { lat: number; lon: number }[] }[] }).members;
    const seen = new Set<number>();
    return members.filter((m) => m.type === 'way' && m.geometry && !/pit/i.test(m.role) && !seen.has(m.ref) && seen.add(m.ref)).map((m) => ({
      nodes: m.geometry!.map(() => uid++), geometry: m.geometry!, tags: {},
    }));
  }
  const cache = `.cache/osm/${c.id}.json`; // saved by fetch-osm, so a rebuild needs no network
  if (existsSync(cache)) {
    const ways = (JSON.parse(readFileSync(cache, 'utf8')) as (OsmWay & { type: string })[]).filter((w) => w.type === 'way' && w.nodes && w.tags?.highway === 'raceway');
    if (ways.length) return ways;
  }
  const sel = `way["highway"="raceway"]`;
  return overpass(`[out:json][timeout:60];${sel}(around:${c.radiusM},${c.lat},${c.lon});out geom;`);
}
async function overpass(q: string): Promise<OsmWay[]> {
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(ENDPOINTS[attempt % ENDPOINTS.length], {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "printatrack-build/0.1", Accept: "*/*" },
        body: "data=" + encodeURIComponent(q),
      });
      if (res.ok) return ((await res.json()) as { elements: OsmWay[] }).elements;
    } catch { /* try next endpoint */ }
    await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
  }
  throw new Error('Overpass failed');
}

/** Split ways at junction nodes shared with other ways, then snap endpoints that nearly touch (OSM gaps). */
function prepare(ways: OsmWay[], SNAP_M = 15): OsmWay[] {
  const count = new Map<number, number>();
  for (const w of ways) for (const n of new Set(w.nodes)) count.set(n, (count.get(n) ?? 0) + 1);
  const parts: OsmWay[] = [];
  for (const w of ways) {
    let a = 0;
    for (let i = 1; i < w.nodes.length; i++) {
      if (i === w.nodes.length - 1 || (count.get(w.nodes[i]) ?? 0) > 1) {
        parts.push({ nodes: w.nodes.slice(a, i + 1), geometry: w.geometry.slice(a, i + 1), tags: w.tags });
        a = i;
      }
    }
  }
  // snap endpoints within SNAP_M of each other to a shared synthetic node id
  const ends: { w: number; end: 0 | 1; x: number; y: number }[] = [];
  const lat0 = parts[0]?.geometry[0].lat ?? 0;
  const m = (g: { lat: number; lon: number }) => [g.lon * Math.cos((lat0 * Math.PI) / 180) * 111320, g.lat * 110574];
  parts.forEach((w, i) => { const a = m(w.geometry[0]), b = m(w.geometry[w.geometry.length - 1]); ends.push({ w: i, end: 0, x: a[0], y: a[1] }, { w: i, end: 1, x: b[0], y: b[1] }); });
  const id = new Array(ends.length).fill(-1); let next = -1;
  for (let i = 0; i < ends.length; i++) {
    if (id[i] !== -1) continue;
    id[i] = next--;
    for (let j = i + 1; j < ends.length; j++) if (id[j] === -1 && Math.hypot(ends[i].x - ends[j].x, ends[i].y - ends[j].y) < SNAP_M) id[j] = id[i];
  }
  ends.forEach((e, k) => { const w = parts[e.w]; w.nodes = [...w.nodes]; w.nodes[e.end === 0 ? 0 : w.nodes.length - 1] = id[k]; });
  return parts;
}

/** Chain relation members greedily by nearest endpoint; stops at the first gap over 100 m (stray pit links). */
function chainInOrder(ways: OsmWay[]): Chain | null {
  type G = { lat: number; lon: number };
  const d = (a: G, b: G) => Math.hypot((a.lon - b.lon) * 0.72 * 111320, (a.lat - b.lat) * 110574);
  const rest = ways.slice(1);
  if (!ways.length) return null;
  const g0 = ways[0].geometry;
  const gap = (g: G[]) => Math.min(...rest.map((o) => Math.min(d(g[g.length - 1], o.geometry[0]), d(g[g.length - 1], o.geometry[o.geometry.length - 1]))));
  const rev = rest.length && gap([...g0].reverse()) < gap(g0);
  const pts: G[] = rev ? [...g0].reverse() : [...g0];
  while (rest.length) {
    const e = pts[pts.length - 1];
    let bi = 0, bd = Infinity;
    rest.forEach((o, i) => { const v = Math.min(d(e, o.geometry[0]), d(e, o.geometry[o.geometry.length - 1])); if (v < bd) { bd = v; bi = i; } });
    if (bd > 100) break;
    let g = rest[bi].geometry;
    if (d(e, g[g.length - 1]) < d(e, g[0])) g = [...g].reverse();
    pts.push(...g);
    rest.splice(bi, 1);
  }
  return { ids: [], pts };
}

type Chain = { ids: number[]; pts: { lat: number; lon: number }[] };
const isPit = (w: OsmWay) => /pit/i.test(`${w.tags?.name ?? ''} ${w.tags?.service ?? ''}`) || w.tags?.service === 'pit_lane';

/** Dirt, kart and penalty-lap ways sit beside the circuit and can sneak into a loop of the right length. */
const isOffLayout = (w: OsmWay) => /unpaved|dirt|gravel/.test(w.tags?.surface ?? '') || /kart|long lap/i.test(`${w.tags?.sport ?? ''} ${w.tags?.name ?? ''}`);

/** Depth-first search for a closed loop of ways whose length is closest to the real circuit length. */
function bestLoop(ways: OsmWay[], realKm: number): Chain | null {
  let best: Chain | null = null;
  let bestErr = Infinity;
  let budget = 2000000;
  const wlen = ways.map((w) => length(project(w.geometry), false));
  const target = realKm * 1000;
  for (let s = 0; s < ways.length; s++) {
    for (const flip of [false, true]) {
      const first = flip ? [...ways[s].nodes].reverse() : ways[s].nodes;
      const firstG = flip ? [...ways[s].geometry].reverse() : ways[s].geometry;
      const startNode = first[0];
      const used = new Set([s]);
      const walk = (ids: number[], pts: { lat: number; lon: number }[], len: number) => {
        if (budget-- <= 0 || len > target * 1.15) return;
        const end = ids[ids.length - 1];
        if (ids.length > 2 && end === startNode) {
          const err = Math.abs(len - target) / target;
          if (err < bestErr) { bestErr = err; best = { ids: [...ids], pts: [...pts] }; }
          return;
        }
        for (let i = 0; i < ways.length; i++) {
          if (used.has(i)) continue;
          const w = ways[i];
          const fwd = w.nodes[0] === end, bwd = w.nodes[w.nodes.length - 1] === end;
          if (!fwd && !bwd) continue;
          used.add(i);
          const n = fwd ? w.nodes : [...w.nodes].reverse();
          const g = fwd ? w.geometry : [...w.geometry].reverse();
          walk([...ids, ...n.slice(1)], [...pts, ...g.slice(1)], len + wlen[i]);
          used.delete(i);
        }
      };
      walk([...first], [...firstG], wlen[s]);
    }
  }
  return best;
}

function project(pts: { lat: number; lon: number }[]): Pt[] {
  const lat0 = pts.reduce((a, p) => a + p.lat, 0) / pts.length;
  const lon0 = pts.reduce((a, p) => a + p.lon, 0) / pts.length;
  return pts.map((p) => [
    Math.round((p.lon - lon0) * Math.cos((lat0 * Math.PI) / 180) * 111320 * 10) / 10,
    Math.round(-(p.lat - lat0) * 110574 * 10) / 10,
  ] as Pt);
}

async function main() {
  mkdirSync('public/tracks', { recursive: true });
  for (const c of TRACKS) {
    if (existsSync(`public/tracks/${c.id}.json`) && !process.env.FORCE) continue; // only fetch missing circuits
    let ways: OsmWay[];
    try { ways = prepare((await fetchWays(c)).filter((w) => !isPit(w) && !isOffLayout(w))); } catch (e) { console.error(`✗ ${c.id}: ${(e as Error).message}`); continue; }
    let loop = c.relation ? chainInOrder(ways) : bestLoop(ways, c.realKm);
    const lenOf = (l: Chain | null) => (l ? length(project(l.pts), true) / 1000 : Infinity);
    if (c.relation && Math.abs(lenOf(loop) - c.realKm) / c.realKm > 0.1) loop = bestLoop(prepare(ways, 70), c.realKm) ?? loop;
    if (!loop) { console.error(`✗ ${c.id}: no closed loop from ${ways.length} ways`); continue; }
    const centerline = dedupeClosed(project(loop.pts));
    const lengthKm = Math.round(length(centerline, true)) / 1000;
    const off = Math.abs(lengthKm - c.realKm) / c.realKm;
    console.log(`${off > 0.1 ? '⚠' : '✓'} ${c.id}: ${centerline.length} pts, ${lengthKm} km (real ${c.realKm}, off ${(off * 100).toFixed(1)}%)`);
    if (off > 0.1) { console.error(`  skipped ${c.id}: length off by more than 10%, needs hand-fix`); continue; }
    const crossings = findCrossings(centerline);
    writeFileSync(`public/tracks/${c.id}.json`, JSON.stringify({ id: c.id, name: c.name, country: c.country, lengthKm, centerline, closed: true, crossings }));
    await new Promise((r) => setTimeout(r, 1500));
  }
  // Manifest lists every track file on disk, so a partial run never drops earlier tracks.
  const all = readdirSync("public/tracks").filter((f) => f.endsWith(".json") && f !== "manifest.json")
    .map((f) => JSON.parse(readFileSync(`public/tracks/${f}`, "utf8")))
    .map((t) => ({ id: t.id, name: t.name, country: t.country, lengthKm: t.lengthKm }));
  all.sort((a, b) => a.name.localeCompare(b.name));
  writeFileSync("public/tracks/manifest.json", JSON.stringify(all, null, 2));
}
main();
