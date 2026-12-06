import { colorLayers } from './themes/color';
import { monoLayers } from './themes/mono';
import type { SimplifyResult } from './simplify';
import type { Pt, ThemeId } from './types';

export type Layer = {
  id: string;
  kind: 'fill' | 'stroke';
  paths: Pt[][];
  color: string;
  widthMm?: number;
  dash?: [number, number];
  closed?: boolean;
};
export type Scene = { w: number; h: number; layers: Layer[] };

export function buildScene(s: SimplifyResult, theme: ThemeId, footprint: { w: number; h: number }): Scene {
  const layers = theme === 'mono' ? monoLayers(s, footprint) : colorLayers(s, footprint);
  return { w: footprint.w, h: footprint.h, layers };
}

const f = (n: number) => Math.round(n * 100) / 100;
const pathD = (pts: Pt[], closed?: boolean) => 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L') + (closed ? 'Z' : '');

export function sceneToSvg(scene: Scene): string {
  const body = scene.layers
    .flatMap((l) =>
      l.paths.map((p) =>
        l.kind === 'fill'
          ? `<path d="${pathD(p, true)}" fill="${l.color}"/>`
          : `<path d="${pathD(p, l.closed)}" fill="none" stroke="${l.color}" stroke-width="${l.widthMm ?? 1}" stroke-linejoin="round"${l.dash ? ` stroke-dasharray="${l.dash[0]} ${l.dash[1]}"` : ''}/>`,
      ),
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${scene.w} ${scene.h}" width="${scene.w}mm" height="${scene.h}mm">${body}</svg>`;
}
