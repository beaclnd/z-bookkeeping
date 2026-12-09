import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { money } from '../lib/format';
import { RollingMoney } from './ui';
import { haptic } from '../lib/haptics';

type Pt = [number, number];

/** 单调三次插值路径（Fritsch–Carlson）：曲线平滑且不会冲出数据范围（不会画出负数支出） */
export function monotonePath(pts: Pt[]) {
  const n = pts.length;
  if (n === 0) return '';
  if (n === 1) return `M${pts[0][0]},${pts[0][1]}`;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1][0] - pts[i][0];
    slope[i] = (pts[i + 1][1] - pts[i][1]) / (dx[i] || 1);
  }
  const t: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) t[i] = 0;
    else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      t[i] = (w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]);
    }
  }
  t[n - 1] = slope[n - 2];
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += `C${pts[i][0] + h},${pts[i][1] + h * t[i]} ${pts[i + 1][0] - h},${pts[i + 1][1] - h * t[i + 1]} ${pts[i + 1][0]},${pts[i + 1][1]}`;
  }
  return d;
}

/**
 * 月度节奏曲线：当月每日金额的平滑曲线 + 渐变面积。
 * 入场沿路径描线绘出，端点光点亮起并轻柔脉冲 3 次；当月剩余天数以虚线基线示意。
 */
export function Sparkline({
  values,
  totalDays,
  tone = 'expense',
  height = 46,
}: {
  values: number[];
  totalDays: number;
  tone?: 'expense' | 'income';
  height?: number;
}) {
  const uid = useId().replace(/:/g, '');
  const W = 300;
  const H = height;
  const padTop = 6;
  const padBottom = 3;
  const max = Math.max(1, ...values);
  const span = Math.max(1, totalDays - 1);
  const pts: Pt[] = values.map((v, i) => [(i / span) * W, padTop + (1 - v / max) * (H - padTop - padBottom)]);
  const line = monotonePath(pts);
  const last = pts[pts.length - 1];
  const area = last ? `${line}L${last[0]},${H}L0,${H}Z` : '';
  const a = tone === 'expense' ? 'var(--viz-exp-a)' : 'var(--viz-inc-a)';
  const b = tone === 'expense' ? 'var(--viz-exp-b)' : 'var(--viz-inc-b)';
  const baseY = H - padBottom;

  if (!last) return <div style={{ height: H }} />;

  const defs = (
    <defs>
      <linearGradient id={`sl-${uid}`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" style={{ stopColor: a }} />
        <stop offset="100%" style={{ stopColor: b }} />
      </linearGradient>
      <linearGradient id={`sf-${uid}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" style={{ stopColor: b, stopOpacity: 0.26 }} />
        <stop offset="100%" style={{ stopColor: a, stopOpacity: 0 }} />
      </linearGradient>
    </defs>
  );

  // 所有入场动效都放在 HTML 层上做 transform / opacity（纯合成器线程）：
  // SVG 子元素无法独立合成，stroke-dashoffset 描线与 SVG 内的缩放 / 透明度动画会逐帧在主线程重绘。
  // 描线改为「擦除揭示」：外层裁切框从左向右移入，内层等距反向移动保持曲线静止，视觉上即从左向右绘出。
  return (
    <div className="relative" style={{ height: H }}>
      <div aria-hidden="true" className="spark-wipe absolute -inset-[3px] overflow-hidden">
        <div className="spark-wipe-inner absolute inset-0">
          <div className="spark-fill absolute inset-[3px]">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="size-full">
              {defs}
              <path d={area} fill={`url(#sf-${uid})`} />
            </svg>
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-[3px] size-[calc(100%-6px)] overflow-visible">
            {last[0] < W - 1 && (
              <line
                x1={last[0]}
                y1={baseY}
                x2={W}
                y2={baseY}
                stroke="var(--viz-grid)"
                strokeWidth={1.2}
                strokeDasharray="2 5"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            )}
            <path
              d={line}
              fill="none"
              stroke={`url(#sl-${uid})`}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      </div>
      {/* 端点光点用 HTML 绘制：既避免 preserveAspectRatio="none" 把圆拉成椭圆，脉冲也可走合成器 */}
      <span
        aria-hidden="true"
        className="absolute"
        style={{ left: `${(last[0] / W) * 100}%`, top: `${(last[1] / H) * 100}%`, width: 0, height: 0 }}
      >
        <span className="spark-dot-halo absolute -top-[3.5px] -left-[3.5px] size-[7px] rounded-full" style={{ background: b }} />
        <span
          className="spark-dot absolute -top-[3.5px] -left-[3.5px] size-[7px] rounded-full"
          style={{ background: b, boxShadow: '0 0 0 1.6px var(--base)' }}
        />
      </span>
    </div>
  );
}

/**
 * 图表入场「擦除揭示」：外框从左移入、内容等距反向移动保持静止，可见区域由左向右展开。
 * 只动画 HTML 层的 transform（合成器线程），取代 Recharts 的 JS 逐帧动画与 SVG 内的
 * stroke-dashoffset / 缩放动画（SVG 子元素无法独立合成，会在主线程逐帧重绘）。
 * 动画结束即撤掉裁切，Tooltip 等溢出内容不受影响。
 */
export function WipeReveal({ className = '', children }: { className?: string; children: ReactNode }) {
  const [done, setDone] = useState(false);
  return (
    <div className={`relative ${className}`}>
      <div
        className={`absolute -inset-1 ${done ? '' : 'wipe overflow-hidden'}`}
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget) setDone(true);
        }}
      >
        <div className={`absolute inset-0 p-1 ${done ? '' : 'wipe-inner'}`}>
          <div className="size-full">{children}</div>
        </div>
      </div>
    </div>
  );
}

