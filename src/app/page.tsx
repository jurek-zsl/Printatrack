'use client';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { AdvancedSize } from '@/components/AdvancedSize';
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

  const evaluation = useMemo(() => (track ? evaluateSize(track, sheets, paper) : null), [track, sheets, paper]);
  const scene = useMemo(() => (evaluation ? buildScene(evaluation.simplified, theme, evaluation.footprint) : null), [evaluation, theme]);
  const tiles = useMemo(() => (scene && evaluation ? tile(scene, evaluation.grid, paper) : []), [scene, evaluation, paper]);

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

  return (
    <>
      <header>
        <h1>🏁 Printatrack</h1>
        <p>Pick a real circuit. Print it. Race your toy cars on it.</p>
      </header>
      <main>
        <div className="panel">
          <h2>1. Circuit</h2>
          <select value={trackId} onChange={(e) => setTrackId(e.target.value)}>
            {manifest.map((m) => (<option key={m.id} value={m.id}>{m.name} ({m.country})</option>))}
          </select>
          <h2>2. Style</h2>
          <div className="themes">
            <button type="button" className={theme === 'color' ? 'on' : ''} onClick={() => setTheme('color')}>🎨 Full color</button>
            <button type="button" className={theme === 'mono' ? 'on' : ''} onClick={() => setTheme('mono')}>✏️ Ink saver</button>
          </div>
          {evaluation && (
            <AdvancedSize sheets={sheetsRaw} paper={paper} footprintCm={evaluation.stats.floorCm} messages={evaluation.messages} onChange={(s, p) => { setSheets(s); setPaper(p); }} onOpenChange={setAdvancedOpen} />
          )}
          {evaluation && <p className="muted">{evaluation.stats.sheets} sheets · about {evaluation.stats.floorCm[0]} × {evaluation.stats.floorCm[1]} cm · ~{evaluation.stats.tapingMinutes} min taping</p>}
          {!advancedOpen && evaluation?.messages.map((m) => (<p key={m} className="warning">⚠ {m}</p>))}
          <h2>3. Print</h2>
          <PrintChecklist />
          <DownloadButton verdict={evaluation?.verdict ?? 'block'} busy={busy} onClick={download} />
          {error && <p className="warning">{error}</p>}
        </div>
        <div>{scene ? <Preview scene={scene} sheets={tiles} /> : <p>Loading tracks…</p>}</div>
      </main>
      <footer>Track data © OpenStreetMap contributors (ODbL) · Printed with Printatrack</footer>
    </>
  );
}
