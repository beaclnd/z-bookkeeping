import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Lock, Sparkles, X } from 'lucide-react';
import { BADGES, BADGE_MAP } from '../lib/badges';
import { useStore } from '../store';
import { AmberShieldMark, BadgeMedallion, StarfireMark } from './GamificationGlyphs';

const TIER_LABEL = (streak: number) =>
  streak >= 30
    ? '满月星冕'
    : streak >= 7
      ? '星轨流光'
      : streak >= 3
        ? '流光琥珀'
        : streak >= 1
          ? '微光初燃'
          : '静待点亮';

function replayClass(el: HTMLElement | null, cls: string) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

export default function BadgeCabinetModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { gamification, reloadGamification, online } = useStore();

  const sheetRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const dragAreaRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const dismissingRef = useRef(false);
  const initializedRef = useRef(false);
  const focusTimerRef = useRef<number | undefined>(undefined);
  const prevFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open && online) {
      reloadGamification();
    }
  }, [open, online, reloadGamification]);

  useEffect(
    () => () => {
      if (focusTimerRef.current !== undefined) window.clearTimeout(focusTimerRef.current);
    },
    [],
  );

  /** 120fps WAAPI 合成器退场：先将展柜送出屏幕，结束后再通知父级更新状态 */
  const dismiss = useCallback((fromY = 0, velocity = 0) => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet || dismissingRef.current) return;
    dismissingRef.current = true;

    const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const sheetH = sheet.offsetHeight || 620;
    const remaining = Math.max(1, sheetH - fromY);
    const v0 = Math.max(0, velocity);

    let duration: number;
    let easing: string;
    if (reduce) {
      duration = 1;
      easing = 'linear';
    } else if (v0 > 0.05 || fromY > 0) {
      const vAvg = Math.max(v0 * 1.15, 1.65);
      duration = Math.round(Math.min(300, Math.max(160, remaining / vAvg)));
      const slope = (v0 * duration) / remaining;
      const x1 = 0.25;
      const y1 = Math.min(1, x1 * slope);
      easing = `cubic-bezier(${x1}, ${y1.toFixed(3)}, 0.55, 1)`;
    } else {
      duration = 250;
      easing = 'cubic-bezier(0.32, 0.72, 0, 1)';
    }

    sheet.style.transition = 'none';
    sheet.style.pointerEvents = 'none';
    sheet.style.transform = 'translate3d(0, 100%, 0)';
    const anim = sheet.animate(
      [{ transform: `translate3d(0, ${fromY}px, 0)` }, { transform: 'translate3d(0, 100%, 0)' }],
      { duration, easing },
    );

    if (backdrop) {
      const fromOpacity = backdrop.style.opacity || '1';
      backdrop.style.transition = 'none';
      backdrop.style.pointerEvents = 'none';
      backdrop.style.opacity = '0';
      backdrop.animate([{ opacity: fromOpacity }, { opacity: 0 }], {
        duration: reduce ? 1 : Math.round(duration * 0.9),
        easing: 'linear',
      });
    }

    const done = () => onCloseRef.current();
    anim.finished.then(done, done);
  }, []);

  // 打开 / 关闭合成器入退场控制
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (!sheet || !backdrop) return;

    if (!initializedRef.current) {
      initializedRef.current = true;
      sheet.style.transition = 'none';
      sheet.style.transform = 'translate3d(0, 100%, 0)';
      sheet.style.visibility = 'hidden';
      backdrop.style.transition = 'none';
      backdrop.style.opacity = '0';
      backdrop.style.visibility = 'hidden';
    }

    if (open) {
      if (focusTimerRef.current !== undefined) {
        window.clearTimeout(focusTimerRef.current);
        focusTimerRef.current = undefined;
      }
      dismissingRef.current = false;
      prevFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      sheet.style.transition = 'none';
      sheet.style.transform = reduce ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)';
      sheet.style.visibility = 'visible';
      sheet.style.pointerEvents = 'auto';
      backdrop.style.transition = 'none';
      backdrop.style.opacity = reduce ? '1' : '0';
      backdrop.style.visibility = 'visible';
      backdrop.style.pointerEvents = 'auto';

      replayClass(surfaceRef.current, 'cabinet-opening');

      if (!reduce) {
        void sheet.offsetHeight;
        const raf = window.requestAnimationFrame(() => {
          sheet.style.transition = 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)';
          sheet.style.transform = 'translate3d(0, 0, 0)';
          backdrop.style.transition = 'opacity 0.24s ease-out';
          backdrop.style.opacity = '1';
        });
        focusTimerRef.current = window.setTimeout(() => {
          focusTimerRef.current = undefined;
          sheetRef.current?.focus({ preventScroll: true });
        }, 350);
        return () => window.cancelAnimationFrame(raf);
      }

      sheetRef.current?.focus({ preventScroll: true });
      return;
    }

    if (sheet.style.visibility === 'hidden') return;
    if (focusTimerRef.current !== undefined) {
      window.clearTimeout(focusTimerRef.current);
      focusTimerRef.current = undefined;
    }

    sheet.style.transition = 'none';
    sheet.style.transform = 'translate3d(0, 100%, 0)';
    sheet.style.visibility = 'hidden';
    backdrop.style.transition = 'none';
    backdrop.style.opacity = '0';
    backdrop.style.visibility = 'hidden';
    dismissingRef.current = false;
    prevFocusedRef.current?.focus?.({ preventScroll: true });
    prevFocusedRef.current = null;
  }, [open]);

  // 顶部拖拽区 120fps 1:1 跟手下拉关闭 + 滚动隔离
  useEffect(() => {
    if (!open) return;
    const area = dragAreaRef.current;
    const sheet = sheetRef.current;
    if (!area || !sheet) return;

    type DragState = { startY: number; startX: number; lastY: number; lastTime: number; velocity: number; locked: 'y' | 'x' | null };
    let state: DragState | null = null;

    const applyDrag = (dy: number) => {
      const y = dy < 0 ? dy * 0.16 : dy;
      sheet.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      if (backdropRef.current) {
        const ratio = Math.max(0, 1 - Math.max(0, y) / 380);
        backdropRef.current.style.opacity = ratio.toFixed(3);
      }
    };

    const start = (clientX: number, clientY: number) => {
      if (dismissingRef.current) return;
      state = { startY: clientY, startX: clientX, lastY: clientY, lastTime: performance.now(), velocity: 0, locked: null };
      sheet.style.transition = 'none';
      if (backdropRef.current) backdropRef.current.style.transition = 'none';
    };

    const move = (clientX: number, clientY: number, prevent: () => void) => {
      if (!state) return;
      const dy = clientY - state.startY;
      const dx = clientX - state.startX;
      if (state.locked === null) {
        if (Math.abs(dy) < 5 && Math.abs(dx) < 5) return;
        state.locked = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x';
      }
      if (state.locked !== 'y') return;
      prevent();
      const now = performance.now();
      const dt = now - state.lastTime;
      if (dt > 0) state.velocity = (clientY - state.lastY) / dt;
      state.lastY = clientY;
      state.lastTime = now;
      applyDrag(dy);
    };

    const end = (clientY: number) => {
      if (!state) return;
      const locked = state.locked;
      const dy = clientY - state.startY;
      const v = state.velocity;
      state = null;
      if (locked !== 'y') return;
      if (dy > 88 || (dy > 28 && v > 0.48)) {
        dismiss(Math.max(0, dy), v);
      } else {
        sheet.style.transition = 'transform 0.3s cubic-bezier(0.22, 1, 0.36, 1)';
        sheet.style.transform = 'translate3d(0, 0, 0)';
        if (backdropRef.current) {
          backdropRef.current.style.transition = 'opacity 0.24s ease-out';
          backdropRef.current.style.opacity = '1';
        }
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      if ((e.target as HTMLElement)?.closest('button')) return;
      start(e.touches[0].clientX, e.touches[0].clientY);
    };
    const onTouchMove = (e: TouchEvent) => move(e.touches[0].clientX, e.touches[0].clientY, () => e.preventDefault());
    const onTouchEnd = (e: TouchEvent) => end(e.changedTouches[0]?.clientY ?? state?.lastY ?? 0);

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || (e.target as HTMLElement)?.closest('button')) return;
      e.preventDefault();
      start(e.clientX, e.clientY);
      const onMouseMove = (ev: MouseEvent) => move(ev.clientX, ev.clientY, () => ev.preventDefault());
      const onMouseUp = (ev: MouseEvent) => {
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
        end(ev.clientY);
      };
      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    };

    area.addEventListener('touchstart', onTouchStart, { passive: true });
    area.addEventListener('touchmove', onTouchMove, { passive: false });
    area.addEventListener('touchend', onTouchEnd, { passive: true });
    area.addEventListener('touchcancel', onTouchEnd, { passive: true });
    area.addEventListener('mousedown', onMouseDown);

    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      area.removeEventListener('touchstart', onTouchStart);
      area.removeEventListener('touchmove', onTouchMove);
      area.removeEventListener('touchend', onTouchEnd);
      area.removeEventListener('touchcancel', onTouchEnd);
      area.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, dismiss]);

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
  const cabTint = selectedUnlockedAt ? `${selectedBadge.accentA}38` : 'rgba(124, 92, 255, 0.16)';

  return createPortal(
    <>
      <div
        ref={backdropRef}
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-[70] h-[100lvh] touch-none bg-black/42"
        style={{ willChange: 'opacity', pointerEvents: open ? 'auto' : 'none' }}
        onClick={() => dismiss()}
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-hidden={!open}
        inert={!open}
        aria-label="拾光星火与图鉴展柜"
        tabIndex={open ? -1 : undefined}
        className="fixed inset-x-0 bottom-0 z-[75] mx-auto max-w-md outline-none"
        style={{
          willChange: 'transform',
          contain: 'layout style paint',
          pointerEvents: open ? 'auto' : 'none',
        }}
      >
        <div
          ref={surfaceRef}
          className="cabinet-surface relative flex max-h-[90dvh] flex-col overflow-hidden rounded-t-[32px]"
          style={{ '--cab-tint': cabTint } as CSSProperties}
        >
          {/* 顶部动态徽章色晕 */}
          <span aria-hidden="true" className="cabinet-tint" />

          {/* 顶部拖拽与顶栏区 */}
          <div ref={dragAreaRef} className="relative z-10 cursor-grab touch-none px-4 pt-1 pb-2 active:cursor-grabbing">
            <div aria-hidden="true" className="flex justify-center pt-2 pb-2">
              <div className="h-1.5 w-11 rounded-full bg-current opacity-20" />
            </div>
            <div className="cab-stagger flex items-center justify-between gap-3" style={{ '--s': 0 } as CSSProperties}>
              <div>
                <div className="eyebrow flex items-center gap-1.5">
                  <Sparkles size={12} aria-hidden="true" className="text-accent" />
                  <span>星火连签 · 拾光图鉴</span>
                </div>
                <h2 className="font-editorial text-[22px] leading-tight font-bold tracking-tight">拾光展柜</h2>
              </div>
              <button
                type="button"
                onClick={() => dismiss()}
                aria-label="关闭展柜"
                className="glass-tile grid size-11 shrink-0 place-items-center rounded-full transition-transform active:scale-90"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 内部滚动区 */}
          <div ref={scrollRef} className="relative z-10 flex-1 space-y-3.5 overflow-y-auto px-4 pt-1 pb-safe">
            {/* 星火圣殿卡：矢量星火徽标 + 双枚琥珀护盾槽 + 14日轨迹 */}
            <section
              className="cab-stagger medallion-tile relative overflow-hidden rounded-[26px] p-4"
              style={{ '--s': 1 } as CSSProperties}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    aria-hidden="true"
                    className="grid size-[52px] shrink-0 place-items-center rounded-[18px]"
                    style={{
                      background:
                        currentStreak >= 7
                          ? 'linear-gradient(135deg, rgba(79,53,200,0.16), rgba(236,72,153,0.16))'
                          : currentStreak >= 3
                            ? 'linear-gradient(135deg, rgba(249,115,22,0.16), rgba(245,158,11,0.16))'
                            : 'rgba(124, 92, 255, 0.1)',
                      boxShadow: 'inset 0 0 0 1px rgba(124, 92, 255, 0.18)',
                    }}
                  >
                    <StarfireMark streak={currentStreak} size={32} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-editorial num text-[32px] leading-none font-extrabold">
                        {currentStreak}
                      </span>
                      <span className="rounded-full bg-accent/12 px-2 py-0.5 text-[11px] font-semibold text-accent">
                        {TIER_LABEL(currentStreak)}
                      </span>
                    </div>
                    <div className="num mt-1 text-[11px] text-muted">
                      最长连签 {longestStreak} 天 · 累计拾光 {totalLitDays} 天
                    </div>
                  </div>
                </div>

                {/* 琥珀护盾宝石槽 */}
                <div className="rounded-2xl bg-amber-500/10 px-2.5 py-1.5 text-right ring-1 ring-amber-500/20">
                  <div className="flex items-center justify-end gap-1">
                    {[0, 1].map((idx) => (
                      <AmberShieldMark key={idx} intact={idx < shieldsLeft} size={15} />
                    ))}
                    <span className="num ml-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                      {shieldsLeft}/2
                    </span>
                  </div>
                  <div className="mt-0.5 text-[10px] text-muted">琥珀护盾</div>
                </div>
              </div>

              {/* 14 日星光轨迹 */}
              {recentDays.length > 0 && (
                <div className="mt-3.5 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
                  <div className="mb-2 flex items-center justify-between text-[11px] text-muted">
                    <span>近 14 日星火轨迹</span>
                    <span className="flex items-center gap-2.5 text-[10px]">
                      <span className="flex items-center gap-1">
                        <i className="inline-block size-1.5 rounded-full bg-accent" /> 记账
                      </span>
                      <span className="flex items-center gap-1">
                        <i className="inline-block size-1.5 rounded-full bg-emerald-500" /> 清风
                      </span>
                      <span className="flex items-center gap-1">
                        <i className="inline-block size-1.5 rounded-full bg-amber-500" /> 护盾
                      </span>
                    </span>
                  </div>
                  <div className="grid grid-cols-7 gap-1.5">
                    {recentDays.map((cell, idx) => {
                      const dayNum = Number(cell.date.slice(8, 10));
                      const isTodayCell = idx === recentDays.length - 1;
                      const cls =
                        cell.status === 'tx'
                          ? 'bg-accent/14 text-accent ring-1 ring-accent/30 font-bold'
                          : cell.status === 'no_spend'
                            ? 'bg-emerald-500/14 text-income ring-1 ring-emerald-500/30 font-bold'
                            : cell.status === 'shield'
                              ? 'bg-amber-500/14 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30 font-semibold'
                              : 'bg-black/[0.035] text-muted dark:bg-white/[0.05]';
                      return (
                        <div
                          key={cell.date}
                          title={cell.date}
                          className={`num relative flex h-9 flex-col items-center justify-center rounded-xl text-[11px] ${cls} ${
                            isTodayCell ? 'ring-2 ring-accent/60' : ''
                          }`}
                        >
                          <span className="leading-none">{dayNum}</span>
                          <span
                            aria-hidden="true"
                            className={`mt-1 size-1.5 rounded-full ${
                              cell.status === 'tx'
                                ? 'bg-accent'
                                : cell.status === 'no_spend'
                                  ? 'bg-emerald-500'
                                  : cell.status === 'shield'
                                    ? 'bg-amber-500'
                                    : 'bg-current opacity-20'
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* 交互式徽章聚光台：紧邻 3×4 陈列格上方，点选徽章视线原地平滑切换 */}
            <section
              className="cab-stagger medallion-tile relative overflow-hidden rounded-[24px] p-3.5"
              style={{
                '--s': 2,
                boxShadow: selectedUnlockedAt
                  ? `0 12px 28px -16px ${selectedBadge.accentA}88, inset 0 1px 0 rgba(255,255,255,0.65)`
                  : undefined,
              } as CSSProperties}
            >
              <div key={selectedBadge.id} className="animate-center-swap flex items-center gap-3.5">
                <BadgeMedallion spec={selectedBadge} unlocked={Boolean(selectedUnlockedAt)} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-editorial text-base font-bold">{selectedBadge.name}</h3>
                    {selectedUnlockedAt ? (
                      <span className="num rounded-full bg-emerald-500/14 px-2 py-0.5 text-[10px] font-semibold text-income">
                        已点亮 · {selectedUnlockedAt.slice(0, 10).replace(/-/g, '.')}
                      </span>
                    ) : (
                      <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[10px] font-medium text-muted dark:bg-white/[0.1]">
                        星图线索
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {selectedUnlockedAt ? selectedBadge.desc : `解锁条件：${selectedBadge.hint}`}
                  </p>
                </div>
              </div>
            </section>

            {/* 3×4 琉璃徽章陈列柜 */}
            <section className="cab-stagger pb-3" style={{ '--s': 3 } as CSSProperties}>
              <div className="mb-2.5 flex items-center justify-between px-0.5">
                <span className="text-sm font-semibold">拾光图鉴</span>
                <span className="num text-xs font-semibold text-accent">
                  已收集 {unlockedMap.size} / {BADGES.length}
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
                        navigator.vibrate?.(5);
                        setSelectedId(b.id);
                      }}
                      className={`relative flex min-h-[96px] flex-col items-center justify-center rounded-2xl p-2.5 text-center active:scale-95 ${
                        unlocked ? 'medallion-tile' : 'medallion-tile medallion-tile-locked'
                      } ${isSelected ? '-translate-y-0.5 ring-2 ring-accent' : ''}`}
                      style={
                        isSelected && unlocked
                          ? { boxShadow: `0 12px 26px -12px ${b.accentA}88` }
                          : undefined
                      }
                    >
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="cat-halo pointer-events-none absolute top-2.5 size-12 rounded-2xl"
                          style={{ borderColor: unlocked ? b.accentA : 'var(--accent)' }}
                        />
                      )}
                      <BadgeMedallion spec={b} unlocked={unlocked} size="md" />
                      <span
                        className={`mt-1.5 w-full truncate text-xs ${
                          unlocked ? 'font-semibold text-fg' : 'font-medium text-muted'
                        }`}
                      >
                        {b.name}
                      </span>
                      {!unlocked && (
                        <Lock size={11} aria-hidden="true" className="absolute top-2 right-2 text-muted opacity-65" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}
