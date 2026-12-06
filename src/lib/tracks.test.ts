import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateTrack } from './library';
import { evaluateSize } from './budget';

const load = (id: string) => validateTrack(JSON.parse(readFileSync(`public/tracks/${id}.json`, 'utf8')));

describe('real seed tracks at the default size', () => {
  for (const id of ['suzuka', 'spa', 'monza']) {
    it(`${id} is feasible at 14 A4 sheets`, () => {
      const ev = evaluateSize(load(id), 14, 'A4');
      expect(ev.simplified.loss.feasible).toBe(true);
    });
  }
  it('suzuka loses its crossing at the default size and says so', () => {
    const ev = evaluateSize(load('suzuka'), 14, 'A4');
    expect(ev.simplified.crossingsBefore).toBeGreaterThan(ev.simplified.crossings.length);
    expect(ev.verdict).toBe('warn');
    expect(ev.messages.join(' ')).toMatch(/crosses itself/);
  });
});
