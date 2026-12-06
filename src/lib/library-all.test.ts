import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateTrack } from './library';
import { evaluateSize, DEFAULT_SHEETS } from './budget';

const load = (id: string) => validateTrack(JSON.parse(readFileSync(`public/tracks/${id}.json`, 'utf8')));

describe('whole library', () => {
  const manifest = JSON.parse(readFileSync('public/tracks/manifest.json', 'utf8')) as { id: string }[];
  it('has about 30 circuits', () => {
    expect(manifest.length).toBeGreaterThanOrEqual(25);
  });
  it('at least 25 circuits are drivable at the default 10 A4 sheets', () => {
    const infeasible = manifest.filter((m) => !evaluateSize(load(m.id), DEFAULT_SHEETS, 'A4').simplified.loss.feasible).map((m) => m.id);
    console.log('infeasible at default size:', infeasible.join(', ') || 'none');
    expect(manifest.length - infeasible.length).toBeGreaterThanOrEqual(25);
  });
});
