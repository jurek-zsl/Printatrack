# Printatrack — Design

Date: 2026-12-06 · Status: draft for approval

## Intent and why

Printatrack turns a real-world racing circuit (or a custom shape) into print-ready PDF sheets on a home printer. Two uses:

1. **Toy-car floor mats.** Kids race 1:64 die-cast cars (Hot Wheels, Matchbox) on a taped-together mat.
2. **Wall art.** A clean poster of the circuit to frame.

Every printed sheet carries a small "Printed with Printatrack" badge. The tracks should look cool to kids.

## Key insight: true scale is impossible

A 1:64 car is about 7 cm long and 3 cm wide. A real F1 track is about 13 m wide, which scales to about 20 cm; Spa is about 7 km, which scales to about 110 m. So Printatrack does not scale circuits. It makes them **toy-sized**:

- Road width is fixed at toy size (default about 5 cm: one car comfortably, two squeezed).
- The circuit's centerline is **simplified** to fit a chosen floor budget while keeping its recognisable shape.
- The simplifier is the core product feature.

## Goals

- Pick a circuit, get a mat that looks like it at about **10 A4 sheets**. (An earlier idea of 60 sheets was rejected: nobody will print that. The fix is the algorithm, not the size.)
- Output that a non-technical parent can print and tape without confusion: numbered sheets, overlap tabs, cut guides, an assembly map.
- Tracks that cars can actually drive: no curve tighter than the minimum radius.
- Runs entirely in the browser: private, free per print, works offline after load.
- Three visual themes: Ink-Saver mono, Full Color, Poster/Blueprint.

## Non-goals (v1)

- Searching or importing *any* circuit on Earth. The library is curated, about 30 tracks.
- Accounts, saving, sharing links, payments.
- True 1:64 scaling of the whole circuit.
- Official F1 logos, branding or trademarked artwork.

## Anti-goals (failure even if it technically works)

- A mat whose pages don't line up, or that prints blank at the edges because of printer margins.
- A "simplified" track nobody recognises, or one that cars can't drive.
- Silent bad output: a size that can't work must warn or refuse, never quietly produce junk.
- Heavy ink use by default (mono theme must really be cheap to print).

## Constraints

- Home printers can't print the outer ~5–6 mm of a page. Sheets must overlap by more than that (default 18 mm, trimmed at 10 mm).
- Paper sizes: A4, A3, US Letter (tabloid optional later).
- Print must be at 100% scale; the PDF carries a ruler/scale check box and the UI warns "do not Fit to page".
- Circuit data from OpenStreetMap (ODbL): attribution required in the app and in the PDF footer.
- Circuit names are fine; avoid F1 logos and other trademarked branding.

## Approaches considered

- **A. Server-side generation** with live OSM fetch: handles any circuit, but costs per print, needs infrastructure, and raises privacy and uptime concerns.
- **B. Browser-only with live OSM processing**: no server, but OSM data is messy and unreliable to process on the fly.
- **C. Hybrid (chosen)**: a build-time script converts about 30 flagship circuits from OSM into clean, hand-checked track files. The browser does everything else (simplify, tile, preview, PDF). Predictable quality, free, private. Custom drawing and GPX/SVG import use the same simplifier.

You chose C and a curated library of about 30.

## Design

### Stack (my call)

Next.js (App Router, TypeScript) as a static-first site on Vercel. No database in v1. Track files are static JSON.

### Pipeline

1. **Track data (build time).** A script reads OSM `highway=raceway` ways for each listed circuit and outputs `{ id, name, country, lengthKm, centerline[], crossings[] }`. Output is hand-reviewed. Tracks with crossings (Suzuka) are tagged for the bridge feature.
2. **Simplifier (browser).** Works like pen-drawing: reduce the centerline to its significant corners (Douglas–Peucker), drop or split corners that cannot be rounded with an arc of at least the minimum radius (hairpins split into two gentler turns), protect crossings, then round every corner with a circular arc. If infeasible, retry with progressively tighter radius floors (warn) before blocking. Reports loss: corners dropped, tightest radius, overlapping road.
3. **Size budget.** Default about 10 A4 sheets.
   - Small (under 40 sheets): which corners were lost, that it will look less like the real circuit.
   - Huge (over 80): page count, ink estimate, taping time, clear floor area needed.
   - Impossible (cannot satisfy minimum radius or minimum track length): hard block with an explanation.
4. **Renderer.** One vector scene (SVG) feeds both the on-screen preview and the PDF. Theme decides how the scene is drawn:
   - *Ink-Saver:* line art, minimal fills, kid-colourable surroundings.
   - *Full Color:* asphalt, red/white curbs, grass, gravel traps, grandstands, pit lane.
   - *Poster/Blueprint:* minimal, framing-friendly.
5. **Tiler.** Splits the scene over a sheet grid with 18 mm overlaps, trim guides on the left and top edges, sheet numbers, and an assembly map on the first page. Respects printer margins.
6. **PDF export.** Generated in the browser (pdf-lib or equivalent; builder to choose). The badge and OSM attribution are placed on every sheet footer or tab area so they survive cutting.

### UI (v1)

Single flow: choose circuit → choose theme → see a live preview with page grid → (optional Advanced size) → Download PDF. Preview shows how pages join. A "print checklist" (100% scale, tape, cut guides) shown before download.

### Badge

A small "Printed with Printatrack" badge, bottom corner of each sheet, in a place that stays on the final mat. Design of the badge itself is a builder/design call.

### Staging

1. **v1 core:** library of about 30 tracks, simplifier, size budget with warnings, tiler, PDF, Ink-Saver and Full Color themes.
2. **v1.1:** Poster/Blueprint theme, A3 and Letter polish.
3. **v2:** drawing tool and GPX/SVG import (same simplifier).
4. **v3:** 3D bridge/overpass helper for crossing tracks.
5. **Ongoing:** the curated library keeps growing over time, and a searchable "any circuit" lookup is added later. Custom tracks (v2) sit alongside it. To keep this open, track files use one stable format and the app loads a track list from a manifest, so new tracks, search and custom tracks all plug into the same simplifier and renderer.

## Decisions I made (please check)

- Fixed toy-size road width, about 5 cm default, instead of any real scaling.
- Hard block for impossible sizes rather than warn-only.
- Browser-only PDF generation; no accounts.
- Drawing/import and the bridge helper deferred to after v1.
- 18 mm overlap; trim the left and top edge at 10 mm and lay each sheet over its neighbour.
- Next.js on Vercel.

## Left to the builder

- Exact simplification algorithm and the minimum turn radius value (needs testing with real toy cars; start about 12–15 cm).
- PDF library choice.
- Which 30 circuits (start with Suzuka, Monaco, Spa, Silverstone, Monza, Interlagos, Zandvoort, Le Mans, Nürburgring and others with distinct, recognisable shapes).
- Visual design of themes, curbs and badge.
- Ink estimate method.
