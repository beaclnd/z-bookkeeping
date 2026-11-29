import { useEffect, useRef, useState, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../store';
import { money, monthLabel, shiftMonth, thisMonth } from '../lib/format';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`glass rounded-[26px] p-4 ${className}`}>{children}</section>;
}

export function Avatar({ name, color, size = 32 }: { name: string; color: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold text-white shadow-sm"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, ${color}, ${color}b8)` }}
    >
      {[...name][0]}
    </span>
  );
}

/** 金额平滑滚动数字（仅在值变化时使用 rAF 插值，零布局抖动） */
export function AnimatedMoney({ value, decimals = true }: { value: number; decimals?: boolean }) {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(value);

  useEffect(() => {
    const from = prevRef.current;
    const to = value;
    prevRef.current = to;
    if (from === to) return;

    const start = performance.now();
    const dur = 380;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      const eased = 1 - (1 - p) ** 3;
      setDisplay(Math.round(from + (to - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <>{money(display, { decimals })}</>;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  layoutId,
  surface = 'glass',
  ariaLabel,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  layoutId: string;
  surface?: 'glass' | 'tile';
  ariaLabel?: string;
}) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={`${surface === 'tile' ? 'glass-tile' : 'glass'} flex rounded-full p-1`}>
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className="relative flex min-h-11 flex-1 items-center justify-center rounded-full px-4 py-2 text-sm font-medium transition-colors"
          >
            {active && (
              <motion.span
                aria-hidden="true"
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-white/90 shadow-sm dark:bg-white/18"
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
              />
            )}
            <span className={`relative ${active ? 'font-semibold' : 'text-muted'}`}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function MonthSwitcher({ compact = false }: { compact?: boolean }) {
  const { month, setMonth } = useStore();
  const atLatest = month >= thisMonth();
  return (
    <div className={`${compact ? 'glass-tile' : 'glass'} inline-flex items-center rounded-full p-0.5`}>
      <button
        type="button"
        onClick={() => setMonth(shiftMonth(month, -1))}
        className="grid size-11 place-items-center rounded-full transition-transform active:scale-90"
        aria-label="上个月"
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      <span className={`num text-center font-semibold ${compact ? 'min-w-[4.6rem] text-xs' : 'min-w-[5.2rem] text-sm'}`}>
        {monthLabel(month)}
      </span>
      <button
        type="button"
        disabled={atLatest}
        onClick={() => setMonth(shiftMonth(month, 1))}
        className="grid size-11 place-items-center rounded-full transition-transform active:scale-90 disabled:opacity-30"
        aria-label="下个月"
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

export function MemberChips() {
  const { session, memberFilter, setMemberFilter } = useStore();
  if (!session || session.members.length < 2) return null;
  const items = [{ id: 0, nickname: '全家', color: '#8b5cf6' }, ...session.members];
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5">
      {items.map((m) => {
        const active = memberFilter === m.id;
        return (
          <button
            key={m.id}
            type="button"
            aria-pressed={active}
            onClick={() => setMemberFilter(m.id)}
            className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full py-1.5 pr-3.5 pl-1.5 text-xs font-medium transition-all active:scale-95 ${
              active ? 'glass-strong font-semibold text-fg ring-2 ring-accent/45' : 'glass-tile text-muted'
            }`}
          >
            {m.id === 0 ? (
              <span aria-hidden="true" className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-pink-500 text-[11px]">
                🏠
              </span>
            ) : (
              <Avatar name={m.nickname} color={m.color} size={24} />
            )}
            {m.id === session.user.id ? '我' : m.nickname}
          </button>
        );
      })}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-12 text-center">
      <div className="text-5xl">{icon}</div>
      <div className="text-sm font-medium text-muted">{title}</div>
      {children}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`glass-tile animate-pulse rounded-[26px] ${className}`} />;
}

export function PageTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="mb-3 flex items-center justify-between gap-3 pt-1">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {right}
    </header>
  );
}

export const fadeUp = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.26, ease: [0.22, 1, 0.36, 1] as const },
};
