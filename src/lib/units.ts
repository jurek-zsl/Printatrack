import type { PaperId } from './types';
export const ROAD_WIDTH_MM = 50;
export const MIN_RADIUS_MM = 130;
export const OVERLAP_MM = 12;
export const PRINTER_MARGIN_MM = 6;
export const PAPER: Record<PaperId, { w: number; h: number }> = {
  A4: { w: 210, h: 297 },
  A3: { w: 297, h: 420 },
  Letter: { w: 215.9, h: 279.4 },
};
