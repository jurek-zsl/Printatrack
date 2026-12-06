export type TrackConfig = { id: string; name: string; country: string; lat: number; lon: number; radiusM: number; realKm: number };
export const TRACKS: TrackConfig[] = [
  { id: 'suzuka', name: 'Suzuka', country: 'JP', lat: 34.8431, lon: 136.5408, radiusM: 2500, realKm: 5.807 },
  { id: 'monaco', name: 'Monaco', country: 'MC', lat: 43.7347, lon: 7.4206, radiusM: 2000, realKm: 3.337 },
  { id: 'spa', name: 'Spa-Francorchamps', country: 'BE', lat: 50.4372, lon: 5.9714, radiusM: 4000, realKm: 7.004 },
  { id: 'silverstone', name: 'Silverstone', country: 'GB', lat: 52.0786, lon: -1.0169, radiusM: 3000, realKm: 5.891 },
  { id: 'monza', name: 'Monza', country: 'IT', lat: 45.6156, lon: 9.2811, radiusM: 3500, realKm: 5.793 },
];
