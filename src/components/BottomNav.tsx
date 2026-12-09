import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowUp, ChartPie, Plus, ReceiptText, UserRound, Users, type LucideIcon } from 'lucide-react';
import { useStore } from '../store';
import { haptic } from '../lib/haptics';
import { useRefraction } from '../lib/refraction';

function Tab({ to, label, Icon, dot = false }: { to: string; label: string; Icon: LucideIcon; dot?: boolean }) {
  const location = useLocation();
  const navigate = useNavigate();
  const isActive = to === '/' ? location.pathname === '/' : location.pathname.startsWith(to);
  const startPos = useRef<{ x: number; y: number } | null>(null);
  const handledPointer = useRef(false);

  const go = () => {
    if (!isActive) navigate(to);
  };

  return (
    <button
      type="button"
      aria-current={isActive ? 'page' : undefined}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        startPos.current = { x: e.clientX, y: e.clientY };
        handledPointer.current = false;
      }}
      onPointerUp={(e) => {
        const s = startPos.current;
        startPos.current = null;
        if (!s) return;
        // 移动端在惯性滚动或轻微手指抖动时，click 容易被系统吞掉；在 pointerup 直接触发切换
        if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 18) {
          handledPointer.current = true;
          go();
        }
      }}
      onPointerCancel={() => {
        startPos.current = null;
      }}
      onClick={() => {
        if (handledPointer.current) {
          handledPointer.current = false;
          return;
        }
        go();
      }}
      aria-label={dot ? `${label}（有新的加入申请）` : undefined}
      className="relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-2xl select-none"
    >
      {dot && (
        <span aria-hidden="true" className="pointer-events-none absolute top-1.5 left-1/2 z-10 ml-2 size-2 rounded-full bg-rose-500 ring-2 ring-[#f5f3ee] dark:ring-[#121024]" />
      )}
      <Icon
        size={19}
        aria-hidden="true"
        strokeWidth={isActive ? 2.3 : 1.7}
        className={`pointer-events-none relative transition-colors duration-150 ${isActive ? 'animate-nav-pop text-accent' : 'text-muted'}`}
      />
      <span
        className={`pointer-events-none relative text-[10px] leading-tight transition-colors duration-150 ${
          isActive ? 'font-semibold text-accent' : 'text-muted'
        }`}
      >
        {label}
      </span>
    </button>
  );
}

/** 各 Tab 在 5 栏网格中的列序（第 3 栏为记账按钮） */
const TAB_COLUMNS: [string, number][] = [
  ['/stats', 1],
  ['/family', 3],
  ['/me', 4],
];

export default function BottomNav() {
  const { openEntry, closeEntry, entry, session } = useStore();
  const location = useLocation();
  const activeCol = TAB_COLUMNS.find(([p]) => location.pathname.startsWith(p))?.[1] ?? 0;
  const [showTop, setShowTop] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLButtonElement>(null);
  useRefraction(barRef, { bezel: 22, scale: 38, blur: '2.5px' });
  useRefraction(topRef, { bezel: 14, scale: 26, blur: '3px' });

  // 液滴滑块：切换栏目时短暂拉长压扁，到位后弹回
  const [moving, setMoving] = useState(false);
  const prevCol = useRef(activeCol);
  useEffect(() => {
    if (prevCol.current === activeCol) return;
    prevCol.current = activeCol;
    setMoving(true);
    const t = window.setTimeout(() => setMoving(false), 240);
    return () => window.clearTimeout(t);
  }, [activeCol]);

  // 监听纵向滚动（passive + rAF 节流）：向下滑动超过 320px 显示「回到顶部」快捷按钮，回到上方自动隐藏
  useEffect(() => {
    let raf = 0;
    const sync = () => {
      raf = 0;
      const y = window.scrollY;
      setShowTop((prev) => (prev ? y > 180 : y > 320));
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [location.pathname]);

  const scrollToTop = () => {
    haptic('tap');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const topVisible = showTop && !entry.open;

  return (
    <>
      {/* 悬浮「回到顶部」快捷按钮：对齐主栏右下角、位于底栏上方，滚动时优雅浮现 */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4"
        style={{ paddingBottom: 'calc(5.35rem + max(env(safe-area-inset-bottom), 0.75rem))' }}
      >
        <div className="mx-auto flex max-w-md justify-end">
          <button
            ref={topRef}
            type="button"
            onClick={scrollToTop}
            aria-label="回到顶部"
            tabIndex={topVisible ? 0 : -1}
            aria-hidden={!topVisible}
            className={`glass-float grid size-11 place-items-center rounded-full text-accent transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-90 ${
              topVisible
                ? 'pointer-events-auto translate-y-0 scale-100 opacity-100'
                : 'pointer-events-none translate-y-3 scale-90 opacity-0'
            }`}
          >
            <ArrowUp size={18} aria-hidden="true" strokeWidth={2.3} />
          </button>
        </div>
      </div>

      <nav
        aria-label="主导航"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-safe"
        style={{ transform: 'translate3d(0, 0, 0)', WebkitTransform: 'translate3d(0, 0, 0)', isolation: 'isolate' }}
      >
        <div className="relative mx-auto max-w-md">
        {/* 底栏投影画在不带背景模糊的独立底层上：画在玻璃自己身上时，背后一变就要连同投影重绘，底栏下方会闪 */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[30px] shadow-[0_14px_38px_-10px_rgba(45,32,110,0.26)] dark:shadow-[0_16px_42px_-10px_rgba(0,0,0,0.68)]"
        />
        <div
          ref={barRef}
          onPointerMove={(e) => barRef.current?.style.setProperty('--lx', `${e.clientX - e.currentTarget.getBoundingClientRect().left}px`)}
          onPointerLeave={() => barRef.current?.style.removeProperty('--lx')}
          className="glass-float pointer-events-auto relative grid h-[64px] grid-cols-5 items-center rounded-[30px] px-1.5"
        >
          {/* 液态滑块：单个元素按列序平移，CSS 弹性缓动走合成器线程——
              切页瞬间主线程正忙于挂载新页面时也不会掉帧，且无需逐帧测量布局 */}
          <span
            aria-hidden="true"
            className="nav-pill-track"
            data-moving={moving || undefined}
            style={{ transform: `translate3d(${activeCol * 100}%, 0, 0)` }}
          >
            <span className="nav-pill" />
          </span>
          <Tab to="/" label="明细" Icon={ReceiptText} />
          <Tab to="/stats" label="统计" Icon={ChartPie} />
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => {
                haptic('tap');
                if (entry.open) closeEntry();
                else openEntry();
              }}
              aria-label={entry.open ? '关闭记账面板' : '记一笔'}
              className="btn-primary fab-gloss -mt-7 grid size-14 place-items-center rounded-full transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:scale-[1.04] active:scale-[0.88]"
            >
              <Plus
                size={25}
                aria-hidden="true"
                strokeWidth={2.5}
                className={`pointer-events-none transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  entry.open ? 'rotate-45 scale-95' : 'rotate-0 scale-100'
                }`}
              />
            </button>
          </div>
          <Tab to="/family" label="家庭" Icon={Users} dot={(session?.family.pendingRequests ?? 0) > 0} />
          <Tab to="/me" label="我的" Icon={UserRound} />
        </div>
        </div>
      </nav>
    </>
  );
}
