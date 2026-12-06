import { bounds } from './geometry';
import { simplifyTrack, type SimplifyResult } from './simplify';
import { MIN_RADIUS_MM, OVERLAP_MM, PAPER, ROAD_WIDTH_MM } from './units';
import { carSpec, minDrivableRoadMm, type CarScale } from './car';
import type { PaperId, Track } from './types';

export type Grid = { cols: number; rows: number; orientation: 'portrait' | 'landscape' };
export const DEFAULT_SHEETS = 10; // about 10 A4 sheets: a floor mat nobody minds printing
export const MAX_SHEETS = 60;
const SMALL_BELOW = 6; // below this the circuit is heavily simplified
const HUGE_ABOVE = 30;
const MIN_PER_SEAM = 1.5;

export function gridFootprintMm(grid: Grid, paper: PaperId): { w: number; h: number } {
  const p = PAPER[paper];
  const [pw, ph] = grid.orientation === 'landscape' ? [p.h, p.w] : [p.w, p.h];
  return { w: grid.cols * (pw - OVERLAP_MM) + OVERLAP_MM, h: grid.rows * (ph - OVERLAP_MM) + OVERLAP_MM };
}

/** Pick cols x rows (<= sheets) and orientation whose footprint aspect best matches the track. */
export function chooseGrid(aspect: number, sheets: number, paper: PaperId): Grid {
  let best: Grid = { cols: 1, rows: 1, orientation: 'portrait' };
  let bestScore = Infinity;
  for (const orientation of ['portrait', 'landscape'] as const) {
    for (let cols = 1; cols <= sheets; cols++) {
      for (let rows = 1; cols * rows <= sheets; rows++) {
        const g: Grid = { cols, rows, orientation };
        const f = gridFootprintMm(g, paper);
        const score = Math.abs(Math.log(f.w / f.h / aspect)) + 0.05 * (sheets - cols * rows);
        if (score < bestScore) { bestScore = score; best = g; }
      }
    }
  }
  return best;
}

/** A 1:64 car is about 30 mm wide; a road narrower than this is wall art, not a track you can drive. */
export const MIN_DRIVABLE_ROAD_MM = 36;

export type SizeEvaluation = {
  roadWidthMm: number;
  scale: number; // roadWidthMm / 50: simplified is in virtual mm (road = 50), multiply by this for real mm
  verdict: 'ok' | 'warn' | 'block';
  grid: Grid;
  footprint: { w: number; h: number };
  messages: string[];
  stats: { sheets: number; floorCm: [number, number]; tapingMinutes: number; inkPercent?: number };
  simplified: SimplifyResult;
};

export function evaluateSize(track: Track, sheets: number, paper: PaperId, roadWidthMm = ROAD_WIDTH_MM, carScale: CarScale = '1:64'): SizeEvaluation {
  const k = roadWidthMm / ROAD_WIDTH_MM;
  const b = bounds(track.centerline);
  const aspect = (b.maxX - b.minX) / Math.max(b.maxY - b.minY, 1e-9);
  const grid = chooseGrid(aspect, sheets, paper);
  const footprint = gridFootprintMm(grid, paper);
  const simplified = simplifyTrack(track, footprint.w / k, footprint.h / k);
  const used = grid.cols * grid.rows;
  const floorCm: [number, number] = [Math.round(footprint.w / 10), Math.round(footprint.h / 10)];
  const seams = (grid.cols - 1) * grid.rows + (grid.rows - 1) * grid.cols;
  const tapingMinutes = Math.round(seams * MIN_PER_SEAM);
  const messages: string[] = [];
  let verdict: SizeEvaluation['verdict'] = 'ok';
  const { loss } = simplified;

  if (!loss.feasible) {
    verdict = 'block';
    messages.push(
      loss.reason === 'radius'
        ? `Too small to drive: even after simplifying, the tightest bend is ${Math.round(loss.tightestRadiusMm * k)} mm and toy cars need at least ${Math.round(MIN_RADIUS_MM * k)} mm. Add sheets or use a thinner road.`
        : `Too short to be a track: only ${Math.round(loss.lengthMm * k)} mm of road fits. Add sheets or use a thinner road.`,
    );
  } else if (used / (k * k) < SMALL_BELOW) {
    verdict = 'warn';
    messages.push(
      `Small for this road width (${used} sheets, like ${Math.max(1, Math.round(used / (k * k)))} at 1-car width): ${loss.cornersDropped} corner(s) were dropped or merged, so it will look less like the real circuit. A thinner road or more sheets keeps the recognisable shape.`,
    );
  } else if (sheets > HUGE_ABOVE) {
    verdict = 'warn';
    messages.push(
      `Huge (${used} sheets): needs a clear floor of ${floorCm[0]} × ${floorCm[1]} cm and about ${tapingMinutes} minutes of taping, plus lots of ink.`,
    );
  }
  if (loss.feasible && (loss.radiusFloorMm ?? MIN_RADIUS_MM) < MIN_RADIUS_MM - 0.5) {
    if (verdict === 'ok') verdict = 'warn';
    messages.push(`Tight bends: to fit this circuit at this size some corners are as sharp as ${Math.round(loss.tightestRadiusMm * k)} mm. Cars will need a gentle push there; more sheets gives gentler corners.`);
  }
  if (loss.feasible && loss.overlapMm > 60) {
    if (verdict === 'ok') verdict = 'warn';
    messages.push(`In places the road runs closer to itself than one road width (about ${Math.round((loss.overlapMm * k) / 10)} cm of road overlaps). More sheets would separate it.`);
  }
  if (simplified.crossingsBefore > simplified.crossings.length && verdict === 'ok') {
    verdict = 'warn';
  }
  if (simplified.crossingsBefore > simplified.crossings.length) {
    messages.push(`This circuit crosses itself (${simplified.crossingsBefore}×) but the crossing is lost at this size; the shape is simplified into a loop. The bridge helper is planned for a later version.`);
  }
  const car = carSpec(carScale);
  if (roadWidthMm < minDrivableRoadMm(car)) {
    if (verdict === 'ok') verdict = 'warn';
    messages.push(`Road is ${Math.round(roadWidthMm)} mm: narrower than a ${car.scale} car (about ${car.widthMm} mm wide), so this is wall art, not a track to drive on.`);
  }
  return { roadWidthMm, scale: k, verdict, grid, footprint, messages, stats: { sheets: used, floorCm, tapingMinutes }, simplified };
}
