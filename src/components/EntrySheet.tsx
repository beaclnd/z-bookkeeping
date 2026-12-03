import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, m as motion } from 'motion/react';
import { CalendarDays, Check, ChevronLeft, ChevronRight, Delete, History, Trash2, X } from 'lucide-react';
import { useStore } from '../store';
import { api, ApiError } from '../api';
import { genClientId } from '../lib/offline';
import { daysInMonth, money, monthLabel, shiftMonth, shortDay, thisMonth, toDateStr, today } from '../lib/format';
import type { StarmapData, TxType } from '../types';
import { DAILY_MOTE_CAP } from '../lib/stars';
import { RollingMoney } from './ui';

const KEYS = ['7', '8', '9', 'del', '4', '5', '6', '+', '1', '2', '3', '-', '.', '0'];

/** 在元素上以触点为圆心挂载一次性涟漪（命令式 DOM，零 React 重渲染，动画结束即移除） */
function spawnRipple(el: HTMLElement, clientX?: number, clientY?: number) {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect();
  const size = Math.max(r.width, r.height) * 1.6;
  const x = (clientX ?? r.left + r.width / 2) - r.left - size / 2;
  const y = (clientY ?? r.top + r.height / 2) - r.top - size / 2;
  const dot = document.createElement('span');
  dot.className = 'key-ripple';
  dot.style.width = dot.style.height = `${size}px`;
  dot.style.left = `${x}px`;
  dot.style.top = `${y}px`;
  dot.addEventListener('animationend', () => dot.remove(), { once: true });
  el.appendChild(dot);
}

/** 重新触发一次 CSS 动画类（移除 → 强制回流 → 再添加） */
function replayClass(el: HTMLElement | null, cls: string) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}
const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

/** "12.5+3-1" -> 分 */
function evaluate(expr: string) {
  const parts = expr.match(/[+-]?[^+-]+/g) ?? [];
  return parts.reduce((sum, p) => sum + Math.round((parseFloat(p) || 0) * 100), 0);
}

function centsToExpr(c: number) {
  return c <= 0 ? '' : (c / 100).toFixed(2).replace(/\.?0+$/, '');
}

function nextExpr(e: string, k: string) {
  if (k === 'del') return e.slice(0, -1);
  const seg = e.split(/[+-]/).pop() ?? '';
  if (k === '+' || k === '-') {
    if (!e) return e;
    const last = e.slice(-1);
    if (last === '+' || last === '-' || last === '.') return e.slice(0, -1) + k;
    return e + k;
  }
  if (k === '.') return seg.includes('.') ? e : e + (seg === '' ? '0.' : '.');
  if (seg.includes('.') && seg.split('.')[1].length >= 2) return e;
  if (seg === '0') return e.slice(0, -1) + k;
  if (seg.replace('.', '').length >= 8) return e;
  return e + k;
}

