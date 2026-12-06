# Printatrack v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser-only web app that turns a curated real circuit into a toy-sized, tiled, print-ready PDF (Ink-Saver and Full Color themes) for 1:64 cars.

**Architecture:** Static Next.js site. A build-time script converts OpenStreetMap circuits into clean track JSON. In the browser: simplify centerline to a sheet budget, build one SVG-able vector scene, tile it across sheets, export PDF with pdf-lib. All geometry is in millimetres on the printed floor mat.

**Tech Stack:** Next.js (App Router) + TypeScript, Vitest, pdf-lib, Vercel. Node script for OSM (Overpass API).

**Spec:** `docs/superpowers/specs/2026-12-06-printatrack-design.md`

## Global Constraints

- Road width default: **50 mm** (`ROAD_WIDTH_MM`).
- Minimum centerline turn radius start value: **130 mm** (`MIN_RADIUS_MM`; spec says tune with real cars, start about 12–15 cm).
- Overlap tab: **12 mm** (`OVERLAP_MM`). Unprintable printer margin assumed: **6 mm** (`PRINTER_MARGIN_MM`); overlap must exceed it.
- Paper: A4 (210×297), A3 (297×420), US Letter (215.9×279.4) mm.
- Default size: **medium, 12–16 A4 sheets** (default 14); Advanced size is collapsed by default.
- Size verdicts: `ok`, `warn` (tiny about 6 sheets or fewer, huge about 30+), `block` (min radius or min length impossible). Warnings use computed numbers, never canned text.
- Print at 100% scale; the UI and the PDF both say "do not Fit to page"; PDF has a 50 mm scale-check box.
- Badge text exactly: `Printed with Printatrack`, on every sheet. OSM attribution (`© OpenStreetMap contributors, ODbL`) in the app and every PDF sheet footer.
- Everything runs in the browser. No server, accounts, or database. No F1 logos or branding; circuit names only.
- Track file format is stable and loaded via a manifest (so more tracks, search and custom tracks plug in later).

## Review Focus

1. Closed centerline whose last point duplicates the first (OSM output): must not create a zero-length segment or a kink at the seam.
2. Self-crossing track (Suzuka): smoothing must not merge or shift the crossing; v1 draws both roads flat and the UI notes the bridge helper is coming.
3. Very elongated tracks (Le Mans-style): grid choice must not squash the track or exceed the sheet budget.
4. Sheets with no road on them: still numbered and shown in the assembly map, but flagged "blank, optional" and left out of the PDF unless the user opts in.
5. Content falling in the 6 mm printer margin or under an overlap tab: nothing essential (road, number, badge) may sit in the margin.

---

### Task 1: Scaffold, constants, types

**Files:**
- Create: project via `create-next-app` (TypeScript, App Router, no Tailwind needed), `vitest.config.ts`, `src/lib/units.ts`, `src/lib/types.ts`
- Test: `src/lib/units.test.ts`

**Interfaces:**
- Produces (`units.ts`): constants `ROAD_WIDTH_MM`, `MIN_RADIUS_MM`, `OVERLAP_MM`, `PRINTER_MARGIN_MM`; `PAPER: Record<PaperId, {w:number;h:number}>`.
- Produces (`types.ts`): `type Pt = [number, number]` (mm); `type PaperId = 'A4'|'A3'|'Letter'`; `type Track = { id:string; name:string; country:string; lengthKm:number; centerline:Pt[]; closed:true; crossings:Pt[] }` (centerline in metres on disk); `type ThemeId = 'mono'|'color'`.

- [ ] **Step 1: Write failing test** `units.test.ts`: `PAPER.A4` equals `{w:210,h:297}`; `PAPER.Letter` equals `{w:215.9,h:279.4}`; `OVERLAP_MM > PRINTER_MARGIN_MM`.
- [ ] **Step 2: Run** `npx vitest run src/lib/units.test.ts` → FAIL (module missing).
- [ ] **Step 3:** Scaffold Next.js, add Vitest, `git init`, create `units.ts` and `types.ts` with the values in Global Constraints.
- [ ] **Step 4: Run** the test → PASS.
- [ ] **Step 5: Commit** `chore: scaffold project, constants and types`.

