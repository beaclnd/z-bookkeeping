import { startTransition, useLayoutEffect, useRef, type ReactNode } from 'react';
import { animate, m, useMotionValue, useReducedMotion, useTransform, type PanInfo } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { shiftMonth, thisMonth } from '../lib/format';
import { haptic } from '../lib/haptics';

/** 跨年时带上年份，同年只显示月份 */
function shortMonth(target: string, from: string) {
  const [y, mo] = target.split('-').map(Number);
  return y === Number(from.slice(0, 4)) ? `${mo}月` : `${y}年${mo}月`;
}

const COMMIT_OFFSET = 64; // 手指位移阈值（px）
const COMMIT_VELOCITY = 420; // 快速轻扫阈值（px/s）
const SETTLE = { type: 'spring', stiffness: 420, damping: 36, mass: 0.9 } as const;
const MAX_TILT = 2.4;

/**
 * 月度卡片横向滑动切月：左滑看下个月、右滑看上个月。
 * - 跟手：橡皮筋阻尼拖动，卡片两侧随位移浮现目标月份；已是本月时向左只有轻微阻尼回弹
 * - 提交：整卡甩出屏幕 → 在 React transition 中切换月份（可分片、不阻塞）→ 新内容提交后，
 *   卡片从另一侧以 WAAPI 合成器动画弹入：即使主线程正忙于挂载新月份的明细列表也不会掉帧
 * - 滑动期间（data-swiping）卡片暂停背景模糊并独立成层：移动中的毛玻璃每帧都要重算模糊，代价最高
 * - 纵向滚动不受影响（方向锁 + touch-action: pan-y），卡片只动 transform
 * - 不对卡片做 opacity：祖先 opacity < 1 会让毛玻璃 backdrop-filter 失去背景采样而闪一下
 */
export default function MonthSwipe({
  month,
  onChange,
  children,
}: {
  month: string;
  onChange: (month: string) => void;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const dragged = useRef(false);
  /** 等待新月份内容提交后再入场：记录入场方向与距离 */
  const pendingEnter = useRef<{ dir: number; w: number } | null>(null);
  const canNext = month < thisMonth();

  const scale = useTransform(x, [-320, 0, 320], [0.95, 1, 0.95]);
  const rotate = useTransform(x, [-320, 0, 320], [-MAX_TILT, 0, MAX_TILT]);
  const prevHint = useTransform(x, [14, 70], [0, 1]);
  const nextHint = useTransform(x, [-70, -14], [1, 0]);
  const prevShift = useTransform(x, [0, 90], [-10, 0]);
  const nextShift = useTransform(x, [-90, 0], [0, 10]);
  // 光泽视差：拖动时卡面上的一道柔光反向平移，像光源停在原处、卡片从光下滑过
  const sheenX = useTransform(x, [-320, 320], [180, -180]);
  const sheenOpacity = useTransform(x, [-160, -12, 0, 12, 160], [1, 0.25, 0, 0.25, 1]);

  // 直接写 DOM 属性，不触发 React 重渲染
  const setSwiping = (on: boolean) => {
    const el = wrapRef.current;
    if (!el) return;
    if (on) el.dataset.swiping = '';
    else delete el.dataset.swiping;
  };
  const finishSwipe = () => {
    busy.current = false;
    setSwiping(false);
  };

  // 新月份已提交到 DOM（绘制前）：卡片从另一侧屏幕外以合成器动画弹入
  useLayoutEffect(() => {
    const p = pendingEnter.current;
    const el = cardRef.current;
    if (!p || !el) return;
    pendingEnter.current = null;
    x.jump(0);
    const anim = el.animate(
      [{ transform: `translate3d(${p.dir * p.w}px, 0, 0) rotate(${p.dir * MAX_TILT}deg) scale(0.95)` }, { transform: 'none' }],
      { duration: 520, easing: 'cubic-bezier(0.2, 1.12, 0.35, 1)' },
    );
    anim.finished.then(finishSwipe, finishSwipe);
  }, [month, x]);

  const finish = async (info: PanInfo) => {
    const { offset, velocity } = info;
    const dir =
      offset.x < -COMMIT_OFFSET || velocity.x < -COMMIT_VELOCITY ? 1 : offset.x > COMMIT_OFFSET || velocity.x > COMMIT_VELOCITY ? -1 : 0;
    // 先拖后反向甩（位移与速度方向相反）视为取消
    if (dir === 0 || Math.sign(offset.x) === dir || (dir === 1 && !canNext) || busy.current) {
      animate(x, 0, SETTLE).then(() => {
        if (!busy.current) setSwiping(false);
      });
      return;
    }
    busy.current = true;
    haptic('select');
    const next = shiftMonth(month, dir);
    if (reduce) {
      x.jump(0);
      onChange(next);
      finishSwipe();
      return;
    }
    // 外层按屏幕边缘裁切：整卡甩出视口 → 换月 → 从另一侧视口外弹入
    const w = (cardRef.current?.offsetWidth ?? 340) + 24;
    await animate(x, -dir * w, { duration: 0.2, ease: [0.45, 0, 0.85, 0.55] });
    pendingEnter.current = { dir, w };
    startTransition(() => onChange(next));
  };

  return (
    // 横向裁切到屏幕边缘（而非卡片边缘）：甩出时不产生横向滚动，纵向阴影不受影响
    <div ref={wrapRef} className="month-swipe relative -mx-4 overflow-x-clip px-4">
      {/* 卡片两侧的目标月份提示，拖动时随位移渐显（入场时 x 已归零，提示自然隐藏） */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-4 inset-y-0 flex items-center justify-between px-1 text-xs font-semibold"
      >
        <m.span style={{ opacity: prevHint, x: prevShift }} className="flex items-center gap-0.5 text-accent">
          <ChevronLeft size={16} strokeWidth={2.4} />
          {shortMonth(shiftMonth(month, -1), month)}
        </m.span>
        <m.span style={{ opacity: nextHint, x: nextShift }} className={`flex items-center gap-0.5 ${canNext ? 'text-accent' : 'text-muted'}`}>
          {canNext ? shortMonth(shiftMonth(month, 1), month) : '已是本月'}
          {canNext && <ChevronRight size={16} strokeWidth={2.4} />}
        </m.span>
      </div>

      <m.div
        ref={cardRef}
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={{ left: canNext ? 0.55 : 0.14, right: 0.55 }}
        dragMomentum={false}
        onDragStart={() => {
          dragged.current = true;
          setSwiping(true);
        }}
        onDragEnd={(_, info) => {
          void finish(info);
          // 松手时紧随的 click（例如手指停在「回到本月」按钮上）不应触发
          window.setTimeout(() => (dragged.current = false), 0);
        }}
        onClickCapture={(e) => {
          if (dragged.current) {
            e.stopPropagation();
            e.preventDefault();
          }
        }}
        style={{ x, scale, rotate, touchAction: 'pan-y' }}
        className="relative"
      >
        {children}
        {!reduce && (
          <span aria-hidden="true" className="swipe-sheen-clip">
            <m.span className="swipe-sheen" style={{ x: sheenX, opacity: sheenOpacity }} />
          </span>
        )}
      </m.div>
    </div>
  );
}
