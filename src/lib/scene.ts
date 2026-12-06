import { colorLayers } from './themes/color';
import { monoLayers } from './themes/mono';
import type { Meta } from './themes/dress';
import type { SimplifyResult } from './simplify';
import type { Pt, ThemeId } from './types';
import { ROAD_WIDTH_MM } from './units';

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
export type Scene = { w: number; h: number; roadWidthMm: number; layers: Layer[] };

function scaleLayer(l: Layer, k: number): Layer {
  return {
    ...l,
    paths: l.paths.map((p) => p.map((q) => [q[0] * k, q[1] * k] as Pt)),
    ...(l.widthMm !== undefined ? { widthMm: l.widthMm * k } : {}),
    ...(l.dash ? { dash: [l.dash[0] * k, l.dash[1] * k] as [number, number] } : {}),
    ...(l.texts ? { texts: l.texts.map((t) => ({ ...t, x: t.x * k, y: t.y * k, size: t.size * k })) } : {}),
  };
}

/**
 * `s` is simplified on a virtual mat where the road is the 50 mm reference width, so the whole scene is dressed at that
 * size and then scaled uniformly to `roadWidthMm`. A wider road is therefore the same track on a smaller virtual mat.
 */
export function buildScene(s: SimplifyResult, theme: ThemeId, footprint: { w: number; h: number }, meta?: Meta, roadWidthMm = ROAD_WIDTH_MM): Scene {
  const m = meta ?? { id: 'track', name: '', lengthKm: 0 };
  const k = roadWidthMm / ROAD_WIDTH_MM;
  const vfp = { w: footprint.w / k, h: footprint.h / k };
  // A blocked size can leave a degenerate track; show an empty mat rather than crash the dressing code.
  const layers: Layer[] = s.centerline.length < 8
    ? [{ id: 'background', kind: 'fill', paths: [[[0, 0], [vfp.w, 0], [vfp.w, vfp.h], [0, vfp.h]]], color: theme === 'mono' ? '#ffffff' : '#6bbf63' }]
    : theme === 'mono' ? monoLayers(s, vfp, m) : colorLayers(s, vfp, m);
  return { w: footprint.w, h: footprint.h, roadWidthMm, layers: k === 1 ? layers : layers.map((l) => scaleLayer(l, k)) };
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
