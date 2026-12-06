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
    <div className="advanced">
      <p className="size-line"><b>{sheets}</b> sheets · {footprintCm[0]} × {footprintCm[1]} cm</p>
      <button type="button" className="link" aria-expanded={open} onClick={() => { setOpen(!open); onOpenChange?.(!open); }}>
        Advanced size {open ? '▴' : '▾'}
      </button>
      {open && (
        <div className="advanced-body">
          <label>
            <span>Sheets <b>{sheets}</b></span>
            <input type="range" min={1} max={60} value={sheets} onChange={(e) => onChange(Number(e.target.value), paper)} />
          </label>
          <label>
            <span>Paper</span>
            <span className="select"><select value={paper} onChange={(e) => onChange(sheets, e.target.value as PaperId)}>
              <option value="A4">A4</option>
              <option value="A3">A3</option>
              <option value="Letter">US Letter</option>
            </select></span>
          </label>
          {messages.map((m) => (<p key={m} className="caution"><b>Caution</b>{m}</p>))}
        </div>
      )}
    </div>
  );
}
