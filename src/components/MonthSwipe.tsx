import { useRef, useState, type ReactNode } from 'react';
import { animate, m, useMotionValue, useReducedMotion, useTransform, type PanInfo } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { shiftMonth, thisMonth } from '../lib/format';

/** 跨年时带上年份，同年只显示月份 */
function shortMonth(target: string, from: string) {
  const [y, mo] = target.split('-').map(Number);
  return y === Number(from.slice(0, 4)) ? `${mo}月` : `${y}年${mo}月`;
}

const COMMIT_OFFSET = 64; // 手指位移阈值（px）
const COMMIT_VELOCITY = 420; // 快速轻扫阈值（px/s）
const SETTLE = { type: 'spring', stiffness: 420, damping: 36, mass: 0.9 } as const;

/**
 * 月度卡片横向滑动切月：左滑看下个月、右滑看上个月。
 * - 跟手：橡皮筋阻尼拖动，卡片两侧随位移浮现目标月份；已是本月时向左只有轻微阻尼回弹
 * - 提交：整卡甩出屏幕 → 切换月份 → 新月份从另一侧弹簧入场（金额由里程表滚动到新值）
 * - 纵向滚动不受影响（方向锁 + touch-action: pan-y），卡片仅动画 transform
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
  const cardRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const dragged = useRef(false);
  const [settling, setSettling] = useState(false);
  const canNext = month < thisMonth();

  const scale = useTransform(x, [-320, 0, 320], [0.95, 1, 0.95]);
  const rotate = useTransform(x, [-320, 0, 320], [-2.4, 0, 2.4]);
  const prevHint = useTransform(x, [14, 70], [0, 1]);
  const nextHint = useTransform(x, [-70, -14], [1, 0]);
  const prevShift = useTransform(x, [0, 90], [-10, 0]);
  const nextShift = useTransform(x, [-90, 0], [0, 10]);

  const finish = async (info: PanInfo) => {
    const { offset, velocity } = info;
    const dir =
      offset.x < -COMMIT_OFFSET || velocity.x < -COMMIT_VELOCITY ? 1 : offset.x > COMMIT_OFFSET || velocity.x > COMMIT_VELOCITY ? -1 : 0;
    // 先拖后反向甩（位移与速度方向相反）视为取消
    if (dir === 0 || Math.sign(offset.x) === dir || (dir === 1 && !canNext) || busy.current) {
      animate(x, 0, SETTLE);
      return;
    }
    busy.current = true;
    navigator.vibrate?.(6);
    const next = shiftMonth(month, dir);
    if (reduce) {
      x.jump(0);
      onChange(next);
      busy.current = false;
      return;
    }
    // 外层按屏幕边缘裁切：整卡甩出视口 → 换月 → 从另一侧视口外弹入
    const w = (cardRef.current?.offsetWidth ?? 340) + 24;
    await animate(x, -dir * w, { duration: 0.2, ease: [0.45, 0, 0.85, 0.55] });
    setSettling(true);
    onChange(next);
    x.jump(dir * w);
    await animate(x, 0, SETTLE);
    setSettling(false);
    busy.current = false;
  };

  return (
    // 横向裁切到屏幕边缘（而非卡片边缘）：甩出时不产生横向滚动，纵向阴影不受影响
    <div className="relative -mx-4 overflow-x-clip px-4">
      {/* 卡片两侧的目标月份提示，拖动时随位移渐显 */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-4 inset-y-0 flex items-center justify-between px-1 text-xs font-semibold ${
          settling ? 'invisible' : ''
        }`}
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
      </m.div>
    </div>
  );
}
