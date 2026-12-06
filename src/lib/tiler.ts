import type { Grid } from './budget';
import type { Scene } from './scene';
import { OVERLAP_MM, PAPER, TRIM_MM } from './units';
import type { PaperId, Pt } from './types';

export type Sheet = {
  index: number; // 1-based
  col: number;
  row: number;
  originMm: Pt; // top-left of the page in scene coordinates
  pageW: number;
  pageH: number;
  blank: boolean;
  cutGuides: Pt[][]; // page-local
  overlapRects: { x: number; y: number; w: number; h: number }[]; // page-local
  labelPos: Pt; // page-local
  label: string;
};

const ROAD_LAYERS = new Set(['road', 'edges']);
const VERTEX_SPACING_SLACK = 20;

function hasRoad(scene: Scene, x0: number, y0: number, w: number, h: number): boolean {
  for (const l of scene.layers) {
    if (!ROAD_LAYERS.has(l.id)) continue;
    const pad = (l.widthMm ?? 0) / 2 + VERTEX_SPACING_SLACK;
    for (const path of l.paths)
      for (const [x, y] of path) if (x >= x0 - pad && x <= x0 + w + pad && y >= y0 - pad && y <= y0 + h + pad) return true;
  }
  return false;
}

export function tile(scene: Scene, grid: Grid, paper: PaperId): Sheet[] {
  const p = PAPER[paper];
  const [pw, ph] = grid.orientation === 'landscape' ? [p.h, p.w] : [p.w, p.h];
  const total = grid.cols * grid.rows;
  const sheets: Sheet[] = [];
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const index = row * grid.cols + col + 1;
      const x0 = col * (pw - OVERLAP_MM);
      const y0 = row * (ph - OVERLAP_MM);
      // Trim the white printer border off the left and top of every sheet that has a neighbour there,
      // then lay it over that neighbour's right/bottom edge. Nothing printed is lost and a small slip doesn't show a gap.
      const cutGuides: Pt[][] = [];
      if (col > 0) cutGuides.push([[TRIM_MM, 0], [TRIM_MM, ph]]);
      if (row > 0) cutGuides.push([[0, TRIM_MM], [pw, TRIM_MM]]);
      const overlapRects: Sheet['overlapRects'] = [];
      if (col > 0) overlapRects.push({ x: 0, y: 0, w: TRIM_MM, h: ph });
      if (row > 0) overlapRects.push({ x: 0, y: 0, w: pw, h: TRIM_MM });
      sheets.push({
        index, col, row,
        originMm: [x0, y0],
        pageW: pw, pageH: ph,
        blank: !hasRoad(scene, x0, y0, pw, ph),
        cutGuides, overlapRects,
        labelPos: [TRIM_MM + 6, TRIM_MM + 10],
        label: `${index} / ${total} · R${row + 1} C${col + 1}`,
      });
    }
  }
  return sheets;
}

export function assemblyMap(sheets: Sheet[], grid: Grid) {
  return {
    cells: sheets.map((s) => ({ index: s.index, col: s.col, row: s.row, blank: s.blank })),
    cols: grid.cols,
    rows: grid.rows,
  };
}
