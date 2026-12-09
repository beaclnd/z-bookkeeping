import { useId, useRef, useState, type CSSProperties } from 'react';
import { money } from '../../lib/format';
import type { MonthlyWrappedData } from '../../types';
import { useDeckGesture } from './Deck';
import { haptic } from '../../lib/haptics';

type Spectrum = NonNullable<MonthlyWrappedData['spectrum']>;

const A: [number, number] = [80, 184];
const B: [number, number] = [148, 184];
const C: [number, number] = [114, 72];
const DEPTH: [number, number] = [24, -14];
const pts = (arr: [number, number][]) => arr.map((p) => p.join(',')).join(' ');
const back = (p: [number, number]): [number, number] => [p[0] + DEPTH[0], p[1] + DEPTH[1]];

/**
 * 光谱棱镜：一束白光穿过玻璃三棱镜，散成各分类的色光打在立起的纸屏上，光带宽度对应占比。
 * 棱镜是有棱面、高光与投影的立体玻璃；左右拖动转动棱镜，光扫到哪一色就看哪一类的金额与笔数，也可点光带或色签
 */
export function Prism({ spectrum }: { spectrum: Spectrum }) {
  const gid = useId().replace(/:/g, '');
  const [sel, setSel] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<SVGGElement>(null);
  const drag = useRef({ sel0: 0 });
  const tiltTo = (deg: number, smooth = false) => {
    const g = bodyRef.current;
    if (!g) return;
    g.style.transition = smooth ? 'transform .35s cubic-bezier(.22,1,.36,1)' : 'none';
    g.style.transform = `rotate(${deg.toFixed(1)}deg)`;
  };
  useDeckGesture(boxRef, 'x', {
    down() {
      drag.current.sel0 = sel;
    },
    move(dx) {
      const n = Math.max(0, Math.min(spectrum.length - 1, drag.current.sel0 + Math.round(dx / 34)));
      tiltTo(Math.max(-14, Math.min(14, dx * 0.08)));
      if (n !== sel) {
        haptic('tick');
        setSel(n);
      }
    },
    end() {
      tiltTo(0, true);
    },
  });
  const M1: [number, number] = [(A[0] + C[0]) / 2 + 6, (A[1] + C[1]) / 2 - 3];
  const M2: [number, number] = [(B[0] + C[0]) / 2 + 8, (B[1] + C[1]) / 2 - 4];
  const sx0 = 236;
  const sx1 = 254;
  const sTop = 10;
  const sBot = 236;
  const H = sBot - sTop - 8;
  const [A2, B2, C2] = [back(A), back(B), back(C)];
  let y0 = sTop + 6;
  const bands = spectrum.map((c, i) => {
    const h = (H * c.share) / 100;
    const y1 = y0 + h;
    const band = { c, i, y0, y1, poly: `${M2[0]},${M2[1] + i * 1.8 - 5} ${M2[0]},${M2[1] + i * 1.8 - 3} ${sx0},${y1 - 1} ${sx0},${y0 + 1}` };
    y0 = y1;
    return band;
  });
  const cur = spectrum[sel] ?? spectrum[0];

  return (
    <div className="pr">
      <div ref={boxRef} className="pr-drag">
      <svg viewBox="0 -30 334 280" className="pr-svg" aria-hidden="true">
        <defs>
          <linearGradient id={`${gid}bm`} x1="0" x2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#fffdf6" />
          </linearGradient>
          <linearGradient id={`${gid}gf`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".85" />
            <stop offset=".5" stopColor="#eef4ff" stopOpacity=".35" />
            <stop offset="1" stopColor="#fff" stopOpacity=".6" />
          </linearGradient>
          <linearGradient id={`${gid}gs`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#dfe8f4" stopOpacity=".55" />
            <stop offset="1" stopColor="#fff" stopOpacity=".2" />
          </linearGradient>
          <linearGradient id={`${gid}scr`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" className="pr-scr1" />
            <stop offset="1" className="pr-scr2" />
          </linearGradient>
          <filter id={`${gid}b`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <filter id={`${gid}b2`} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="8" />
          </filter>
          {bands.map(({ c, i }) => (
            <linearGradient key={i} id={`${gid}c${i}`} x1="0" x2="1">
              <stop offset="0" stopColor={c.color} stopOpacity=".3" />
              <stop offset="1" stopColor={c.color} stopOpacity={i === sel ? 0.95 : 0.7} />
            </linearGradient>
          ))}
        </defs>
        <ellipse cx="130" cy="194" rx="78" ry="11" className="pr-shadow" filter={`url(#${gid}b)`} />
        <ellipse cx="250" cy="240" rx="40" ry="8" className="pr-shadow" filter={`url(#${gid}b)`} />
        <polygon points={`${sx0},${sTop} ${sx1},${sTop - 10} ${sx1},${sBot - 10} ${sx0},${sBot}`} fill={`url(#${gid}scr)`} className="pr-screen" />
        <polygon points={`${sx0},${sTop} ${sx1},${sTop - 10} ${sx1 + 2},${sTop - 9} ${sx0 + 2},${sTop + 1}`} fill="#fff" opacity=".8" />
        <g className="pr-rays" style={{ transformOrigin: `${M2[0]}px ${M2[1] + 30}px` } as CSSProperties}>
          <g filter={`url(#${gid}b2)`}>
            {bands.map(({ c, i, poly }) => (
              <polygon key={i} points={poly} fill={c.color} opacity={i === sel ? 0.55 : 0.3} />
            ))}
          </g>
          {bands.map(({ i, poly }) => (
            <polygon key={i} points={poly} fill={`url(#${gid}c${i})`} className="pr-band" onClick={() => setSel(i)} />
          ))}
          {bands.map(({ c, i, y0: a, y1: b }) => (
            <polygon key={i} points={`${sx0},${a + 1} ${sx1},${a - 9} ${sx1},${b - 11} ${sx0},${b - 1}`} fill={c.color} opacity={i === sel ? 0.6 : 0.32} />
          ))}
        </g>
        <g className="pr-beam" style={{ transformOrigin: `0px ${M1[1] + 30}px` } as CSSProperties}>
          <polygon points={`0,${M1[1] + 2} 0,${M1[1] + 14} ${M1[0]},${M1[1] + 2} ${M1[0]},${M1[1] - 2}`} fill="#fffdf6" opacity=".9" filter={`url(#${gid}b)`} />
          <polygon points={`0,${M1[1] + 5} 0,${M1[1] + 10} ${M1[0]},${M1[1] + 1} ${M1[0]},${M1[1] - 1}`} fill={`url(#${gid}bm)`} />
        </g>
        <g ref={bodyRef} className="pr-body">
        <polygon points={pts([A2, B2, C2])} fill="rgba(255,255,255,.2)" stroke="rgba(120,140,170,.35)" />
        <polygon points={pts([A, A2, B2, B])} fill="rgba(210,190,150,.35)" stroke="rgba(120,90,40,.25)" />
        <polygon points={pts([A, C, C2, A2])} fill="rgba(255,255,255,.3)" stroke="rgba(120,140,170,.3)" />
        <polygon points={pts([B, C, C2, B2])} fill={`url(#${gid}gs)`} stroke="rgba(255,255,255,.9)" />
        <polygon points={`${M1[0]},${M1[1]} ${M2[0]},${M2[1] - 5} ${M2[0]},${M2[1] + 6}`} fill={`url(#${gid}bm)`} opacity=".7" />
        <polygon points={pts([A, B, C])} fill={`url(#${gid}gf)`} className="pr-edge" />
        <polyline points={pts([A, C, B])} fill="none" stroke="#fff" strokeWidth="1.6" strokeOpacity=".95" transform="translate(.8 .8)" />
        <line x1={C[0]} y1={C[1]} x2={C2[0]} y2={C2[1]} stroke="#fff" strokeWidth="1.6" />
        <line x1={C[0] + 6} y1={C[1] + 20} x2={B[0] - 8} y2={B[1] - 12} stroke="#fff" strokeWidth="2.2" strokeOpacity=".8" strokeLinecap="round" />
        </g>
        {bands.map(({ c, i, y0: a, y1: b }) =>
          b - a >= 11 ? (
            <text key={i} x="262" y={(a + b) / 2 - 1} className={`pr-label${i === sel ? ' pr-label-on' : ''}`}>
              {c.name} {Math.round(c.share)}%
            </text>
          ) : null,
        )}
      </svg>
      </div>
      <div className="pr-chips" role="group" aria-label="支出分类">
        {spectrum.map((c, i) => (
          <button key={c.name} type="button" aria-pressed={i === sel} onClick={() => setSel(i)} className="pr-chip" style={{ '--c': c.color } as CSSProperties}>
            <i aria-hidden="true" />
            {c.name}
            <span className="num">{Math.round(c.share)}%</span>
          </button>
        ))}
      </div>
      {cur && (
        <p className="pr-detail num" aria-live="polite">
          <b style={{ color: cur.color }}>{cur.name}</b> · ¥{money(cur.total)} · {cur.count} 笔 · 占 {cur.share}%
        </p>
      )}
    </div>
  );
}
