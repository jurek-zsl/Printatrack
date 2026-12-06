import { sceneToSvg, type Scene } from '@/lib/scene';
import type { Sheet } from '@/lib/tiler';

export function Preview({ scene, sheets }: { scene: Scene; sheets: Sheet[] }) {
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
        </svg>
      </div>
      <p className="preview-cap">Sheet numbers show the order to tape them together</p>
    </div>
  );
}
