import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { CalendarHeart, ChevronLeft, ChevronRight, Sparkles, TrendingDown, TrendingUp, X } from 'lucide-react';
import { api, ApiError } from '../api';
import { daysInMonth, dayLabel, money, monthLabel, today } from '../lib/format';
import { cacheWrapped, markWrappedDismissed, readCachedWrapped } from '../lib/offline';
import { useStore } from '../store';
import type { MonthlyWrappedData } from '../types';
import { CoOrbitMark, WaxEnvelopeMark } from './GamificationGlyphs';
import { CategoryGlyph, LightArcWatermark, RollingMoney, Skeleton } from './ui';
import { StarGlyph } from './StarGlyphs';
import { MoonGlyph } from './FamilyMoon';
import { CONSTELLATION_MAP, STAR_MAP } from '../lib/stars';

const SLIDE_COUNT = 4;
const MON_FIRST_ORDER = [
  { idx: 1, label: '一' },
  { idx: 2, label: '二' },
  { idx: 3, label: '三' },
  { idx: 4, label: '四' },
  { idx: 5, label: '五' },
  { idx: 6, label: '六' },
  { idx: 0, label: '日' },
];

export default function MonthlyWrappedModal({
  open,
  month,
  userId = 0,
  onClose,
}: {
  open: boolean;
  month: string;
  userId?: number;
  onClose: () => void;
}) {
  const { online, toast, logStarEvent, calm } = useStore();
  const [slide, setSlide] = useState(0);
  const [data, setData] = useState<MonthlyWrappedData | null>(() => readCachedWrapped(month, userId));
  const [loading, setLoading] = useState(false);

  const backdropRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const dismissingRef = useRef(false);
  const initializedRef = useRef(false);
  const focusTimerRef = useRef<number | undefined>(undefined);
  const prevFocusedRef = useRef<HTMLElement | null>(null);
  const slideRef = useRef(slide);
  slideRef.current = slide;

  useEffect(
    () => () => {
      if (focusTimerRef.current !== undefined) window.clearTimeout(focusTimerRef.current);
    },
    [],
  );

  // 数据拉取（本地 wrapped2 缓存秒出 + 线上静默刷新）
  useEffect(() => {
    if (!open) return;
    setSlide(0);
    markWrappedDismissed(month);
    const cached = readCachedWrapped(month, userId);
    setData(cached);
    if (!online) return;
    // 拆阅画报是「明察座」的一颗星（只记一次，服务端去重）
    logStarEvent('wrapped', month);

    let alive = true;
    setLoading(!cached);
    api<MonthlyWrappedData>(`/wrapped?month=${month}&userId=${userId}&today=${today()}`)
      .then((res) => {
        if (!alive) return;
        setData(res);
        cacheWrapped(month, userId, res);
      })
      .catch((e) => {
        if (alive && !(e instanceof ApiError && e.status === 0)) {
          toast((e as Error).message || '画报加载失败');
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [open, month, userId, online, toast, logStarEvent]);

  /** 120fps WAAPI 合成器退场：卡片飞出后再更新 React 状态 */
  const dismiss = useCallback((fromY = 0, velocity = 0) => {
    const card = cardRef.current;
    const backdrop = backdropRef.current;
    if (!card || dismissingRef.current) return;
    dismissingRef.current = true;

    const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dur = reduce ? 1 : fromY > 0 ? Math.max(170, Math.min(270, Math.round(260 - velocity * 80))) : 230;

    card.style.transition = 'none';
    card.style.pointerEvents = 'none';
    const anim = card.animate(
      [
        { opacity: 1, transform: `translate3d(0, ${fromY}px, 0) scale(1)` },
        { opacity: 0, transform: `translate3d(0, ${fromY + 42}px, 0) scale(0.95)` },
      ],
      { duration: dur, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' },
    );

    if (backdrop) {
      const fromOp = backdrop.style.opacity || '1';
      backdrop.style.transition = 'none';
      backdrop.style.pointerEvents = 'none';
      backdrop.animate([{ opacity: fromOp }, { opacity: 0 }], {
        duration: reduce ? 1 : Math.round(dur * 0.9),
        easing: 'linear',
        fill: 'forwards',
      });
    }

    const done = () => onCloseRef.current();
    anim.finished.then(done, done);
  }, []);

  // 打开 / 关闭 WAAPI 控制
  useLayoutEffect(() => {
    const card = cardRef.current;
    const backdrop = backdropRef.current;
    if (!card || !backdrop) return;

    if (!initializedRef.current) {
      initializedRef.current = true;
      card.style.visibility = 'hidden';
      backdrop.style.visibility = 'hidden';
    }

    if (open) {
      if (focusTimerRef.current !== undefined) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = undefined;
      }
      dismissingRef.current = false;
      prevFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      card.getAnimations().forEach((a) => a.cancel());
      backdrop.getAnimations().forEach((a) => a.cancel());

      card.style.visibility = 'visible';
      card.style.pointerEvents = 'auto';
      card.style.opacity = '1';
      card.style.transform = 'translate3d(0, 0, 0) scale(1)';

      backdrop.style.visibility = 'visible';
      backdrop.style.pointerEvents = 'auto';
      backdrop.style.opacity = '1';

      if (!reduce) {
        card.animate(
          [
            { opacity: 0, transform: 'translate3d(0, 28px, 0) scale(0.95)' },
            { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
          ],
          { duration: 300, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
        backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = undefined;
          cardRef.current?.focus({ preventScroll: true });
        }, 310);
      } else {
        cardRef.current?.focus({ preventScroll: true });
      }
      return;
    }

    if (card.style.visibility === 'hidden') return;
    if (focusTimerRef.current !== undefined) {
      window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = undefined;
    }
    card.getAnimations().forEach((a) => a.cancel());
    backdrop.getAnimations().forEach((a) => a.cancel());
    card.style.visibility = 'hidden';
    card.style.pointerEvents = 'none';
    backdrop.style.visibility = 'hidden';
    backdrop.style.pointerEvents = 'none';
    dismissingRef.current = false;
    prevFocusedRef.current?.focus?.({ preventScroll: true });
    prevFocusedRef.current = null;
  }, [open]);

  // 水平 400% 轨道跟手拖拽 + 向下拖拽关闭 + 键盘快捷键
  useEffect(() => {
    if (!open) return;
    const card = cardRef.current;
    const track = trackRef.current;
    if (!card) return;

    type GestureState = {
      startX: number;
      startY: number;
      lastX: number;
      lastY: number;
      lastT: number;
      vx: number;
      vy: number;
      lock: 'x' | 'y' | null;
    };
    let g: GestureState | null = null;

    const applyX = (dx: number) => {
      if (!track) return;
      const cur = slideRef.current;
      let eff = dx;
      if ((cur === 0 && dx > 0) || (cur === SLIDE_COUNT - 1 && dx < 0)) {
        eff = dx * 0.24;
      }
      track.style.transition = 'none';
      track.style.transform = `translate3d(calc(${-cur * 25}% + ${eff.toFixed(1)}px), 0, 0)`;
    };

    const applyY = (dy: number) => {
      const y = dy < 0 ? dy * 0.16 : dy;
      card.style.transition = 'none';
      card.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      if (backdropRef.current) {
        const ratio = Math.max(0, 1 - Math.max(0, y) / 360);
        backdropRef.current.style.transition = 'none';
        backdropRef.current.style.opacity = ratio.toFixed(3);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || dismissingRef.current) return;
      if ((e.target as HTMLElement)?.closest('button')) return;
      const t = e.touches[0];
      g = {
        startX: t.clientX,
        startY: t.clientY,
        lastX: t.clientX,
        lastY: t.clientY,
        lastT: performance.now(),
        vx: 0,
        vy: 0,
        lock: null,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!g || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - g.startX;
      const dy = t.clientY - g.startY;
      if (g.lock === null) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        g.lock = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
      }
      e.preventDefault();
      const now = performance.now();
      const dt = now - g.lastT;
      if (dt > 0) {
        g.vx = (t.clientX - g.lastX) / dt;
        g.vy = (t.clientY - g.lastY) / dt;
      }
      g.lastX = t.clientX;
      g.lastY = t.clientY;
      g.lastT = now;

      if (g.lock === 'x') applyX(dx);
      else applyY(dy);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!g) return;
      const st = g;
      g = null;
      const t = e.changedTouches[0];
      const dx = (t?.clientX ?? st.lastX) - st.startX;
      const dy = (t?.clientY ?? st.lastY) - st.startY;

      if (st.lock === 'x' && track) {
        const cur = slideRef.current;
        const goNext = (dx < -48 || st.vx < -0.38) && cur < SLIDE_COUNT - 1;
        const goPrev = (dx > 48 || st.vx > 0.38) && cur > 0;
        const target = goNext ? cur + 1 : goPrev ? cur - 1 : cur;
        if (target !== cur) navigator.vibrate?.(5);
        track.style.transition = 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)';
        track.style.transform = `translate3d(${-target * 25}%, 0, 0)`;
        if (target !== cur) setSlide(target);
      } else if (st.lock === 'y') {
        if (dy > 76 || (dy > 28 && st.vy > 0.45)) {
          dismiss(Math.max(0, dy), st.vy);
        } else {
          card.style.transition = 'transform 0.3s cubic-bezier(0.22, 1, 0.36, 1)';
          card.style.transform = 'translate3d(0, 0, 0)';
          if (backdropRef.current) {
            backdropRef.current.style.transition = 'opacity 0.24s ease-out';
            backdropRef.current.style.opacity = '1';
          }
        }
      }
    };

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') dismiss();
      else if (ev.key === 'ArrowRight') setSlide((s) => Math.min(SLIDE_COUNT - 1, s + 1));
      else if (ev.key === 'ArrowLeft') setSlide((s) => Math.max(0, s - 1));
    };

    card.addEventListener('touchstart', onTouchStart, { passive: true });
    card.addEventListener('touchmove', onTouchMove, { passive: false });
    card.addEventListener('touchend', onTouchEnd, { passive: true });
    card.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKey);

    return () => {
      card.removeEventListener('touchstart', onTouchStart);
      card.removeEventListener('touchmove', onTouchMove);
      card.removeEventListener('touchend', onTouchEnd);
      card.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, dismiss]);

  if (typeof document === 'undefined') return null;

  const next = () => {
    navigator.vibrate?.(5);
    if (slide < SLIDE_COUNT - 1) setSlide(slide + 1);
    else dismiss();
  };

  const prev = () => {
    if (slide > 0) {
      navigator.vibrate?.(4);
      setSlide(slide - 1);
    }
  };

  const delta =
    data && data.prevExpense !== null && data.prevExpense > 0
      ? data.expense - data.prevExpense
      : null;

  const chapterTint =
    slide === 0
      ? '#7c5cff'
      : slide === 1
        ? data?.topCategories[0]?.color ?? '#f97316'
        : slide === 2
          ? '#10b981'
          : data?.persona.accentA ?? '#ec4899';

  const fallbackDayStates = (() => {
    const total = daysInMonth(month);
    const out: ('lit' | 'breeze' | 'none' | 'future')[] = [];
    for (let i = 0; i < total; i++) {
      out.push(data && i < data.litDays ? 'lit' : 'none');
    }
    return out;
  })();
  const constellation = data?.dayStates ?? fallbackDayStates;

  const weekdayCounts = data?.weekdayCounts ?? [0, 0, 0, 0, 0, 0, 0];
  const maxWdCount = Math.max(1, ...weekdayCounts);

  return createPortal(
    <>
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-[72] h-[100lvh] touch-none bg-black/50"
        style={{ willChange: 'opacity', pointerEvents: open ? 'auto' : 'none' }}
        onClick={() => dismiss()}
      />
      <div
        className="fixed inset-0 z-[75] flex items-center justify-center p-3 sm:p-5"
        style={{ pointerEvents: open ? 'auto' : 'none' }}
      >
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-hidden={!open}
          inert={!open}
          tabIndex={open ? -1 : undefined}
          aria-label={`${monthLabel(month)}拾光画报`}
          className="poster-surface relative flex min-h-[536px] w-full max-w-md flex-col justify-between overflow-hidden rounded-[32px] p-5 outline-none"
          style={{
            willChange: 'transform, opacity',
            contain: 'layout style paint',
          }}
        >
          {/* 随篇章呼吸过渡的顶部宝石光洗层（无 backdrop-filter） */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-56 transition-colors duration-500"
            style={{
              background: `radial-gradient(95% 75% at 50% -10%, ${chapterTint}30 0%, ${chapterTint}10 46%, transparent 78%)`,
            }}
          />
          <LightArcWatermark />

          {/* 故事分段进度条 + 刊号顶栏 */}
          <div className="relative z-10">
            <div className="mb-3 grid grid-cols-4 gap-1.5" aria-hidden="true">
              {Array.from({ length: SLIDE_COUNT }, (_, idx) => (
                <button
                  key={idx}
                  type="button"
                  tabIndex={-1}
                  onClick={() => setSlide(idx)}
                  className="h-1.5 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/[0.14]"
                >
                  <div
                    className="h-full rounded-full bg-accent transition-transform duration-300 ease-out"
                    style={{
                      transformOrigin: 'left',
                      transform: idx <= slide ? 'scaleX(1)' : 'scaleX(0)',
                    }}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <WaxEnvelopeMark size={26} />
                <div className="min-w-0">
                  <div className="eyebrow flex items-center gap-1.5">
                    <span>ISSUE {month.replace('-', '.')}</span>
                    <span>·</span>
                    <span>拾光画报</span>
                  </div>
                  {data && (
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="text-xs font-bold text-fg">{monthLabel(month)}</span>
                      <span className="rounded-full bg-accent/12 px-2 py-0.5 text-[10px] font-semibold text-accent">
                        {data.scopeLabel}
                        {data.isLivePreview ? ' · 实时' : ''}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => dismiss()}
                aria-label="关闭画报"
                className="glass-tile grid size-11 shrink-0 place-items-center rounded-full transition-transform active:scale-90"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 核心四幕：120fps 400% 横滑连续轨道（免去 AnimatePresence wait 卸载重绘延迟） */}
          <div className="relative z-10 my-3 flex-1 overflow-hidden">
            {loading || !data ? (
              <div className="space-y-3 py-6">
                <Skeleton className="h-8 w-44" />
                <Skeleton className="h-28" />
                <Skeleton className="h-28" />
              </div>
            ) : (
              <div
                ref={trackRef}
                className="flex h-full items-stretch"
                style={{
                  width: `${SLIDE_COUNT * 100}%`,
                  transform: `translate3d(${-slide * 25}%, 0, 0)`,
                  transition: 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)',
                  willChange: 'transform',
                }}
              >
                {/* 第一幕 · 光影序章 */}
                <section
                  aria-hidden={slide !== 0}
                  inert={slide !== 0}
                  className={`flex w-1/4 shrink-0 flex-col justify-center space-y-3.5 pr-1 ${
                    slide === 0 ? 'poster-slide-active' : ''
                  }`}
                >
                  <div className="poster-rise" style={{ '--p': 0 } as CSSProperties}>
                    <div className="text-xs font-semibold text-accent">第一幕 · 光影序章</div>
                    <h3 className="font-editorial mt-1 text-[23px] leading-snug font-bold">
                      点亮了 <span className="num text-gradient">{data.litDays}</span> 束生活微光
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">
                      累计记录 {data.txCount} 笔收支 · 收获 {data.noSpendDays} 个清风零支出日
                    </p>
                  </div>

                  <div
                    className="poster-rise medallion-tile space-y-3 rounded-[24px] p-4"
                    style={{ '--p': 1 } as CSSProperties}
                  >
                    <div>
                      <div className="text-[11px] font-medium text-muted">月度总支出</div>
                      <div className="num font-editorial mt-0.5 flex items-baseline text-[34px] leading-none font-extrabold tracking-tight">
                        <span className="mr-1 text-base font-semibold opacity-60">¥</span>
                        <RollingMoney value={data.expense} splitDecimals />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2 border-t border-black/[0.06] pt-2.5 dark:border-white/[0.08]">
                      <div>
                        <div className="text-[11px] text-muted">月度总收入</div>
                        <div className="num mt-0.5 text-sm font-bold text-income">+¥{money(data.income)}</div>
                      </div>
                      <div>
                        <div className="text-[11px] text-muted">月度结余</div>
                        <div className="num mt-0.5 text-sm font-bold">
                          {data.income - data.expense >= 0 ? '+' : '-'}¥{money(Math.abs(data.income - data.expense))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 月度星图矩阵：将每一天点亮的微光绘成整月星阵 */}
                  <div
                    className="poster-rise medallion-tile rounded-[22px] p-3"
                    style={{ '--p': 2 } as CSSProperties}
                  >
                    <div className="mb-2 flex items-center justify-between text-[10px] text-muted">
                      <span>{Number(data.month.slice(5))}月星图矩阵</span>
                      <span className="flex items-center gap-2">
                        <span className="flex items-center gap-1">
                          <i className="inline-block size-1.5 rounded-full bg-accent" /> 拾光
                        </span>
                        <span className="flex items-center gap-1">
                          <i className="inline-block size-1.5 rounded-full bg-emerald-500" /> 清风
                        </span>
                      </span>
                    </div>
                    <div className="grid grid-cols-11 gap-1.5" aria-hidden="true">
                      {constellation.map((st, idx) => (
                        <span
                          key={idx}
                          className={`mx-auto size-2.5 rounded-full ${
                            st === 'lit'
                              ? 'bg-gradient-to-br from-[#6d4aff] to-[#ec4899] shadow-[0_0_8px_rgba(124,92,255,0.65)]'
                              : st === 'breeze'
                                ? 'bg-emerald-500/75'
                                : st === 'future'
                                  ? 'border border-current opacity-15'
                                  : 'bg-current opacity-15'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {delta !== null && (
                    <div
                      className="poster-rise medallion-tile flex items-center gap-2 rounded-2xl px-3.5 py-2 text-xs"
                      style={{ '--p': 3 } as CSSProperties}
                    >
                      {delta <= 0 ? (
                        <>
                          <TrendingDown size={15} aria-hidden="true" className="shrink-0 text-income" />
                          <span>
                            比上月省下 <strong className="num text-income">¥{money(Math.abs(delta))}</strong>
                            {Math.abs(delta) >= 1800
                              ? `，约等于 ${Math.max(1, Math.round(Math.abs(delta) / 1800))} 杯奶茶 ✨`
                              : '，节奏稳步领先 ✨'}
                          </span>
                        </>
                      ) : (
                        <>
                          <TrendingUp size={15} aria-hidden="true" className="shrink-0 text-accent" />
                          <span>
                            比上月多投入 <strong className="num">¥{money(delta)}</strong>，认真善待每份需求
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </section>

                {/* 第二幕 · 烟火偏爱 */}
                <section
                  aria-hidden={slide !== 1}
                  inert={slide !== 1}
                  className={`flex w-1/4 shrink-0 flex-col justify-center space-y-3.5 px-0.5 ${
                    slide === 1 ? 'poster-slide-active' : ''
                  }`}
                >
                  <div className="poster-rise" style={{ '--p': 0 } as CSSProperties}>
                    <div className="text-xs font-semibold text-accent">第二幕 · 烟火偏爱</div>
                    <h3 className="font-editorial mt-1 text-[23px] leading-snug font-bold">
                      {data.topCategories[0]
                        ? `最钟情于「${data.topCategories[0].name}」`
                        : '清爽留白的一页账本'}
                    </h3>
                  </div>

                  {data.topCategories.length > 0 ? (
                    <div
                      className="poster-rise medallion-tile space-y-3 rounded-[24px] p-4"
                      style={{ '--p': 1 } as CSSProperties}
                    >
                      {data.topCategories.map((c, idx) => (
                        <div key={c.id} className="flex items-center gap-3">
                          <CategoryGlyph icon={c.icon} color={c.color} size={38} radius={13} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2 text-xs">
                              <span className="truncate font-semibold">
                                {c.name}{' '}
                                <span className="num font-normal text-muted">
                                  · {c.count}笔 ({c.share}%)
                                </span>
                              </span>
                              <span className="num font-bold">¥{money(c.total)}</span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.1]">
                              <div
                                key={`bar-${c.id}-${slide === 1 ? 'on' : 'idle'}`}
                                className={`h-full rounded-full ${slide === 1 ? 'bar-grow bar-sheen' : ''}`}
                                style={{
                                  width: `${Math.max(8, c.share)}%`,
                                  animationDelay: `${idx * 90 + 120}ms`,
                                  background: `linear-gradient(90deg, ${c.color}cc, ${c.color})`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="medallion-tile rounded-[24px] p-6 text-center text-xs text-muted">
                      当前月份暂无公开的分类支出明细
                    </div>
                  )}

                  {/* 打孔纪念票根卡：本月单笔高光 */}
                  {data.biggestTx && (
                    <div
                      className="poster-rise ticket-stub rounded-[22px] p-3.5"
                      style={{ '--p': 2 } as CSSProperties}
                    >
                      <div className="flex items-center justify-between border-b border-dashed border-black/[0.12] pb-2 dark:border-white/[0.14]">
                        <span className="eyebrow">单笔高光票根</span>
                        <span className="num text-[11px] font-medium text-muted">
                          {dayLabel(data.biggestTx.date)}
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <CategoryGlyph
                            icon={data.biggestTx.categoryIcon}
                            color={data.biggestTx.categoryColor}
                            size={36}
                            radius={12}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold">
                              {data.biggestTx.note || data.biggestTx.categoryName}
                            </div>
                            <div className="text-[11px] text-muted">{data.biggestTx.categoryName}</div>
                          </div>
                        </div>
                        <span className="num font-editorial shrink-0 text-lg font-extrabold">
                          ¥{money(data.biggestTx.amount)}
                        </span>
                      </div>
                    </div>
                  )}
                </section>

                {/* 第三幕 · 生活节律 */}
                <section
                  aria-hidden={slide !== 2}
                  inert={slide !== 2}
                  className={`flex w-1/4 shrink-0 flex-col justify-center space-y-3 px-0.5 ${
                    slide === 2 ? 'poster-slide-active' : ''
                  }`}
                >
                  <div className="poster-rise" style={{ '--p': 0 } as CSSProperties}>
                    <div className="text-xs font-semibold text-accent">第三幕 · 生活节律</div>
                    <h3 className="font-editorial mt-1 text-[23px] leading-snug font-bold">
                      藏在日期里的呼吸韵律
                    </h3>
                  </div>

                  {/* 星期记账频次均衡器（周一至周日） */}
                  <div
                    className="poster-rise medallion-tile rounded-[24px] p-3.5"
                    style={{ '--p': 1 } as CSSProperties}
                  >
                    <div className="mb-2.5 flex items-center justify-between text-[11px] text-muted">
                      <span>一周拾光节拍</span>
                      {data.peakWeekday && (
                        <span className="font-semibold text-accent">最爱「{data.peakWeekday.label}」</span>
                      )}
                    </div>
                    <div className="grid grid-cols-7 items-end gap-2">
                      {MON_FIRST_ORDER.map(({ idx, label }, pos) => {
                        const cnt = weekdayCounts[idx] ?? 0;
                        const pct = cnt > 0 ? Math.max(18, Math.round((cnt / maxWdCount) * 100)) : 8;
                        const isPeak = data.peakWeekday?.weekday === idx && cnt > 0;
                        return (
                          <div key={idx} className="flex flex-col items-center gap-1.5">
                            <span className="num text-[10px] font-medium text-muted">
                              {cnt > 0 ? cnt : ''}
                            </span>
                            <div className="flex h-14 w-full items-end justify-center overflow-hidden rounded-full bg-black/[0.045] p-1 dark:bg-white/[0.06]">
                              <div
                                key={`wd-${idx}-${slide === 2 ? 'on' : 'idle'}`}
                                className="h-full w-full rounded-full transition-transform duration-500 ease-out"
                                style={{
                                  transformOrigin: 'bottom',
                                  transform: `scaleY(${slide === 2 ? (pct / 100).toFixed(3) : '0.08'})`,
                                  transitionDelay: `${pos * 45}ms`,
                                  background: isPeak
                                    ? 'linear-gradient(180deg, #7c5cff 0%, #ec4899 100%)'
                                    : cnt > 0
                                      ? 'color-mix(in srgb, var(--accent) 42%, transparent)'
                                      : 'transparent',
                                }}
                              />
                            </div>
                            <span className={`text-[11px] ${isPeak ? 'font-bold text-accent' : 'text-muted'}`}>
                              {label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    {data.peakDay && (
                      <div
                        className="poster-rise medallion-tile flex items-center gap-3 rounded-2xl p-3"
                        style={{ '--p': 2 } as CSSProperties}
                      >
                        <span
                          aria-hidden="true"
                          className="grid size-10 shrink-0 place-items-center rounded-2xl bg-amber-500/14 text-amber-800 dark:text-amber-300"
                        >
                          <CalendarHeart size={18} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[11px] text-muted">月度消费波峰</div>
                          <div className="num mt-0.5 truncate text-xs font-bold">
                            {dayLabel(data.peakDay.date)} · 共支出 ¥{money(data.peakDay.total)}
                          </div>
                        </div>
                      </div>
                    )}

                    {data.familySynergy && (
                      <div
                        className="poster-rise medallion-tile flex items-center gap-3 rounded-2xl p-3"
                        style={{ '--p': 3 } as CSSProperties}
                      >
                        <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-emerald-500/12">
                          <CoOrbitMark size={24} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] text-muted">家庭双星同频轨</div>
                          <div className="num mt-0.5 truncate text-xs font-bold">
                            全家共点亮 {data.familySynergy.familyLitDays} 天
                            {data.familySynergy.coLitDays > 0
                              ? ` · ${data.familySynergy.coLitDays} 天同频拾光 ✨`
                              : ''}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                {/* 终幕 · 藏书票拾光称号签 */}
                <section
                  aria-hidden={slide !== 3}
                  inert={slide !== 3}
                  className={`flex w-1/4 shrink-0 flex-col items-center justify-center pl-1 ${
                    slide === 3 ? 'poster-slide-active' : ''
                  }`}
                >
                  <div className="poster-rise relative flex w-full flex-col items-center rounded-[28px] border border-black/[0.08] p-5 text-center dark:border-white/[0.12]">
                    {/* 四角星芒藏书票角花 */}
                    <span aria-hidden="true" className="absolute top-2.5 left-3 text-[10px] text-accent opacity-55">✦</span>
                    <span aria-hidden="true" className="absolute top-2.5 right-3 text-[10px] text-accent opacity-55">✦</span>
                    <span aria-hidden="true" className="absolute bottom-2.5 left-3 text-[10px] text-accent opacity-55">✦</span>
                    <span aria-hidden="true" className="absolute right-3 bottom-2.5 text-[10px] text-accent opacity-55">✦</span>

                    <div className="text-xs font-semibold text-accent">终幕 · 月度拾光藏书签</div>

                    {/* 环绕光芒 + 双环星轨称号徽章 */}
                    <div className="relative mt-4 flex items-center justify-center">
                      {slide === 3 && (
                        <span
                          aria-hidden="true"
                          className="burst-rays pointer-events-none absolute size-44 rounded-full"
                          style={{
                            background: `repeating-conic-gradient(from 0deg, ${data.persona.accentA}30 0deg 5deg, transparent 5deg 16deg, ${data.persona.accentB}24 16deg 20deg, transparent 20deg 30deg)`,
                          }}
                        />
                      )}
                      <div
                        className="relative rounded-[30px] p-[2.5px] shadow-xl"
                        style={{
                          background: `conic-gradient(from 200deg, ${data.persona.accentA}, ${data.persona.accentB}, #fde68a, ${data.persona.accentA})`,
                          boxShadow: `0 22px 48px -14px ${data.persona.accentA}90`,
                        }}
                      >
                        <div className="cabinet-surface relative grid size-[92px] place-items-center overflow-hidden rounded-[27.5px] text-[46px]">
                          <span
                            className="pointer-events-none absolute inset-0"
                            style={{
                              background: `radial-gradient(circle at 50% 30%, ${data.persona.accentA}2e, transparent 72%)`,
                            }}
                          />
                          <span className="relative leading-none">
                            {data.persona.glyph === 'moon' ? (
                              <MoonGlyph illumination={0.5} size={54} />
                            ) : data.persona.glyph ? (
                              <StarGlyph color={CONSTELLATION_MAP.get(data.persona.glyph)?.color ?? '#f5a32c'} size={50} />
                            ) : (
                              data.persona.badgeIcon
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    <h3 className="font-editorial text-gradient mt-4 text-[30px] leading-tight font-extrabold tracking-tight">
                      {data.persona.title}
                    </h3>
                    <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-muted">
                      「{data.persona.tagline}」
                    </p>
                    {data.persona.basis && (
                      <div className="num mt-2 text-[11px] font-semibold" style={{ color: data.persona.accentA }}>
                        {data.persona.basis}
                      </div>
                    )}

                    <div className="medallion-tile num mt-4 inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-medium text-muted">
                      <Sparkles size={11} aria-hidden="true" className="text-accent" />
                      <span>{monthLabel(data.month)}</span>
                      <span>·</span>
                      <span>{data.litDays} 天拾光</span>
                      <span>·</span>
                      <span>{data.txCount} 笔</span>
                    </div>

                    {/* 本月点亮的星与家庭月相（静心模式下不显示） */}
                    {!calm && ((data.stars && data.stars.length > 0) || data.moon) && (
                      <div className="mt-3.5 flex w-full items-center justify-center gap-4 border-t border-dashed border-black/[0.1] pt-3 dark:border-white/[0.12]">
                        {data.moon && (
                          <span className="flex items-center gap-1.5 text-[11px] text-muted">
                            <MoonGlyph illumination={data.moon.illumination} full={data.moon.full} size={22} />
                            {data.moon.full ? '满月' : `月相 ${data.moon.litDays}/${data.moon.days}`}
                          </span>
                        )}
                        {data.stars && data.stars.length > 0 && (
                          <span className="flex min-w-0 items-center gap-1 text-[11px] text-muted">
                            {data.stars.slice(0, 6).map((st) => {
                              const spec = STAR_MAP.get(st.id);
                              const c = spec ? CONSTELLATION_MAP.get(spec.constellation) : undefined;
                              return <StarGlyph key={st.id} color={c?.color ?? '#f5a32c'} size={13} />;
                            })}
                            <span className="ml-0.5 whitespace-nowrap">点亮 {data.stars.length} 颗星</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            )}
          </div>

          {/* 底部翻页栏 */}
          <div className="relative z-10 flex items-center justify-between gap-2.5 pt-1">
            <button
              type="button"
              disabled={slide === 0}
              onClick={prev}
              className="glass-tile flex min-h-11 items-center gap-1 rounded-full px-4 text-xs font-medium text-muted transition-all hover:text-fg active:scale-95 disabled:opacity-30"
            >
              <ChevronLeft size={15} aria-hidden="true" />
              <span>上一页</span>
            </button>

            <span className="num text-xs font-semibold text-muted">
              {slide + 1} / {SLIDE_COUNT}
            </span>

            <button
              type="button"
              onClick={next}
              className="btn-primary relative flex min-h-11 items-center gap-1 overflow-hidden !rounded-full px-5 text-xs"
            >
              {slide === SLIDE_COUNT - 1 && (
                <span aria-hidden="true" className="btn-ready-sweep pointer-events-none" />
              )}
              <span>{slide === SLIDE_COUNT - 1 ? '珍藏拾光 ✦' : '下一页'}</span>
              {slide < SLIDE_COUNT - 1 && <ChevronRight size={15} aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
