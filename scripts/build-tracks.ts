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

async function fetchWays(c: TrackConfig): Promise<OsmWay[]> {
  const q = `[out:json][timeout:60];way["highway"="raceway"](around:${c.radiusM},${c.lat},${c.lon});out geom;`;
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
  throw new Error(`Overpass failed for ${c.id}`);
}

type Chain = { ids: number[]; pts: { lat: number; lon: number }[] };
const isPit = (w: OsmWay) => /pit/i.test(`${w.tags?.name ?? ''} ${w.tags?.service ?? ''}`) || w.tags?.service === 'pit_lane';

/** Depth-first search for a closed loop of ways whose length is closest to the real circuit length. */
function bestLoop(ways: OsmWay[], realKm: number): Chain | null {
  let best: Chain | null = null;
  let bestErr = Infinity;
  let budget = 200000;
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
    try { ways = (await fetchWays(c)).filter((w) => !isPit(w)); } catch (e) { console.error(`✗ ${c.id}: ${(e as Error).message}`); continue; }
    const loop = bestLoop(ways, c.realKm);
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