/** 适配移动端的毛玻璃日期选择面板（快捷按钮 + 拇指友好日历网格） */
function DatePickerPanel({
  value,
  onSelect,
  onClose,
}: {
  value: string;
  onSelect: (d: string) => void;
  onClose: () => void;
}) {
  const maxDate = today();
  const maxMonth = thisMonth();
  const [viewMonth, setViewMonth] = useState(() => value.slice(0, 7));

  useEffect(() => {
    setViewMonth(value.slice(0, 7));
  }, [value]);

  const quickDates = useMemo(() => {
    const now = Date.now();
    return [
      { label: '今天', date: toDateStr(new Date(now)) },
      { label: '昨天', date: toDateStr(new Date(now - 86400000)) },
      { label: '前天', date: toDateStr(new Date(now - 86400000 * 2)) },
    ];
  }, []);

  const cells = useMemo(() => {
    const [y, m] = viewMonth.split('-').map(Number);
    const firstDow = new Date(y, m - 1, 1).getDay();
    const total = daysInMonth(viewMonth);
    const list: (string | null)[] = Array.from({ length: firstDow }, () => null);
    for (let d = 1; d <= total; d++) {
      list.push(`${viewMonth}-${String(d).padStart(2, '0')}`);
    }
    return list;
  }, [viewMonth]);

  const pick = (d: string) => {
    navigator.vibrate?.(5);
    onSelect(d);
    onClose();
  };

  return (
    <motion.div
      key="date-picker"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="glass-tile mt-2.5 rounded-[22px] p-3"
    >
      {/* 快捷选择：今天 / 昨天 / 前天 */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {quickDates.map((q) => {
            const active = value === q.date;
            return (
              <button
                key={q.label}
                type="button"
                aria-pressed={active}
                onClick={() => pick(q.date)}
                className={`min-h-11 rounded-full px-3.5 py-2 text-xs font-medium transition-all active:scale-95 ${
                  active ? 'btn-primary !rounded-full !shadow-none' : 'bg-black/5 text-muted dark:bg-white/10'
                }`}
              >
                {q.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded-full bg-black/5 px-3 py-2 text-xs font-medium text-muted active:scale-95 dark:bg-white/10"
        >
          返回键盘
        </button>
      </div>

      {/* 月份切换 */}
      <div className="mb-2 flex items-center justify-between px-1">
        <button
          type="button"
          onClick={() => setViewMonth(shiftMonth(viewMonth, -1))}
          className="grid size-11 place-items-center rounded-full hover:bg-black/5 active:scale-90 dark:hover:bg-white/10"
          aria-label="上个月"
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <span className="num text-sm font-semibold">{monthLabel(viewMonth)}</span>
        <button
          type="button"
          disabled={viewMonth >= maxMonth}
          onClick={() => setViewMonth(shiftMonth(viewMonth, 1))}
          className="grid size-11 place-items-center rounded-full hover:bg-black/5 active:scale-90 disabled:opacity-25 dark:hover:bg-white/10"
          aria-label="下个月"
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>

      {/* 星期头 */}
      <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-muted">
        {WEEKDAYS.map((w) => (
          <span key={w} className="py-0.5">
            {w}
          </span>
        ))}
      </div>

      {/* 日期网格 */}
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {cells.map((d, idx) => {
          if (!d) return <span key={`e-${idx}`} />;
          const dayNum = Number(d.slice(8));
          const isSelected = d === value;
          const isToday = d === maxDate;
          const disabled = d > maxDate;
          return (
            <button
              key={d}
              type="button"
              disabled={disabled}
              aria-pressed={isSelected}
              onClick={() => pick(d)}
              className={`num relative mx-auto grid size-11 place-items-center rounded-full text-sm transition-transform active:scale-90 disabled:opacity-25 ${
                isSelected
                  ? 'btn-primary !rounded-full font-bold'
                  : isToday
                    ? 'font-bold text-accent ring-1 ring-accent/45'
                    : 'font-medium hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              {dayNum}
            </button>
          );
        })}
      </div>
    </motion.div>
  );
}

export default function EntrySheet() {
  const {
    entry,
    closeEntry,
    categories,
    toast,
    celebrate,
    patchBurst,
    applyStarmap,
    bump,
    session,
    online,
    enqueueTx,
    addOptimisticTx,
    dropOptimisticTx,
    noteHistory,
    rememberNote,
  } = useStore();
  const editing = entry.tx;
  const [type, setType] = useState<TxType>('expense');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [expr, setExpr] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [noteFocused, setNoteFocused] = useState(false);
  const noteInputRef = useRef<HTMLInputElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const amountRef = useRef<HTMLDivElement>(null);
  const selIconRef = useRef<HTMLSpanElement>(null);
  const keypadRef = useRef<HTMLDivElement>(null);
  const charIdsRef = useRef<number[]>([]);
  const charSeqRef = useRef(0);
  const sheetRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const dragAreaRef = useRef<HTMLDivElement>(null);
  const closeEntryRef = useRef(closeEntry);
  closeEntryRef.current = closeEntry;
  const dragDismissingRef = useRef(false);

  /**
   * 手动关闭（下拉松手 / 关闭按钮 / 点遮罩 / Esc）：先在合成器线程（WAAPI）把面板送出屏幕，动画结束后才更新 React 状态。
   * 关闭会触发全局 state 更新与整页重渲染；放在松手瞬间同步执行，会让面板先卡住几帧再猛地跳走。
   * 下拉松手时按剩余距离与松手速度计算时长，并让曲线初始斜率等于手指速度，退场与拖动无缝衔接。
   */
  const dismiss = useCallback((fromY = 0, velocity = 0) => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet || dragDismissingRef.current) return;
    dragDismissingRef.current = true;

    const sheetH = sheet.offsetHeight || 640;
    const remaining = Math.max(1, sheetH - fromY);
    const v0 = Math.max(0, velocity); // px/ms
    let duration: number;
    let easing: string;
    if (v0 > 0.05 || fromY > 0) {
      const vAvg = Math.max(v0 * 1.15, 1.6);
      duration = Math.round(Math.min(320, Math.max(170, remaining / vAvg)));
      // cubic-bezier 初始斜率 = y1 / x1 ≈ 松手速度对应的归一化速度
      const slope = (v0 * duration) / remaining;
      const x1 = 0.25;
      const y1 = Math.min(1, x1 * slope);
      easing = `cubic-bezier(${x1}, ${y1.toFixed(3)}, 0.55, 1)`;
    } else {
      duration = 260;
      easing = 'cubic-bezier(0.32, 0.72, 0, 1)';
    }

    sheet.style.transition = 'none';
    sheet.style.pointerEvents = 'none';
    sheet.style.transform = 'translate3d(0, 100%, 0)';
    const anim = sheet.animate([{ transform: `translate3d(0, ${fromY}px, 0)` }, { transform: 'translate3d(0, 100%, 0)' }], {
      duration,
      easing,
    });
    if (backdrop) {
      const fromOpacity = backdrop.style.opacity || '1';
      backdrop.style.transition = 'none';
      backdrop.style.pointerEvents = 'none';
      backdrop.style.opacity = '0';
      backdrop.animate([{ opacity: fromOpacity }, { opacity: 0 }], { duration: Math.round(duration * 0.9), easing: 'linear' });
    }
    const done = () => closeEntryRef.current();
    anim.finished.then(done, done);
  }, []);
  const exitTimerRef = useRef<number | undefined>(undefined);
  const focusTimerRef = useRef<number | undefined>(undefined);
  const prevFocusedRef = useRef<HTMLElement | null>(null);
  const initializedRef = useRef(false);

  // 组件卸载时兜底清理定时器
  useEffect(
    () => () => {
      if (exitTimerRef.current !== undefined) window.clearTimeout(exitTimerRef.current);
      if (focusTimerRef.current !== undefined) window.clearTimeout(focusTimerRef.current);
    },
    [],
  );

  // 离屏常驻 GPU 层 + 单一纯 CSS 过渡控制入场/退场：
  // 用 useLayoutEffect 在首帧绘制前即定位至屏底并隐藏，避免预挂载闪现；
  // 点击「+」零 DOM 重建、零 layoutId 测量、120fps 直接丝滑滑入
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet || !backdrop) return;

    if (!initializedRef.current) {
      initializedRef.current = true;
      sheet.style.transition = 'none';
      sheet.style.transform = 'translate3d(0, 100%, 0)';
      sheet.style.visibility = 'hidden';
      backdrop.style.transition = 'none';
      backdrop.style.opacity = '0';
      backdrop.style.visibility = 'hidden';
    }

    if (entry.open) {
      if (exitTimerRef.current !== undefined) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = undefined;
      }
      if (focusTimerRef.current !== undefined) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = undefined;
      }
      dragDismissingRef.current = false;

      // 先确保起点位于屏幕底部并设为可见，在下一帧纯合成器滑入
      sheet.style.transition = 'none';
      sheet.style.transform = 'translate3d(0, 100%, 0)';
      sheet.style.visibility = 'visible';
      backdrop.style.transition = 'none';
      backdrop.style.opacity = '0';
      backdrop.style.visibility = 'visible';

      // 每次打开重新挂上 .sheet-opening，内容行与键帽随面板滑入呈对角线波浪浮现
      replayClass(surfaceRef.current, 'sheet-opening');

      // 强制提交起点帧，再在 rAF 启动 120fps GPU 过渡
      void sheet.offsetHeight;
      const raf = window.requestAnimationFrame(() => {
        sheet.style.transition = 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)';
        sheet.style.transform = 'translate3d(0, 0, 0)';
        backdrop.style.transition = 'opacity 0.26s ease-out';
        backdrop.style.opacity = '1';
      });

      // 焦点切换延后到入场过渡完成，避免首帧聚焦重绘掉帧
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = undefined;
        sheetRef.current?.focus({ preventScroll: true });
      }, 350);

      return () => {
        window.cancelAnimationFrame(raf);
      };
    }

    // 仅当当前可见时执行平滑退场
    if (sheet.style.visibility === 'hidden') return;

    if (focusTimerRef.current !== undefined) {
      window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = undefined;
    }

    if (!dragDismissingRef.current) {
      sheet.style.transition = 'transform 0.25s cubic-bezier(0.32, 0.72, 0, 1)';
      sheet.style.transform = 'translate3d(0, 100%, 0)';
      backdrop.style.transition = 'opacity 0.22s ease-out';
      backdrop.style.opacity = '0';
    }

    // 手动关闭时面板已在屏幕外（动画结束才会走到这里），立即隐藏
    const waitMs = dragDismissingRef.current ? 0 : 260;
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = undefined;
      dragDismissingRef.current = false;
      sheet.style.visibility = 'hidden';
      backdrop.style.visibility = 'hidden';
      prevFocusedRef.current?.focus?.({ preventScroll: true });
      prevFocusedRef.current = null;
    }, waitMs);
  }, [entry.open]);

  // 顶部拖拽区原生 120fps 1:1 跟手下拉关闭（非被动 touchmove + 鼠标兼容，零 React 重渲染）
  useEffect(() => {
    if (!entry.open) return;
    const area = dragAreaRef.current;
    const sheet = sheetRef.current;
    if (!area || !sheet) return;

    type DragState = {
      startY: number;
      startX: number;
      lastY: number;
      lastTime: number;
      velocity: number;
      active: boolean;
      locked: 'none' | 'v' | 'h';
      /** 面板当前实际位移（含上拉阻尼） */
      curY: number;
    };
    let s: DragState | null = null;

    const applyDrag = (dy: number) => {
      const y = dy >= 0 ? dy : -(18 * -dy) / (-dy + 80);
      if (s) s.curY = y;
      sheet.style.transition = 'none';
      sheet.style.transform = `translate3d(0, ${y}px, 0)`;
      if (backdropRef.current && dy >= 0) {
        backdropRef.current.style.transition = 'none';
        backdropRef.current.style.opacity = String(Math.max(0.04, 1 - dy / 420));
      }
    };

    const finishDrag = (endY: number) => {
      if (!s) return;
      const cur = s;
      s = null;
      if (!cur.active) return;

      const dy = endY - cur.startY;
      const shouldClose = dy > 92 || (cur.velocity > 0.42 && dy > 24);
      if (shouldClose) {
        navigator.vibrate?.(6);
        // 从当前位置、以松手速度无缝接续退场；React 状态在面板离开屏幕后才更新
        dismiss(Math.max(0, cur.curY), cur.velocity);
      } else {
        sheet.style.transition = 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)';
        sheet.style.transform = 'translate3d(0, 0, 0)';
        if (backdropRef.current) {
          backdropRef.current.style.transition = 'opacity 0.24s ease-out';
          backdropRef.current.style.opacity = '1';
        }
      }
    };

    const isInteractive = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest('button, a, input, [role="tab"]'));

    const onTouchStart = (e: TouchEvent) => {
      if (dragDismissingRef.current || e.touches.length !== 1 || isInteractive(e.target)) return;
      const t = e.touches[0];
      const now = performance.now();
      s = { startY: t.clientY, startX: t.clientX, lastY: t.clientY, lastTime: now, velocity: 0, active: false, locked: 'none', curY: 0 };
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!s || dragDismissingRef.current || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dy = t.clientY - s.startY;
      const dx = t.clientX - s.startX;

      if (s.locked === 'none') {
        if (Math.hypot(dx, dy) < 5) return;
        if (Math.abs(dx) > Math.abs(dy) * 1.2) {
          s.locked = 'h';
          return;
        }
        s.locked = 'v';
        s.active = true;
      }
      if (s.locked !== 'v') return;
      if (e.cancelable) e.preventDefault();

      const now = performance.now();
      const dt = now - s.lastTime;
      if (dt > 0) {
        s.velocity = s.velocity * 0.35 + ((t.clientY - s.lastY) / dt) * 0.65;
        s.lastY = t.clientY;
        s.lastTime = now;
      }
      applyDrag(dy);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!s) return;
      const endY = e.changedTouches[0]?.clientY ?? s.lastY;
      finishDrag(endY);
    };

    const onMouseDown = (e: MouseEvent) => {
      if (dragDismissingRef.current || e.button !== 0 || isInteractive(e.target)) return;
      // 阻止原生文本选择 / 拖拽手势：否则浏览器会吞掉后续 mousemove / mouseup，桌面端拖动卡住
      e.preventDefault();
      const now = performance.now();
      s = { startY: e.clientY, startX: e.clientX, lastY: e.clientY, lastTime: now, velocity: 0, active: true, locked: 'v', curY: 0 };

      const onMouseMove = (ev: MouseEvent) => {
        if (!s) return;
        const t = performance.now();
        const dt = t - s.lastTime;
        if (dt > 0) {
          s.velocity = s.velocity * 0.35 + ((ev.clientY - s.lastY) / dt) * 0.65;
          s.lastY = ev.clientY;
          s.lastTime = t;
        }
        applyDrag(ev.clientY - s.startY);
      };

      const onMouseUp = (ev: MouseEvent) => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        finishDrag(ev.clientY);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    };

    area.addEventListener('touchstart', onTouchStart, { passive: true });
    area.addEventListener('touchmove', onTouchMove, { passive: false });
    area.addEventListener('touchend', onTouchEnd, { passive: true });
    area.addEventListener('touchcancel', onTouchEnd, { passive: true });
    area.addEventListener('mousedown', onMouseDown);

    return () => {
      area.removeEventListener('touchstart', onTouchStart);
      area.removeEventListener('touchmove', onTouchMove);
      area.removeEventListener('touchend', onTouchEnd);
      area.removeEventListener('touchcancel', onTouchEnd);
      area.removeEventListener('mousedown', onMouseDown);
    };
  }, [entry.open]);

  // 零 DOM 样式改动的背景滚动拦截：不触碰 html/body 的 position/overflow/scrollTo，
  // 彻底消除 iOS Safari 底部安全区（底栏下方）暗亮闪烁与视口跳变
  useEffect(() => {
    if (!entry.open) return;
    prevFocusedRef.current = document.activeElement as HTMLElement | null;

    let startY = 0;
    let startX = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      startX = e.touches[0].clientX;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const target = e.target as Element | null;
      const xScroller = target?.closest('[data-sheet-scroll="x"]') as HTMLElement | null;
      if (xScroller) {
        const dx = Math.abs(e.touches[0].clientX - startX);
        const dy = Math.abs(e.touches[0].clientY - startY);
        if (dx >= dy) return;
      }
      const yScroller = target?.closest('[data-sheet-scroll="y"]') as HTMLElement | null;
      if (yScroller && yScroller.scrollHeight > yScroller.clientHeight + 1) {
        const dy = e.touches[0].clientY - startY;
        const atTop = yScroller.scrollTop <= 0 && dy > 0;
        const atBottom = yScroller.scrollTop + yScroller.clientHeight >= yScroller.scrollHeight - 1 && dy < 0;
        if (!atTop && !atBottom) return;
      }
      if (e.cancelable) e.preventDefault();
    };

    const onWheel = (e: WheelEvent) => {
      const target = e.target as Element | null;
      const yScroller = target?.closest('[data-sheet-scroll="y"]') as HTMLElement | null;
      if (yScroller && yScroller.scrollHeight > yScroller.clientHeight + 1) {
        const atTop = yScroller.scrollTop <= 0 && e.deltaY < 0;
        const atBottom = yScroller.scrollTop + yScroller.clientHeight >= yScroller.scrollHeight - 1 && e.deltaY > 0;
        if (!atTop && !atBottom) return;
      }
      if (e.cancelable) e.preventDefault();
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: false });
    document.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('wheel', onWheel);
    };
  }, [entry.open]);

  useEffect(() => {
    if (!entry.open) return;
    const tx = entry.tx;
    const t = tx?.type ?? 'expense';
    setType(t);
    setCategoryId(tx?.categoryId ?? categories.find((c) => c.type === t)?.id ?? null);
    setExpr(tx ? centsToExpr(tx.amount) : '');
    setNote(tx?.note ?? '');
    setDate(tx?.date ?? today());
    setShowDatePicker(false);
    setNoteFocused(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.open, entry.tx]);

  const cats = useMemo(() => categories.filter((c) => c.type === type), [categories, type]);
  const selected = categories.find((c) => c.id === categoryId);
  const categoryNotes = useMemo(() => (categoryId ? noteHistory[categoryId] ?? [] : []), [categoryId, noteHistory]);
  const hasOp = /[+-]/.test(expr);
  const cents = evaluate(expr);

  const switchType = (t: TxType) => {
    setType(t);
    setCategoryId(categories.find((c) => c.type === t)?.id ?? null);
  };

  const press = (k: string) => {
    navigator.vibrate?.(6);
    setExpr((e) => nextExpr(e, k));
  };

  /** 实体键盘输入时，同步点亮对应的屏幕键帽 */
  const flashKey = (k: string) => {
    const btn = keypadRef.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(k)}"]`);
    if (!btn) return;
    spawnRipple(btn);
    replayClass(btn, 'key-flash');
  };

  const rejectSubmit = (msg: string) => {
    navigator.vibrate?.([12, 40, 12]);
    replayClass(amountRef.current, 'animate-shake');
    toast(msg);
  };

  const burstOrigin = () => {
    const r = selIconRef.current?.getBoundingClientRect();
    return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : undefined;
  };

  const finishNoteInput = () => {
    noteInputRef.current?.blur();
    setNoteFocused(false);
  };

  const toggleDatePicker = () => {
    navigator.vibrate?.(5);
    if (noteFocused) {
      noteInputRef.current?.blur();
      setNoteFocused(false);
      setShowDatePicker(true);
    } else {
      setShowDatePicker((v) => !v);
    }
  };

  async function submit() {
    if (busy) return;
    if (hasOp) {
      setExpr(centsToExpr(cents));
      navigator.vibrate?.(8);
      replayClass(amountRef.current, 'animate-amount-settle');
      return;
    }
    if (cents <= 0) return rejectSubmit('请输入金额');
    if (!categoryId || !selected) return rejectSubmit('请选择分类');
    const from = burstOrigin();

    const cleanNote = note.trim();
    const localHour = new Date().getHours();
    const todayStr = today();

    if (editing) {
      if (!online) return toast('离线暂不支持修改已同步账目，联网后再试');
      setBusy(true);
      try {
        const res = await api<{ ok: boolean; starmap?: StarmapData; newlyStars?: string[] }>(
          `/transactions/${editing.id}`,
          'PUT',
          { type, amount: cents, categoryId, note: cleanNote, date, today: todayStr },
        );
        const newly = res.starmap ? applyStarmap({ starmap: res.starmap, newlyStars: res.newlyStars ?? [] }) : [];
        rememberNote(categoryId, cleanNote);
        celebrate({
          icon: selected.icon,
          name: selected.name,
          color: selected.color,
          type,
          amount: cents,
          from,
          edited: true,
          newlyStars: newly,
        });
        bump();
        closeEntry();
      } catch (e) {
        toast((e as Error).message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (!session) return;
    const clientId = genClientId();
    const draft = {
      clientId,
      familyId: session.family.id,
      userId: session.user.id,
      type,
      amount: cents,
      categoryId,
      categoryName: selected.name,
      categoryIcon: selected.icon,
      categoryColor: selected.color,
      note: cleanNote,
      date,
      localHour,
      createdAt: Date.now(),
    };
    const saveOffline = () => {
      enqueueTx(draft);
      rememberNote(categoryId, cleanNote);
      celebrate({ icon: selected.icon, name: selected.name, color: selected.color, type, amount: cents, offline: true, from });
      closeEntry();
    };

    if (!online) {
      saveOffline();
      return;
    }

    // 0ms 乐观收起面板并立即绽放庆祝动效；新条目同时以乐观副本插入明细列表（不必等写库 + 刷新两次往返），
    // 后台静默入库，列表刷新拿到真实条目（同 clientId）后无缝接替；弱网失败自动降级本地离线队列
    rememberNote(categoryId, cleanNote);
    addOptimisticTx(draft);
    celebrate({ icon: selected.icon, name: selected.name, color: selected.color, type, amount: cents, from });
    closeEntry();

    api<{ id?: number; starmap?: StarmapData; newlyStars?: string[]; fortune?: string }>('/transactions', 'POST', {
      type,
      amount: cents,
      categoryId,
      note: cleanNote,
      date,
      clientId,
      localHour,
      today: todayStr,
    })
      .then((res) => {
        if (res.starmap) {
          const newly = applyStarmap({ starmap: res.starmap, newlyStars: res.newlyStars ?? [] });
          // 今天记在今天的前 3 笔，各汇入一缕「今日之光」光粒；新点亮的星随之弹出
          const mote = date === todayStr && res.starmap.todayRecords <= DAILY_MOTE_CAP ? res.starmap.todayRecords : undefined;
          // 幸运流星：服务端抽中的拾光签随庆祝一起出现
          if (mote || newly.length || res.fortune) patchBurst({ newlyStars: newly, mote, weekLit: res.starmap.light.thisWeek.litCount, fortune: res.fortune });
        }
        bump();
        // 明细页刷新后会主动清理；兜底清理（例如当时不在明细页、或记在其他月份）
        window.setTimeout(() => dropOptimisticTx(clientId), 60_000);
      })
      .catch((e) => {
        dropOptimisticTx(clientId);
        if (e instanceof ApiError && e.status === 0) {
          enqueueTx(draft);
          toast('网络波动，已暂存本地，稍后自动同步 ☁️');
        } else {
          toast((e as Error).message || '保存失败，请重试');
        }
      });
  }

  async function remove() {
    if (!editing || !confirm('确定删除这笔账吗？')) return;
    try {
      await api(`/transactions/${editing.id}`, 'DELETE');
      toast('已删除');
      bump();
      closeEntry();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    if (!entry.open) return;
    const onKey = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement)?.tagName === 'INPUT') {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          finishNoteInput();
        }
        return;
      }
      if (/^[0-9.+-]$/.test(ev.key)) {
        press(ev.key);
        flashKey(ev.key);
      } else if (ev.key === 'Backspace') {
        press('del');
        flashKey('del');
      }
      else if (ev.key === 'Enter' || ev.key === '=') {
        flashKey('=');
        submitRef.current();
      }
      else if (ev.key === 'Escape') dismiss();
      else return;
      ev.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.open]);

  const accent = type === 'expense' ? 'text-expense' : 'text-income';
  const ready = cents > 0 && Boolean(selected) && !hasOp;
  const tint = selected?.color ?? (type === 'expense' ? '#6d4ae8' : '#0f9f76');
  const inputMode = entry.open && !noteFocused && !showDatePicker;

  // 为金额每个字符分配稳定 id：新增的字符才会挂载并播放弹入动画，删除不影响其余字符
  const exprChars = [...expr];
  const charIds = charIdsRef.current;
  while (charIds.length < exprChars.length) charIds.push(++charSeqRef.current);
  charIds.length = exprChars.length;
  const displayLen = hasOp ? money(cents).length : expr.length;
  const amountFont = displayLen > 10 ? 22 : displayLen > 8 ? 25 : 29;

  return (
    <>
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-50 h-[100lvh] touch-none bg-black/34"
        style={{ willChange: 'opacity', pointerEvents: entry.open ? 'auto' : 'none' }}
        onClick={() => dismiss()}
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-hidden={!entry.open}
        inert={!entry.open}
        aria-label={editing ? '编辑账目' : '记一笔'}
        tabIndex={entry.open ? -1 : undefined}
        className="fixed inset-x-0 bottom-0 z-[55] mx-auto max-w-md outline-none"
        style={{
          willChange: 'transform',
          contain: 'layout style paint',
          pointerEvents: entry.open ? 'auto' : 'none',
        }}
      >
        <div
          ref={surfaceRef}
          className="sheet-surface relative isolate rounded-t-[32px] px-4 pt-1 pb-safe"
          style={{ ['--sheet-tint' as string]: tint }}
        >
            {/* 分类主题环境光：随所选分类颜色平滑过渡 */}
            <span aria-hidden="true" className="sheet-tint" />
            {/* 顶部拖拽与顶栏区：整片顶部区域均支持 120fps 1:1 下拉关闭，按钮点击互不干扰 */}
            <div
              ref={dragAreaRef}
              className="sheet-stagger cursor-grab touch-none active:cursor-grabbing"
              style={{ ['--s' as string]: 0 }}
            >
              {/* 顶部拖拽指示条 */}
              <div aria-hidden="true" className="flex justify-center pt-2.5 pb-2">
                <div className="h-1.5 w-11 rounded-full bg-current opacity-22" />
              </div>

              {/* 顶栏 */}
              <div className="mb-2.5 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => dismiss()}
                  className="glass-tile grid size-11 place-items-center rounded-full transition-transform active:scale-90"
                  aria-label="关闭"
                >
                  <X size={18} aria-hidden="true" />
                </button>
                {/* 纯 CSS 滑块切换支出/收入，避免入场首帧触发 Framer layoutId 测量回流 */}
                <div role="tablist" aria-label="收支类型" className="glass-tile relative grid w-44 grid-cols-2 rounded-full p-1">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-white/95 shadow-[0_2px_10px_-2px_rgba(45,32,110,0.16)] ring-1 ring-black/[0.04] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] dark:bg-white/16 dark:shadow-[0_2px_10px_-2px_rgba(0,0,0,0.45)] dark:ring-white/12"
                    style={{ transform: type === 'income' ? 'translate3d(100%, 0, 0)' : 'translate3d(0, 0, 0)' }}
                  />
                  <button
                    type="button"
                    role="tab"
                    aria-selected={type === 'expense'}
                    onClick={() => switchType('expense')}
                    className={`relative flex min-h-11 items-center justify-center rounded-full text-sm transition-colors ${
                      type === 'expense' ? 'font-semibold text-expense' : 'font-medium text-muted'
                    }`}
                  >
                    支出
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={type === 'income'}
                    onClick={() => switchType('income')}
                    className={`relative flex min-h-11 items-center justify-center rounded-full text-sm transition-colors ${
                      type === 'income' ? 'font-semibold text-income' : 'font-medium text-muted'
                    }`}
                  >
                    收入
                  </button>
                </div>
                {editing ? (
                  <button
                    type="button"
                    onClick={remove}
                    className="glass-tile grid size-11 place-items-center rounded-full text-expense transition-transform active:scale-90"
                    aria-label="删除"
                  >
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                ) : (
                  <div className="size-11" />
                )}
              </div>
            </div>

              {/* 分类图标网格（独立纵向滚动容器，iOS 丝滑滑动不穿透底层页面） */}
              {!noteFocused && (
                <div
                  key={type}
                  data-sheet-scroll="y"
                  className="sheet-stagger no-scrollbar fade-mask-b grid max-h-[26vh] grid-cols-5 gap-y-1.5 overflow-y-auto overscroll-y-contain touch-pan-y pt-1 pb-3"
                  style={{ WebkitOverflowScrolling: 'touch', ['--s' as string]: 1 }}
                >
                  {cats.map((c, idx) => {
                    const active = c.id === categoryId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          navigator.vibrate?.(5);
                          setCategoryId(c.id);
                        }}
                        className="tile-in flex flex-col items-center gap-1 rounded-2xl py-1 active:scale-90"
                        style={{ ['--i' as string]: Math.min(idx, 14) }}
                      >
                        <span
                          className="cat-tile relative grid size-11 place-items-center rounded-[16px] text-xl"
                          style={{
                            background: active
                              ? `linear-gradient(145deg, ${c.color}, color-mix(in oklab, ${c.color} 70%, white))`
                              : `linear-gradient(150deg, ${c.color}36 0%, ${c.color}14 100%)`,
                            boxShadow: active
                              ? `0 10px 22px -6px ${c.color}b8, inset 0 1px 0 rgba(255,255,255,0.5)`
                              : 'inset 0 1px 0 rgba(255,255,255,0.4)',
                            transform: active ? 'scale(1.12) translateY(-2px)' : 'scale(1)',
                          }}
                        >
                          {active && <span key={`halo-${c.id}`} aria-hidden="true" className="cat-halo" style={{ boxShadow: `0 0 0 2px ${c.color}` }} />}
                          <span className="relative leading-none">{c.icon}</span>
                        </span>
                        <span className={`text-[11px] transition-colors ${active ? 'font-semibold text-fg' : 'text-muted'}`}>
                          {c.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 金额预览条（点击可收起备注键盘回到数字键盘） */}
              <div
                role={noteFocused || showDatePicker ? 'button' : undefined}
                tabIndex={noteFocused || showDatePicker ? 0 : undefined}
                aria-label={noteFocused || showDatePicker ? '返回数字键盘' : undefined}
                onClick={() => {
                  if (noteFocused) finishNoteInput();
                  if (showDatePicker) setShowDatePicker(false);
                }}
                onKeyDown={(ev) => {
                  if (ev.key === 'Enter' || ev.key === ' ') {
                    ev.preventDefault();
                    if (noteFocused) finishNoteInput();
                    if (showDatePicker) setShowDatePicker(false);
                  }
                }}
                className="sheet-stagger glass-tile mt-1 flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5"
                style={{ ['--s' as string]: 2 }}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {selected && (
                      <motion.span
                        ref={selIconRef}
                        key={selected.id}
                        initial={{ scale: 0.7, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.7, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                        className="grid size-8 shrink-0 place-items-center rounded-xl text-base ring-1 ring-inset ring-white/50 dark:ring-white/10"
                        style={{ background: `linear-gradient(145deg, ${selected.color}40, ${selected.color}18)` }}
                      >
                        {selected.icon}
                      </motion.span>
                    )}
                  </AnimatePresence>
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-xs font-medium">{selected ? selected.name : '选择分类'}</div>
                    {hasOp && <div className="num mt-0.5 truncate text-[11px] text-muted">{expr.replace(/-/g, '−')}</div>}
                  </div>
                </div>
                <div
                  ref={amountRef}
                  className={`num flex shrink-0 items-baseline font-bold leading-none transition-[font-size] duration-200 ${accent}`}
                  style={{ fontSize: amountFont }}
                >
                  <span className="mr-0.5 text-base font-semibold">¥</span>
                  {hasOp ? (
                    <RollingMoney value={cents} prefix="¥" />
                  ) : exprChars.length > 0 ? (
                    <span role="img" aria-label={`¥${expr}`} className="inline-flex">
                      {exprChars.map((ch, i) => (
                        <span key={charIds[i]} aria-hidden="true" className="char-in">
                          {ch}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="opacity-30">0.00</span>
                  )}
                  {inputMode && <span aria-hidden="true" className="amount-caret self-center" />}
                </div>
              </div>

              {/* 日期选择按钮 + 备注输入框 */}
              <div className="sheet-stagger mt-2 flex items-center gap-2" style={{ ['--s' as string]: 3 }}>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    // 在输入备注弹出系统键盘时，阻止先 blur 导致视口位移错点
                    if (noteFocused) e.preventDefault();
                  }}
                  onClick={toggleDatePicker}
                  aria-expanded={showDatePicker}
                  className={`glass-tile flex h-11 shrink-0 items-center gap-1.5 rounded-[14px] px-3 text-xs font-medium transition-all active:scale-95 ${
                    showDatePicker ? 'ring-2 ring-accent/55 text-accent' : ''
                  }`}
                >
                  <CalendarDays size={14} aria-hidden="true" className="text-accent" />
                  <span>{shortDay(date)}</span>
                </button>

                <div className="relative flex-1">
                  <input
                    ref={noteInputRef}
                    aria-label="备注"
                    value={note}
                    onFocus={() => {
                      setShowDatePicker(false);
                      setNoteFocused(true);
                    }}
                    onBlur={() => setNoteFocused(false)}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={60}
                    enterKeyHint="done"
                    placeholder="添加备注…"
                    className="glass-input !h-11 !py-0 !pr-11 text-base"
                  />
                  {note && (
                    <button
                      type="button"
                      aria-label="清空备注"
                      onPointerDown={(e) => e.preventDefault()}
                      onClick={() => setNote('')}
                      className="absolute top-1/2 right-0 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted"
                    >
                      <span className="grid size-5 place-items-center rounded-full bg-black/10 dark:bg-white/15">
                        <X size={12} aria-hidden="true" />
                      </span>
                    </button>
                  )}
                </div>

                {noteFocused && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.preventDefault()}
                    onClick={finishNoteInput}
                    className="btn-primary flex h-11 shrink-0 items-center gap-1 !rounded-[14px] px-3 text-xs"
                  >
                    <Check size={14} aria-hidden="true" /> 确定
                  </button>
                )}
              </div>

              {/* 当前分类的历史备注快速复用（横向滚动，点一下即填入） */}
              {categoryNotes.length > 0 && (
                <div
                  data-sheet-scroll="x"
                  className="sheet-stagger no-scrollbar mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5"
                  style={{ ['--s' as string]: 3 }}
                >
                  <History size={12} aria-hidden="true" className="shrink-0 text-muted" />
                  {categoryNotes.map((h) => {
                    const active = note.trim() === h;
                    return (
                      <button
                        key={h}
                        type="button"
                        aria-pressed={active}
                        onPointerDown={(e) => e.preventDefault()}
                        onClick={() => {
                          navigator.vibrate?.(5);
                          setNote(active ? '' : h);
                        }}
                        className={`min-h-9 shrink-0 rounded-full px-3 py-1 text-xs transition-all active:scale-95 ${
                          active
                            ? 'bg-accent/18 font-semibold text-accent ring-1 ring-accent/40'
                            : 'glass-tile text-muted'
                        }`}
                      >
                        {h}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* 底部交互区：日期面板 / 备注输入时隐藏数字键盘（彻底杜绝手机键盘错位误触） / 数字键盘 */}
              <AnimatePresence mode="wait" initial={false}>
                {showDatePicker ? (
                  <DatePickerPanel value={date} onSelect={setDate} onClose={() => setShowDatePicker(false)} />
                ) : !noteFocused ? (
                  <motion.div
                    ref={keypadRef}
                    key="keypad"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    className="mt-2.5 grid grid-cols-4 gap-2"
                  >
                    {KEYS.map((k, i) => {
                      const isOp = k === '+' || k === '-' || k === 'del';
                      const keyLabel = k === 'del' ? '删除' : k === '+' ? '加' : k === '-' ? '减' : k === '.' ? '小数点' : undefined;
                      return (
                        <button
                          key={k}
                          type="button"
                          data-key={k}
                          aria-label={keyLabel}
                          onPointerDown={(e) => spawnRipple(e.currentTarget, e.clientX, e.clientY)}
                          onClick={() => press(k)}
                          style={{ ['--w' as string]: Math.floor(i / 4) + (i % 4) }}
                          className={`key-wave num relative grid h-[48px] place-items-center overflow-hidden rounded-[16px] text-lg font-semibold transition-[scale] duration-100 active:scale-93 ${
                            isOp
                              ? 'border border-accent/15 bg-accent/10 text-accent shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] dark:border-accent/20 dark:bg-accent/16 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
                              : 'glass-tile text-fg'
                          }`}
                        >
                          {k === 'del' ? <Delete size={19} aria-hidden="true" /> : k === '-' ? '−' : k}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      data-key="="
                      onPointerDown={(e) => spawnRipple(e.currentTarget, e.clientX, e.clientY)}
                      onClick={submit}
                      disabled={busy}
                      style={{ ['--w' as string]: 5 }}
                      className="key-wave btn-primary relative col-span-2 flex h-[48px] items-center justify-center gap-1.5 overflow-hidden rounded-[16px] text-base"
                    >
                      {ready && !busy && <span aria-hidden="true" className="btn-ready-sweep" />}
                      {ready && !busy && <Check size={17} strokeWidth={2.6} aria-hidden="true" className="relative" />}
                      <span className="relative">{hasOp ? '=' : busy ? '保存中…' : editing ? '保存修改' : '完成'}</span>
                    </button>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          </div>
    </>
  );
}
