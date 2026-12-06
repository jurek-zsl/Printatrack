import { describe, it, expect } from 'vitest';
import { PAPER, OVERLAP_MM, PRINTER_MARGIN_MM } from './units';
describe('units', () => {
  it('A4 size', () => expect(PAPER.A4).toEqual({ w: 210, h: 297 }));
  it('Letter size', () => expect(PAPER.Letter).toEqual({ w: 215.9, h: 279.4 }));
  it('overlap exceeds printer margin', () => expect(OVERLAP_MM).toBeGreaterThan(PRINTER_MARGIN_MM));
});
