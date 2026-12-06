'use client';
export function DownloadButton({ verdict, busy, onClick }: { verdict: 'ok' | 'warn' | 'block'; busy: boolean; onClick: () => void }) {
  const label = busy ? 'Making your track…' : verdict === 'warn' ? 'Generate anyway' : 'Download PDF';
  return (
    <button type="button" className={`cta ${verdict === 'warn' ? 'warn' : ''}`} disabled={verdict === 'block' || busy} onClick={onClick}>
      <span>{label}</span>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d="M5 12h12M12 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" /></svg>
    </button>
  );
}
