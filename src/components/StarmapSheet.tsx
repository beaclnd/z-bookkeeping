import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useStore } from '../store';
import { money, today as localToday } from '../lib/format';
import { CONSTELLATIONS, LIGHT_WEEK_THRESHOLD, STARS, starsOf, type ConstellationSpec } from '../lib/stars';
import type { StarUnlock, WeekReview } from '../types';
import { ConstellationArt, LightDots, StarGlyph } from './StarGlyphs';
import { FamilyMoonCard } from './FamilyMoon';

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

function replayClass(el: HTMLElement | null, cls: string) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

const fmtDate = (d: string) => `${d.slice(0, 4)}年${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`;

/** 浅色星图纸光束里的金粉：[left%, top%, 时长 s, 延迟 s, 粒径 px]（固定排布，避免每次渲染随机） */
const DUST: [number, number, number, number, number][] = [
  [12, 70, 9, -1, 5], [22, 48, 11, -6, 3], [30, 82, 10, -3, 6], [38, 30, 12, -8, 4], [46, 62, 9.5, -2, 5],
  [54, 88, 11, -5, 3], [60, 40, 10.5, -9, 5], [68, 72, 12, -4, 3], [74, 22, 9, -7, 5], [82, 56, 11.5, -1.5, 4],
  [18, 26, 10, -3.5, 3], [50, 14, 12.5, -10, 4], [88, 80, 10, -6.5, 5], [34, 56, 11, -2.5, 3], [8, 40, 9.5, -8.5, 4],
  [26, 64, 12, -11, 5], [42, 90, 10, -4.5, 4], [58, 26, 11, -1, 3], [66, 50, 9, -5.5, 6], [78, 86, 12.5, -7.5, 4],
  [92, 34, 10.5, -3, 3], [16, 84, 11.5, -9.5, 5],
];

/** 盖天图式的同心圆与放射线（仅浅色星图纸显示） */
function PaperChart() {
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6;
    return [210 + 60 * Math.cos(a), 210 + 60 * Math.sin(a), 210 + 210 * Math.cos(a), 210 + 210 * Math.sin(a)].map((v) => v.toFixed(1));
  });
  return (
    <svg className="paper-chart" viewBox="0 0 420 420">
      {[60, 110, 160, 210].map((r) => (
        <circle key={r} cx="210" cy="210" r={r} fill="none" stroke="currentColor" strokeOpacity={r === 160 ? 0.1 : 0.06} strokeWidth={r === 160 ? 1 : 0.8} strokeDasharray={r === 110 ? '2 4' : undefined} />
      ))}
      {rays.map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeOpacity="0.05" strokeWidth="0.8" />
      ))}
      <circle cx="132" cy="260" r="2" fill="#b5761a" fillOpacity="0.5" />
      <circle cx="96" cy="300" r="1.4" fill="currentColor" fillOpacity="0.3" />
      <circle cx="170" cy="330" r="1.6" fill="currentColor" fillOpacity="0.25" />
    </svg>
  );
}

/** 深色夜空：星图打开后不久划过第一颗流星，之后每 6–12 秒一颗（WAAPI，仅 transform / opacity） */
function useShootingStars(open: boolean, host: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    if (!open || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let timer = 0;
    const fire = () => {
      const el = host.current;
      if (el && document.documentElement.dataset.theme === 'dark' && !document.hidden) {
        const star = document.createElement('i');
        star.className = 'shooting-star';
        const w = el.clientWidth;
        star.style.left = `${w * (0.35 + Math.random() * 0.55)}px`;
        star.style.top = `${20 + Math.random() * 120}px`;
        el.appendChild(star);
        const dist = 240 + Math.random() * 140;
        const anim = star.animate(
          [
            { transform: 'rotate(-28deg) translate3d(0, 0, 0) scaleX(0.2)', opacity: 0 },
            { transform: `rotate(-28deg) translate3d(${-dist * 0.3}px, 0, 0) scaleX(1)`, opacity: 1, offset: 0.25 },
            { transform: `rotate(-28deg) translate3d(${-dist}px, 0, 0) scaleX(0.6)`, opacity: 0 },
          ],
          { duration: 1100, easing: 'cubic-bezier(0.3, 0, 0.6, 1)' },
        );
        const done = () => star.remove();
        anim.finished.then(done, done);
      }
      timer = window.setTimeout(fire, 6000 + Math.random() * 6000);
    };
    timer = window.setTimeout(fire, 1200 + Math.random() * 1200);
    return () => window.clearTimeout(timer);
  }, [open, host]);
}

