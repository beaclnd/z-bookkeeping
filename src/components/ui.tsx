import { useEffect, useRef, useState, type ReactNode } from 'react';
import { m } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../store';
import { money, monthLabel, shiftMonth, thisMonth } from '../lib/format';

export function Card({
  children,
  className = '',
  variant = 'glass',
}: {
  children: ReactNode;
  className?: string;
  variant?: 'glass' | 'hero';
}) {
  return <section className={`${variant === 'hero' ? 'hero-ledger' : 'glass'} rounded-[28px] p-4 ${className}`}>{children}</section>;
}

/** 卡片内部装饰性柔和光弧水印（纯静态矢量，零性能开销） */
export function LightArcWatermark({ className = '' }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 240 160"
      fill="none"
      className={`pointer-events-none absolute -top-6 -right-8 h-44 w-60 opacity-55 dark:opacity-35 ${className}`}
    >
      <circle cx="192" cy="36" r="88" stroke="url(#heroArcA)" strokeWidth="0.9" />
      <circle cx="192" cy="36" r="58" stroke="url(#heroArcA)" strokeWidth="0.7" strokeDasharray="3 5" />
      <circle cx="192" cy="36" r="28" fill="url(#heroArcGlow)" />
      <defs>
        <linearGradient id="heroArcA" x1="104" y1="36" x2="240" y2="124" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7c5cff" stopOpacity="0.45" />
          <stop offset="55%" stopColor="#ec4899" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.06" />
        </linearGradient>
        <radialGradient id="heroArcGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(192 36) rotate(90) scale(28)">
          <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#a78bfa" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}

export function Avatar({ name, color, size = 32 }: { name: string; color: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-semibold text-white ring-1 ring-white/55 dark:ring-white/20"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.42,
        background: `linear-gradient(140deg, ${color}, ${color}c2)`,
        boxShadow: `0 6px 14px -6px ${color}99, inset 0 1px 0 rgba(255,255,255,0.42)`,
      }}
    >
      {[...name][0]}
    </span>
  );
}

/** 金额平滑滚动数字（仅在值变化时使用 rAF 插值，支持光学小数分级，零布局抖动） */
export function AnimatedMoney({
  value,
  decimals = true,
  splitDecimals = false,
}: {
  value: number;
  decimals?: boolean;
  splitDecimals?: boolean;
}) {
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

  const formatted = money(display, { decimals });
  if (!splitDecimals || !decimals) return <>{formatted}</>;
  const dot = formatted.lastIndexOf('.');
  if (dot < 0) return <>{formatted}</>;
  return (
    <>
      {formatted.slice(0, dot)}
      <span className="text-[0.58em] font-semibold opacity-65">{formatted.slice(dot)}</span>
    </>
  );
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
              <m.span
                aria-hidden="true"
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-white/95 shadow-[0_2px_10px_-2px_rgba(45,32,110,0.16)] ring-1 ring-black/[0.04] dark:bg-white/16 dark:shadow-[0_2px_10px_-2px_rgba(0,0,0,0.45)] dark:ring-white/12"
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
              />
            )}
            <span className={`relative ${active ? 'font-semibold text-fg' : 'text-muted'}`}>{o.label}</span>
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
        className="grid size-11 place-items-center rounded-full text-muted transition-all hover:text-fg active:scale-90"
        aria-label="上个月"
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      <span className={`num text-center font-semibold ${compact ? 'min-w-[4.7rem] text-xs' : 'min-w-[5.3rem] text-sm'}`}>
        {monthLabel(month)}
      </span>
      <button
        type="button"
        disabled={atLatest}
        onClick={() => setMonth(shiftMonth(month, 1))}
        className="grid size-11 place-items-center rounded-full text-muted transition-all hover:text-fg active:scale-90 disabled:opacity-30"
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
              active
                ? 'glass-strong font-semibold text-fg ring-1.5 ring-accent/55'
                : 'glass-tile text-muted hover:text-fg'
            }`}
          >
            {m.id === 0 ? (
              <span
                aria-hidden="true"
                className="grid size-6 place-items-center rounded-full bg-gradient-to-br from-[#5639cf] via-[#9c32b8] to-[#cf2c6c] text-[11px] text-white shadow-xs"
              >
                ✦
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

export function Empty({
  icon,
  title,
  subtitle,
  children,
}: {
  icon?: string;
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  return (
    <div className="glass flex flex-col items-center gap-2.5 rounded-[28px] px-6 py-11 text-center">
      <div className="relative grid size-16 place-items-center">
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full opacity-75"
          style={{
            background: 'radial-gradient(circle, rgba(139,92,246,0.22) 0%, rgba(236,72,153,0.12) 52%, transparent 74%)',
          }}
        />
        <span
          aria-hidden="true"
          className="glass-tile relative grid size-12 place-items-center rounded-2xl"
        >
          {icon ? (
            <span className="text-xl leading-none">{icon}</span>
          ) : (
            <svg viewBox="0 0 36 36" className="size-7" fill="none" aria-hidden="true">
              <circle cx="18" cy="18" r="13" stroke="url(#emptyRing)" strokeWidth="1.5" strokeDasharray="2.5 3" />
              <path
                d="M18 9.5L19.8 15.8L26 17.6L19.8 19.4L18 25.7L16.2 19.4L10 17.6L16.2 15.8L18 9.5Z"
                fill="url(#emptyStar)"
              />
              <defs>
                <linearGradient id="emptyRing" x1="5" y1="5" x2="31" y2="31" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#6344e6" />
                  <stop offset="100%" stopColor="#ec4899" />
                </linearGradient>
                <linearGradient id="emptyStar" x1="10" y1="9.5" x2="26" y2="25.7" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#6344e6" />
                  <stop offset="55%" stopColor="#b821c9" />
                  <stop offset="100%" stopColor="#e87954" />
                </linearGradient>
              </defs>
            </svg>
          )}
        </span>
      </div>
      <div className="font-editorial text-base font-semibold tracking-tight text-fg">{title}</div>
      {subtitle && <p className="max-w-[230px] text-xs leading-relaxed text-muted">{subtitle}</p>}
      {children}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`glass-tile animate-pulse rounded-[28px] ${className}`} />;
}

export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <header className="mb-3 flex items-end justify-between gap-3 pt-1">
      <div>
        {subtitle && <div className="eyebrow mb-0.5">{subtitle}</div>}
        <h1 className="font-editorial text-[26px] leading-tight font-bold tracking-tight">{title}</h1>
      </div>
      {right}
    </header>
  );
}
