import { useId, useRef, useState, type CSSProperties } from 'react';
import { GOLD, TEAL } from '../../lib/wrappedScene';
import { useDeckGesture } from './Deck';

const LABELS = ['一', '二', '三', '四', '五', '六', '日'];
/** 周一在前的顺序 → 服务端周日在前的下标 */
const IDX = [1, 2, 3, 4, 5, 6, 0];
const FAMILY = { color: '#ff8a5c', ink: '#b0461a' };

function catmull(all: [number, number][], steps = 12) {
  const out: [number, number][] = [];
  for (let i = 0; i < all.length - 1; i++) {
    const p0 = all[Math.max(0, i - 1)];
    const p1 = all[i];
    const p2 = all[i + 1];
    const p3 = all[Math.min(all.length - 1, i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(all[all.length - 1]);
  return out;
}
const attr = (arr: [number, number][]) => arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

/** 发光小球（双星用） */
function Orb({ x, y, r, gid }: { x: number; y: number; r: number; gid: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={r * 2.3} fill={`url(#${gid}h)`} />
      <circle cx={x} cy={y} r={r} fill={`url(#${gid}o)`} />
      <ellipse cx={x - r * 0.32} cy={y - r * 0.38} rx={r * 0.32} ry={r * 0.2} fill="#fff" opacity=".75" />
    </g>
  );
}

/**
 * 生活潮汐：一周七天化作一道有厚度的立体水带，记得多的那天浪头最高；
 * 家人同频最多的几天，浪面上悬着一对双星。手指在浪上左右划，浮标沿浪面漂到那一天，松手泛起一圈涟漪
 */
export function Tide({ weekdayCounts, coLitWeekdays }: { weekdayCounts: number[]; coLitWeekdays?: number[] }) {
  const gid = useId().replace(/:/g, '');
  const boxRef = useRef<HTMLDivElement>(null);
  const [bx, setBx] = useState<number | null>(null);
  const [ripple, setRipple] = useState(0);
  const from = useRef(0);
  /** 屏幕横坐标 → 浪面横坐标 */
  const toX = (clientX: number) => {
    const r = boxRef.current?.getBoundingClientRect();
    if (!r || !r.width) return 0;
    return ((clientX - r.left) / r.width) * (W + dx) - dx * 0.5;
  };
  useDeckGesture(boxRef, 'x', {
    down(e) {
      from.current = toX(e.clientX);
    },
    move(ddx) {
      const r = boxRef.current?.getBoundingClientRect();
      const k = r && r.width ? (W + dx) / r.width : 1;
      setBx(Math.max(4, Math.min(W - 4, from.current + ddx * k)));
    },
    end() {
      setRipple((n) => n + 1);
    },
  });
  const W = 300;
  const base = 128;
  const dx = 22;
  const dy = -24;
  const vals = IDX.map((i) => weekdayCounts[i] ?? 0);
  const max = Math.max(1, ...vals);
  const pts = vals.map((v, i): [number, number] => [12 + i * ((W - 24) / 6), base - 10 - (v / max) * 78]);
  const F = catmull([[0, pts[0][1] + 6], ...pts, [W, pts[6][1] + 8]]);
  const Bk = F.map(([x, y]): [number, number] => [x + dx, y + dy]);
  const peak = vals.indexOf(Math.max(...vals));
  // 家人同频最多的三天（至少 1 天）
  const twins = coLitWeekdays
    ? IDX.map((i, pos) => ({ pos, n: coLitWeekdays[i] ?? 0 }))
        .filter((t) => t.n > 0)
        .sort((a, b) => b.n - a.n)
        .slice(0, 3)
    : [];

  // 浮标：默认停在浪头最高的那天
  const bxv = bx ?? pts[peak][0];
  const wi = Math.max(0, Math.min(6, Math.round((bxv - 12) / ((W - 24) / 6))));
  let near = F[0];
  for (const p of F) if (Math.abs(p[0] - bxv) < Math.abs(near[0] - bxv)) near = p;
  const by = near[1] + dy * 0.5;
  const bxx = near[0] + dx * 0.5;
  const tagX = Math.max(58, Math.min(W + dx - 58, bxx));

  return (
    <div
      ref={boxRef}
      className="td-drag"
      onClick={(e) => {
        setBx(Math.max(4, Math.min(W - 4, toX(e.clientX))));
        setRipple((n) => n + 1);
      }}
    >
    <svg viewBox={`0 -40 ${W + dx} ${base + 62}`} className="td-svg" aria-hidden="true">
      <defs>
        <linearGradient id={`${gid}t`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#99f6e4" stopOpacity=".85" />
          <stop offset="1" stopColor="#2dd4bf" stopOpacity=".55" />
        </linearGradient>
        <linearGradient id={`${gid}f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={TEAL.color} stopOpacity=".72" />
          <stop offset="1" stopColor="#0f766e" stopOpacity=".25" />
        </linearGradient>
        <radialGradient id={`${gid}o`} cx=".36" cy=".3" r=".78">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".3" stopColor={FAMILY.color} />
          <stop offset="1" stopColor={FAMILY.ink} />
        </radialGradient>
        <radialGradient id={`${gid}h`}>
          <stop offset="0" stopColor={FAMILY.color} stopOpacity=".45" />
          <stop offset="1" stopColor={FAMILY.color} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${gid}g`} cx=".36" cy=".3" r=".8">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".32" stopColor={GOLD.color} />
          <stop offset="1" stopColor={GOLD.ink} />
        </radialGradient>
        <filter id={`${gid}b`} x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>
      <ellipse cx={W / 2 + 10} cy={base + 4} rx={W / 2 + 6} ry="9" className="td-shadow" filter={`url(#${gid}b)`} />
      <g className="td-water">
        <polygon points={attr([...F, ...[...Bk].reverse()])} fill={`url(#${gid}t)`} />
        <polyline points={attr(Bk)} fill="none" stroke="#0b6e64" strokeOpacity=".35" strokeWidth="1" />
        <polygon points={attr([F[F.length - 1], Bk[Bk.length - 1], [W + dx, base + dy], [W, base]])} fill="#0f766e" opacity=".55" />
        <polygon points={attr([...F, [W, base], [0, base]])} fill={`url(#${gid}f)`} />
        <polyline points={attr(F)} fill="none" stroke="#f0fffb" strokeWidth="1.8" strokeOpacity=".95" />
        <polyline points={attr(F)} fill="none" stroke="#0b6e64" strokeWidth="1" strokeOpacity=".5" transform="translate(0 1.6)" />
      </g>
      {twins.map(({ pos }, i) => {
        const sx = pts[pos][0] + dx * 0.5;
        const sy = pts[pos][1] + dy * 0.5;
        return (
          <g key={pos} className="td-twin" style={{ '--k': i } as CSSProperties}>
            <ellipse cx={sx} cy={sy} rx="11" ry="3.2" fill="#0b6e64" opacity=".3" />
            <line x1={sx - 5} y1={sy} x2={sx - 5} y2={sy - 20} stroke={FAMILY.color} strokeOpacity=".5" />
            <line x1={sx + 5} y1={sy} x2={sx + 5} y2={sy - 26} stroke={FAMILY.color} strokeOpacity=".5" />
            <Orb x={sx - 5} y={sy - 20} r={4.6} gid={gid} />
            <Orb x={sx + 5} y={sy - 26} r={3.8} gid={gid} />
          </g>
        );
      })}
      {ripple > 0 && <ellipse key={ripple} cx={bxx} cy={by + 4} rx="12" ry="3.6" className="td-ripple" />}
      <ellipse cx={bxx} cy={by + 4} rx="11" ry="3.2" fill="#0b6e64" opacity=".35" />
      <line x1={bxx} y1={by + 2} x2={bxx} y2={by - 26} className="td-mast" />
      <circle cx={bxx} cy={by - 30} r="7" fill={`url(#${gid}g)`} />
      <ellipse cx={bxx - 2.2} cy={by - 32.6} rx="2.4" ry="1.5" fill="#fff" opacity=".8" />
      <g transform={`translate(${tagX.toFixed(1)} ${(by - 50).toFixed(1)})`} className="td-tag">
        <rect x="-56" y="-22" width="112" height="26" rx="9" />
        <text y="-4">
          周{LABELS[wi]} · {vals[wi]} 笔{wi === peak && vals[peak] > 0 ? ' · 浪最高' : ''}
        </text>
      </g>
      {LABELS.map((w, i) => (
        <text key={w} x={pts[i][0]} y={base + 18} className={`td-day${i === wi ? ' td-day-peak' : ''}`}>
          {w}
        </text>
      ))}
    </svg>
    </div>
  );
}
