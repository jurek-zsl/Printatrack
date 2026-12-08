import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateTrack } from './library';
import { DEFAULT_SHEETS, evaluateSize } from './budget';

const manifest = JSON.parse(readFileSync('public/tracks/manifest.json', 'utf8')) as { id: string }[];

describe('every circuit keeps its whole lap at the default size', () => {
  for (const { id } of manifest) {
    it(id, () => {
      const s = evaluateSize(validateTrack(JSON.parse(readFileSync(`public/tracks/${id}.json`, 'utf8'))), DEFAULT_SHEETS, 'A4').simplified;
      expect(s.loss.feasible).toBe(true);
      // no part of the real circuit is further than two road widths from the printed road
      expect(s.loss.deviationMm).toBeLessThanOrEqual(100);
      expect(s.crossings.length).toBeLessThanOrEqual(s.crossingsBefore);
    }, 60000);
  }
});
