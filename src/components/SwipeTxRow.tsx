import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import { haptic } from '../lib/haptics';

const ACTION_WIDTH = 84;
const MAX_OVERPULL = 36;
const ACTION_MAX_WIDTH = ACTION_WIDTH + MAX_OVERPULL;
const OPEN_THRESHOLD = 40;
const CLOSE_DELTA = 18;
const TRANSITION_ROW = 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.16s ease-out';
const TRANSITION_ACTION = 'clip-path 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease-out';
const TRANSITION_ICON = 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)';

interface Props {
  canDelete: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onTap: () => void;
  onDelete: () => void;
  children: ReactNode;
}

interface DragSession {
  startX: number;
  startY: number;
  base: number;
  lock: 'none' | 'h' | 'v';
  startTime: number;
  lastX: number;
  lastTime: number;
  velocity: number;
  moved: boolean;
}

/**
 * 原生级 120fps 左滑删除列表项：
 * - 非被动 touchmove 在锁定横向后 e.preventDefault()，彻底杜绝 iOS/Android 滚动器中途抢手势导致按钮消失
 * - 拖动全程通过 ref 直接更新 GPU transform/opacity（零 React 重渲染、零 width 回流）
 * - 仅停靠露出「删除」按钮，超拉柔和阻尼回弹，必须点击「删除」才执行删除，防误触
 */
