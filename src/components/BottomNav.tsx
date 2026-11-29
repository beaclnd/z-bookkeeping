import { useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChartPie, Plus, ReceiptText, UserRound, Users, type LucideIcon } from 'lucide-react';
import { useStore } from '../store';

function Tab({ to, label, Icon }: { to: string; label: string; Icon: LucideIcon }) {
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
      className="relative flex h-12 flex-col items-center justify-center gap-0.5 rounded-2xl select-none"
    >
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-1.5 inset-y-0.5 rounded-2xl transition-colors duration-150 ${
          isActive ? 'bg-accent/14 dark:bg-white/14' : 'bg-transparent'
        }`}
      />
      <Icon
        size={20}
        aria-hidden="true"
        strokeWidth={isActive ? 2.35 : 1.75}
        className={`pointer-events-none relative transition-colors duration-150 ${isActive ? 'text-accent' : 'text-muted'}`}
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

export default function BottomNav() {
  const { openEntry, entry } = useStore();
  return (
    <nav
      aria-label="主导航"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-safe"
      style={{ transform: 'translate3d(0, 0, 0)', WebkitTransform: 'translate3d(0, 0, 0)', isolation: 'isolate' }}
    >
      <div className="glass-strong pointer-events-auto mx-auto grid h-[62px] max-w-md grid-cols-5 items-center rounded-[28px] px-1.5 shadow-[0_12px_36px_-10px_rgba(88,70,180,0.28)]">
        <Tab to="/" label="明细" Icon={ReceiptText} />
        <Tab to="/stats" label="统计" Icon={ChartPie} />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => openEntry()}
            aria-label="记一笔"
            className="btn-primary -mt-7 grid size-14 place-items-center rounded-full shadow-[0_12px_28px_-6px_rgba(168,85,247,0.6)] ring-4 ring-white/75 transition-transform duration-200 active:scale-90 dark:ring-[#15132b]/85"
          >
            <Plus
              size={26}
              aria-hidden="true"
              strokeWidth={2.6}
              className={`pointer-events-none transition-transform duration-300 ${entry.open ? 'rotate-45' : 'rotate-0'}`}
            />
          </button>
        </div>
        <Tab to="/family" label="家庭" Icon={Users} />
        <Tab to="/me" label="我的" Icon={UserRound} />
      </div>
    </nav>
  );
}
