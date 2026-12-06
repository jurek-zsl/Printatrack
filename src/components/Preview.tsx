import { sceneToSvg, type Scene } from '@/lib/scene';
import type { Sheet } from '@/lib/tiler';

export function Preview({ scene, sheets }: { scene: Scene; sheets: Sheet[] }) {
  return (
    <div className="preview">
      <div dangerouslySetInnerHTML={{ __html: sceneToSvg(scene).replace(/ width="[^"]*" height="[^"]*"/, ' style="width:100%;height:auto;display:block"') }} />
      <svg viewBox={`0 0 ${scene.w} ${scene.h}`} className="grid-overlay" aria-hidden>
        {sheets.map((s) => (
          <rect key={s.index} x={s.originMm[0]} y={s.originMm[1]} width={s.pageW} height={s.pageH} fill="none" stroke="#1d3557" strokeOpacity={0.45} strokeDasharray="6 5" strokeWidth={1.2} />
        ))}
        {sheets.map((s) => (
          <text key={`t${s.index}`} x={s.originMm[0] + 22} y={s.originMm[1] + 34} fontSize={22} fill="#1d3557" fillOpacity={0.7}>{s.index}</text>
        ))}
      </svg>
    </div>
  );
}
