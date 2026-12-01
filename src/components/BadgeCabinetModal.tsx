import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m as motion } from 'motion/react';
import { Flame, Lock, Shield, Sparkles, X } from 'lucide-react';
import { BADGES, BADGE_MAP } from '../lib/badges';
import { useStore } from '../store';

export default function BadgeCabinetModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { gamification, reloadGamification, online } = useStore();

  useEffect(() => {
    if (open && online) {
      reloadGamification();
    }
  }, [open, online, reloadGamification]);

  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const unlockedMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of gamification?.badges ?? []) {
      map.set(b.badgeId, b.unlockedAt);
    }
    return map;
  }, [gamification]);

  const defaultSelectedId = useMemo(() => {
    const list = gamification?.badges ?? [];
    if (list.length > 0) return list[list.length - 1].badgeId;
    return BADGES[0].id;
  }, [gamification]);

  const [selectedId, setSelectedId] = useState<string>(defaultSelectedId);

  useEffect(() => {
    if (open) setSelectedId(defaultSelectedId);
  }, [open, defaultSelectedId]);

  if (typeof document === 'undefined') return null;

  const streak = gamification?.streak;
  const currentStreak = streak?.current ?? 0;
  const longestStreak = streak?.longest ?? 0;
  const totalLitDays = gamification?.totalLitDays ?? 0;
  const shieldsLeft = streak?.shieldsLeft ?? 2;
  const recentDays = streak?.recentDays ?? [];
  const selectedBadge = BADGE_MAP.get(selectedId) ?? BADGES[0];
  const selectedUnlockedAt = unlockedMap.get(selectedBadge.id);

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            key="cabinet-backdrop"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/42"
            onClick={onClose}
          />

          <motion.div
            key="cabinet-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="拾光星火与图鉴展柜"
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 32, scale: 0.97 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="sheet-surface relative z-10 max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[32px] px-4 pt-4 pb-safe sm:rounded-[32px] sm:pb-5"
          >
            {/* 顶栏 */}
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <div className="eyebrow flex items-center gap-1.5">
                  <Sparkles size={12} aria-hidden="true" className="text-accent" />
                  <span>星火连签 · 拾光图鉴</span>
                </div>
                <h2 className="font-editorial text-xl font-bold tracking-tight">拾光展柜</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="关闭展柜"
                className="glass-tile grid size-11 shrink-0 place-items-center rounded-full transition-transform active:scale-90"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {/* 星火连签与琥珀护盾卡 */}
            <div className="hero-ledger relative overflow-hidden rounded-[24px] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-12 shrink-0 place-items-center rounded-2xl text-white shadow-md"
                    style={{
                      background:
                        currentStreak >= 7
                          ? 'linear-gradient(135deg, #4f35c8, #c42364, #f59e0b)'
                          : currentStreak >= 3
                            ? 'linear-gradient(135deg, #ea580c, #f59e0b)'
                            : 'linear-gradient(135deg, #5a35d8, #9333ea)',
                    }}
                  >
                    <Flame size={24} />
                  </span>
                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-editorial num text-3xl leading-none font-extrabold">
                        {currentStreak}
                      </span>
                      <span className="text-xs font-semibold text-muted">天连续拾光</span>
                    </div>
                    <div className="num mt-1 text-[11px] text-muted">
                      历史最长 {longestStreak} 天 · 累计点亮 {totalLitDays} 天
                    </div>
                  </div>
                </div>

                <div className="glass-tile shrink-0 rounded-2xl px-2.5 py-1.5 text-right">
                  <div className="flex items-center justify-end gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                    <Shield size={12} aria-hidden="true" />
                    <span className="num">琥珀 {shieldsLeft}/2</span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-muted">本月免断签护盾</div>
                </div>
              </div>

              {/* 近 14 天星火轨迹 */}
              {recentDays.length > 0 && (
                <div className="mt-3.5 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
                  <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
                    <span>近 14 日星火轨迹</span>
                    <span className="flex items-center gap-2 text-[10px]">
                      <span>✨ 记账</span>
                      <span>🍃 零花销</span>
                      <span>🛡️ 护盾</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {recentDays.map((cell) => {
                      const dayNum = Number(cell.date.slice(8, 10));
                      const cls =
                        cell.status === 'tx'
                          ? 'bg-accent/16 text-accent ring-1 ring-accent/35 font-bold'
                          : cell.status === 'no_spend'
                            ? 'bg-emerald-500/16 text-income ring-1 ring-emerald-500/35 font-bold'
                            : cell.status === 'shield'
                              ? 'bg-amber-500/18 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/35 font-semibold'
                              : 'bg-black/[0.04] text-muted dark:bg-white/[0.05]';
                      const badge =
                        cell.status === 'tx'
                          ? '✨'
                          : cell.status === 'no_spend'
                            ? '🍃'
                            : cell.status === 'shield'
                              ? '🛡️'
                              : '';
                      return (
                        <div
                          key={cell.date}
                          title={`${cell.date}`}
                          className={`num flex h-9 flex-col items-center justify-center rounded-xl text-[11px] ${cls}`}
                        >
                          <span className="leading-none">{dayNum}</span>
                          {badge && <span aria-hidden="true" className="mt-0.5 text-[9px] leading-none">{badge}</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* 12 枚徽章网格 */}
            <div className="mt-4">
              <div className="mb-2.5 flex items-center justify-between px-0.5">
                <span className="text-sm font-semibold">拾光图鉴</span>
                <span className="num text-xs font-semibold text-accent">
                  已解锁 {unlockedMap.size} / {BADGES.length}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                {BADGES.map((b) => {
                  const unlocked = unlockedMap.has(b.id);
                  const isSelected = selectedBadge.id === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => {
                        navigator.vibrate?.(4);
                        setSelectedId(b.id);
                      }}
                      className={`relative flex min-h-[88px] flex-col items-center justify-center rounded-2xl p-2.5 text-center transition-transform active:scale-95 ${
                        unlocked ? 'glass-strong' : 'glass-tile'
                      } ${isSelected ? 'ring-2 ring-accent' : ''}`}
                      style={
                        unlocked
                          ? {
                              boxShadow: `0 10px 24px -14px ${b.accentA}88`,
                            }
                          : undefined
                      }
                    >
                      <span
                        aria-hidden="true"
                        className={`grid size-11 place-items-center rounded-2xl text-2xl ${
                          unlocked ? '' : 'grayscale opacity-40'
                        }`}
                        style={
                          unlocked
                            ? {
                                background: `linear-gradient(135deg, ${b.accentA}24, ${b.accentB}24)`,
                                boxShadow: `inset 0 0 0 1px ${b.accentA}38`,
                              }
                            : { background: 'rgba(148, 163, 184, 0.12)' }
                        }
                      >
                        {b.icon}
                      </span>
                      <span className={`mt-1.5 truncate text-xs ${unlocked ? 'font-semibold text-fg' : 'font-medium text-muted'}`}>
                        {b.name}
                      </span>
                      {!unlocked && (
                        <Lock size={11} aria-hidden="true" className="absolute top-2 right-2 text-muted opacity-65" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 选中徽章详情检视条 */}
            <div className="glass-tile mt-3.5 flex items-center gap-3.5 rounded-2xl p-3.5">
              <div
                aria-hidden="true"
                className={`grid size-14 shrink-0 place-items-center rounded-2xl text-3xl ${
                  selectedUnlockedAt ? '' : 'grayscale opacity-50'
                }`}
                style={
                  selectedUnlockedAt
                    ? {
                        background: `linear-gradient(135deg, ${selectedBadge.accentA}28, ${selectedBadge.accentB}28)`,
                        boxShadow: `inset 0 0 0 1.5px ${selectedBadge.accentA}55`,
                      }
                    : { background: 'rgba(148, 163, 184, 0.14)' }
                }
              >
                {selectedBadge.icon}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold">{selectedBadge.name}</span>
                  {selectedUnlockedAt ? (
                    <span className="num rounded-full bg-emerald-500/14 px-2 py-0.5 text-[10px] font-semibold text-income">
                      已点亮 · {selectedUnlockedAt.slice(0, 10)}
                    </span>
                  ) : (
                    <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-medium text-muted dark:bg-white/[0.1]">
                      待解锁
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {selectedUnlockedAt ? selectedBadge.desc : `解锁线索：${selectedBadge.hint}`}
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
