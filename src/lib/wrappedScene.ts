/**
 * 拾光长卷的星盘几何：每天一颗星沿螺旋排开，记得越多升得越高。
 * 长卷里的立体星盘（CSS 3D）、画报册年轮与分享图（Canvas 透视投影）共用同一份布局，保证三处长得一样。
 */
import { CONSTELLATION_MAP } from './stars';

export type DayState = 'lit' | 'breeze' | 'off' | 'future';
export interface DayMark {
  day: number;
  /** 当天记了几笔（1–9；清风日、未点亮为 0） */
  n: number;
  state: DayState;
}
export interface DayNode extends DayMark {
  /** 盘面坐标（以盘心为原点，单位与半径一致） */
  u: number;
  v: number;
  /** 离开盘面的高度 */
  h: number;
}

export const TEAL = { color: '#14b8a6', ink: '#0b6e64' };
export const GOLD = { color: '#f5a32c', ink: '#9a5a06' };

/** 服务端刻记字符串 → 每天的状态 */
export function parseMarks(marks: string | undefined): DayMark[] {
  return [...(marks ?? '')].map((ch, i) => {
    if (ch >= '1' && ch <= '9') return { day: i + 1, n: Number(ch), state: 'lit' as const };
    if (ch === 'b') return { day: i + 1, n: 0, state: 'breeze' as const };
    if (ch === '-') return { day: i + 1, n: 0, state: 'future' as const };
    return { day: i + 1, n: 0, state: 'off' as const };
  });
}

function mulberry(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 星升起的高度（R = 盘面半径） */
export const heightOf = (d: DayMark, R: number) => (d.state === 'lit' ? (0.13 + d.n * 0.062) * R : d.state === 'breeze' ? 0.11 * R : 0);

/** 螺旋布局：从盘心向外两圈多，带按月份固定的轻微抖动，让每个月的星座各不相同 */
export function layoutSpiral(days: DayMark[], R: number, month: string): DayNode[] {
  const rnd = mulberry(Number(month.replace('-', '')) || 1);
  const last = Math.max(1, days.length - 1);
  return days.map((d, i) => {
    const t = i / last;
    const ang = -Math.PI / 2 + t * 2.15 * Math.PI * 2;
    const r = R * (0.11 + 0.85 * Math.pow(t, 0.92));
    const j = R * 0.06;
    return {
      ...d,
      u: Math.cos(ang) * r + (rnd() - 0.5) * j,
      v: Math.sin(ang) * r + (rnd() - 0.5) * j,
      h: heightOf(d, R),
    };
  });
}

/** 星线：同一周（周一开始）里相邻两天都点亮（记账或清风日）就连起来 */
export function linksOf(month: string, days: DayMark[]): [number, number][] {
  const [y, m] = month.split('-').map(Number);
  const out: [number, number][] = [];
  for (let i = 0; i < days.length - 1; i++) {
    const a = days[i];
    const b = days[i + 1];
    const on = (x: DayMark) => x.state === 'lit' || x.state === 'breeze';
    if (!on(a) || !on(b)) continue;
    // 第 i + 2 天是周一 → 跨周，不连
    if (new Date(y, m - 1, i + 2).getDay() === 1) continue;
    out.push([i, i + 1]);
  }
  return out;
}

/** 称号对应的星座光色（月相称号用淡紫） */
export function personaColors(glyph: string | undefined) {
  if (glyph && glyph !== 'moon') {
    const c = CONSTELLATION_MAP.get(glyph as never);
    if (c) return { color: c.color, ink: c.ink };
  }
  return glyph === 'moon' ? { color: '#a99cf0', ink: '#5b4fa8' } : GOLD;
}

export interface Projection {
  cx: number;
  cy: number;
  /** 盘面倾斜角（度） */
  a: number;
  /** 视距 */
  D: number;
}
/** 盘面 (u, v) 上方高 h 的点，绕 X 轴倾斜后做透视投影 → [屏幕 x, 屏幕 y, 缩放, 深度] */
export function project(u: number, v: number, h: number, P: Projection): [number, number, number, number] {
  const ca = Math.cos((P.a * Math.PI) / 180);
  const sa = Math.sin((P.a * Math.PI) / 180);
  const y = v * ca - h * sa;
  const z = v * sa + h * ca;
  const s = P.D / (P.D - z);
  return [P.cx + u * s, P.cy + y * s, s, z];
}
export function circleOnPlane(r: number, h: number, P: Projection, n = 72, ou = 0, ov = 0) {
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2;
    return project(ou + Math.cos(t) * r, ov + Math.sin(t) * r, h, P);
  });
}
export const ptsAttr = (arr: readonly (readonly number[])[]) => arr.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

/** 两色按比例混合（#rrggbb） */
export function mixHex(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `#${pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** 品牌四芒星 */
export const STAR_PATH = 'M256 112 C261 156 266 166 308 172 C266 178 261 188 256 232 C251 188 246 178 204 172 C246 166 251 156 256 112Z';
