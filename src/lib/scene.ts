import { colorLayers } from './themes/color';
import { monoLayers } from './themes/mono';
import type { Meta } from './themes/dress';
import type { SimplifyResult } from './simplify';
import type { Pt, ThemeId } from './types';

export type TextItem = { x: number; y: number; s: string; size: number };
export type Layer = {
  id: string;
  kind: 'fill' | 'stroke' | 'text';
  paths: Pt[][];
  color: string;
  widthMm?: number;
  dash?: [number, number];
  closed?: boolean;
  texts?: TextItem[]; // for kind 'text' (centred on x,y; size in mm)
};
export type Scene = { w: number; h: number; layers: Layer[] };

export function buildScene(s: SimplifyResult, theme: ThemeId, footprint: { w: number; h: number }, meta?: Meta): Scene {
  const m = meta ?? { id: 'track', name: '', lengthKm: 0 };
  const layers = theme === 'mono' ? monoLayers(s, footprint, m) : colorLayers(s, footprint, m);
  return { w: footprint.w, h: footprint.h, layers };
}

const f = (n: number) => Math.round(n * 100) / 100;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const pathD = (pts: Pt[], closed?: boolean) => 'M' + pts.map((p) => `${f(p[0])} ${f(p[1])}`).join('L') + (closed ? 'Z' : '');

export function sceneToSvg(scene: Scene): string {
  const body = scene.layers
    .flatMap((l) => {
      if (l.kind === 'text')
        return (l.texts ?? []).map(
          (t) => `<text x="${f(t.x)}" y="${f(t.y)}" font-size="${t.size}" font-family="Helvetica, Arial, sans-serif" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${l.color}">${esc(t.s)}</text>`,
        );
      return l.paths.map((p) =>
        l.kind === 'fill'
          ? `<path d="${pathD(p, true)}" fill="${l.color}"/>`
          : `<path d="${pathD(p, l.closed)}" fill="none" stroke="${l.color}" stroke-width="${l.widthMm ?? 1}" stroke-linejoin="round" stroke-linecap="butt"${l.dash ? ` stroke-dasharray="${l.dash[0]} ${l.dash[1]}"` : ''}/>`,
      );
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${scene.w} ${scene.h}" width="${scene.w}mm" height="${scene.h}mm">${body}</svg>`;
}
