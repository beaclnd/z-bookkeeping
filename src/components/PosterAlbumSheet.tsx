import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ApiError } from '../api';
import { syncAlbum } from '../lib/album';
import { readCachedAlbum } from '../lib/offline';
import { circleOnPlane, personaColors, project, ptsAttr, type Projection } from '../lib/wrappedScene';
import { useStore } from '../store';
import type { AlbumItem } from '../types';
import { MiniConstellation } from './wrapped/Glyphs';
import { monthCn, yearCn } from './wrapped/SealIntro';

const MonthlyWrappedModal = lazy(() => import('./MonthlyWrappedModal'));
const MONTHS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

/** 立体年轮：每个收藏的月份是一枚立在光柱上的星座徽章，近大远小；年轮转到最新的月份 */
function AlbumRing({ year, items, onPick }: { year: string; items: AlbumItem[]; onPick: (it: AlbumItem) => void }) {
  const P: Projection = { cx: 195, cy: 176, a: 56, D: 720 };
  const R = 136;
  const byMonth = new Map(items.map((it) => [Number(it.month.slice(5)) - 1, it]));
  const latest = items.length ? Math.max(...byMonth.keys()) : new Date().getMonth();
  // 最新的月份在右前方，更早的月份依次排向左前方，空着的月份退到后面
  const angOf = (i: number) => Math.PI / 4 - ((i - latest) / 12) * Math.PI * 2;
  const nodes = MONTHS.map((m, i) => {
    const a = angOf(i);
    const u = Math.cos(a) * R;
    const v = Math.sin(a) * R;
    return { m, i, u, v, it: byMonth.get(i), base: project(u, v, 0, P), top: project(u, v, 26, P) };
  }).sort((x, y) => x.top[3] - y.top[3]);
  const first = items.length ? Math.min(...byMonth.keys()) : latest;
  const arc: number[][] = [];
  for (let t = first; t <= latest + 0.001; t += 0.1) {
    const a = angOf(t);
    arc.push(project(Math.cos(a) * R, Math.sin(a) * R, 0, P));
  }
  const center = project(0, 0, 30, P);
  const centerBase = project(0, 0, 0, P);

  const coin = (n: (typeof nodes)[number]) => {
    const { it, base, top: tp, m, i } = n;
    if (!it) {
      const ring = Array.from({ length: 40 }, (_, q) => {
        const t = (q / 40) * Math.PI * 2;
        return project(n.u + Math.cos(t) * 15, n.v + Math.sin(t) * 15, 0, P);
      });
      return (
        <g key={i}>
          <polygon points={ptsAttr(ring)} className="ar-empty" />
          <text x={base[0]} y={base[1] + 4} className="ar-empty-t" style={{ fontSize: 10 * base[2] }}>
            {m}
          </text>
        </g>
      );
    }
    const k = tp[2];
    const rc = 22 * k;
    const { color, ink } = personaColors(it.glyph);
    const sz = rc * 2.1;
    return (
      <g key={i} className="ar-coin" onClick={() => onPick(it)}>
        <ellipse cx={base[0]} cy={base[1]} rx={16 * k} ry={6 * k} fill={color} opacity=".35" filter="url(#ar-b)" />
        <line x1={base[0]} y1={base[1]} x2={tp[0]} y2={tp[1] + rc} stroke={color} strokeOpacity=".55" strokeWidth={1.4 * k} />
        <circle cx={tp[0]} cy={tp[1] + 5 * k} r={rc} className="ar-coin-edge2" />
        <circle cx={tp[0]} cy={tp[1] + 2.5 * k} r={rc} className="ar-coin-edge" />
        <circle cx={tp[0]} cy={tp[1]} r={rc} fill="url(#ar-face)" className="ar-coin-face" strokeWidth={1.6 * k} />
        <clipPath id={`ar-c${i}`}>
          <circle cx={tp[0]} cy={tp[1]} r={rc - 2.4 * k} />
        </clipPath>
        <g clipPath={`url(#ar-c${i})`}>
          <g transform={`translate(${tp[0] - sz / 2} ${tp[1] - sz / 2})`}>
            <MiniConstellation month={it.month} marks={it.dayMarks} color={color} ink={ink} size={sz} />
          </g>
        </g>
        <ellipse cx={tp[0] - rc * 0.35} cy={tp[1] - rc * 0.45} rx={rc * 0.55} ry={rc * 0.26} fill="#fff" opacity=".22" transform={`rotate(-24 ${tp[0] - rc * 0.35} ${tp[1] - rc * 0.45})`} />
        <text x={tp[0]} y={tp[1] + rc + 17 * k} className="ar-label" style={{ fontSize: 11 * k }}>
          {m}月
        </text>
      </g>
    );
  };

  return (
    <svg viewBox="0 0 390 300" className="ar-svg" role="img" aria-label={`${year} 年画报年轮，已收藏 ${items.length} 个月`}>
      <defs>
        <filter id="ar-b" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
        <filter id="ar-f" x="-30%" y="-80%" width="160%" height="260%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
        <radialGradient id="ar-face" cx=".4" cy=".3" r=".8">
          <stop offset="0" className="ar-face1" />
          <stop offset="1" className="ar-face2" />
        </radialGradient>
        <radialGradient id="ar-orb" cx=".4" cy=".35" r=".7">
          <stop offset="0" stopColor="#fff6dc" stopOpacity=".95" />
          <stop offset=".4" stopColor="#f2c46d" stopOpacity=".55" />
          <stop offset="1" stopColor="#7c5cff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={P.cx} cy={project(0, 0, -10, P)[1] + 24} rx={R + 30} ry="40" className="ar-floor" filter="url(#ar-f)" />
      <polygon points={ptsAttr(circleOnPlane(R + 30, -10, P))} className="ar-slab" />
      <polygon points={ptsAttr(circleOnPlane(R + 30, 0, P))} className="ar-top" />
      <polygon points={ptsAttr(circleOnPlane(R, 0, P))} className="ar-track" />
      <polygon points={ptsAttr(circleOnPlane(56, 0, P))} className="ar-inner" />
      {arc.length > 1 && (
        <>
          <polyline points={ptsAttr(arc)} className="ar-arc-glow" filter="url(#ar-b)" />
          <polyline points={ptsAttr(arc)} className="ar-arc" />
        </>
      )}
      {nodes.filter((n) => n.top[3] < 0).map(coin)}
      <line x1={centerBase[0]} y1={centerBase[1]} x2={center[0]} y2={center[1]} stroke="#f2c46d" strokeOpacity=".35" />
      <circle cx={center[0]} cy={center[1]} r="44" fill="url(#ar-orb)" />
      <text x={center[0]} y={center[1] + 6} className="ar-year">
        {year}
      </text>
      <text x={center[0]} y={center[1] + 23} className="ar-count">
        {items.length} / 12
      </text>
      {nodes.filter((n) => n.top[3] >= 0).map(coin)}
    </svg>
  );
}

/** 「我的 · 画报册」：按年份翻看收进来的藏书票，点一枚徽章即可重温那个月的长卷 */
export default function PosterAlbumSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session, online, toast } = useStore();
  const uid = session?.user.id ?? 0;
  const [items, setItems] = useState<AlbumItem[]>(() => readCachedAlbum(uid) ?? []);
  const years = useMemo(() => [...new Set(items.map((it) => it.month.slice(0, 4)))].sort(), [items]);
  const [year, setYear] = useState(() => years[years.length - 1] ?? String(new Date().getFullYear()));
  const [reopen, setReopen] = useState<AlbumItem | null>(null);
  const [pending, setPending] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setItems(readCachedAlbum(uid) ?? []);
    if (!online) return;
    let alive = true;
    let first = true;
    // 老用户的往期画报由服务端分批自动补录，补录期间逐轮刷新年轮
    syncAlbum(uid, (list, left) => {
      if (!alive) return;
      setItems(list);
      setPending(left);
      if (first) {
        first = false;
        const ys = [...new Set(list.map((it) => it.month.slice(0, 4)))].sort();
        if (ys.length) setYear(ys[ys.length - 1]);
      }
    })
      .catch((e) => {
        if (alive && !(e instanceof ApiError && e.status === 0)) toast((e as Error).message || '画报册加载失败');
      })
      .finally(() => alive && setPending(0));
    return () => {
      alive = false;
    };
  }, [open, online, uid, toast]);

  useLayoutEffect(() => {
    if (!open) return;
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      rootRef.current?.animate([{ opacity: 0, transform: 'translate3d(0, 24px, 0)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
    }
    closeRef.current?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
    return () => prev?.focus?.({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (!open || reopen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, reopen, onClose]);

  if (!open || typeof document === 'undefined') return null;
  const yearItems = items.filter((it) => it.month.startsWith(year));
  const yi = years.indexOf(year);

  return createPortal(
    <div ref={rootRef} className="wr-root ar-root" role="dialog" aria-modal="true" aria-label="画报册">
      <div className="wr-surface" aria-hidden="true">
        <div className="wr-grain" />
        <div className="wr-sky" />
      </div>
      <button ref={closeRef} type="button" onClick={onClose} aria-label="关闭画报册" className="wr-close">
        <X size={18} aria-hidden="true" />
      </button>
      <div className="wr-scroll">
        <div className="ar-head">
          <div className="eyebrow">我的 · 画报册</div>
          <div className="ar-title-row">
            <h2 className="wr-h2 font-editorial">{yearCn(year)} 年轮</h2>
            {years.length > 1 && (
              <div className="ar-years">
                <button type="button" aria-label="上一年" disabled={yi <= 0} onClick={() => setYear(years[yi - 1])}>
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <button type="button" aria-label="下一年" disabled={yi < 0 || yi >= years.length - 1} onClick={() => setYear(years[yi + 1])}>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
          <p className="wr-sub" aria-live="polite">
            {pending > 0
              ? `正在把往期画报收进来…还剩 ${pending} 期`
              : yearItems.length
                ? `已收藏 ${yearItems.length} 个月 · 点徽章重温那个月的长卷`
                : '还没有收藏'}
          </p>
        </div>
        <AlbumRing year={year} items={yearItems} onPick={setReopen} />
        {yearItems.length === 0 ? (
          <p className="wr-note ar-empty-note">每月初打开上个月的拾光画报，在终幕点「收进画报册」，藏书票就会排进这圈年轮；更早的月份会自动收进来。</p>
        ) : (
          <ul className="ar-list">
            {[...yearItems].reverse().map((it) => {
              const { color, ink } = personaColors(it.glyph);
              return (
                <li key={it.month}>
                  <button type="button" className="ar-row" onClick={() => setReopen(it)}>
                    <span className="ar-row-mini" style={{ color: ink }}>
                      <MiniConstellation month={it.month} marks={it.dayMarks} color={color} ink={ink} size={44} />
                    </span>
                    <span className="min-w-0 flex-1 text-left">
                      <span className="ar-row-t font-editorial">
                        {monthCn(it.month)} · {it.title}
                      </span>
                      <span className="ar-row-s">
                        {it.basis || `点亮 ${it.litDays} 天`}
                        {it.scopeLabel ? ` · ${it.scopeLabel}` : ''}
                      </span>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" className="shrink-0 opacity-50" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {reopen && (
        <Suspense fallback={null}>
          <MonthlyWrappedModal open month={reopen.month} userId={reopen.scopeUser} ritual={false} onClose={() => setReopen(null)} />
        </Suspense>
      )}
    </div>,
    document.body,
  );
}
