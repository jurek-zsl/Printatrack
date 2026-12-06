import { describe, it, expect } from 'vitest';
import { PAPER, OVERLAP_MM, PRINTER_MARGIN_MM, TRIM_MM } from './units';
describe('units', () => {
  it('A4 size', () => expect(PAPER.A4).toEqual({ w: 210, h: 297 }));
  it('Letter size', () => expect(PAPER.Letter).toEqual({ w: 215.9, h: 279.4 }));
  it('overlap exceeds printer margin', () => expect(OVERLAP_MM).toBeGreaterThan(PRINTER_MARGIN_MM));
  it('trim line sits on printable paper, clear of the printer margin', () => expect(TRIM_MM).toBeGreaterThanOrEqual(PRINTER_MARGIN_MM + 3));
  it('after trimming, the neighbour sheet still overlaps our printed area by at least 2 mm', () => {
    // We print up to OVERLAP_MM - PRINTER_MARGIN_MM into the neighbour's page; its trim edge is TRIM_MM in.
    expect(OVERLAP_MM - PRINTER_MARGIN_MM - TRIM_MM).toBeGreaterThanOrEqual(2);
  });
});