export default function SwipeTxRow({ canDelete, isOpen, onOpenChange, onTap, onDelete, children }: Props) {
  const [exiting, setExiting] = useState(false);

  const rowRef = useRef<HTMLDivElement>(null);
  const actionRef = useRef<HTMLDivElement>(null);
  const iconRef = useRef<HTMLSpanElement>(null);

  const offsetRef = useRef(isOpen ? -ACTION_WIDTH : 0);
  const draggingRef = useRef(false);
  const exitingRef = useRef(false);
  const isOpenRef = useRef(isOpen);
  const canDeleteRef = useRef(canDelete);
  const onOpenChangeRef = useRef(onOpenChange);
  const dragRef = useRef<DragSession | null>(null);
  const suppressClickRef = useRef(false);

  isOpenRef.current = isOpen;
  canDeleteRef.current = canDelete;
  onOpenChangeRef.current = onOpenChange;

  const applyVisual = useCallback((x: number, animate: boolean, isExiting = false) => {
    offsetRef.current = x;
    const pull = Math.max(0, -x);
    const opacity = isExiting ? 0 : Math.min(1, pull / 16);
    const scale = 0.8 + Math.min(1, pull / ACTION_WIDTH) * 0.2;

    const row = rowRef.current;
    if (row) {
      row.style.transition = animate ? TRANSITION_ROW : 'none';
      row.style.transform = `translate3d(${x}px, 0, 0)`;
      if (isExiting) row.style.opacity = '0';
    }

    const action = actionRef.current;
    if (action) {
      const clipLeft = Math.max(0, ACTION_MAX_WIDTH - pull);
      action.style.transition = animate ? TRANSITION_ACTION : 'none';
      action.style.clipPath = isExiting ? 'inset(0 0 0 0)' : `inset(0 0 0 ${clipLeft}px)`;
      action.style.opacity = String(opacity);
      action.style.pointerEvents = !isExiting && pull >= ACTION_WIDTH * 0.65 ? 'auto' : 'none';
    }

    const icon = iconRef.current;
    if (icon) {
      icon.style.transition = animate ? TRANSITION_ICON : 'none';
      icon.style.transform = `scale(${scale})`;
    }
  }, []);

  // 同步外部 isOpen 状态（如滑开另一行时，当前行平滑收拢）
  useEffect(() => {
    if (!draggingRef.current && !exitingRef.current) {
      applyVisual(isOpen ? -ACTION_WIDTH : 0, true);
    }
  }, [isOpen, applyVisual]);

  // 初始位置（无过渡）
  useEffect(() => {
    applyVisual(isOpenRef.current ? -ACTION_WIDTH : 0, false);
  }, [applyVisual]);

  const computeOffset = (base: number, dx: number) => {
    let next = base + dx;
    if (next > 0) {
      next = 0;
    } else if (next < -ACTION_WIDTH) {
      const extra = -(next + ACTION_WIDTH);
      // 柔和渐近阻尼：越拉越稳，绝不自动删除
      next = -ACTION_WIDTH - (MAX_OVERPULL * extra) / (extra + 90);
    }
    return next;
  };

  const settleDrag = useCallback(
    (s: DragSession, endX: number) => {
      draggingRef.current = false;
      if (s.moved) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 120);
      }

      const dx = endX - s.startX;
      const totalDt = Math.max(1, performance.now() - s.startTime);
      const v = s.velocity !== 0 ? s.velocity : dx / totalDt;
      const current = offsetRef.current;

      let shouldOpen: boolean;
      if (s.base < 0) {
        // 已展开态：向右拖出一定距离或轻弹即关闭，否则保持稳固展开
        shouldOpen = !(dx > CLOSE_DELTA || v > 0.28 || current > -(ACTION_WIDTH - CLOSE_DELTA));
      } else {
        // 闭合态：左滑超过阈值，或干脆的向左轻扫即停靠展开
        shouldOpen = current <= -OPEN_THRESHOLD || (v < -0.35 && dx < -18);
      }

      applyVisual(shouldOpen ? -ACTION_WIDTH : 0, true);
      if (shouldOpen !== isOpenRef.current) {
        onOpenChangeRef.current(shouldOpen);
      }
    },
    [applyVisual],
  );

  // 原生非被动 touch 事件：锁定水平滑动后立刻 preventDefault()，彻底避免 iOS Safari 中途 cancel
  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if (!canDeleteRef.current || exitingRef.current) return;
      if (e.touches.length !== 1) return;
      const touch = e.touches[0];
      const now = performance.now();
      dragRef.current = {
        startX: touch.clientX,
        startY: touch.clientY,
        base: offsetRef.current,
        lock: 'none',
        startTime: now,
        lastX: touch.clientX,
        lastTime: now,
        velocity: 0,
        moved: false,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const s = dragRef.current;
      if (!s || exitingRef.current || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - s.startX;
      const dy = touch.clientY - s.startY;

      if (s.lock === 'none') {
        if (Math.hypot(dx, dy) < 8) return;
        // 闭合态向右滑直接放行（不抢 iOS 边缘右滑返回与纵向滚动）
        if (s.base === 0 && dx > 0) {
          s.lock = 'v';
          return;
        }
        // 偏纵向则交给原生列表滚动
        if (Math.abs(dy) > Math.abs(dx) * 0.9) {
          s.lock = 'v';
          return;
        }
        s.lock = 'h';
        s.moved = true;
        draggingRef.current = true;
      }

      if (s.lock !== 'h') return;
      // 关键：锁定水平滑动后阻止默认滚动，防止浏览器中途接管并取消手势
      if (e.cancelable) e.preventDefault();

      const now = performance.now();
      const dt = now - s.lastTime;
      if (dt > 0) {
        const instV = (touch.clientX - s.lastX) / dt;
        s.velocity = s.velocity * 0.4 + instV * 0.6;
        s.lastX = touch.clientX;
        s.lastTime = now;
      }

      applyVisual(computeOffset(s.base, dx), false);
    };

    const onTouchEnd = (e: TouchEvent) => {
      const s = dragRef.current;
      dragRef.current = null;
      if (!s || s.lock !== 'h' || exitingRef.current) return;
      const endX = e.changedTouches[0]?.clientX ?? s.lastX;
      settleDrag(s, endX);
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [applyVisual, settleDrag]);

  // 桌面端鼠标左键拖拽兼容
  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!canDelete || exiting || e.button !== 0) return;
    const now = performance.now();
    const s: DragSession = {
      startX: e.clientX,
      startY: e.clientY,
      base: offsetRef.current,
      lock: 'none',
      startTime: now,
      lastX: e.clientX,
      lastTime: now,
      velocity: 0,
      moved: false,
    };
    dragRef.current = s;

    const onMouseMove = (ev: MouseEvent) => {
      const dx = ev.clientX - s.startX;
      const dy = ev.clientY - s.startY;
      if (s.lock === 'none') {
        if (Math.hypot(dx, dy) < 8) return;
        if (s.base === 0 && dx > 0) {
          s.lock = 'v';
          return;
        }
        if (Math.abs(dy) > Math.abs(dx)) {
          s.lock = 'v';
          return;
        }
        s.lock = 'h';
        s.moved = true;
        draggingRef.current = true;
      }
      if (s.lock !== 'h') return;
      const t = performance.now();
      const dt = t - s.lastTime;
      if (dt > 0) {
        s.velocity = s.velocity * 0.4 + ((ev.clientX - s.lastX) / dt) * 0.6;
        s.lastX = ev.clientX;
        s.lastTime = t;
      }
      applyVisual(computeOffset(s.base, dx), false);
    };

    const onMouseUp = (ev: MouseEvent) => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      const cur = dragRef.current;
      dragRef.current = null;
      if (!cur || cur.lock !== 'h' || exitingRef.current) return;
      settleDrag(cur, ev.clientX);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const triggerDelete = () => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    setExiting(true);
    haptic('select');
    applyVisual(-420, true, true);
    onOpenChange(false);
    window.setTimeout(() => onDelete(), 140);
  };

  const handleClick = () => {
    if (suppressClickRef.current || exitingRef.current) return;
    if (isOpenRef.current) {
      onOpenChange(false);
      return;
    }
    onTap();
  };

  return (
    <div className="relative overflow-hidden">
      {/* 右侧固定宽度删除动作区：通过 clip-path 精准贴合行右边缘露出，不透底、零 width 回流、零闪烁 */}
      {canDelete && (
        <div
          ref={actionRef}
          aria-hidden={!isOpen}
          className="absolute inset-y-0 right-0 flex w-[120px] items-stretch justify-end bg-gradient-to-br from-[#d62452] to-[#b5183f]"
          style={{
            opacity: 0,
            clipPath: `inset(0 0 0 ${ACTION_MAX_WIDTH}px)`,
            pointerEvents: 'none',
            willChange: 'clip-path, opacity',
          }}
        >
          <button
            type="button"
            tabIndex={isOpen ? 0 : -1}
            disabled={exiting}
            onClick={(e) => {
              e.stopPropagation();
              triggerDelete();
            }}
            aria-label="删除这笔账"
            className="flex w-[84px] items-center justify-center text-xs font-semibold text-white active:brightness-95"
          >
            <span ref={iconRef} className="flex flex-col items-center gap-0.5" style={{ willChange: 'transform' }}>
              <Trash2 size={16} aria-hidden="true" />
              <span>删除</span>
            </span>
          </button>
        </div>
      )}

      {/* 前景内容行 */}
      <div
        ref={rowRef}
        onMouseDown={onMouseDown}
        onClick={handleClick}
        data-glow
        style={{ touchAction: canDelete ? 'pan-y' : 'auto', willChange: 'transform' }}
        className="relative flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left select-none"
      >
        {children}
      </div>
    </div>
  );
}
