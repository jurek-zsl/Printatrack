export type Pt = [number, number];
export type PaperId = 'A4' | 'A3' | 'Letter';
export type ThemeId = 'mono' | 'color';
export type Track = {
  id: string;
  name: string;
  country: string;
  lengthKm: number;
  centerline: Pt[]; // metres on disk
  closed: true;
  crossings: Pt[];
  start?: Pt; // real start/finish line; centerline runs in racing direction
  turns?: Pt[]; // official turn positions, turn 1 first
};
