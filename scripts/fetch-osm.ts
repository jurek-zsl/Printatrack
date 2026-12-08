/** Downloads the OSM data annotate-tracks needs into .cache/osm, backing off while the public server is busy. */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { TRACKS } from './tracks.config';

const OUT = process.env.OSM_DIR ?? '.cache/osm';

async function main() {
  mkdirSync(OUT, { recursive: true });
  let wait = 5000;
  for (;;) {
    const c = TRACKS.find((t) => !existsSync(`${OUT}/${t.id}.json`));
    if (!c) break;
    const around = `(around:${c.radiusM},${c.lat},${c.lon})`;
    const q = `[out:json][timeout:90];(way["highway"="raceway"]${around};node["raceway"]${around};relation["type"="circuit"]${around};${c.relation ? `relation(${c.relation});` : ''});out geom;`;
    let ok = false;
    try {
      const res = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        signal: AbortSignal.timeout(120000),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'printatrack-build/0.1' },
        body: 'data=' + encodeURIComponent(q),
      });
      const elements = res.ok ? ((await res.json()) as { elements: unknown[] }).elements : [];
      if (elements.length) { writeFileSync(`${OUT}/${c.id}.json`, JSON.stringify(elements)); console.log('✓', c.id); ok = true; }
    } catch { /* retry */ }
    wait = ok ? 5000 : Math.min(wait * 2, 60000);
    await new Promise((r) => setTimeout(r, wait));
  }
}
main();
