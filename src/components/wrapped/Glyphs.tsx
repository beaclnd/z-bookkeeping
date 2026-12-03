import { useId, useMemo } from 'react';
import { STAR_PATH, TEAL, layoutSpiral, linksOf, mixHex, parseMarks } from '../../lib/wrappedScene';

/** 平面的本月星座（藏书票底纹、画报册徽章里用） */
export function MiniConstellation({ month, marks, color, ink, size = 120, className = '' }: { month: string; marks: string; color: string; ink: string; size?: number; className?: string }) {
  const { nodes, links } = useMemo(() => {
    const days = parseMarks(marks);
    return { nodes: layoutSpiral(days, 100, month), links: linksOf(month, days) };
  }, [marks, month]);
  const star = (x: number, y: number, w: number, fill: string, stroke: string, key: number) => (
    <path key={key} d={STAR_PATH} fill={fill} stroke={stroke} strokeWidth={10} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(w / 104).toFixed(3)}) translate(-256 -172)`} />
  );
  return (
    <svg viewBox="-112 -112 224 224" width={size} height={size} className={className} aria-hidden="true">
      {links.map(([a, b]) => {
        const breeze = nodes[a].state === 'breeze' || nodes[b].state === 'breeze';
        return (
          <line
            key={`${a}-${b}`}
            x1={nodes[a].u}
            y1={nodes[a].v}
            x2={nodes[b].u}
            y2={nodes[b].v}
            stroke={breeze ? TEAL.color : color}
            strokeOpacity={0.8}
            strokeWidth={2.4}
            strokeDasharray={breeze ? '4 4' : undefined}
            strokeLinecap="round"
          />
        );
      })}
      {nodes.map((d) =>
        d.state === 'lit'
          ? star(d.u, d.v, 11 + d.n * 2.4, color, ink, d.day)
          : d.state === 'breeze'
            ? star(d.u, d.v, 12, TEAL.color, TEAL.ink, d.day)
            : d.state === 'off'
              ? <circle key={d.day} cx={d.u} cy={d.v} r={3} fill="currentColor" opacity={0.3} />
              : null,
      )}
    </svg>
  );
}

/** 烫金四芒星：金属渐变 + 斜面厚度 + 高光（藏书票称号星） */
export function FoilStar({ color, ink, size = 68 }: { color: string; ink: string; size?: number }) {
  const id = useId().replace(/:/g, '');
  const w = size;
  const box = w * 2;
  const c = box / 2;
  const k = w / 104;
  const t = (dx: number, dy: number) => `translate(${c + dx} ${c + dy}) scale(${k}) translate(-256 -172)`;
  return (
    <svg viewBox={`0 0 ${box} ${box}`} width={box} height={box} aria-hidden="true" className="foil-star">
      <defs>
        <linearGradient id={`${id}m`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset=".3" stopColor={color} />
          <stop offset=".52" stopColor={ink} />
          <stop offset=".7" stopColor={mixHex(color, '#ffffff', 0.55)} />
          <stop offset="1" stopColor={color} />
        </linearGradient>
        <radialGradient id={`${id}h`}>
          <stop offset="0" stopColor={color} stopOpacity=".7" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}b`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation={w * 0.06} />
        </filter>
      </defs>
      <circle cx={c} cy={c} r={w * 0.95} fill={`url(#${id}h)`} />
      <path d={STAR_PATH} transform={t(w * 0.09, w * 0.18)} fill="#2a1a06" opacity=".35" filter={`url(#${id}b)`} />
      <path d={STAR_PATH} transform={t(0, w * 0.045)} fill={ink} />
      <path d={STAR_PATH} transform={t(0, 0)} fill={`url(#${id}m)`} />
      <path d={STAR_PATH} transform={t(0, 0)} fill="none" stroke="#fff8e0" strokeOpacity=".9" strokeWidth={1.2 / k} />
      <path d={`M${c} ${c - w * 0.62} L${c + w * 0.07} ${c - w * 0.05} L${c} ${c} Z`} fill="#fff" opacity=".45" />
      <path d={`M${c - w * 0.5} ${c} L${c - w * 0.05} ${c - w * 0.05} L${c} ${c} Z`} fill="#fff" opacity=".3" />
    </svg>
  );
}
