import { createContext, forwardRef, useContext, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { haptic } from '../../lib/haptics';

/**
 * 上滑翻页的「台历」：每页一张纸、顶边装订，上滑时这一页以顶边为轴向后翻起，下一页从底下露出、
 * 翻起的纸在下一页投下阴影；下滑时上一页落回来。纸跟着手指走，过半或快速一扫即翻过，否则弹回。
 *
 * 手势分工：竖直方向永远是翻页；页内的局部互动通过 useDeckGesture 登记，
 * 'x' 区域横向拖动交给页面，'xy' 区域任意方向都交给页面，'hold' 区域（长按按钮）翻页不介入。
 * 点按不经过这里，仍是原生 click（拖动之后的那次 click 会被吞掉）。
 * 静心模式与减少动态效果时不做 3D 翻折，改为淡入淡出
 */

export type LocalKind = 'x' | 'xy' | 'hold';
export interface LocalHandlers {
  down?(e: PointerEvent): void;
  move?(dx: number, dy: number, e: PointerEvent): void;
  end?(): void;
}
type Entry = { kind: LocalKind; h: RefObject<LocalHandlers> };
const Registry = createContext<Map<Element, Entry> | null>(null);

/** 把一个元素登记为页内手势区域 */
export function useDeckGesture(ref: RefObject<Element | null>, kind: LocalKind, handlers: LocalHandlers) {
  const reg = useContext(Registry);
  const h = useRef(handlers);
  h.current = handlers;
  useEffect(() => {
    const el = ref.current;
    if (!reg || !el) return;
    reg.set(el, { kind, h });
    return () => {
      reg.delete(el);
    };
  }, [reg, ref, kind]);
}

export interface DeckPage {
  id: string;
  label: string;
  node: ReactNode;
}
export interface DeckHandle {
  go(dir: 1 | -1, duration?: number): void;
}

const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const FLIP_DEG = 100;

export const Deck = forwardRef<
  DeckHandle,
  {
    pages: DeckPage[];
    still: boolean;
    /** 第一页是封面：先「拆封」（前 18% 进度只裂开火漆）再翻走 */
    cover?: boolean;
    onProgress?(from: number, dir: 1 | -1, p: number): void;
    onCommit?(from: number, to: number): void;
    /** 当前页与正在露出的页（-1 表示没有） */
    onActive?(cur: number, peek: number): void;
  }
>(function Deck({ pages, still, cover = false, onProgress, onCommit, onActive }, ref) {
  const [cur, setCur] = useState(0);
  const [peek, setPeek] = useState(-1);
  const deckRef = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLElement | null)[]>([]);
  const curRef = useRef(0);
  const peekRef = useRef(-1);
  const busy = useRef(false);
  const registry = useRef(new Map<Element, Entry>()).current;
  const opts = useRef({ still, cover, onProgress, onCommit, count: pages.length });
  opts.current = { still, cover, onProgress, onCommit, count: pages.length };

  // 页数变化（数据到达 / 月相章节出现）时当前页不越界
  if (cur > pages.length - 1) {
    curRef.current = pages.length - 1;
    setCur(pages.length - 1);
  }

  useEffect(() => onActive?.(cur, peek), [cur, peek, onActive]);

  const parts = (el: HTMLElement) => ({
    cast: el.querySelector<HTMLElement>(':scope > .wd-cast'),
    lift: el.querySelector<HTMLElement>(':scope > .wd-lift'),
  });
  const reset = () => {
    for (const el of els.current) {
      if (!el) continue;
      el.style.transform = '';
      el.style.opacity = '';
      el.style.zIndex = '';
      delete el.dataset.vis;
      const { cast, lift } = parts(el);
      if (cast) cast.style.opacity = '';
      if (lift) lift.style.opacity = '';
    }
  };
  useLayoutEffect(reset, [cur]);

  const markPeek = (i: number) => {
    if (peekRef.current === i) return;
    peekRef.current = i;
    setPeek(i);
  };

  /** 画一帧：dir=1 当前页向上翻起；dir=-1 上一页落回。p∈[0,1] */
  const frame = (dir: 1 | -1, p: number) => {
    const c = curRef.current;
    const { still: flat, cover: hasCover, onProgress: prog } = opts.current;
    const A = dir > 0 ? els.current[c] : els.current[c - 1];
    const B = dir > 0 ? els.current[c + 1] : els.current[c];
    prog?.(c, dir, p);
    if (!A || !B) {
      // 没有下一页 / 上一页：橡皮筋
      const self = els.current[c];
      if (self) self.style.transform = `translate3d(0, ${(dir > 0 ? -p : p) * 36}px, 0)`;
      return;
    }
    // f：翻折进度（0 = 平放，1 = 完全翻起）
    let f = dir > 0 ? p : 1 - p;
    if (dir > 0 && c === 0 && hasCover) f = clamp((p - 0.18) / 0.82);
    A.dataset.vis = '';
    B.dataset.vis = '';
    A.style.zIndex = '3';
    B.style.zIndex = '2';
    const a = parts(A);
    const b = parts(B);
    if (flat) {
      A.style.opacity = String(1 - f);
    } else {
      A.style.transform = `rotateX(${(-f * FLIP_DEG).toFixed(2)}deg)`;
      if (a.lift) a.lift.style.opacity = (f * 1.1).toFixed(3);
      B.style.transform = `translate3d(0, ${((1 - f) * 22).toFixed(1)}px, 0) scale(${(0.95 + 0.05 * f).toFixed(4)})`;
      if (b.cast) b.cast.style.opacity = (1 - f).toFixed(3);
    }
    markPeek(dir > 0 ? c + 1 : c - 1);
  };

  const settle = (dir: 1 | -1, from: number, commit: boolean, dur?: number) => {
    const c = curRef.current;
    const target = c + dir;
    if (target < 0 || target >= opts.current.count) commit = false;
    const to = commit ? 1 : 0;
    const d = dur ?? (opts.current.still ? 200 : 140 + Math.abs(to - from) * 460);
    const start = performance.now();
    busy.current = true;
    const step = (t: number) => {
      const k = easeOut(clamp((t - start) / d));
      frame(dir, from + (to - from) * k);
      if (k < 1) {
        requestAnimationFrame(step);
        return;
      }
      busy.current = false;
      peekRef.current = -1;
      if (commit) {
        curRef.current = target;
        setCur(target);
        setPeek(-1);
        haptic('select');
        opts.current.onCommit?.(c, target);
      } else {
        reset();
        setPeek(-1);
      }
    };
    requestAnimationFrame(step);
  };

  const go = (dir: 1 | -1, dur?: number) => {
    if (busy.current) return;
    const target = curRef.current + dir;
    if (target < 0 || target >= opts.current.count) return;
    settle(dir, 0, true, dur ?? (opts.current.still ? 220 : 600));
  };
  useImperativeHandle(ref, () => ({ go }));

  // 指针、滚轮：原生监听（需要非被动的 wheel 与指针捕获）
  useEffect(() => {
    const deck = deckRef.current;
    if (!deck) return;
    type G = { id: number; x: number; y: number; mode: '' | 'flip' | 'local' | 'none' | 'hold'; dir: 1 | -1; p: number; entry?: Entry; hist: [number, number][] };
    let g: G | null = null;
    let swallowClick = false;
    const zoneOf = (target: EventTarget | null) => {
      let el = target instanceof Element ? target : null;
      while (el && el !== deck) {
        const e = registry.get(el);
        if (e) return e;
        el = el.parentElement;
      }
      return undefined;
    };
    const onDown = (e: PointerEvent) => {
      if (busy.current || !e.isPrimary || e.button > 0 || g) return;
      const entry = zoneOf(e.target);
      g = { id: e.pointerId, x: e.clientX, y: e.clientY, mode: entry?.kind === 'hold' ? 'hold' : '', dir: 1, p: 0, entry, hist: [[e.clientY, e.timeStamp]] };
      if (entry && entry.kind !== 'hold') entry.h.current?.down?.(e);
    };
    const onMove = (e: PointerEvent) => {
      if (!g || e.pointerId !== g.id || g.mode === 'hold' || g.mode === 'none') return;
      const dx = e.clientX - g.x;
      const dy = e.clientY - g.y;
      g.hist.push([e.clientY, e.timeStamp]);
      if (g.hist.length > 6) g.hist.shift();
      if (!g.mode) {
        if (Math.hypot(dx, dy) < 8) return;
        const kind = g.entry?.kind;
        if (kind === 'xy' || (kind === 'x' && Math.abs(dx) > Math.abs(dy))) g.mode = 'local';
        else if (Math.abs(dy) >= Math.abs(dx)) {
          g.mode = 'flip';
          g.dir = dy < 0 ? 1 : -1;
        } else g.mode = 'none';
        if (g.mode !== 'none') {
          swallowClick = true;
          try {
            deck.setPointerCapture(e.pointerId);
          } catch {
            /* 指针已离开 */
          }
        }
      }
      if (g.mode === 'local') g.entry?.h.current?.move?.(dx, dy, e);
      else if (g.mode === 'flip') {
        g.p = clamp((g.dir > 0 ? -dy : dy) / (deck.clientHeight * 0.55));
        frame(g.dir, g.p);
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!g || e.pointerId !== g.id) return;
      const cur = g;
      g = null;
      if (cur.mode === 'local') cur.entry?.h.current?.end?.();
      else if (cur.mode === 'flip') {
        const [y0, t0] = cur.hist[0];
        const v = (e.clientY - y0) / Math.max(1, e.timeStamp - t0);
        const fling = cur.dir > 0 ? v < -0.45 : v > 0.45;
        settle(cur.dir, cur.p, e.type !== 'pointercancel' && (cur.p > 0.4 || (fling && cur.p > 0.04)));
      } else if (!cur.mode && cur.entry && cur.entry.kind !== 'hold') cur.entry.h.current?.end?.();
      // 拖动之后紧跟的 click 不算点按
      if (swallowClick) window.setTimeout(() => (swallowClick = false), 0);
    };
    const onClick = (e: MouseEvent) => {
      if (!swallowClick) return;
      swallowClick = false;
      e.stopPropagation();
      e.preventDefault();
    };
    let wheelAcc = 0;
    let wheelAt = 0;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (busy.current || e.timeStamp - wheelAt < 650) return;
      wheelAcc += e.deltaY;
      if (Math.abs(wheelAcc) < 40) return;
      go(wheelAcc > 0 ? 1 : -1);
      wheelAcc = 0;
      wheelAt = e.timeStamp;
    };
    deck.addEventListener('pointerdown', onDown);
    deck.addEventListener('pointermove', onMove);
    deck.addEventListener('pointerup', onUp);
    deck.addEventListener('pointercancel', onUp);
    deck.addEventListener('click', onClick, true);
    deck.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      deck.removeEventListener('pointerdown', onDown);
      deck.removeEventListener('pointermove', onMove);
      deck.removeEventListener('pointerup', onUp);
      deck.removeEventListener('pointercancel', onUp);
      deck.removeEventListener('click', onClick, true);
      deck.removeEventListener('wheel', onWheel);
    };
    // frame / settle / go 只读 ref，不需要随渲染重建监听
  }, [registry]);

  const last = pages.length - 1;
  return (
    <Registry.Provider value={registry}>
      <div ref={deckRef} className="wd-deck" data-flat={still || undefined}>
        {pages.map((pg, i) => (
          <section
            key={pg.id}
            ref={(el) => {
              els.current[i] = el;
            }}
            className="wd-pg"
            data-cur={i === cur || undefined}
            data-on={i === cur || i === peek || undefined}
            aria-hidden={i !== cur}
            inert={i !== cur}
            aria-label={pg.label}
          >
            <div className="wd-sheet">
              <div className="wd-inner">{pg.node}</div>
              {i < last && (
                <button type="button" className="wd-next" onClick={() => go(1)}>
                  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                    <path d="M4 11 L9 6 L14 11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                  </svg>
                  {i === 0 && cover ? '上滑拆开火漆' : '上滑翻页'}
                </button>
              )}
              <div className="wd-no font-editorial" aria-hidden="true">
                — {i + 1} / {pages.length} —
              </div>
            </div>
            <div className="wd-cast" aria-hidden="true" />
            <div className="wd-lift" aria-hidden="true" />
          </section>
        ))}
      </div>
      <div className="wd-binding" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <div className="wd-progress" aria-hidden="true">
        {pages.map((pg, i) => (
          <i key={pg.id} data-on={i <= cur || undefined} />
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        第 {cur + 1} 页，共 {pages.length} 页：{pages[cur]?.label}
      </p>
    </Registry.Provider>
  );
});