/** 一个星座：星图 + 选中星的故事 / 线索 */
function ConstellationCard({ spec, unlocks, index }: { spec: ConstellationSpec; unlocks: Map<string, StarUnlock>; index: number }) {
  const stars = starsOf(spec.id);
  const litIds = useMemo(() => new Set(stars.filter((s) => unlocks.has(s.id)).map((s) => s.id)), [stars, unlocks]);
  const today = localToday();
  const freshIds = useMemo(
    () => new Set(stars.filter((s) => unlocks.get(s.id)?.source === 'live' && unlocks.get(s.id)?.date === today).map((s) => s.id)),
    [stars, unlocks, today],
  );
  const defaultId = useMemo(() => {
    const lit = stars.filter((s) => litIds.has(s.id));
    return (lit.length ? lit.reduce((a, b) => ((unlocks.get(a.id)?.date ?? '') >= (unlocks.get(b.id)?.date ?? '') ? a : b)) : stars[0]).id;
  }, [stars, litIds, unlocks]);
  const [selectedId, setSelectedId] = useState(defaultId);
  const selected = stars.find((s) => s.id === selectedId) ?? stars[0];
  const selLit = litIds.has(selected.id);
  const complete = litIds.size === stars.length;

  return (
    <section
      className="starmap-stagger starmap-card rounded-[24px] p-4"
      style={{ '--s': index + 2, '--c': spec.color, '--ci': spec.ink } as CSSProperties}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <StarGlyph color={spec.color} ink={spec.ink} size={13} />
            <h3 className="font-editorial text-[17px] font-bold">{spec.name}</h3>
            <span className="text-[11px] text-muted">{spec.theme}</span>
          </div>
          {complete ? (
            <div className="cst-color mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ background: `${spec.color}26` }}>
              称号 · {spec.title}
            </div>
          ) : (
            <div className="mt-1 text-[11px] text-muted">集齐获得称号「{spec.title}」</div>
          )}
        </div>
        <div className="num shrink-0 text-right">
          <span className="cst-color text-lg font-bold">
            {litIds.size}
          </span>
          <span className="text-xs text-muted"> / {stars.length}</span>
        </div>
      </div>

      <ConstellationArt
        spec={spec}
        litIds={litIds}
        freshIds={freshIds}
        selectedId={selectedId}
        onSelect={(id) => {
          navigator.vibrate?.(4);
          setSelectedId(id);
        }}
        className="mx-auto my-2 w-full max-w-[320px]"
      />

      <div
        key={selected.id}
        className="star-detail relative rounded-2xl px-3 py-2.5"
        data-lit={selLit || undefined}
        style={selLit ? { background: `${spec.color}14` } : undefined}
      >
        <div className="flex items-center justify-between gap-2">
          <span className={`text-sm font-bold ${selLit ? 'cst-color' : ''}`}>
            {selLit || !spec.secret ? selected.name : '隐藏之星'}
          </span>
          <span className="num shrink-0 text-[11px] text-muted">
            {selLit ? `${unlocks.get(selected.id)?.source === 'backfill' ? '回溯点亮 · ' : ''}${fmtDate(unlocks.get(selected.id)!.date)}` : '未点亮'}
          </span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted">{selLit ? selected.story : selected.hint}</p>
        {selLit && (
          <span aria-hidden="true" className="paper-stamp">
            已点亮
          </span>
        )}
      </div>
    </section>
  );
}

