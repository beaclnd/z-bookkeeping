import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';

const ACTION_WIDTH = 76;
const OPEN_THRESHOLD = 34;

interface Props {
  canDelete: boolean;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onTap: () => void;
  onDelete: () => Promise<void> | void;
  children: ReactNode;
}

/** 支持移动端左滑呼出删除按钮的列表项（与纵向滚动零冲突，未滑动时零红底透色） */
export default function SwipeTxRow({ canDelete, isOpen, onOpenChange, onTap, onDelete, children }: Props) {
  const [offset, setOffset] = useState(isOpen ? -ACTION_WIDTH : 0);
  const [dragging, setDragging] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const startRef = useRef<{ x: number; y: number; base: number; lock: 'none' | 'h' | 'v'; moved: boolean; t: number } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    if (!dragging) setOffset(isOpen ? -ACTION_WIDTH : 0);
  }, [isOpen, dragging]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canDelete || deleting) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    startRef.current = {
      x: e.clientX,
      y: e.clientY,
      base: isOpen ? -ACTION_WIDTH : 0,
      lock: 'none',
      moved: false,
      t: performance.now(),
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = startRef.current;
    if (!s) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;

    if (s.lock === 'none') {
      if (Math.hypot(dx, dy) < 7) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        s.lock = 'v';
        return;
      }
      s.lock = 'h';
      s.moved = true;
      setDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }

    if (s.lock !== 'h') return;
    let next = s.base + dx;
    if (next > 0) next = next * 0.15;
    else if (next < -ACTION_WIDTH) next = -ACTION_WIDTH + (next + ACTION_WIDTH) * 0.25;
    setOffset(next);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = startRef.current;
    startRef.current = null;
    if (!s || s.lock !== 'h') return;

    setDragging(false);
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 80);

    const dx = e.clientX - s.x;
    const dt = Math.max(1, performance.now() - s.t);
    const velocity = dx / dt; // px/ms, negative = flick left
    const next = s.base + dx;
    const shouldOpen = velocity < -0.35 || next < -OPEN_THRESHOLD;

    setOffset(shouldOpen ? -ACTION_WIDTH : 0);
    onOpenChange(shouldOpen);
  };

  const handleClick = () => {
    if (suppressClickRef.current || deleting) return;
    if (isOpen) {
      onOpenChange(false);
      return;
    }
    onTap();
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (deleting) return;
    navigator.vibrate?.(10);
    setDeleting(true);
    try {
      await onDelete();
      onOpenChange(false);
    } finally {
      setDeleting(false);
    }
  };

  const reveal = Math.min(1, Math.max(0, -offset / 28));

  return (
    <div className="relative overflow-hidden">
      {/* 右侧删除动作区：仅在左滑露出时渐显，闭合态完全隐藏避免透红 */}
      {canDelete && (
        <div
          className="absolute inset-y-0 right-0 flex items-stretch"
          style={{
            width: ACTION_WIDTH,
            opacity: reveal,
            visibility: reveal > 0.02 ? 'visible' : 'hidden',
          }}
        >
          <button
            type="button"
            disabled={deleting}
            onClick={handleDelete}
            aria-label="删除这笔账"
            className="flex w-full flex-col items-center justify-center gap-0.5 bg-gradient-to-br from-rose-500 to-red-600 text-xs font-semibold text-white transition-opacity active:opacity-85 disabled:opacity-60"
          >
            <Trash2 size={16} />
            <span>{deleting ? '删除中' : '删除'}</span>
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
          transition: dragging ? 'none' : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left select-none"
      >
        {children}
      </div>
    </div>
  );
}
