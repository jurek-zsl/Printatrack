# 🏁 Printatrack

Turn a real racing circuit into a printable **1:64 toy-car race mat** (Hot Wheels / Matchbox) or a piece of wall art. Pick a circuit, pick a style, download a tiled PDF for your home printer, tape the sheets together, and race.

Everything runs in the browser: no server, no accounts, nothing uploaded.

## How it works

Real circuits can't be printed at true scale (Spa would be ~110 m of floor at 1:64), so Printatrack makes them **toy-sized**:

1. **Fixed road width** (50 mm) that fits 1:64 cars.
2. **Simplifier** fits the circuit's centerline into a sheet budget and softens only the bends tighter than a toy car can take (130 mm radius), reporting what it dropped.
3. **Size budget** defaults to **60 A4 sheets** (about 2.4 × 1.4 m) because that is where real circuits actually look like themselves; at 14 sheets most circuits collapse into blobs. A collapsed **Advanced size** panel allows 1–100 sheets, with warnings computed from the real result (under 40 sheets: shape heavily simplified; over 80: huge), and a hard block when a size can't work.
4. **Tiler** splits the mat into numbered sheets with 12 mm overlaps, cut guides and an assembly map (blank sheets are skipped).
5. **PDF export** (pdf-lib) adds a print-at-100% instruction page with a 50 mm scale-check box, and a *Printed with Printatrack* badge plus OSM attribution on every sheet.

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
- **Figure-8 circuits (e.g. Suzuka) lose their crossing** when simplified; the app warns about it. Keeping the crossing needs a topology-preserving simplifier, which is the prerequisite for the 3D bridge/overpass helper.
- Monaco and Silverstone aren't in the library yet (OSM data needs hand-fixing).
- The 130 mm minimum turn radius is a starting value and needs testing with real cars.

## Roadmap

1. Poster / Blueprint theme, A3 and Letter polish
2. Drawing tool and GPX/SVG import
3. Bridge / overpass helper for crossing tracks
4. Growing the curated library, then searchable circuits

See [`docs/superpowers/specs`](docs/superpowers/specs) and [`docs/superpowers/plans`](docs/superpowers/plans).

## Data and credits

Circuit geometry © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL. Circuit names are used descriptively; Printatrack is not affiliated with any racing series.