/** 周复盘卡：点亮天数、支出与预算节奏、花得最多的一类 */
function ReviewCard({ review }: { review: WeekReview }) {
  const ratio = review.budgetPace ? review.expense / review.budgetPace : null;
  return (
    <section className="starmap-stagger starmap-card rounded-[24px] p-4" style={{ '--s': 1 } as CSSProperties}>
      <div className="eyebrow">周复盘</div>
      <h3 className="font-editorial mt-0.5 text-[17px] font-bold">{review.label}</h3>
      <div className="mt-3 flex items-center justify-between">
        <LightDots days={review.days} size={9} gap={7} />
        <span className="num text-xs text-muted">
          点亮 {review.litCount} 天{review.achieved ? ' · 光周达成' : ''}
        </span>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div className="starmap-inset rounded-2xl px-3 py-2.5">
          <div className="text-muted">本周支出</div>
          <div className="num mt-0.5 text-base font-bold">¥{money(review.expense)}</div>
          {ratio !== null && (
            <div className={`mt-0.5 text-[11px] font-semibold ${ratio <= 1 ? 'starmap-good' : 'starmap-bad'}`}>
              {ratio <= 1 ? `低于预算节奏 ${Math.round((1 - ratio) * 100)}%` : `超出预算节奏 ${Math.round((ratio - 1) * 100)}%`}
            </div>
          )}
        </div>
        <div className="starmap-inset rounded-2xl px-3 py-2.5">
          <div className="text-muted">花得最多的一类</div>
          {review.topCategory ? (
            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="text-base leading-none">{review.topCategory.icon}</span>
              <span className="truncate text-sm font-bold">{review.topCategory.name}</span>
            </div>
          ) : (
            <div className="mt-0.5 text-sm font-bold text-muted">—</div>
          )}
          {review.topCategory && <div className="num mt-0.5 text-[11px] text-muted">¥{money(review.topCategory.total)}</div>}
        </div>
      </div>
    </section>
  );
}

