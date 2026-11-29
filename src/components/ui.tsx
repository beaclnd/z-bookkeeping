import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../store';
import { monthLabel, shiftMonth, thisMonth } from '../lib/format';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`glass rounded-3xl p-4 ${className}`}>{children}</section>;
}

export function Avatar({ name, color, size = 32 }: { name: string; color: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold text-white shadow-sm"
      style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, ${color}, ${color}aa)` }}
    >
      {[...name][0]}
    </span>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  layoutId,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  layoutId: string;
}) {
  return (
    <div className="glass flex rounded-full p-1">
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button key={o.value} type="button" onClick={() => onChange(o.value)} className="relative flex-1 rounded-full px-4 py-1.5 text-sm font-medium">
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-white/85 shadow-sm dark:bg-white/15"
                transition={{ type: 'spring', stiffness: 500, damping: 36 }}
              />
            )}
            <span className={`relative ${active ? '' : 'text-muted'}`}>{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function MonthSwitcher() {
  const { month, setMonth } = useStore();
  const atLatest = month >= thisMonth();
  return (
    <div className="glass flex items-center rounded-full p-1">
      <button onClick={() => setMonth(shiftMonth(month, -1))} className="grid size-7 place-items-center rounded-full hover:bg-white/30" aria-label="上个月">
        <ChevronLeft size={16} />
      </button>
      <span className="num min-w-[5.5rem] text-center text-sm font-semibold">{monthLabel(month)}</span>
      <button
        disabled={atLatest}
        onClick={() => setMonth(shiftMonth(month, 1))}
        className="grid size-7 place-items-center rounded-full hover:bg-white/30 disabled:opacity-30"
        aria-label="下个月"
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

export function MemberChips() {
  const { session, memberFilter, setMemberFilter } = useStore();
  if (!session || session.members.length < 2) return null;
  const items = [{ id: 0, nickname: '全家', color: '#8b5cf6' }, ...session.members];
  return (
    <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1">
      {items.map((m) => {
        const active = memberFilter === m.id;
        return (
          <button
            key={m.id}
            onClick={() => setMemberFilter(m.id)}
            className={`glass flex shrink-0 items-center gap-1.5 rounded-full py-1 pr-3.5 pl-1 text-sm transition ${
              active ? 'glass-strong font-semibold ring-2 ring-accent/50' : 'text-muted'
            }`}
          >
            {m.id === 0 ? (
              <span className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-pink-500 text-xs">🏠</span>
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
      <motion.div animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }} className="text-5xl">
        {icon}
      </motion.div>
      <div className="font-medium">{title}</div>
      {children}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`glass animate-pulse rounded-3xl ${className}`} />;
}

export function PageTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <header className="mb-4 flex items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {right}
    </header>
  );
}

export const fadeUp = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, ease: 'easeOut' as const },
};
