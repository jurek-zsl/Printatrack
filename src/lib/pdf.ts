import { PDFDocument, PDFPage, StandardFonts, rgb, type PDFFont } from 'pdf-lib';
import type { Grid } from './budget';
import type { Layer, Scene } from './scene';
import { assemblyMap, type Sheet } from './tiler';
import { PAPER } from './units';
import { placePills } from './pills';
import type { PaperId, Pt } from './types';

const K = 72 / 25.4; // mm → pt
export const BADGE_TEXT = 'Printed with Printatrack';
export const OSM_TEXT = '(c) OpenStreetMap contributors, ODbL';

const hex = (c: string) => {
  const n = parseInt(c.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
const f = (n: number) => Math.round(n * 100) / 100;
const d = (pts: Pt[], closed?: boolean) => 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L') + (closed ? 'Z' : '');

const rgba = (c: string) => {
  const m = c.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
  return m ? { color: rgb(+m[1] / 255, +m[2] / 255, +m[3] / 255), opacity: +m[4] } : { color: hex(c), opacity: 1 };
};

function drawLayer(page: PDFPage, layer: Layer, ox: number, oy: number, pageH: number, bold: PDFFont) {
  if (layer.kind === 'text') {
    const { color, opacity } = rgba(layer.color);
    for (const t of layer.texts ?? []) {
      const size = t.size * K;
      const w = bold.widthOfTextAtSize(t.s, size);
      page.drawText(t.s, { x: (t.x - ox) * K - w / 2, y: (pageH - (t.y - oy)) * K - size * 0.35, size, font: bold, color, opacity });
    }
    return;
  }
  // SVG path coordinates are in scene mm (y down); scale K and flip about the page top.
  const base = { x: -ox * K, y: (pageH + oy) * K, scale: K };
  for (const path of layer.paths) {
    if (layer.kind === 'fill') {
      page.drawSvgPath(d(path, true), { ...base, color: hex(layer.color) });
    } else {
      page.drawSvgPath(d(path, layer.closed), {
        ...base,
        borderColor: hex(layer.color),
        borderWidth: layer.widthMm ?? 1,
        ...(layer.dash ? { borderDashArray: layer.dash } : {}),
      });
    }
  }
}

function text(page: PDFPage, s: string, xMm: number, yTopMm: number, pageH: number, font: PDFFont, sizePt: number) {
  page.drawText(s, { x: xMm * K, y: (pageH - yTopMm) * K, size: sizePt, font, color: rgb(0.1, 0.1, 0.1) });
}

const PAD_X = 4, PAD_Y = 3.5; // pt

/** Size of a pill around `s`, in mm. */
function pillSize(s: string, font: PDFFont, size: number): { w: number; h: number } {
  return { w: (font.widthOfTextAtSize(s, size) + PAD_X * 2) / K, h: (size + PAD_Y * 2) / K };
}

/** White pill around its text. (xMm, yMm) is its top-left corner in page-local mm. */
function pill(page: PDFPage, s: string, xMm: number, yMm: number, pageH: number, font: PDFFont, size: number, border?: [number, number, number]) {
  const { w, h } = pillSize(s, font, size);
  page.drawRectangle({
    x: xMm * K, y: (pageH - yMm - h) * K, width: w * K, height: h * K,
    color: rgb(1, 1, 1), opacity: 0.92, ...(border ? { borderColor: rgb(...border), borderWidth: 1 } : {}),
  });
  page.drawText(s, { x: xMm * K + PAD_X, y: (pageH - yMm - h) * K + PAD_Y + size * 0.2, size, font, color: rgb(0.1, 0.1, 0.1) });
}

function instructionPage(doc: PDFDocument, paper: PaperId, grid: Grid, sheets: Sheet[], title: string, bold: PDFFont, font: PDFFont) {
  const { w, h } = PAPER[paper];
  const page = doc.addPage([w * K, h * K]);
  text(page, title, 15, 22, h, bold, 20);
  text(page, 'Print every page at 100% scale. Do NOT choose "Fit to page".', 15, 34, h, bold, 12);
  text(page, 'Trim each sheet along its dashed line(s), then lay it over its neighbour\'s edge and tape.', 15, 42, h, font, 10);
  text(page, 'Check scale: this box must measure 50 mm.', 15, 52, h, font, 10);
  page.drawRectangle({ x: 15 * K, y: (h - 60 - 50) * K, width: 50 * K, height: 50 * K, borderColor: rgb(0, 0, 0), borderWidth: 1 });
  const map = assemblyMap(sheets, grid);
  const cell = Math.min(24, (w - 30) / grid.cols);
  const top = 125;
  text(page, 'Assembly map (sheet numbers, top-left first)', 15, top - 6, h, bold, 11);
  for (const c of map.cells) {
    const x = 15 + c.col * cell, y = top + c.row * cell * 0.75;
    page.drawRectangle({
      x: x * K, y: (h - y - cell * 0.75) * K, width: cell * K, height: cell * 0.75 * K,
      borderColor: rgb(0.2, 0.2, 0.2), borderWidth: 0.8, ...(c.blank ? { color: rgb(0.9, 0.9, 0.9) } : {}),
    });
    text(page, c.blank ? `${c.index} (blank)` : String(c.index), x + 2, y + 6, h, font, 8);
  }
  text(page, BADGE_TEXT, 15, h - 12, h, bold, 9);
  text(page, OSM_TEXT, 15, h - 7, h, font, 7);
}

export async function exportPdf(
  scene: Scene,
  sheets: Sheet[],
  grid: Grid,
  paper: PaperId,
  opts: { includeBlank: boolean; title: string },
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(opts.title);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  instructionPage(doc, paper, grid, sheets, opts.title, bold, font);

  for (const sh of sheets) {
    if (sh.blank && !opts.includeBlank) continue;
    const page = doc.addPage([sh.pageW * K, sh.pageH * K]);
    const [ox, oy] = sh.originMm;
    for (const layer of scene.layers) drawLayer(page, layer, ox, oy, sh.pageH, bold);
    for (const g of sh.cutGuides) {
      page.drawLine({
        start: { x: g[0][0] * K, y: (sh.pageH - g[0][1]) * K },
        end: { x: g[1][0] * K, y: (sh.pageH - g[1][1]) * K },
        thickness: 0.6, color: rgb(0.3, 0.3, 0.3), dashArray: [4, 3],
      });
    }
    // Label, badge and map credit go in whichever corners are furthest from the road.
    const roadPath = scene.layers.find((l) => l.id === 'centerline')?.paths[0] ?? [];
    const local = roadPath.map((q) => [q[0] - ox, q[1] - oy] as Pt);
    const sizes = {
      label: pillSize(sh.label, bold, 10),
      badge: pillSize(BADGE_TEXT, bold, 9),
      credit: pillSize(OSM_TEXT, font, 7),
    };
    const pos = placePills(sh.pageW, sh.pageH, local, sizes, scene.roadWidthMm / 2 + 7);
    pill(page, sh.label, pos.label.x, pos.label.y, sh.pageH, bold, 10);
    pill(page, BADGE_TEXT, pos.badge.x, pos.badge.y, sh.pageH, bold, 9, [0.84, 0.16, 0.16]);
    pill(page, OSM_TEXT, pos.credit.x, pos.credit.y, sh.pageH, font, 7);
  }
  return doc.save();
}
