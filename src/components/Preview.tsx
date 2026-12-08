'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { sceneToSvg, type Scene } from '@/lib/scene';
import type { Sheet } from '@/lib/tiler';
import type { Pt } from '@/lib/types';
import { layoutStart } from '@/lib/themes/dress';
import { makeRoute, cornerSpeedFactor, carSpec, carMinRadiusMm, minDrivableRoadMm, CAR_LENGTH_MM, CAR_WIDTH_MM, type CarScale } from '@/lib/car';

const COLOURS = ['#ff3b1f', '#ffc400', '#19a8ff', '#9be22a'];
const SPEEDS = [{ label: 'Slow', v: 250 }, { label: 'Cruise', v: 500 }, { label: 'Fast', v: 900 }];

function Car({ colour }: { colour: string }) {
  const L = CAR_LENGTH_MM, W = CAR_WIDTH_MM;
  return (
    <g>
      <rect x={-L / 2 + 1} y={-W / 2 + 1.5} width={L - 2} height={W - 3} rx={9} fill="rgba(0,0,0,0.28)" transform="translate(2 3)" />
      {[[-21, -1], [-21, 1], [20, -1], [20, 1]].map(([x, s], i) => (
        <rect key={i} x={x - 6} y={s < 0 ? -W / 2 - 1 : W / 2 - 5} width={12} height={6} rx={2} fill="#111" />
      ))}
      <path d={`M ${-L / 2} -9 Q ${-L / 2} ${-W / 2 + 1} -26 ${-W / 2 + 1} L 24 ${-W / 2 + 2} Q ${L / 2} -10 ${L / 2} 0 Q ${L / 2} 10 24 ${W / 2 - 2} L -26 ${W / 2 - 1} Q ${-L / 2} ${W / 2 - 1} ${-L / 2} 9 Z`} fill={colour} stroke="rgba(0,0,0,0.35)" strokeWidth={0.8} />
      <rect x={-L / 2 + 6} y={-3} width={L - 12} height={6} fill="#fff" opacity={0.85} />
      <path d="M -10 -10 L 8 -9 Q 13 0 8 9 L -10 10 Q -14 0 -10 -10 Z" fill="#101820" />
      <path d="M 8 -9 Q 13 0 8 9 L 5 8 Q 9 0 5 -8 Z" fill="#6fb7ff" opacity={0.7} />
      <circle cx={L / 2 - 3} cy={-9} r={2.2} fill="#fff7c2" />
      <circle cx={L / 2 - 3} cy={9} r={2.2} fill="#fff7c2" />
      <rect x={-L / 2 - 1} y={-W / 2 + 2} width={5} height={W - 4} rx={1.5} fill="#111" opacity={0.7} />
    </g>
  );
}

