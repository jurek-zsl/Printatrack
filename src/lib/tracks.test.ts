import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateTrack } from './library';
import { evaluateSize, DEFAULT_SHEETS } from './budget';

const load = (id: string) => validateTrack(JSON.parse(readFileSync(`public/tracks/${id}.json`, 'utf8')));

describe('real seed tracks at the default size (10 sheets)', () => {
  for (const id of ['suzuka', 'spa', 'monza']) {
    it(`${id} is feasible at the default 10 A4 sheets`, () => {
      const ev = evaluateSize(load(id), DEFAULT_SHEETS, 'A4');
      expect(ev.simplified.loss.feasible).toBe(true);
    });
  }
  it('spa and monza are clean (ok) at the default size', () => {
    for (const id of ['spa', 'monza']) expect(evaluateSize(load(id), DEFAULT_SHEETS, 'A4').verdict).toBe('ok');
  });
  it('suzuka keeps its figure-8 crossing at the default size', () => {
    const ev = evaluateSize(load('suzuka'), DEFAULT_SHEETS, 'A4');
    expect(ev.simplified.crossingsBefore).toBe(1);
    expect(ev.simplified.crossings).toHaveLength(1);
  });
});
