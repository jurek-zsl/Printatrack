'use client';
export function DownloadButton({ verdict, busy, onClick }: { verdict: 'ok' | 'warn' | 'block'; busy: boolean; onClick: () => void }) {
  const label = busy ? 'Making your track…' : verdict === 'warn' ? 'Generate anyway' : 'Download PDF';
  return (
    <button type="button" className={`big ${verdict === 'warn' ? 'warn' : ''}`} disabled={verdict === 'block' || busy} onClick={onClick}>
      {label}
    </button>
  );
}