### Task 2: Geometry utilities

**Files:** Create `src/lib/geometry.ts`; Test `src/lib/geometry.test.ts`

**Interfaces:**
- Produces: `dedupeClosed(pts:Pt[]):Pt[]` (drops duplicated final point and consecutive duplicates); `resample(pts:Pt[], stepMm:number):Pt[]` (closed loop, even spacing); `smoothClosed(pts:Pt[], iterations:number):Pt[]` (Chaikin or Laplacian, closed); `minRadius(pts:Pt[]):number` (smallest local radius of curvature, mm); `bounds(pts:Pt[]):{minX,minY,maxX,maxY}`; `length(pts:Pt[]):number`.

- [ ] **Step 1: Write failing tests:** `dedupeClosed` on a square whose last point equals its first returns 4 points (Review Focus 1); `minRadius` of a 100 mm circle sampled at 72 points is within 2% of 100; `resample` of that circle at 10 mm gives spacing within 5% of 10; `length` of a 100×100 square is 400.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the functions above; `minRadius` uses the circumradius of consecutive point triples.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: geometry utilities`.

### Task 3: Simplifier

**Files:** Create `src/lib/simplify.ts`; Test `src/lib/simplify.test.ts`

**Interfaces:**
- Consumes: Task 2 functions, `Track`, `MIN_RADIUS_MM`.
- Produces: `simplifyTrack(track:Track, targetW:number, targetH:number, opts?:{minRadius?:number}):SimplifyResult` where `SimplifyResult = { centerline:Pt[]; scale:number; crossings:Pt[]; loss:{ cornersDropped:number; tightestRadiusMm:number; lengthMm:number; feasible:boolean; reason?:'radius'|'length' } }`. Output is in mm, fitted inside `targetW×targetH` with margin of half a road width.

Approach: scale metres→mm to fit the footprint preserving aspect; resample; iteratively smooth/relax until `minRadius ≥ opts.minRadius` or iteration cap; count corners (curvature peaks) before vs after for `cornersDropped`; recompute crossings from segment intersections after smoothing; `feasible=false` with `reason` if the radius floor can't be reached or `lengthMm` is below 1000.

- [ ] **Step 1: Write failing tests** using a figure-8 fixture and an oval fixture: oval at 1100×800 mm returns `feasible:true` and `tightestRadiusMm ≥ 130`; a 20-corner star squeezed into 200×200 mm returns `feasible:false, reason:'radius'`; figure-8 output still reports exactly 1 crossing within 15 mm of the original crossing position (Review Focus 2); a 3:1 elongated oval fits inside the target with aspect preserved (Review Focus 3).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `simplifyTrack` per the approach above.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: track simplifier with loss report`.

### Task 4: Size budget and warnings

**Files:** Create `src/lib/budget.ts`; Test `src/lib/budget.test.ts`

**Interfaces:**
- Consumes: `PAPER`, `OVERLAP_MM`, `simplifyTrack`, `Track`.
- Produces:
  - `chooseGrid(aspect:number, sheets:number, paper:PaperId):{cols:number; rows:number; orientation:'portrait'|'landscape'}` (cols×rows ≤ sheets, closest to the track aspect).
  - `gridFootprintMm(grid, paper):{w:number;h:number}` (usable area accounting for overlap).
  - `evaluateSize(track:Track, sheets:number, paper:PaperId):{ verdict:'ok'|'warn'|'block'; grid; footprint; messages:string[]; stats:{ sheets:number; floorCm:[number,number]; tapingMinutes:number; inkPercent?:number }; simplified:SimplifyResult }`.

Rules: default `sheets=14`; `warn` when `sheets ≤ 6` or `≥ 30` (messages use `simplified.loss` numbers and floor size); `block` when `!simplified.loss.feasible` with the reason in the message. Taping time estimate: 1.5 min per seam.

