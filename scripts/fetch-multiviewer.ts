/** Saves MultiViewer circuit data into .cache/mv for annotate-tracks. Skips files already there. */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { MV_CIRCUITS } from './multiviewer';

mkdirSync('.cache/mv', { recursive: true });
for (const [id, { key, year }] of Object.entries(MV_CIRCUITS)) {
  const file = `.cache/mv/${id}.json`;
  if (existsSync(file)) continue;
  const res = await fetch(`https://api.multiviewer.app/api/v1/circuits/${key}/${year}`, { headers: { 'User-Agent': 'printatrack-build/0.1' } });
  if (!res.ok) { console.log(`✗ ${id}: HTTP ${res.status}`); continue; }
  writeFileSync(file, await res.text());
  console.log(`✓ ${id}`);
  await new Promise((r) => setTimeout(r, 1000));
}
export {};
