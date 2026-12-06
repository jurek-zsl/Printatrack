'use client';
import { useState } from 'react';
import type { PaperId } from '@/lib/types';

export const ROAD_PRESETS = [
  { label: 'Thin · art', mm: 20 },
  { label: '1 car', mm: 50 },
  { label: '2 lanes', mm: 90 },
  { label: '3 lanes', mm: 130 },
  { label: '5 lanes', mm: 210 },
] as const;

type Props = {
  sheets: number;
  paper: PaperId;
  footprintCm: [number, number];
  messages: string[];
  roadWidthMm?: number;
  onRoadWidth?: (mm: number) => void;
  onChange: (sheets: number, paper: PaperId) => void;
  onOpenChange?: (open: boolean) => void;
};

export function AdvancedSize({ sheets, paper, footprintCm, messages, roadWidthMm = 50, onRoadWidth, onChange, onOpenChange }: Props) {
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
          {onRoadWidth && (
            <div className="road-width">
              <label>
                <span>Road width <b>{roadWidthMm} mm</b></span>
                <input type="range" min={15} max={250} step={5} value={roadWidthMm} onChange={(e) => onRoadWidth(Number(e.target.value))} aria-label="Road width" />
              </label>
              <div className="lane-chips" role="group" aria-label="Road width presets">
                {ROAD_PRESETS.map((r) => (
                  <button key={r.mm} type="button" className={roadWidthMm === r.mm ? 'on' : ''} onClick={() => onRoadWidth(r.mm)}>{r.label}</button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => (<p key={m} className="caution"><b>Caution</b>{m}</p>))}
        </div>
      )}
    </div>
  );
}
