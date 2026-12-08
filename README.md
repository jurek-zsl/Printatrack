# 🏁 Printatrack

Turn a real racing circuit into a printable **1:64 toy-car race mat** (Hot Wheels / Matchbox) or a piece of wall art. Pick a circuit, pick a style, download a tiled PDF for your home printer, tape the sheets together, and race.

Everything runs in the browser: no server, no accounts, nothing uploaded.

## How it works

Real circuits can't be printed at true scale (Spa would be ~110 m of floor at 1:64), so Printatrack makes them **toy-sized**:

1. **Road width** defaults to 50 mm, which fits one 1:64 car (about 30 mm wide).
2. **Simplifier** works the way you'd draw a track with a pen: it keeps only the corners that matter, then rounds every corner with a proper arc (so the minimum bend radius holds by construction). Corners that can't fit are dropped, hairpins are split into two gentler turns, and crossings are protected. If a circuit is too fiddly it tries progressively tighter bends before giving up, and the app says so.
3. **Size budget** defaults to about **10 A4 sheets** (a floor mat nobody minds printing). A collapsed **Advanced size** panel allows 1–60 sheets, with warnings computed from the real result (under 6 sheets: heavily simplified; over 30: huge; tight bends; roads overlapping), and a hard block when a size can't work.
4. **Road width** (Advanced size): presets from a thin 20 mm art road to 5 lanes (210 mm). The track is simplified at the 50 mm reference width on a virtual mat sized for the chosen width, then scaled uniformly, so a thin road keeps more of the circuit and a wide road simplifies more. Pick the toy car size (1:43, 1:64, 1:87 or 1:160) and the presets, the test car and the "too narrow to drive" warning follow it: a 20 mm road is wall art for 1:64 cars but a normal one-car road for 1:160.
5. **Tiler** splits the mat into numbered sheets with 18 mm overlaps, trim guides and an assembly map (blank sheets are skipped).
6. **PDF export** (pdf-lib) adds a print-at-100% instruction page with a 50 mm scale-check box, and a *Printed with Printatrack* badge plus OSM attribution on every sheet.

Themes: **Full color** (asphalt, red/white curbs, gravel, grass) and **Ink saver** (black line art).

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # vitest
npm run build:tracks   # regenerate public/tracks from OpenStreetMap (needs network)
```

Sample PDF from the command line: `npx tsx scripts/sample-pdf.ts suzuka color out.pdf`

## Project layout

| Path | What |
| --- | --- |
| `src/lib/geometry.ts` | polyline math: resample, smooth, radius, offset |
| `src/lib/simplify.ts` | toy-size simplifier + loss report |
| `src/lib/budget.ts` | sheet grid, footprint, size verdicts and warnings |
| `src/lib/scene.ts`, `themes/` | vector scene per theme |
| `src/lib/tiler.ts` | sheets, overlaps, cut guides, assembly map |
| `src/lib/pdf.ts` | PDF export |
| `src/components/`, `src/app/` | UI (Next.js App Router) |
| `scripts/` | OSM track pipeline, sample PDF tool |
| `public/tracks/` | curated circuit data + manifest |
| `docs/superpowers/` | design doc and implementation plan |

## Status and known limits

- v1 is working end to end: circuits, themes, size budget, tiling, PDF.
- Figure-8 circuits (Suzuka) keep their crossing at about 10 sheets, but their roads run very close together there; the app warns about overlaps. The bridge/overpass helper is still to do.
- The minimum turn radius (40 mm centreline, down to ~22 mm with a warning) is a starting value and needs testing with real cars.

## Roadmap

1. Poster / Blueprint theme, A3 and Letter polish
2. Drawing tool and GPX/SVG import
3. Bridge / overpass helper for crossing tracks
4. Growing the curated library, then searchable circuits

See [`docs/superpowers/specs`](docs/superpowers/specs) and [`docs/superpowers/plans`](docs/superpowers/plans).

## Data and credits

Circuit geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL. Circuit names are used descriptively; Printatrack is not affiliated with any racing series.

## Direction, start line and turn numbers

After adding or rebuilding circuits, run `npx tsx scripts/fetch-osm.ts`, `npx tsx scripts/fetch-multiviewer.ts` and then
`npx tsx scripts/annotate-tracks.ts`. Lap direction and the official turn count are kept by hand in
`scripts/circuit-facts.ts`. The start line comes from the OSM start marker, or else the middle of the pit lane.

Turn positions, by source:

- 20 Formula 1 circuits: corner data from [MultiViewer](https://multiviewer.app), listed in `scripts/multiviewer.ts`.
  It is an unofficial third-party source with no stated data licence that we know of, so check its terms before any
  commercial use.
- Mugello, Portimão and Road America: numbered in OpenStreetMap.
- Brands Hatch, Daytona, Donington, Fuji, Indianapolis, Kyalami, Laguna Seca, Sebring, Sepang and Watkins Glen:
  estimated from the biggest bends, so some numbers can sit on the wrong corner.
