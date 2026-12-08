import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { FACTS } from '../../scripts/circuit-facts';
import { MV_CIRCUITS } from '../../scripts/multiviewer';
import { project, signedArea } from '../../scripts/turns';
import { validateTrack } from './library';
import { DEFAULT_SHEETS, evaluateSize } from './budget';

const manifest = JSON.parse(readFileSync('public/tracks/manifest.json', 'utf8')) as { id: string }[];

describe('every circuit has a real direction, start line and numbered turns', () => {
  for (const { id } of manifest) {
    it(id, () => {
      const t = validateTrack(JSON.parse(readFileSync(`public/tracks/${id}.json`, 'utf8')));
      const fact = FACTS[id];
      expect(t.start).toEqual(t.centerline[0]);
      if (fact.dir !== 'figure8') expect(signedArea(t.centerline) > 0 ? 'cw' : 'acw').toBe(fact.dir);
      expect(Math.abs(t.turns!.length - fact.turns)).toBeLessThanOrEqual(1);
      // turns lie on the road, in lap order from the start line
      const along = t.turns!.map((p) => {
        const hit = project(p, t.centerline);
        expect(hit.d).toBeLessThan(5);
        let m = Math.hypot(hit.at[0] - t.centerline[hit.i][0], hit.at[1] - t.centerline[hit.i][1]);
        for (let k = 1; k <= hit.i; k++) m += Math.hypot(t.centerline[k][0] - t.centerline[k - 1][0], t.centerline[k][1] - t.centerline[k - 1][1]);
        return m;
      });
      along.forEach((v, i) => { if (i) expect(v).toBeGreaterThan(along[i - 1]); });
    });
  }
});

describe('the printed shape stays true to the circuit', () => {
  const load = (id: string) => validateTrack(JSON.parse(readFileSync(`public/tracks/${id}.json`, 'utf8')));
  for (const id of ['red-bull-ring', 'monza', 'suzuka', 'spa']) {
    it(`${id}: every official turn stays near the road at the default size`, () => {
      const s = evaluateSize(load(id), DEFAULT_SHEETS, 'A4').simplified;
      const worst = Math.max(...s.turns!.map((p) => Math.min(...s.centerline.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))));
      expect(worst).toBeLessThan(id === 'spa' ? 200 : 100);
    });
  }
  it('the shape does not depend on where the start line is', () => {
    const t = load('red-bull-ring');
    const moved = { ...t, centerline: [...t.centerline.slice(40), ...t.centerline.slice(0, 40)] };
    expect(evaluateSize(moved, DEFAULT_SHEETS, 'A4').simplified.centerline).toEqual(evaluateSize(t, DEFAULT_SHEETS, 'A4').simplified.centerline);
  });
});

describe('official turn numbers and layouts', () => {
  const load = (id: string) => validateTrack(JSON.parse(readFileSync(`public/tracks/${id}.json`, 'utf8')));
  it('circuits with MultiViewer data carry exactly the official number of turns', () => {
    for (const id of Object.keys(MV_CIRCUITS)) expect([id, load(id).turns!.length]).toEqual([id, FACTS[id].turns]);
  });
  it('yas-marina starts on the straight before turn 1', () => {
    const t = load('yas-marina');
    expect(Math.hypot(t.turns![0][0] - t.start![0], t.turns![0][1] - t.start![1])).toBeLessThan(600);
  });
  it('barcelona and paul-ricard follow the real lap length', () => {
    expect(Math.abs(load('barcelona').lengthKm - 4.657)).toBeLessThan(0.05);
    expect(Math.abs(load('paul-ricard').lengthKm - 5.842)).toBeLessThan(0.05);
  });
});
