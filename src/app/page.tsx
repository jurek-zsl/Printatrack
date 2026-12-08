'use client';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { AdvancedSize } from '@/components/AdvancedSize';
import { carSpec, type CarScale } from '@/lib/car';
import { DownloadButton } from '@/components/DownloadButton';
import { PrintChecklist } from '@/components/PrintChecklist';
import { Preview } from '@/components/Preview';
import { DEFAULT_SHEETS, evaluateSize } from '@/lib/budget';
import { loadManifest, loadTrack, type ManifestEntry } from '@/lib/library';
import { exportPdf } from '@/lib/pdf';
import { buildScene } from '@/lib/scene';
import { tile } from '@/lib/tiler';
import type { PaperId, ThemeId, Track } from '@/lib/types';

export default function Page() {
  const [manifest, setManifest] = useState<ManifestEntry[]>([]);
  const [trackId, setTrackId] = useState('');
  const [track, setTrack] = useState<Track | null>(null);
  const [theme, setTheme] = useState<ThemeId>('color');
  const [sheetsRaw, setSheets] = useState(DEFAULT_SHEETS);
  const [paper, setPaper] = useState<PaperId>('A4');
  const [roadWidth, setRoadWidth] = useState(50);
  const [carScale, setCarScale] = useState<CarScale>('1:64');
  const [busy, setBusy] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [error, setError] = useState('');
  const sheets = useDeferredValue(sheetsRaw);

  useEffect(() => {
    loadManifest().then((m) => { setManifest(m); if (m.length) setTrackId(m[0].id); }).catch((e) => setError(String(e.message)));
  }, []);
  useEffect(() => {
    if (!trackId) return;
    loadTrack(trackId).then(setTrack).catch((e) => setError(String(e.message)));
  }, [trackId]);

  const evaluation = useMemo(() => (track ? evaluateSize(track, sheets, paper, roadWidth, carScale) : null), [track, sheets, paper, roadWidth, carScale]);
  const meta = useMemo(() => (track ? { id: track.id, name: track.name, lengthKm: track.lengthKm } : undefined), [track]);
  const scene = useMemo(() => (evaluation ? buildScene(evaluation.simplified, theme, evaluation.footprint, meta, evaluation.roadWidthMm) : null), [evaluation, theme, meta]);
  const tiles = useMemo(() => (scene && evaluation ? tile(scene, evaluation.grid, paper) : []), [scene, evaluation, paper]);
  const entry = manifest.find((m) => m.id === trackId);

  async function download() {
    if (!scene || !evaluation || !track) return;
    setBusy(true);
    try {
      const bytes = await exportPdf(scene, tiles, evaluation.grid, paper, { includeBlank: false, title: `${track.name} — Printatrack` });
      const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url; a.download = `printatrack-${track.id}-${theme}.pdf`; a.click();
      URL.revokeObjectURL(url);
    } finally { setBusy(false); }
  }

  const stats = evaluation && entry ? [
    ['Circuit length', `${entry.lengthKm.toFixed(2)}`, 'km'],
    ['Mat size', `${evaluation.stats.floorCm[0]}×${evaluation.stats.floorCm[1]}`, 'cm'],
    ['Sheets', String(evaluation.stats.sheets), paper],
    ['Taping', `~${evaluation.stats.tapingMinutes}`, 'min'],
  ] : [];

  return (
    <>
      <header className="topbar">
        <div className="brand"><i className="chk" aria-hidden /><b>PRINT<em>A</em>TRACK</b></div>
        <span className="tag">1:64 race mat generator</span>
      </header>

      <section className="hero">
        <div>
          <p className="kicker">{entry ? `${entry.country} · Selected circuit` : 'Select a circuit'}</p>
          <h1>{entry?.name ?? 'Loading…'}</h1>
        </div>
        <dl className="telemetry">
          {stats.map(([k, v, u]) => (
            <div key={k}><dt>{k}</dt><dd>{v}<small>{u}</small></dd></div>
          ))}
        </dl>
      </section>

      <main className="layout">
        <aside className="panel">
          <section>
            <h2><span>01</span>Circuit</h2>
            <div className="select"><select value={trackId} onChange={(e) => setTrackId(e.target.value)} aria-label="Circuit">
              {manifest.map((m) => (<option key={m.id} value={m.id}>{m.name} ({m.country})</option>))}
            </select></div>
          </section>
          <section>
            <h2><span>02</span>Style</h2>
            <div className="seg" role="group" aria-label="Style">
              <button type="button" className={theme === 'color' ? 'on' : ''} onClick={() => setTheme('color')}>Full colour</button>
              <button type="button" className={theme === 'mono' ? 'on' : ''} onClick={() => setTheme('mono')}>Ink saver</button>
            </div>
          </section>
          <section>
            <h2><span>03</span>Size</h2>
            {evaluation && (
              <AdvancedSize sheets={sheetsRaw} paper={paper} footprintCm={evaluation.stats.floorCm} messages={evaluation.messages} roadWidthMm={roadWidth} onRoadWidth={setRoadWidth} carScale={carScale} onCarScale={(c) => { setRoadWidth(Math.round((roadWidth / carSpec(carScale).widthMm) * carSpec(c).widthMm)); setCarScale(c); }} onChange={(s, p) => { setSheets(s); setPaper(p); }} onOpenChange={setAdvancedOpen} />
            )}
            {!advancedOpen && evaluation?.messages.map((m) => (<p key={m} className="caution"><b>Caution</b>{m}</p>))}
          </section>
          <section>
            <h2><span>04</span>Print</h2>
            <PrintChecklist />
            <DownloadButton verdict={evaluation?.verdict ?? 'block'} busy={busy} onClick={download} />
            {error && <p className="caution"><b>Error</b>{error}</p>}
          </section>
        </aside>
        <div className="stage">{scene ? <Preview scene={scene} sheets={tiles} centerline={evaluation?.simplified.centerline} start={evaluation?.simplified.start} scale={evaluation?.scale} carScale={carScale} /> : <p className="loading">Loading circuits…</p>}</div>
      </main>

      <footer>
        <span>Track data © OpenStreetMap contributors (ODbL) · F1 corner numbers via MultiViewer</span>
        <span>Printed with <b>Printatrack</b></span>
      </footer>
    </>
  );
}
