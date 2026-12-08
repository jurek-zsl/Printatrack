/** Hand-kept facts per circuit: official turn count and lap direction as seen on a north-up map. */
export type Fact = {
  turns: number;
  dir: 'cw' | 'acw' | 'figure8';
  at?: number[]; // hand-checked turn positions, metres from the start line (used where OSM has no numbering)
};

export const FACTS: Record<string, Fact> = {
  'albert-park': { turns: 14, dir: 'cw' },
  bahrain: { turns: 15, dir: 'cw' },
  barcelona: { turns: 14, dir: 'cw' },
  'brands-hatch': { turns: 9, dir: 'cw' },
  cota: { turns: 20, dir: 'acw' },
  daytona: { turns: 12, dir: 'acw' },
  donington: { turns: 12, dir: 'cw' },
  fuji: { turns: 16, dir: 'cw' },
  hungaroring: { turns: 14, dir: 'cw' },
  imola: { turns: 19, dir: 'acw' },
  indianapolis: { turns: 14, dir: 'cw' },
  interlagos: { turns: 15, dir: 'acw' },
  kyalami: { turns: 16, dir: 'acw' },
  'laguna-seca': { turns: 11, dir: 'acw' },
  mexico: { turns: 17, dir: 'cw' },
  monaco: { turns: 19, dir: 'cw' },
  montreal: { turns: 14, dir: 'cw' },
  monza: { turns: 11, dir: 'cw' },
  mugello: { turns: 15, dir: 'cw' },
  'nurburgring-gp': { turns: 15, dir: 'cw' },
  'paul-ricard': { turns: 15, dir: 'cw' },
  portimao: { turns: 15, dir: 'cw' },
  'red-bull-ring': { turns: 10, dir: 'cw', at: [450, 1100, 1375, 2200, 2400, 2690, 3000, 3200, 3750, 3960] },
  'road-america': { turns: 14, dir: 'cw' },
  sebring: { turns: 17, dir: 'cw' },
  sepang: { turns: 15, dir: 'cw' },
  shanghai: { turns: 16, dir: 'cw' },
  silverstone: { turns: 18, dir: 'cw' },
  spa: { turns: 19, dir: 'cw' },
  suzuka: { turns: 18, dir: 'figure8' },
  'watkins-glen': { turns: 11, dir: 'cw' },
  'yas-marina': { turns: 16, dir: 'acw' },
  zandvoort: { turns: 14, dir: 'cw' },
};