export default function StarmapSheet({ open, onClose, review }: { open: boolean; onClose: () => void; review?: WeekReview | null }) {
  const { starmap, reloadStarmap, online } = useStore();

  const sheetRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const dragAreaRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const skyRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dismissingRef = useRef(false);
  const initializedRef = useRef(false);
  const focusTimerRef = useRef<number | undefined>(undefined);
  const prevFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open && online) reloadStarmap();
  }, [open, online, reloadStarmap]);

  useEffect(
    () => () => {
      if (focusTimerRef.current !== undefined) window.clearTimeout(focusTimerRef.current);
    },
    [],
  );

  useShootingStars(open, skyRef);

  // 天幕视差：内容滚动时天幕只移动约 1/8，形成景深（rAF 合并，直接写 transform）
  useEffect(() => {
    const sc = scrollRef.current;
    const sky = skyRef.current;
    if (!open || !sc || !sky || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        sky.style.transform = `translate3d(0, ${(-Math.min(sc.scrollTop, 2400) * 0.12).toFixed(1)}px, 0)`;
      });
    };
    sky.style.transform = '';
    sc.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      sc.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(raf);
    };
  }, [open]);

  /** WAAPI 合成器退场：先送出屏幕，结束后再通知父级 */
  const dismiss = useCallback((fromY = 0, velocity = 0) => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet || dismissingRef.current) return;
    dismissingRef.current = true;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const remaining = Math.max(1, (sheet.offsetHeight || 620) - fromY);
    const v0 = Math.max(0, velocity);
    let duration: number;
    let easing: string;
    if (reduce) {
      duration = 1;
      easing = 'linear';
    } else if (v0 > 0.05 || fromY > 0) {
      const vAvg = Math.max(v0 * 1.15, 1.65);
      duration = Math.round(Math.min(300, Math.max(160, remaining / vAvg)));
      const y1 = Math.min(1, 0.25 * ((v0 * duration) / remaining));
      easing = `cubic-bezier(0.25, ${y1.toFixed(3)}, 0.55, 1)`;
    } else {
      duration = 250;
      easing = 'cubic-bezier(0.32, 0.72, 0, 1)';
    }
    sheet.style.transition = 'none';
    sheet.style.pointerEvents = 'none';
    sheet.style.transform = 'translate3d(0, 100%, 0)';
    const anim = sheet.animate([{ transform: `translate3d(0, ${fromY}px, 0)` }, { transform: 'translate3d(0, 100%, 0)' }], { duration, easing });
    if (backdrop) {
      const fromOpacity = backdrop.style.opacity || '1';
      backdrop.style.transition = 'none';
      backdrop.style.pointerEvents = 'none';
      backdrop.style.opacity = '0';
      backdrop.animate([{ opacity: fromOpacity }, { opacity: 0 }], { duration: reduce ? 1 : Math.round(duration * 0.9), easing: 'linear' });
    }
    const done = () => onCloseRef.current();
    anim.finished.then(done, done);
  }, []);

  // 打开 / 关闭的合成器入退场
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet || !backdrop) return;
    if (!initializedRef.current) {
      initializedRef.current = true;
      sheet.style.transform = 'translate3d(0, 100%, 0)';
      sheet.style.visibility = 'hidden';
      backdrop.style.opacity = '0';
      backdrop.style.visibility = 'hidden';
    }
    if (open) {
      if (focusTimerRef.current !== undefined) window.clearTimeout(focusTimerRef.current);
      dismissingRef.current = false;
      prevFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      sheet.style.transition = 'none';
      sheet.style.transform = reduce ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)';
      sheet.style.visibility = 'visible';
      sheet.style.pointerEvents = 'auto';
      backdrop.style.transition = 'none';
      backdrop.style.opacity = reduce ? '1' : '0';
      backdrop.style.visibility = 'visible';
      backdrop.style.pointerEvents = 'auto';
      // 每次打开都回到顶部：从复盘卡进入时复盘内容就在光周卡下方
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
      replayClass(surfaceRef.current, 'starmap-opening');
      if (!reduce) {
        void sheet.offsetHeight;
        const raf = window.requestAnimationFrame(() => {
          sheet.style.transition = 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1)';
          sheet.style.transform = 'translate3d(0, 0, 0)';
          backdrop.style.transition = 'opacity 0.24s ease-out';
          backdrop.style.opacity = '1';
        });
        focusTimerRef.current = window.setTimeout(() => sheetRef.current?.focus({ preventScroll: true }), 370);
        return () => window.cancelAnimationFrame(raf);
      }
      sheetRef.current?.focus({ preventScroll: true });
      return;
    }
    if (sheet.style.visibility === 'hidden') return;
    sheet.style.transition = 'none';
    sheet.style.transform = 'translate3d(0, 100%, 0)';
    sheet.style.visibility = 'hidden';
    backdrop.style.transition = 'none';
    backdrop.style.opacity = '0';
    backdrop.style.visibility = 'hidden';
    dismissingRef.current = false;
    prevFocusedRef.current?.focus?.({ preventScroll: true });
    prevFocusedRef.current = null;
  }, [open]);

  // 顶部拖拽区 1:1 跟手下拉关闭
  useEffect(() => {
    if (!open) return;
    const area = dragAreaRef.current;
    const sheet = sheetRef.current;
    if (!area || !sheet) return;
    type Drag = { startY: number; startX: number; lastY: number; lastTime: number; velocity: number; locked: 'y' | 'x' | null };
    let st: Drag | null = null;
    const applyDrag = (dy: number) => {
      const y = dy < 0 ? dy * 0.16 : dy;
      sheet.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      if (backdropRef.current) backdropRef.current.style.opacity = Math.max(0, 1 - Math.max(0, y) / 380).toFixed(3);
    };
    const start = (x: number, y: number) => {
      if (dismissingRef.current) return;
      st = { startY: y, startX: x, lastY: y, lastTime: performance.now(), velocity: 0, locked: null };
      sheet.style.transition = 'none';
      if (backdropRef.current) backdropRef.current.style.transition = 'none';
    };
    const move = (x: number, y: number, prevent: () => void) => {
      if (!st) return;
      const dy = y - st.startY;
      const dx = x - st.startX;
      if (st.locked === null) {
        if (Math.abs(dy) < 5 && Math.abs(dx) < 5) return;
        st.locked = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x';
      }
      if (st.locked !== 'y') return;
      prevent();
      const now = performance.now();
      if (now > st.lastTime) st.velocity = (y - st.lastY) / (now - st.lastTime);
      st.lastY = y;
      st.lastTime = now;
      applyDrag(dy);
    };
    const end = (y: number) => {
      if (!st) return;
      const { locked, startY, velocity } = st;
      st = null;
      if (locked !== 'y') return;
      const dy = y - startY;
      if (dy > 88 || (dy > 28 && velocity > 0.48)) dismiss(Math.max(0, dy), velocity);
      else {
        sheet.style.transition = 'transform 0.3s cubic-bezier(0.22, 1, 0.36, 1)';
        sheet.style.transform = 'translate3d(0, 0, 0)';
        if (backdropRef.current) {
          backdropRef.current.style.transition = 'opacity 0.24s ease-out';
          backdropRef.current.style.opacity = '1';
        }
      }
    };
    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || (e.target as HTMLElement)?.closest('button')) return;
      start(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTouchMove = (e: TouchEvent) => move(e.touches[0].clientX, e.touches[0].clientY, () => e.preventDefault());
    const onTouchEnd = (e: TouchEvent) => end(e.changedTouches[0]?.clientY ?? st?.lastY ?? 0);
    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || (e.target as HTMLElement)?.closest('button')) return;
      e.preventDefault();
      start(e.clientX, e.clientY);
      const mm = (ev: MouseEvent) => move(ev.clientX, ev.clientY, () => ev.preventDefault());
      const mu = (ev: MouseEvent) => {
        window.removeEventListener('mousemove', mm);
        window.removeEventListener('mouseup', mu);
        end(ev.clientY);
      };
      window.addEventListener('mousemove', mm);
      window.addEventListener('mouseup', mu);
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') dismiss();
    };
    area.addEventListener('touchstart', onTouchStart, { passive: true });
    area.addEventListener('touchmove', onTouchMove, { passive: false });
    area.addEventListener('touchend', onTouchEnd, { passive: true });
    area.addEventListener('touchcancel', onTouchEnd, { passive: true });
    area.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKey);
    return () => {
      area.removeEventListener('touchstart', onTouchStart);
      area.removeEventListener('touchmove', onTouchMove);
      area.removeEventListener('touchend', onTouchEnd);
      area.removeEventListener('touchcancel', onTouchEnd);
      area.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, dismiss]);

  const unlocks = useMemo(() => new Map((starmap?.stars ?? []).map((s) => [s.id, s])), [starmap]);

  if (typeof document === 'undefined') return null;

  const light = starmap?.light;
  const week = light?.thisWeek;
  const need = week ? Math.max(0, LIGHT_WEEK_THRESHOLD - week.litCount) : LIGHT_WEEK_THRESHOLD;
  const status = !light
    ? '正在读取星图…'
    : week?.achieved
      ? '本周已成光周'
      : light.resting
        ? `暂歇中 · 本周再点亮 ${need} 天即可续上`
        : light.run > 0
          ? `流光中 · 本周再点亮 ${need} 天成为光周`
          : `本周点亮 ${need} 天，点亮第一个光周`;

  return createPortal(
    <>
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="starmap-scrim fixed inset-x-0 top-0 z-[70] h-[100lvh] touch-none"
        style={{ willChange: 'opacity', pointerEvents: open ? 'auto' : 'none' }}
        onClick={() => dismiss()}
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-hidden={!open}
        inert={!open}
        aria-label="拾光星图"
        tabIndex={open ? -1 : undefined}
        className="fixed inset-x-0 bottom-0 z-[75] mx-auto max-w-md outline-none"
        style={{ willChange: 'transform', contain: 'layout style paint', pointerEvents: open ? 'auto' : 'none' }}
      >
        <div
          ref={surfaceRef}
          className="starmap-surface starmap-night relative flex max-h-[90dvh] flex-col overflow-hidden rounded-t-[32px]"
          data-open={open || undefined}
        >
          {/* 天幕（随滚动缓慢视差）：深色为夜空星点与闪烁层，浅色为星图纸的盖天图、纸纹、光束与金粉 */}
          <div ref={skyRef} aria-hidden="true" className="starmap-backdrop">
            <span className="starmap-sky" />
            <span className="starmap-twinkle tw-a" />
            <span className="starmap-twinkle tw-b" />
            <PaperChart />
            <span className="paper-beam">
              {DUST.map((d, i) => (
                <i key={i} style={{ left: `${d[0]}%`, top: `${d[1]}%`, '--d': `${d[2]}s`, '--dl': `${d[3]}s`, '--sz': `${d[4]}px` } as CSSProperties} />
              ))}
            </span>
          </div>
          <span aria-hidden="true" className="paper-grain" />

          <div ref={dragAreaRef} className="relative z-10 cursor-grab touch-none px-4 pt-1 pb-2 active:cursor-grabbing">
            <div aria-hidden="true" className="flex justify-center pt-2 pb-2">
              <div className="h-1.5 w-11 rounded-full bg-current opacity-25" />
            </div>
            <div className="starmap-stagger flex items-center justify-between gap-3" style={{ '--s': 0 } as CSSProperties}>
              <div>
                <div className="eyebrow">光周 · 星座 · 清风</div>
                <div className="flex items-center gap-2">
                  <h2 className="font-editorial text-[22px] leading-tight font-bold tracking-tight">拾光星图</h2>
                  <span aria-hidden="true" className="paper-seal">
                    <span>拾</span>
                    <span>光</span>
                    <span>星</span>
                    <span>图</span>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismiss()}
                aria-label="关闭星图"
                className="starmap-btn grid size-11 shrink-0 place-items-center rounded-full transition-transform active:scale-90"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div ref={scrollRef} className="relative z-10 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 pt-1 pb-safe">
            {/* 光周 */}
            <section className="starmap-stagger starmap-card rounded-[24px] p-4" style={{ '--s': 1 } as CSSProperties}>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="text-xs text-muted">连续光周</div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="starmap-big font-editorial num text-[40px] leading-none font-extrabold">{light?.run ?? 0}</span>
                    <span className="text-xs text-muted">周</span>
                  </div>
                </div>
                <div className="num text-right text-[11px] leading-relaxed text-muted">
                  <div>最长连续 {light?.longestRun ?? 0} 周</div>
                  <div>累计光周 {light?.totalWeeks ?? 0} 个</div>
                  <div>
                    已点亮 {unlocks.size} / {STARS.length} 颗星
                  </div>
                </div>
              </div>
              <div className="starmap-status mt-1.5 text-xs font-medium">{status}</div>
              {week && (
                <div className="mt-3 grid grid-cols-7 gap-1.5">
                  {week.days.map((d, i) => (
                    <div key={d.date} className="flex flex-col items-center gap-1">
                      <span className="spectrum-cell grid size-9 place-items-center rounded-xl" data-state={d.state}>
                        {d.state === 'tx' || d.state === 'breeze' ? (
                          <StarGlyph color={d.state === 'breeze' ? '#2dd4bf' : '#f5a32c'} ink={d.state === 'breeze' ? '#0b6e64' : '#9a5a06'} size={13} />
                        ) : (
                          <span className="size-1 rounded-full bg-current opacity-30" />
                        )}
                      </span>
                      <span className="text-[10px] text-muted">{WEEKDAYS[i]}</span>
                    </div>
                  ))}
                </div>
              )}
              <p className="mt-3 text-[11px] leading-relaxed text-muted">
                一周里有 {LIGHT_WEEK_THRESHOLD} 天记账或确认为清风日，就点亮一个光周（清风日每周最多计 3 天）。偶尔歇一周，连续光周不会中断。
              </p>
            </section>

            {review && <ReviewCard review={review} />}

            {/* 家庭月相（旧缓存可能没有 family 字段） */}
            {starmap?.family && (
              <section className="starmap-stagger starmap-card rounded-[24px] p-4" style={{ '--s': 1 } as CSSProperties}>
                <FamilyMoonCard family={starmap.family} />
              </section>
            )}

            {CONSTELLATIONS.map((c, i) => (
              <ConstellationCard key={c.id} spec={c} unlocks={unlocks} index={i} />
            ))}

            <p className="pt-1 pb-3 text-center text-[11px] text-muted">星只为习惯、节奏与觉察而亮，与花了多少钱无关</p>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
