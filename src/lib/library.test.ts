import { describe, it, expect, vi, afterEach } from 'vitest';
import { loadManifest, loadTrack } from './library';
import { dedupeClosed } from './geometry';
import type { Pt } from './types';

const ring = (n: number): Pt[] =>
  Array.from({ length: n }, (_, i) => [1000 * Math.cos((2 * Math.PI * i) / n), 1000 * Math.sin((2 * Math.PI * i) / n)] as Pt);
const raw = (pts: Pt[]) => ({ id: 'x', name: 'X', country: 'XX', lengthKm: 6.2, centerline: pts, closed: true, crossings: [] });
const stub = (body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => body })));
afterEach(() => vi.unstubAllGlobals());

describe('library', () => {
  it('loadTrack returns a Track for a valid fixture', async () => {
    stub(raw(ring(40)));
    const t = await loadTrack('x');
    expect(t.id).toBe('x');
    expect(t.centerline).toHaveLength(40);
  });
  it('loadTrack rejects fewer than 20 points', async () => {
    stub(raw(ring(10)));
    await expect(loadTrack('x')).rejects.toThrow(/20 points/);
  });
  it('loadTrack rejects a non-closed track', async () => {
    stub({ ...raw(ring(40)), closed: false });
    await expect(loadTrack('x')).rejects.toThrow(/closed/);
  });
  it('loaded centerline has no duplicated seam point', async () => {
    stub(raw(ring(40)));
    const t = await loadTrack('x');
    expect(dedupeClosed(t.centerline)).toHaveLength(t.centerline.length);
  });
  it('loadManifest returns entries', async () => {
    stub([{ id: 'x', name: 'X', country: 'XX', lengthKm: 6.2 }]);
    expect(await loadManifest()).toHaveLength(1);
  });
});
