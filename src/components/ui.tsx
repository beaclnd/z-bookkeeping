import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import { Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../store';
import { money, monthLabel, shiftMonth, thisMonth } from '../lib/format';
import { introHoldActive } from '../lib/boot';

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

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * 金额翻牌滚轮：每位数字是一条 0–9 竖向光带，仅通过 CSS transform 滚动到目标位（零 JS 逐帧、零重排）。
 * - 首次挂载从 0 滚入，此后只滚动发生变化的位
 * - 按「距个位的位置」作为 key，位数增减时其余列保持稳定
 * - 读屏器读取完整金额，滚轮列对辅助技术隐藏
 */
export function RollingMoney({
  value,
  decimals = true,
  splitDecimals = false,
  prefix = '',
}: {
  value: number;
  decimals?: boolean;
  splitDecimals?: boolean;
  prefix?: string;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    let id = 0;
    let fallback: number | undefined;
    // 双 rAF 确保首帧以 0 位绘制后再滚入；后台标签页 rAF 不触发时以定时器兜底，避免金额停留在 0
    const arm = () => {
      id = requestAnimationFrame(() => {
        id = requestAnimationFrame(() => setArmed(true));
      });
      fallback = window.setTimeout(() => setArmed(true), 160);
    };
    // 开场光幕尚未升起时先不滚动，等光带扫过（zb:intro-release）再滚入
    if (introHoldActive()) window.addEventListener('zb:intro-release', arm, { once: true });
    else arm();
    return () => {
      window.removeEventListener('zb:intro-release', arm);
      cancelAnimationFrame(id);
      window.clearTimeout(fallback);
    };
  }, []);

  const formatted = money(value, { decimals });
  const chars = [...formatted];
  const dot = splitDecimals && decimals ? formatted.lastIndexOf('.') : -1;
  const digitCount = chars.filter((c) => c >= '0' && c <= '9').length;
  let digitRank = 0;

  return (
    <span role="img" aria-label={`${prefix}${formatted}`} className="odo">
      {chars.map((ch, i) => {
        const fromRight = chars.length - i;
        const small = dot >= 0 && i >= dot;
        const style = small ? { fontSize: '0.58em', opacity: 0.65 } : undefined;
        if (ch < '0' || ch > '9') {
          return (
            <span key={`s${fromRight}`} aria-hidden="true" className="odo-sym" style={style}>
              {ch}
            </span>
          );
        }
        const d = Number(ch);
        const rank = digitRank++;
        return (
          <span key={`d${fromRight}`} aria-hidden="true" className="odo-col" style={style}>
            <span
              className="odo-strip"
              style={{
                transform: `translate3d(0, ${-(armed ? d : 0) * 10}%, 0)`,
                ['--d' as string]: digitCount - 1 - rank,
              }}
            >
              {DIGITS.map((n) => (
                <span key={n}>{n}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}

/** 釉面分类图标块：类别色渐变底 + 顶部高光 + 细内描边 */
export function CategoryGlyph({
  icon,
  color,
  size = 40,
  radius = 15,
  className = '',
}: {
  icon: string;
  color: string;
  size?: number;
  radius?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`relative grid shrink-0 place-items-center overflow-hidden ring-1 ring-inset ring-white/60 dark:ring-white/12 ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        fontSize: size * 0.46,
        background: `linear-gradient(150deg, ${color}38 0%, ${color}1a 62%, ${color}10 100%)`,
        boxShadow: `0 6px 14px -8px ${color}88, inset 0 1px 0 rgba(255,255,255,0.5)`,
      }}
    >
      <span
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2"
        style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.32), rgba(255,255,255,0))' }}
      />
      <span className="relative leading-none">{icon}</span>
    </span>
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

/** 快捷月份日历选择弹窗（Portal 挂至 body，避免被毛玻璃容器裁切） */
export function MonthPickerModal({
  open,
  value,
  onSelect,
  onClose,
}: {
  open: boolean;
  value: string;
  onSelect: (month: string) => void;
  onClose: () => void;
}) {
  const curMonth = thisMonth();
  const maxYear = Number(curMonth.slice(0, 4));
  const [viewYear, setViewYear] = useState(() => Number(value.slice(0, 4)) || maxYear);

  useEffect(() => {
    if (open) setViewYear(Number(value.slice(0, 4)) || maxYear);
  }, [open, value, maxYear]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div
          key="month-picker-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/34 px-5"
          onClick={onClose}
        >
          <m.div
            role="dialog"
            aria-modal="true"
            aria-label="选择月份"
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="hero-ledger w-full max-w-xs rounded-[30px] p-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setViewYear((y) => y - 1)}
                aria-label="上一年"
                className="glass-tile grid size-11 place-items-center rounded-full text-muted transition-all hover:text-fg active:scale-90"
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <div className="font-editorial num text-xl font-bold tracking-tight">{viewYear}年</div>
              <button
                type="button"
                disabled={viewYear >= maxYear}
                onClick={() => setViewYear((y) => y + 1)}
                aria-label="下一年"
                className="glass-tile grid size-11 place-items-center rounded-full text-muted transition-all hover:text-fg active:scale-90 disabled:opacity-30"
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 12 }, (_, idx) => {
                const mNum = idx + 1;
                const mStr = `${viewYear}-${String(mNum).padStart(2, '0')}`;
                const disabled = mStr > curMonth;
                const active = mStr === value;
                const isTodayMonth = mStr === curMonth;
                return (
                  <button
                    key={mStr}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    onClick={() => {
                      onSelect(mStr);
                      onClose();
                    }}
                    className={`num relative flex min-h-11 items-center justify-center rounded-2xl text-sm font-semibold transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 ${
                      active
                        ? 'btn-primary'
                        : isTodayMonth
                          ? 'glass-tile text-accent ring-1.5 ring-accent/45'
                          : 'glass-tile text-fg hover:brightness-105'
                    }`}
                  >
                    {mNum}月
                  </button>
                );
              })}
            </div>

            <div className="hairline-divider mt-4 flex items-center justify-between gap-2 border-t pt-3">
              <button
                type="button"
                onClick={() => {
                  onSelect(curMonth);
                  onClose();
                }}
                className="flex min-h-11 items-center rounded-full px-3 text-xs font-semibold text-accent transition-opacity active:opacity-70"
              >
                回到本月
              </button>
              <button
                type="button"
                onClick={onClose}
                className="glass-tile flex min-h-11 items-center rounded-full px-4 text-xs font-medium text-muted transition-colors hover:text-fg"
              >
                取消
              </button>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** 快捷年份选择弹窗（3×3 年份网格，支持翻页与回到今年） */
export function YearPickerModal({
  open,
  value,
  onSelect,
  onClose,
}: {
  open: boolean;
  value: number;
  onSelect: (year: number) => void;
  onClose: () => void;
}) {
  const maxYear = new Date().getFullYear();
  const [pageEnd, setPageEnd] = useState(() => Math.min(maxYear, Math.max(value, maxYear)));

  useEffect(() => {
    if (open) {
      const offset = Math.floor(Math.max(0, maxYear - value) / 9);
      setPageEnd(maxYear - offset * 9);
    }
  }, [open, value, maxYear]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;
  const startYear = pageEnd - 8;

  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div
          key="year-picker-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/34 px-5"
          onClick={onClose}
        >
          <m.div
            role="dialog"
            aria-modal="true"
            aria-label="选择年份"
            initial={{ opacity: 0, scale: 0.92, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 10 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="hero-ledger w-full max-w-xs rounded-[30px] p-5"
          >
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPageEnd((y) => Math.max(2008, y - 9))}
                aria-label="更早年份"
                className="glass-tile grid size-11 place-items-center rounded-full text-muted transition-all hover:text-fg active:scale-90"
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <div className="font-editorial num text-base font-bold tracking-tight">
                {startYear} – {pageEnd}
              </div>
              <button
                type="button"
                disabled={pageEnd >= maxYear}
                onClick={() => setPageEnd((y) => Math.min(maxYear, y + 9))}
                aria-label="较近年份"
                className="glass-tile grid size-11 place-items-center rounded-full text-muted transition-all hover:text-fg active:scale-90 disabled:opacity-30"
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 9 }, (_, idx) => {
                const y = startYear + idx;
                const disabled = y > maxYear;
                const active = y === value;
                const isCurYear = y === maxYear;
                return (
                  <button
                    key={y}
                    type="button"
                    disabled={disabled}
                    aria-pressed={active}
                    onClick={() => {
                      onSelect(y);
                      onClose();
                    }}
                    className={`num flex min-h-11 items-center justify-center rounded-2xl text-sm font-semibold transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 ${
                      active
                        ? 'btn-primary'
                        : isCurYear
                          ? 'glass-tile text-accent ring-1.5 ring-accent/45'
                          : 'glass-tile text-fg hover:brightness-105'
                    }`}
                  >
                    {y}年
                  </button>
                );
              })}
            </div>

            <div className="hairline-divider mt-4 flex items-center justify-between gap-2 border-t pt-3">
              <button
                type="button"
                onClick={() => {
                  onSelect(maxYear);
                  onClose();
                }}
                className="flex min-h-11 items-center rounded-full px-3 text-xs font-semibold text-accent transition-opacity active:opacity-70"
              >
                回到今年
              </button>
              <button
                type="button"
                onClick={onClose}
                className="glass-tile flex min-h-11 items-center rounded-full px-4 text-xs font-medium text-muted transition-colors hover:text-fg"
              >
                取消
              </button>
            </div>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function MonthSwitcher({ compact = false }: { compact?: boolean }) {
  const { month, setMonth } = useStore();
  const [open, setOpen] = useState(false);
  const atLatest = month >= thisMonth();
  return (
    <>
      <div className={`${compact ? 'glass-tile' : 'glass'} inline-flex items-center rounded-full p-0.5`}>
        <button
          type="button"
          onClick={() => setMonth(shiftMonth(month, -1))}
          className="grid size-11 place-items-center rounded-full text-muted transition-all hover:text-fg active:scale-90"
          aria-label="上个月"
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
          className={`num inline-flex min-h-11 items-center justify-center gap-0.5 rounded-full px-2 font-semibold transition-opacity active:opacity-70 ${
            compact ? 'text-xs' : 'text-sm'
          }`}
        >
          <span>{monthLabel(month)}</span>
          <ChevronDown size={13} aria-hidden="true" className="text-muted" />
        </button>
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
      <MonthPickerModal open={open} value={month} onSelect={setMonth} onClose={() => setOpen(false)} />
    </>
  );
}

export function YearSwitcher({ year, onChange }: { year: number; onChange: (y: number) => void }) {
  const [open, setOpen] = useState(false);
  const maxYear = new Date().getFullYear();
  return (
    <>
      <div className="glass inline-flex items-center rounded-full p-0.5">
        <button
          type="button"
          onClick={() => onChange(year - 1)}
          className="grid size-11 place-items-center rounded-full text-muted transition-all hover:text-fg active:scale-90"
          aria-label="上一年"
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
          className="num inline-flex min-h-11 items-center justify-center gap-0.5 rounded-full px-2.5 text-sm font-semibold transition-opacity active:opacity-70"
        >
          <span>{year}年</span>
          <ChevronDown size={13} aria-hidden="true" className="text-muted" />
        </button>
        <button
          type="button"
          disabled={year >= maxYear}
          onClick={() => onChange(year + 1)}
          className="grid size-11 place-items-center rounded-full text-muted transition-all hover:text-fg active:scale-90 disabled:opacity-30"
          aria-label="下一年"
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
      <YearPickerModal open={open} value={year} onSelect={onChange} onClose={() => setOpen(false)} />
    </>
  );
}

/** 同心在场：今天已经记账或确认清风日的成员，头像外多一圈暖光（不显示金额，私密成员不出现） */
export function PresenceAvatar({ present, ...props }: { name: string; color: string; size?: number; present: boolean }) {
  return (
    <span className="presence-avatar relative inline-grid shrink-0" data-present={present || undefined} title={present ? `${props.name} 今天已点亮` : undefined}>
      <Avatar {...props} />
      {present && <span className="sr-only">今天已点亮</span>}
    </span>
  );
}

export function MemberChips() {
  const { session, memberFilter, setMemberFilter, starmap, calm } = useStore();
  const present = new Set(calm ? [] : (starmap?.family?.presentToday ?? []));
  const btnRefs = useRef<Map<number, HTMLButtonElement>>(new Map());

  useEffect(() => {
    const el = btnRefs.current.get(memberFilter);
    el?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [memberFilter]);

  if (!session || session.members.length < 2) return null;
  const items = [{ id: 0, nickname: '全家', color: '#8b5cf6' }, ...session.members];
  return (
    <div role="group" aria-label="按成员筛选" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1.5">
      {items.map((m) => {
        const active = memberFilter === m.id;
        return (
          <button
            key={m.id}
            ref={(el) => {
              if (el) btnRefs.current.set(m.id, el);
              else btnRefs.current.delete(m.id);
            }}
            type="button"
            aria-pressed={active}
            onClick={() => setMemberFilter(m.id)}
            className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full py-1.5 pr-3.5 pl-1.5 text-xs transition-all duration-200 active:scale-95 ${
              active
                ? 'member-chip-active font-semibold'
                : 'glass-tile font-medium text-muted hover:text-fg'
            }`}
          >
            {m.id === 0 ? (
              <span
                aria-hidden="true"
                className={`grid size-6 place-items-center rounded-full text-[11px] text-white ${
                  active
                    ? 'bg-white/22 ring-1 ring-white/50'
                    : 'bg-gradient-to-br from-[#5639cf] via-[#9c32b8] to-[#cf2c6c] shadow-xs'
                }`}
              >
                ✦
              </span>
            ) : (
              <span
                aria-hidden="true"
                className={`presence-avatar ${active ? 'rounded-full ring-2 ring-white/85' : ''}`}
                data-present={present.has(m.id) || undefined}
              >
                <Avatar name={m.nickname} color={m.color} size={24} />
              </span>
            )}
            <span>{m.id === session.user.id ? '我' : m.nickname}</span>
            {active && <Check size={13} strokeWidth={2.75} aria-hidden="true" className="-mr-0.5 opacity-95" />}
          </button>
        );
      })}
    </div>
  );
}

/** 当前查看成员范围的轻量标识（仅多成员家庭显示），帮助用户在滚动或切换视图时一眼辨认当前数据归属 */
export function MemberScopeBadge() {
  const { session, memberFilter } = useStore();
  if (!session || session.members.length < 2) return null;
  const member = memberFilter > 0 ? session.members.find((m) => m.id === memberFilter) : undefined;
  const label = !member ? '全家' : member.id === session.user.id ? '我' : member.nickname;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/12 px-2 py-0.5 text-[11px] font-semibold text-accent ring-1 ring-accent/20 dark:bg-accent/18 dark:ring-accent/30">
      {member ? (
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full ring-1 ring-black/10 dark:ring-white/25"
          style={{ backgroundColor: member.color }}
        />
      ) : (
        <span aria-hidden="true" className="text-[10px] leading-none">
          ✦
        </span>
      )}
      {label}
    </span>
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
        <span aria-hidden="true" className="glass-tile relative grid size-12 place-items-center rounded-2xl">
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
  return <div aria-hidden="true" className={`glass-tile skeleton rounded-[28px] ${className}`} />;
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