export interface DonutDatum {
  id: number;
  name: string;
  icon: string;
  color: string;
  total: number;
  hidden?: boolean;
}

/**
 * 自绘交互环图：圆角弧段依次绘出；点选弧段（或悬停分类行）该段加粗外扩、其余渐隐，
 * 环心切换为该分类的图标 / 金额 / 占比，并提供「查看明细」入口。
 */
export function Donut({
  data,
  total,
  label,
  activeId,
  onActiveChange,
  onOpen,
}: {
  data: DonutDatum[];
  total: number;
  label: string;
  activeId: number | null;
  onActiveChange: (id: number | null) => void;
  onOpen: (id: number) => void;
}) {
  const S = 200;
  const R = 78;
  const BASE_W = 17;
  const ACTIVE_W = 25;
  const gap = data.length > 1 ? (2.6 * Math.PI) / 180 : 0;

  const segs = useMemo(() => {
    const sum = data.reduce((s, d) => s + d.total, 0) || 1;
    let acc = -Math.PI / 2;
    return data.map((d, i) => {
      const sweep = (d.total / sum) * Math.PI * 2;
      const start = acc;
      acc += sweep;
      return { d, i, start, end: acc, sweep };
    });
  }, [data]);

  const arc = (start: number, end: number, w: number) => {
    // 圆角端帽会向两侧各延伸 w/2，先把弧段两端收进去，保证段间缝隙清晰
    const inset = w / 2 / R + gap / 2;
    let s = start + inset;
    let e = end - inset;
    if (e <= s) {
      const mid = (start + end) / 2;
      s = mid - 0.0005;
      e = mid + 0.0005;
    }
    const large = e - s > Math.PI ? 1 : 0;
    const c = S / 2;
    return `M${c + R * Math.cos(s)},${c + R * Math.sin(s)}A${R},${R} 0 ${large} 1 ${c + R * Math.cos(e)},${c + R * Math.sin(e)}`;
  };

  const active = activeId !== null ? data.find((d) => d.id === activeId) : undefined;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[236px]">
      {/* 整环旋入：动画落在最外层 <svg> 盒上（可独立合成），不逐段描线 */}
      <svg
        viewBox={`0 0 ${S} ${S}`}
        className="donut-swirl size-full overflow-visible"
        role="img"
        aria-label={`${label}分类构成环图`}
        onClick={() => onActiveChange(null)}
      >
        <circle cx={S / 2} cy={S / 2} r={R} fill="none" stroke="var(--viz-track)" strokeWidth={BASE_W} />
        {segs.map(({ d, start, end }) => {
          const isActive = d.id === activeId;
          const w = isActive ? ACTIVE_W : BASE_W;
          return (
            <path
              key={d.id}
              d={arc(start, end, w)}
              fill="none"
              stroke={d.color}
              strokeWidth={w}
              strokeLinecap="round"
              className="donut-seg cursor-pointer"
              style={
                {
                  opacity: activeId === null || isActive ? 1 : 0.28,
                  filter: isActive ? `drop-shadow(0 4px 10px ${d.color}80)` : undefined,
                } as CSSProperties
              }
              onClick={(e) => {
                e.stopPropagation();
                haptic('tap');
                onActiveChange(isActive ? null : d.id);
              }}
            />
          );
        })}
      </svg>

      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        {active ? (
          <div key={active.id} className="animate-center-swap flex max-w-[128px] flex-col items-center">
            <span className="text-[22px] leading-none">{active.icon}</span>
            <div className="mt-1 truncate text-xs font-medium text-muted">
              {active.name} · {total ? ((active.total / total) * 100).toFixed(1) : '0'}%
            </div>
            <div className="num mt-0.5 text-[20px] leading-none font-bold">
              <span className="mr-0.5 text-xs font-semibold opacity-60">¥</span>
              <RollingMoney value={active.total} prefix="¥" splitDecimals />
            </div>
            {!active.hidden && (
              <button
                type="button"
                onClick={() => onOpen(active.id)}
                className="pointer-events-auto mt-1.5 flex min-h-8 items-center gap-0.5 rounded-full bg-accent/12 px-2.5 text-[11px] font-semibold text-accent transition-transform active:scale-95"
              >
                查看明细
                <ChevronRight size={12} aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <div key="total" className="animate-center-swap">
            <div className="eyebrow">总{label}</div>
            <div className="num mt-1 text-[26px] leading-none font-bold">
              <span className="mr-0.5 text-sm font-semibold opacity-60">¥</span>
              <RollingMoney value={total} prefix="¥" splitDecimals />
            </div>
            {data.length > 0 && <div className="mt-1.5 text-[10px] text-muted">轻点色环查看分类</div>}
          </div>
        )}
      </div>
    </div>
  );
}

const WEEK_HEAD = ['一', '二', '三', '四', '五', '六', '日'];
const WEEK_FULL = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/**
 * 消费日历热力图：周一开头的月历，五档光强；格子沿对角线波浪依次点亮；
 * 今天加光圈，未来日期淡化；点选某天显示当日金额与相对日均的差异。
 */
export function CalendarHeatmap({
  month,
  values,
  today,
  tone = 'expense',
}: {
  month: string;
  values: Map<string, number>;
  today: string;
  tone?: 'expense' | 'income';
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const [y, m] = month.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const label = tone === 'expense' ? '支出' : '收入';
  const nums = [...values.values()].filter((v) => v > 0);
  const max = Math.max(1, ...nums);
  const elapsed = month < today.slice(0, 7) ? days : month === today.slice(0, 7) ? Number(today.slice(8)) : 0;
  const sum = nums.reduce((s, v) => s + v, 0);
  const avg = elapsed > 0 ? sum / elapsed : 0;

  const level = (v: number) => {
    if (v <= 0) return 0;
    const r = Math.sqrt(v / max);
    return r > 0.8 ? 4 : r > 0.58 ? 3 : r > 0.36 ? 2 : 1;
  };
  // 五档光强取自主题化的 --heat-* 变量：高两档为实色并配专用文字色，深浅两种主题下均满足 WCAG AA 对比度
  const fill = (lv: number) => (lv === 0 ? 'var(--viz-track)' : `var(--heat-${lv})`);

  const cells: ({ date: string; day: number; v: number; future: boolean } | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: days }, (_, i) => {
      const date = `${month}-${String(i + 1).padStart(2, '0')}`;
      return { date, day: i + 1, v: values.get(date) ?? 0, future: date > today };
    }),
  ];

  const sel = selected ? cells.find((c) => c?.date === selected) : null;

  return (
    <div data-heat-tone={tone}>
      <div className="mb-1.5 grid grid-cols-7 gap-1.5 text-center text-[10px] font-medium text-muted">
        {WEEK_HEAD.map((w) => (
          <span key={w}>{w}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5" key={month + tone}>
        {cells.map((c, idx) => {
          if (!c) return <span key={`e${idx}`} />;
          const lv = level(c.v);
          const row = Math.floor(idx / 7);
          const col = idx % 7;
          const isToday = c.date === today;
          const isSel = c.date === selected;
          return (
            <button
              key={c.date}
              type="button"
              disabled={c.future}
              aria-pressed={isSel}
              aria-label={`${Number(c.date.slice(5, 7))}月${c.day}日 ${label} ${money(c.v)} 元`}
              onClick={() => setSelected(isSel ? null : c.date)}
              className={`heat-cell relative grid aspect-square place-items-center rounded-[10px] text-[11px] font-semibold transition-transform duration-200 active:scale-90 disabled:cursor-default ${
                c.future ? 'border border-dashed border-current/15 text-muted opacity-45' : ''
              } ${isSel ? 'z-10 scale-110 shadow-[0_8px_20px_-6px_rgba(0,0,0,0.35)]' : ''} ${
                isToday ? 'ring-2 ring-accent ring-offset-1 ring-offset-transparent' : ''
              }`}
              style={
                {
                  '--w': row + col,
                  background: c.future ? 'transparent' : fill(lv),
                  color: lv >= 3 ? 'var(--heat-ink)' : undefined,
                } as CSSProperties
              }
            >
              <span className={`num ${lv >= 3 ? '' : lv === 0 ? 'text-muted' : 'text-fg'}`}>{c.day}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex min-h-9 items-center justify-between gap-2 text-[11px] text-muted">
        {sel ? (
          <div key={sel.date} className="animate-center-swap min-w-0 truncate">
            <span className="font-medium text-fg">
              {Number(sel.date.slice(5, 7))}月{sel.day}日 {WEEK_FULL[new Date(sel.date + 'T00:00:00').getDay()]}
            </span>
            <span className="num"> · {label} ¥{money(sel.v)}</span>
            {avg > 0 && sel.v > 0 && (
              <span className={`num ${sel.v > avg ? 'text-expense' : 'text-income'}`}>
                {' '}
                · {sel.v > avg ? '高于' : '低于'}日均 {Math.round(Math.abs(sel.v / avg - 1) * 100)}%
              </span>
            )}
          </div>
        ) : (
          <span className="num truncate">
            日均 ¥{money(Math.round(avg))} · {nums.length} 天有{label}
          </span>
        )}
        <span className="flex shrink-0 items-center gap-1" aria-hidden="true">
          少
          {[0, 1, 2, 3, 4].map((lv) => (
            <i key={lv} className="size-2.5 rounded-[3px]" style={{ background: fill(lv) }} />
          ))}
          多
        </span>
      </div>
    </div>
  );
}

/** Recharts 自定义柱形：圆角顶；强调柱（今天 / 当前月）发光。入场由外层 WipeReveal 从左到右依次揭示 */
export function RiseBar(props: {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  index?: number;
  fill?: string;
  glow?: string;
  dim?: boolean;
}) {
  const { x = 0, y = 0, width = 0, height = 0, fill, glow, dim } = props;
  if (height <= 0 || width <= 0) return null;
  const r = Math.min(width / 2, 6, height);
  const d = `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
  return (
    <path
      d={d}
      fill={fill}
      style={
        {
          opacity: dim ? 0.55 : 1,
          filter: glow ? `drop-shadow(0 4px 8px ${glow})` : undefined,
        } as CSSProperties
      }
    />
  );
}

/** 统一的胶囊式毛玻璃图表提示 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function ChartTip({ active, payload, label, unit }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass-strong rounded-2xl px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-medium text-muted">
        {label}
        {unit}
      </div>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {payload.map((p: any) => {
        const raw = p.payload?.color ?? p.stroke ?? p.color;
        const dot = typeof raw === 'string' && !raw.startsWith('url') ? raw : 'var(--accent)';
        return (
        <div key={p.dataKey ?? p.name} className="num flex items-center gap-1.5 font-semibold">
          <i className="size-2 rounded-full" style={{ background: dot }} />
          <span className="text-muted">{p.name}</span>
          <span>¥{Number(p.value).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}</span>
        </div>
        );
      })}
    </div>
  );
}
