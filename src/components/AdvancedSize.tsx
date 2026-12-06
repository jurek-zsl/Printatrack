'use client';
import { useState } from 'react';
import type { PaperId } from '@/lib/types';

type Props = {
  sheets: number;
  paper: PaperId;
  footprintCm: [number, number];
  messages: string[];
  onChange: (sheets: number, paper: PaperId) => void;
  onOpenChange?: (open: boolean) => void;
};

export function AdvancedSize({ sheets, paper, footprintCm, messages, onChange, onOpenChange }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <section className="advanced">
      <button type="button" className="link" aria-expanded={open} onClick={() => { setOpen(!open); onOpenChange?.(!open); }}>
        Advanced size {open ? '▴' : '▾'}
      </button>
      {open && (
        <div className="advanced-body">
          <label>
            Sheets: <b>{sheets}</b>
            <input type="range" min={1} max={100} value={sheets} onChange={(e) => onChange(Number(e.target.value), paper)} />
          </label>
          <label>
            Paper{' '}
            <select value={paper} onChange={(e) => onChange(sheets, e.target.value as PaperId)}>
              <option value="A4">A4</option>
              <option value="A3">A3</option>
              <option value="Letter">US Letter</option>
            </select>
          </label>
          <p className="muted">Finished mat: about {footprintCm[0]} × {footprintCm[1]} cm</p>
          {messages.map((m) => (
            <p key={m} className="warning">⚠ {m}</p>
          ))}
        </div>
      )}
    </section>
  );
}