- [ ] **Step 1: Write failing tests:** 14 A4 sheets for an oval → `ok`; 6 sheets for a 20-corner fixture → `warn` and message contains the dropped-corner count; 45 sheets → `warn` and message contains the floor size in cm; infeasible star → `block`; `chooseGrid(3,14,'A4')` yields cols/rows with cols/rows ratio nearest 3 and `cols*rows ≤ 14` (Review Focus 3); a Letter footprint differs from A4.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** per the rules.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: size budget and warnings`.

### Task 5: Track data pipeline and seed tracks

**Files:** Create `scripts/tracks.config.ts` (list of `{id,name,country,osmQuery}`), `scripts/build-tracks.ts`, `public/tracks/manifest.json`, `public/tracks/<id>.json`, `src/lib/library.ts`; Test `src/lib/library.test.ts`

**Interfaces:**
- Produces: `loadManifest():Promise<{id:string;name:string;country:string;lengthKm:number}[]>` and `loadTrack(id:string):Promise<Track>` (fetches `/tracks/...`; validates shape; throws on a non-closed or <20-point centerline).
- Script: `npm run build:tracks` queries Overpass for each config entry, stitches ways into one closed loop, projects lat/lon to metres, runs `dedupeClosed`, writes JSON, and writes the manifest sorted by name.

- [ ] **Step 1: Write failing tests** against fixture JSON: `loadTrack` returns a `Track` for a valid fixture, rejects a fixture with 10 points, and the loaded centerline passes `dedupeClosed` unchanged (Review Focus 1).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `library.ts` and the build script; generate seed tracks for Suzuka, Monaco, Spa, Silverstone, Monza and check each visually (numbers: closed, length within 5% of real).
- [ ] **Step 4: Run** tests → PASS; `npm run build:tracks` completes.
- [ ] **Step 5: Commit** `feat: track pipeline and 5 seed circuits`.

### Task 6: Scene builder and themes

**Files:** Create `src/lib/scene.ts`, `src/lib/themes/mono.ts`, `src/lib/themes/color.ts`; Test `src/lib/scene.test.ts`

**Interfaces:**
- Consumes: `SimplifyResult`, `ROAD_WIDTH_MM`, `ThemeId`.
- Produces: `buildScene(s:SimplifyResult, theme:ThemeId, footprint:{w:number;h:number}):Scene` where `Scene = { w:number; h:number; layers:Layer[] }`, `Layer = { kind:'fill'|'stroke'; paths:Pt[][]; color:string; widthMm?:number }`. Layers: `road` (offset polygon ±25 mm), `centerline` (dashed), `curbs` (color only: red/white alternating segments on corners), `grass`/`gravel` (color only), `startLine`. Mono uses black strokes only, no fills (ink-saver).
- Also: `sceneToSvg(scene):string` for the on-screen preview.

- [ ] **Step 1: Write failing tests:** every road polygon vertex lies within 25 mm (±1) of the centerline (width correct); mono scene contains zero `fill` layers except the white background; color scene contains a `curbs` layer; a self-crossing fixture produces road polygons for both passes (Review Focus 2); `sceneToSvg` output parses as valid XML.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** by offsetting the centerline by ±half road width and joining ends; curbs where local radius < 400 mm.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: scene builder with mono and color themes`.

### Task 7: Tiler

**Files:** Create `src/lib/tiler.ts`; Test `src/lib/tiler.test.ts`

**Interfaces:**
- Consumes: `Scene`, grid from Task 4, `PAPER`, `OVERLAP_MM`, `PRINTER_MARGIN_MM`.
- Produces: `tile(scene:Scene, grid, paper:PaperId):Sheet[]` where `Sheet = { index:number; col:number; row:number; originMm:Pt; blank:boolean; cutGuides:Pt[][]; overlapRects:{x:number;y:number;w:number;h:number}[]; label:string }` (label like `3 / 14 · R1 C3`); `assemblyMap(sheets:Sheet[], grid):{ cells:{index:number;col:number;row:number;blank:boolean}[] }`.

- [ ] **Step 1: Write failing tests:** a 4×3 A4 grid yields 12 sheets; adjacent sheets overlap by exactly `OVERLAP_MM` in the scene coordinates; sheets whose region has no road paths have `blank:true` but still appear in `assemblyMap` (Review Focus 4); every sheet's `cutGuides` lie inside the page; no non-blank sheet's essential content (label position) falls inside the 6 mm margin (Review Focus 5).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with blank detection by testing path bounds against each sheet's printable rectangle.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: tiler with overlaps, guides, assembly map`.