/** `centerline` is in virtual mm (road = 50 mm); `scale` converts it to the scene's real mm. */
export function Preview({ scene, sheets, centerline, scale = 1, carScale = '1:64', start }: { start?: Pt; scene: Scene; sheets: Sheet[]; centerline?: Pt[]; scale?: number; carScale?: CarScale }) {
  const spec = carSpec(carScale);
  const k = spec.lengthMm / CAR_LENGTH_MM; // the car is drawn at 1:64 size and scaled
  const route = useMemo(
    () => (centerline && centerline.length > 3 ? makeRoute(layoutStart(centerline, start).path.map((p) => [p[0] * scale, p[1] * scale] as Pt)) : null),
    [centerline, scale, start],
  );
  const carFits = scene.roadWidthMm >= minDrivableRoadMm(spec);
  const lanes = Math.max(1, Math.floor(scene.roadWidthMm / (spec.widthMm + 6 * k)));
  const [driving, setDriving] = useState(false);
  const [carOn, setCarOn] = useState(true);
  const [colour, setColour] = useState(COLOURS[0]);
  const [speed, setSpeed] = useState(500);
  const [dist, setDist] = useState(0);
  const [slowdown, setSlowdown] = useState(true);
  const slowRef = useRef(true);
  slowRef.current = slowdown;
  const distRef = useRef(0);
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => { distRef.current = 0; setDist(0); }, [route]);
  useEffect(() => {
    if (!driving || !route || !carOn) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const f = slowRef.current ? cornerSpeedFactor(route.radiusAt(distRef.current + spec.lengthMm)) : 1; // look a car-length ahead and brake
      distRef.current = (distRef.current + speedRef.current * f * dt) % route.total;
      setDist(distRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [driving, route, carOn]);

  // Parked: nose just behind the start line, so it sits on the grid.
  const pose = route ? route.at(dist) : null;
  const radius = route ? route.radiusAt(dist) : Infinity;
  const tight = driving && radius < carMinRadiusMm(spec) * 0.9; // a real car's turning limit, so it does not scale with the road

  return (
    <div className="preview">
      <div className="preview-inner">
        <div dangerouslySetInnerHTML={{ __html: sceneToSvg(scene).replace(/ width="[^"]*" height="[^"]*"/, ' style="width:100%;height:auto;display:block"') }} />
        <svg viewBox={`0 0 ${scene.w} ${scene.h}`} className="grid-overlay" aria-hidden>
          {sheets.map((s) => (
            <rect key={s.index} x={s.originMm[0]} y={s.originMm[1]} width={s.pageW} height={s.pageH} fill="none" stroke="#ffffff" strokeOpacity={0.5} strokeDasharray="7 6" strokeWidth={1.2} />
          ))}
          {sheets.map((s) => (
            <text key={`t${s.index}`} x={s.originMm[0] + 14} y={s.originMm[1] + 30} fontSize={24} fontWeight={700} fill="#fff" stroke="#000" strokeWidth={3} paintOrder="stroke" style={{ fontFamily: 'var(--font-display), sans-serif', fontStyle: 'italic' }}>
              {String(s.index).padStart(2, '0')}
            </text>
          ))}
          {carOn && pose && (
            <g data-testid="car" data-tight={tight || undefined} transform={`translate(${pose.x} ${pose.y}) rotate(${pose.angle}) scale(${k})`}>
              <Car colour={colour} />
              {tight && <rect x={-CAR_LENGTH_MM / 2 - 4} y={-CAR_WIDTH_MM / 2 - 4} width={CAR_LENGTH_MM + 8} height={CAR_WIDTH_MM + 8} rx={12} fill="none" stroke="#ff2a2a" strokeWidth={2.5} strokeDasharray="6 4" />}
            </g>
          )}
        </svg>
      </div>
      <div className="car-bar">
        <span className="car-label">{carScale} test car</span>
        <span className="car-fit" data-fits={carFits || undefined}>{carFits ? `${lanes} ${lanes === 1 ? 'car' : 'cars'} wide` : 'road too narrow for a car'}</span>
        <button className={`car-btn${driving ? ' on' : ''}`} disabled={!route || !carOn} onClick={() => setDriving((d) => !d)}>
          {driving ? 'Pause' : 'Drive'}
        </button>
        <button className="car-btn" disabled={!route} onClick={() => { setDriving(false); distRef.current = 0; setDist(0); setCarOn(true); }}>
          Park on grid
        </button>
        <div className="seg car-speed" role="group" aria-label="Speed">
          {SPEEDS.map((s) => (
            <button key={s.label} className={speed === s.v ? 'on' : ''} onClick={() => setSpeed(s.v)}>{s.label}</button>
          ))}
        </div>
        <div className="car-swatches" role="group" aria-label="Car colour">
          {COLOURS.map((c) => (
            <button key={c} aria-label={`Car colour ${c}`} className={colour === c ? 'on' : ''} style={{ background: c }} onClick={() => setColour(c)} />
          ))}
        </div>
        <label className="car-toggle"><input type="checkbox" checked={slowdown} onChange={(e) => setSlowdown(e.target.checked)} /> Slow in corners</label>
        <label className="car-toggle"><input type="checkbox" checked={carOn} onChange={(e) => { setCarOn(e.target.checked); if (!e.target.checked) setDriving(false); }} /> Show car</label>
      </div>
      <p className="preview-cap">Sheet numbers show the order to tape them together · the car is true {carScale} size (about {Math.round(spec.lengthMm / 10)} cm)</p>
    </div>
  );
}
