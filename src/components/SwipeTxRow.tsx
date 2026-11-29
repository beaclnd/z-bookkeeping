import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';

const ACTION_WIDTH = 78;
const OPEN_THRESHOLD = 34;
const FULL_SWIPE_THRESHOLD = 156;

interface Props {
  canDelete: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onTap: () => void;
  onDelete: () => void;
  children: ReactNode;
}

/**
 * 丝滑左滑删除列表项：
 * - 轻滑（>34px）停靠露出玫红删除按钮
 * - 深滑（>156px）进入「松手删除」弹性态，松手直接平滑飞出删除
 * - 与纵向列表滚动完全隔离，闭合态零透红
 */
export default function SwipeTxRow({ canDelete, isOpen, onOpenChange, onTap, onDelete, children }: Props) {
  const [offset, setOffset] = useState(isOpen ? -ACTION_WIDTH : 0);
  const [dragging, setDragging] = useState(false);
  const [exiting, setExiting] = useState(false);

  const startRef = useRef<{
    x: number;
    y: number;
    base: number;
    lock: 'none' | 'h' | 'v';
    t: number;
    armedHaptic: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (!dragging && !exiting) setOffset(isOpen ? -ACTION_WIDTH : 0);
  }, [isOpen, dragging, exiting]);

  const triggerDelete = () => {
    if (exiting) return;
    navigator.vibrate?.(10);
    setExiting(true);
    setDragging(false);
    // 先水平轻盈滑出，随后由父级 AnimatePresence 平滑收拢高度
    setOffset(-420);
    onOpenChange(false);
    window.setTimeout(() => onDelete(), 120);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canDelete || exiting) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startRef.current = {
      x: e.clientX,
      y: e.clientY,
      base: isOpen ? -ACTION_WIDTH : 0,
      lock: 'none',
      t: performance.now(),
      armedHaptic: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = startRef.current;
    if (!s || exiting) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;

    if (s.lock === 'none') {
      if (Math.hypot(dx, dy) < 7) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        s.lock = 'v';
        return;
      }
      s.lock = 'h';
      setDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }

    if (s.lock !== 'h') return;
    let next = s.base + dx;
    if (next > 0) {
      next = next * 0.14;
    } else if (next < -FULL_SWIPE_THRESHOLD) {
      next = -FULL_SWIPE_THRESHOLD + (next + FULL_SWIPE_THRESHOLD) * 0.35;
      if (!s.armedHaptic) {
        s.armedHaptic = true;
        navigator.vibrate?.(12);
      }
    } else {
      s.armedHaptic = false;
    }
    setOffset(next);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = startRef.current;
    startRef.current = null;
    if (!s || s.lock !== 'h' || exiting) return;

    setDragging(false);
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);

    const dx = e.clientX - s.x;
    const dt = Math.max(1, performance.now() - s.t);
    const velocity = dx / dt;
    const rawNext = s.base + dx;

    if (rawNext < -FULL_SWIPE_THRESHOLD) {
      triggerDelete();
      return;
    }

    const shouldOpen = velocity < -0.35 || rawNext < -OPEN_THRESHOLD;
    setOffset(shouldOpen ? -ACTION_WIDTH : 0);
    onOpenChange(shouldOpen);
  };

  const handleClick = () => {
    if (suppressClickRef.current || exiting) return;
    if (isOpen) {
      onOpenChange(false);
      return;
    }
    onTap();
  };

  const pull = Math.max(0, -offset);
  const reveal = Math.min(1, pull / 30);
  const fullArmed = pull >= FULL_SWIPE_THRESHOLD;
  const actionWidth = Math.max(ACTION_WIDTH, pull);
  const iconScale = 0.72 + Math.min(1, pull / ACTION_WIDTH) * 0.28;

  return (
    <div className="relative overflow-hidden">
      {/* 右侧删除动作区：随左滑距离弹性展开，闭合态完全隐藏零透红 */}
      {canDelete && (
        <div
          className="absolute inset-y-0 right-0 flex items-stretch"
          style={{
            width: exiting ? '100%' : actionWidth,
            opacity: exiting ? 0 : reveal,
            visibility: reveal > 0.02 || exiting ? 'visible' : 'hidden',
            transition: dragging
              ? 'none'
              : 'width 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease-out',
          }}
        >
          <button
            type="button"
            disabled={exiting}
            onClick={(e) => {
              e.stopPropagation();
              triggerDelete();
            }}
            aria-label="删除这笔账"
            className={`flex w-full items-center justify-center gap-1 text-xs font-semibold text-white transition-colors duration-150 ${
              fullArmed
                ? 'bg-gradient-to-l from-red-600 via-rose-500 to-pink-500'
                : 'bg-gradient-to-br from-rose-500 to-red-600'
            }`}
          >
            <span
              className="flex flex-col items-center gap-0.5"
              style={{
                transform: `scale(${fullArmed ? 1.08 : iconScale})`,
                transition: dragging ? 'transform 0.12s ease-out' : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <Trash2 size={16} />
              <span>{fullArmed ? '松手删除' : '删除'}</span>
            </span>
          </button>
        </div>
      )}

      {/* 前景内容行 */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onClick={handleClick}
        style={{
          touchAction: canDelete ? 'pan-y' : 'auto',
          transform: `translate3d(${offset}px, 0, 0)`,
          opacity: exiting ? 0 : 1,
          transition: dragging
            ? 'none'
            : exiting
              ? 'transform 0.22s cubic-bezier(0.4, 0, 0.2, 1), opacity 0.16s ease-out'
              : 'transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left select-none"
      >
        {children}
      </div>
    </div>
  );
}
