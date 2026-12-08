import { dedupeClosed } from './geometry';
import type { Pt, Track } from './types';

export type ManifestEntry = { id: string; name: string; country: string; lengthKm: number };

export async function loadManifest(): Promise<ManifestEntry[]> {
  const res = await fetch('/tracks/manifest.json');
  if (!res.ok) throw new Error('Could not load track list');
  return (await res.json()) as ManifestEntry[];
}

export function validateTrack(raw: any): Track {
  if (!raw || raw.closed !== true) throw new Error('Track must be closed');
  if (!Array.isArray(raw.centerline) || raw.centerline.length < 20) throw new Error('Track needs at least 20 points');
  const centerline = dedupeClosed(raw.centerline as Pt[]);
  return {
    id: String(raw.id),
    name: String(raw.name),
    country: String(raw.country),
    lengthKm: Number(raw.lengthKm),
    centerline,
    closed: true,
    crossings: Array.isArray(raw.crossings) ? raw.crossings : [],
    ...(Array.isArray(raw.start) ? { start: raw.start as Pt } : {}),
    ...(Array.isArray(raw.turns) ? { turns: raw.turns as Pt[] } : {}),
  };
}

export async function loadTrack(id: string): Promise<Track> {
  const res = await fetch(`/tracks/${encodeURIComponent(id)}.json`);
  if (!res.ok) throw new Error(`Could not load track ${id}`);
  return validateTrack(await res.json());
}
