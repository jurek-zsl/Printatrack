import { describe, it, expect } from 'vitest';
import { tile, assemblyMap } from './tiler';
import { gridFootprintMm, type Grid } from './budget';
import { OVERLAP_MM, PAPER, TRIM_MM } from './units';
import type { Scene } from './scene';

const grid: Grid = { cols: 4, rows: 3, orientation: 'landscape' };
const fp = gridFootprintMm(grid, 'A4');
const sceneWith = (road: [number, number][]): Scene => ({
  w: fp.w, h: fp.h, roadWidthMm: 50,
  layers: [
    { id: 'background', kind: 'fill', paths: [[[0, 0], [fp.w, 0], [fp.w, fp.h], [0, fp.h]]], color: '#fff' },
    { id: 'road', kind: 'stroke', paths: [road], color: '#444', widthMm: 50 },
  ],
});
const everywhere = sceneWith(
  Array.from({ length: 80 }, (_, i) => [(i / 79) * fp.w, (i / 79) * fp.h] as [number, number]),
);
const cornerOnly = sceneWith([[40, 40], [120, 40], [120, 120]]);

describe('tiler', () => {
  it('4x3 grid gives 12 sheets', () => {
    expect(tile(everywhere, grid, 'A4')).toHaveLength(12);
  });
  it('adjacent sheets overlap by exactly OVERLAP_MM', () => {
    const s = tile(everywhere, grid, 'A4');
    const pw = PAPER.A4.h; // landscape
    expect(s[1].originMm[0] - s[0].originMm[0]).toBeCloseTo(pw - OVERLAP_MM);
    const ph = PAPER.A4.w;
    expect(s[4].originMm[1] - s[0].originMm[1]).toBeCloseTo(ph - OVERLAP_MM);
  });
  it('sheets with no road are blank but stay in the assembly map', () => {
    const s = tile(cornerOnly, grid, 'A4');
    expect(s[0].blank).toBe(false);
    expect(s.filter((x) => x.blank).length).toBeGreaterThanOrEqual(8);
    const map = assemblyMap(s, grid);
    expect(map.cells).toHaveLength(12);
    expect(map.cells.filter((c) => c.blank).length).toBe(s.filter((x) => x.blank).length);
  });
  it('cut guides lie inside the page', () => {
    for (const sh of tile(everywhere, grid, 'A4')) {
      for (const g of sh.cutGuides) for (const [x, y] of g) {
        expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(sh.pageW);
        expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(sh.pageH);
      }
    }
  });
  it('trim guides sit on the left and top of sheets that have a neighbour there', () => {
    const s = tile(everywhere, grid, 'A4'); // 4 cols x 3 rows
    expect(s[0].cutGuides).toHaveLength(0); // top-left sheet: nothing to trim
    expect(s[1].cutGuides).toEqual([[[TRIM_MM, 0], [TRIM_MM, s[1].pageH]]]); // left neighbour only
    expect(s[4].cutGuides).toEqual([[[0, TRIM_MM], [s[4].pageW, TRIM_MM]]]); // top neighbour only
    expect(s[5].cutGuides).toHaveLength(2);
  });
  it('labels are numbered "i / n · R# C#"', () => {
    expect(tile(everywhere, grid, 'A4')[5].label).toBe('6 / 12 · R2 C2');
  });
});
