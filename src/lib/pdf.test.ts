import { describe, it, expect } from 'vitest';
import { PDFDocument, PDFName, PDFRawStream, PDFRef, decodePDFRawStream } from 'pdf-lib';
import { exportPdf } from './pdf';
import { tile } from './tiler';
import { gridFootprintMm, type Grid } from './budget';
import type { Scene } from './scene';

const grid: Grid = { cols: 4, rows: 3, orientation: 'landscape' };
const fp = gridFootprintMm(grid, 'A4');
const scene: Scene = {
  w: fp.w, h: fp.h, roadWidthMm: 50,
  layers: [
    { id: 'background', kind: 'fill', paths: [[[0, 0], [fp.w, 0], [fp.w, fp.h], [0, fp.h]]], color: '#7bc96f' },
    { id: 'road', kind: 'stroke', closed: true, paths: [[[100, 100], [900, 100], [900, 600], [100, 600]]], color: '#4a4d52', widthMm: 50 },
  ],
};

async function pageTexts(bytes: Uint8Array): Promise<string[]> {
  const doc = await PDFDocument.load(bytes);
  return doc.getPages().map((page) => {
    const contents = page.node.Contents();
    const refs = contents && 'asArray' in contents ? (contents as any).asArray() : [contents];
    const raw = refs
      .map((r: any) => (r instanceof PDFRef ? doc.context.lookup(r) : r))
      .map((s: any) => Buffer.from(decodePDFRawStream(s as PDFRawStream).decode()).toString('latin1'))
      .join('\n');
    return [...raw.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)]
      .map((m) => Buffer.from(m[1], 'hex').toString('latin1'))
      .join(' ');
  });
}

describe('exportPdf', () => {
  it('skips blank sheets unless asked', async () => {
    const sheets = tile(scene, grid, 'A4');
    sheets.forEach((x) => (x.blank = false));
    sheets[0].blank = true; sheets[1].blank = true;
    const bytes = await exportPdf(scene, sheets, grid, 'A4', { includeBlank: false, title: 'T' });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1 + 10);
    const all = await exportPdf(scene, sheets, grid, 'A4', { includeBlank: true, title: 'T' });
    expect((await PDFDocument.load(all)).getPageCount()).toBe(1 + 12);
  });
  it('every sheet page carries the badge and OSM attribution', async () => {
    const bytes = await exportPdf(scene, tile(scene, grid, 'A4'), grid, 'A4', { includeBlank: true, title: 'T' });
    const texts = await pageTexts(bytes);
    for (const t of texts.slice(1)) {
      expect(t).toContain('Printed with Printatrack');
      expect(t).toContain('OpenStreetMap contributors');
    }
  });
  it('instruction page says print at 100%', async () => {
    const bytes = await exportPdf(scene, tile(scene, grid, 'A4'), grid, 'A4', { includeBlank: true, title: 'T' });
    expect((await pageTexts(bytes))[0]).toContain('100%');
  });
  it('Letter instruction page is 612x792 pt', async () => {
    const bytes = await exportPdf(scene, tile(scene, grid, 'Letter'), grid, 'Letter', { includeBlank: true, title: 'T' });
    const { width, height } = (await PDFDocument.load(bytes)).getPage(0).getSize();
    expect(Math.abs(width - 612)).toBeLessThan(1);
    expect(Math.abs(height - 792)).toBeLessThan(1);
  });
});

describe('exportPdf with dressed scenes', () => {
  it('draws corner numbers and the circuit title into the PDF', async () => {
    const dressed: Scene = {
      ...scene,
      layers: [
        ...scene.layers,
        { id: 'title', kind: 'text', paths: [], color: '#ffffff', texts: [{ x: 300, y: 300, s: 'TEST RING', size: 14 }] },
        { id: 'cornerNumbers', kind: 'text', paths: [], color: '#ffffff', texts: [{ x: 120, y: 120, s: '7', size: 9 }] },
      ],
    };
    const sheets = tile(dressed, grid, 'A4');
    sheets.forEach((s) => (s.blank = false));
    const bytes = await exportPdf(dressed, sheets, grid, 'A4', { includeBlank: true, title: 'T' });
    const all = (await pageTexts(bytes)).join(' ');
    expect(all).toContain('TEST RING');
  });
});