### Task 8: PDF export

**Files:** Create `src/lib/pdf.ts`; Test `src/lib/pdf.test.ts`

**Interfaces:**
- Consumes: `Scene`, `Sheet[]`, `PaperId`.
- Produces: `exportPdf(scene:Scene, sheets:Sheet[], paper:PaperId, opts:{ includeBlank:boolean; title:string }):Promise<Uint8Array>`. Page 1 is an instruction/assembly page (assembly map, print at 100%, "do not Fit to page", 50 mm scale-check box); each sheet page draws its slice of the scene, cut guides, label, badge `Printed with Printatrack` in the interior bottom-right (outside the overlap tab and the 6 mm margin), and the OSM attribution footer.

- [ ] **Step 1: Write failing tests:** with 12 sheets and `includeBlank:false` and 2 blank sheets, loaded PDF page count is 11 (1 instruction + 10); every non-instruction page text contains `Printed with Printatrack`; the instruction page text contains `100%`; page size for Letter is 612×792 pt (±1).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** with pdf-lib vector drawing (paths, not raster) and mm→pt conversion (×72/25.4).
- [ ] **Step 4: Run** → PASS; manually print one page and check the scale-check box measures 50 mm.
- [ ] **Step 5: Commit** `feat: PDF export with badge and instructions`.

### Task 9: UI

**Files:** Create/modify `src/app/page.tsx`, `src/components/{TrackPicker,ThemePicker,Preview,AdvancedSize,PrintChecklist}.tsx`; Test `src/components/AdvancedSize.test.tsx`

**Interfaces:**
- Consumes: `loadManifest`, `loadTrack`, `evaluateSize`, `buildScene`, `sceneToSvg`, `tile`, `exportPdf`.
- Flow: choose circuit → choose theme → live preview with sheet grid overlay → collapsed "Advanced size" (sheets slider, paper select, footprint in cm; shows `evaluateSize.messages`; `block` disables Generate; `warn` shows a "Generate anyway" button) → print checklist → Download PDF. Footer shows OSM attribution; a note on tracks with `crossings` says the bridge helper is coming.

- [ ] **Step 1: Write failing component tests:** AdvancedSize is collapsed on first render; setting sheets to 45 shows a message containing the floor size and a "Generate anyway" button; an infeasible result disables the Generate button.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the page and components; kid-friendly styling (bright, rounded, large buttons) is a design call for the builder.
- [ ] **Step 4: Run** → PASS; open the dev server and generate a PDF for Suzuka in both themes.
- [ ] **Step 5: Commit** `feat: UI flow`.

### Task 10: Library to ~30 and deploy

**Files:** Modify `scripts/tracks.config.ts`, `public/tracks/*`

- [ ] **Step 1:** Add about 25 more circuits with distinct shapes (Le Mans, Nürburgring, Interlagos, Zandvoort, Suzuka-like crossings, Bahrain, Marina Bay, COTA, Baku, Red Bull Ring, and others); run `npm run build:tracks`.
- [ ] **Step 2: Write a test** that loads every manifest entry and asserts `loadTrack` succeeds and `simplifyTrack` at 14 A4 sheets is `feasible` for at least 25 of them; any infeasible track is listed and either fixed or marked.
- [ ] **Step 3: Run** the test → PASS.
- [ ] **Step 4:** Deploy to Vercel; open the live site and generate one PDF per theme.
- [ ] **Step 5: Commit** `feat: library of ~30 circuits`.

---

## Self-review notes

- Spec coverage: size budget/warnings (T4), simplifier (T3), tiling/overlap/cut guides/assembly (T7), themes mono+color (T6), PDF/badge/attribution/scale check (T8), library/manifest (T5, T10), advanced size UI (T9). Poster theme, drawing/import, bridge helper, search are deferred per the spec's staging.
- Names checked across tasks: `simplifyTrack`, `evaluateSize`, `chooseGrid`, `buildScene`, `tile`, `exportPdf`.
