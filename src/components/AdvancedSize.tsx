'use client';
import { useState } from 'react';
import type { PaperId } from '@/lib/types';
import { CAR_SCALES, LANE_PRESETS, carSpec, roadForLanes, type CarScale } from '@/lib/car';

type Props = {
  sheets: number;
  paper: PaperId;
  footprintCm: [number, number];
  messages: string[];
  roadWidthMm?: number;
  onRoadWidth?: (mm: number) => void;
  carScale?: CarScale;
  onCarScale?: (c: CarScale) => void;
  onChange: (sheets: number, paper: PaperId) => void;
  onOpenChange?: (open: boolean) => void;
};

export function AdvancedSize({ sheets, paper, footprintCm, messages, roadWidthMm = 50, onRoadWidth, carScale = '1:64', onCarScale, onChange, onOpenChange }: Props) {
  const [open, setOpen] = useState(false);
  const car = carSpec(carScale);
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
          {onCarScale && (
            <label>
              <span>Toy car size</span>
              <span className="select"><select value={carScale} onChange={(e) => onCarScale(e.target.value as CarScale)} aria-label="Toy car size">
                {CAR_SCALES.map((c) => (<option key={c} value={c}>{carSpec(c).label}</option>))}
              </select></span>
            </label>
          )}
          {onRoadWidth && (
            <div className="road-width">
              <label>
                <span>Road width <b>{roadWidthMm} mm</b></span>
                <input type="range" min={Math.round(car.widthMm / 2)} max={Math.round(car.widthMm * 8.3)} step={1} value={roadWidthMm} onChange={(e) => onRoadWidth(Number(e.target.value))} aria-label="Road width" />
              </label>
              <div className="lane-chips" role="group" aria-label="Road width presets">
                {LANE_PRESETS.map((r) => {
                  const mm = roadForLanes(car, r.id);
                  return <button key={r.id} type="button" className={roadWidthMm === mm ? 'on' : ''} onClick={() => onRoadWidth(mm)}>{r.label}</button>;
                })}
              </div>
            </div>
          )}
          {messages.map((m) => (<p key={m} className="caution"><b>Caution</b>{m}</p>))}
        </div>
      )}
    </div>
  );
}
