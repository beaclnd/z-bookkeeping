import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m as motion } from 'motion/react';
import { CalendarHeart, ChevronLeft, ChevronRight, Sparkles, TrendingDown, TrendingUp, Users, X } from 'lucide-react';
import { api, ApiError } from '../api';
import { dayLabel, money, monthLabel, today } from '../lib/format';
import { cacheWrapped, markWrappedDismissed, readCachedWrapped } from '../lib/offline';
import { useStore } from '../store';
import type { MonthlyWrappedData } from '../types';
import { CategoryGlyph, LightArcWatermark, Skeleton } from './ui';

const SLIDE_COUNT = 4;

export default function MonthlyWrappedModal({
  open,
  month,
  userId = 0,
  onClose,
}: {
  open: boolean;
  month: string;
  userId?: number;
  onClose: () => void;
}) {
  const { online, toast } = useStore();
  const [slide, setSlide] = useState(0);
  const [data, setData] = useState<MonthlyWrappedData | null>(() => readCachedWrapped(month, userId));
  const [loading, setLoading] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setSlide(0);
    markWrappedDismissed(month);
    const cached = readCachedWrapped(month, userId);
    setData(cached);
    if (!online) return;

    let alive = true;
    setLoading(!cached);
    api<MonthlyWrappedData>(`/wrapped?month=${month}&userId=${userId}&today=${today()}`)
      .then((res) => {
        if (!alive) return;
        setData(res);
        cacheWrapped(month, userId, res);
      })
      .catch((e) => {
        if (alive && !(e instanceof ApiError && e.status === 0)) {
          toast((e as Error).message || '画报加载失败');
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [open, month, userId, online, toast]);

  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
      else if (ev.key === 'ArrowRight') setSlide((s) => Math.min(SLIDE_COUNT - 1, s + 1));
      else if (ev.key === 'ArrowLeft') setSlide((s) => Math.max(0, s - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (typeof document === 'undefined') return null;

  const next = () => {
    navigator.vibrate?.(5);
    if (slide < SLIDE_COUNT - 1) setSlide(slide + 1);
    else onClose();
  };

  const prev = () => {
    if (slide > 0) {
      navigator.vibrate?.(4);
      setSlide(slide - 1);
    }
  };

  const delta =
    data && data.prevExpense !== null && data.prevExpense > 0
      ? data.expense - data.prevExpense
      : null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[72] flex items-center justify-center p-3 sm:p-5">
          <motion.div
            key="wrapped-backdrop"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 bg-black/52"
            onClick={onClose}
          />

          <motion.div
            key="wrapped-card"
            role="dialog"
            aria-modal="true"
            aria-label={`${monthLabel(month)}拾光画报`}
            initial={{ opacity: 0, y: 28, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              const sx = touchStartX.current;
              touchStartX.current = null;
              if (sx === null) return;
              const dx = (e.changedTouches[0]?.clientX ?? sx) - sx;
              if (dx < -42 && slide < SLIDE_COUNT - 1) next();
              else if (dx > 42 && slide > 0) prev();
            }}
            className="hero-ledger relative z-10 flex min-h-[500px] w-full max-w-md flex-col justify-between overflow-hidden rounded-[32px] p-5 shadow-2xl"
          >
            <LightArcWatermark />

            {/* 故事分段进度条 + 顶栏 */}
            <div className="relative z-10">
              <div className="mb-3 grid grid-cols-4 gap-1.5" aria-hidden="true">
                {Array.from({ length: SLIDE_COUNT }, (_, idx) => (
                  <div key={idx} className="h-1 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
                    <div
                      className="h-full rounded-full bg-accent transition-transform duration-300 ease-out"
                      style={{
                        transformOrigin: 'left',
                        transform: idx <= slide ? 'scaleX(1)' : 'scaleX(0)',
                      }}
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="eyebrow flex items-center gap-1">
                    <Sparkles size={12} aria-hidden="true" className="text-accent" />
                    <span>{monthLabel(month)} · 拾光画报</span>
                  </span>
                  {data && (
                    <span className="rounded-full bg-accent/12 px-2 py-0.5 text-[10px] font-semibold text-accent">
                      {data.scopeLabel}
                      {data.isLivePreview ? ' · 实时预览' : ''}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭画报"
                  className="glass-tile grid size-11 shrink-0 place-items-center rounded-full transition-transform active:scale-90"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 核心四幕舞台 */}
            <div className="relative z-10 my-4 flex flex-1 flex-col justify-center">
              {loading || !data ? (
                <div className="space-y-3 py-6">
                  <Skeleton className="h-8 w-44" />
                  <Skeleton className="h-28" />
                  <Skeleton className="h-24" />
                </div>
              ) : (
                <AnimatePresence mode="wait" initial={false}>
                  {slide === 0 && (
                    <motion.div
                      key="slide-0"
                      initial={{ opacity: 0, x: 22 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -22 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-4"
                    >
                      <div>
                        <div className="text-xs font-semibold text-accent">第一幕 · 光影序章</div>
                        <h3 className="font-editorial mt-1 text-2xl leading-snug font-bold">
                          这个月，你点亮了 <span className="num text-gradient">{data.litDays}</span> 天生活微光
                        </h3>
                        <p className="mt-1 text-xs text-muted">
                          共记录 {data.txCount} 笔收支 · 收获 {data.noSpendDays} 个零花销清风日 🍃
                        </p>
                      </div>

                      <div className="glass-tile space-y-3 rounded-3xl p-4">
                        <div>
                          <div className="text-xs text-muted">月度总支出</div>
                          <div className="num font-editorial mt-0.5 text-3xl font-extrabold tracking-tight">
                            ¥{money(data.expense)}
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2 border-t border-black/[0.06] pt-3 dark:border-white/[0.08]">
                          <div>
                            <div className="text-[11px] text-muted">月度总收入</div>
                            <div className="num mt-0.5 text-sm font-bold text-income">+¥{money(data.income)}</div>
                          </div>
                          <div>
                            <div className="text-[11px] text-muted">月度结余</div>
                            <div className="num mt-0.5 text-sm font-bold">
                              {data.income - data.expense >= 0 ? '+' : '-'}¥{money(Math.abs(data.income - data.expense))}
                            </div>
                          </div>
                        </div>
                      </div>

                      {delta !== null && (
                        <div className="glass-tile flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-xs">
                          {delta <= 0 ? (
                            <>
                              <TrendingDown size={16} aria-hidden="true" className="shrink-0 text-income" />
                              <span>
                                相比上月少花了 <strong className="num text-income">¥{money(Math.abs(delta))}</strong>
                                {Math.abs(delta) >= 1800
                                  ? `，相当于攒下 ${Math.max(1, Math.round(Math.abs(delta) / 1800))} 杯奶茶 ✨`
                                  : '，节奏稳稳在线 ✨'}
                              </span>
                            </>
                          ) : (
                            <>
                              <TrendingUp size={16} aria-hidden="true" className="shrink-0 text-accent" />
                              <span>
                                相比上月多投入 <strong className="num">¥{money(delta)}</strong>，每一份需要都值得被认真对待
                              </span>
                            </>
                          )}
                        </div>
                      )}
                    </motion.div>
                  )}

                  {slide === 1 && (
                    <motion.div
                      key="slide-1"
                      initial={{ opacity: 0, x: 22 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -22 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-4"
                    >
                      <div>
                        <div className="text-xs font-semibold text-accent">第二幕 · 烟火偏爱</div>
                        <h3 className="font-editorial mt-1 text-2xl leading-snug font-bold">
                          {data.topCategories[0]
                            ? `最偏爱在「${data.topCategories[0].name}」倾注热情`
                            : '清爽留白的一页账本'}
                        </h3>
                      </div>

                      {data.topCategories.length > 0 ? (
                        <div className="glass-tile space-y-3 rounded-3xl p-4">
                          {data.topCategories.map((c) => (
                            <div key={c.id} className="flex items-center gap-3">
                              <CategoryGlyph icon={c.icon} color={c.color} size={38} radius={13} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-baseline justify-between gap-2 text-xs">
                                  <span className="truncate font-semibold">
                                    {c.name}{' '}
                                    <span className="num font-normal text-muted">
                                      · {c.count}笔 ({c.share}%)
                                    </span>
                                  </span>
                                  <span className="num font-bold">¥{money(c.total)}</span>
                                </div>
                                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.1]">
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${Math.max(6, c.share)}%`,
                                      background: `linear-gradient(90deg, ${c.color}cc, ${c.color})`,
                                    }}
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="glass-tile rounded-3xl p-6 text-center text-xs text-muted">
                          当前月份暂无公开的分类支出明细
                        </div>
                      )}

                      {data.biggestTx && (
                        <div className="glass-tile rounded-2xl p-3.5">
                          <div className="text-[11px] font-medium text-muted">本月单笔高光时刻</div>
                          <div className="mt-1.5 flex items-center justify-between gap-3">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <CategoryGlyph
                                icon={data.biggestTx.categoryIcon}
                                color={data.biggestTx.categoryColor}
                                size={34}
                                radius={11}
                              />
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold">
                                  {data.biggestTx.note || data.biggestTx.categoryName}
                                </div>
                                <div className="num text-[11px] text-muted">{dayLabel(data.biggestTx.date)}</div>
                              </div>
                            </div>
                            <span className="num shrink-0 text-sm font-extrabold">
                              ¥{money(data.biggestTx.amount)}
                            </span>
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}

                  {slide === 2 && (
                    <motion.div
                      key="slide-2"
                      initial={{ opacity: 0, x: 22 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -22 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-3.5"
                    >
                      <div>
                        <div className="text-xs font-semibold text-accent">第三幕 · 生活节律</div>
                        <h3 className="font-editorial mt-1 text-2xl leading-snug font-bold">
                          藏在日期里的生活呼吸感
                        </h3>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5">
                        {data.peakWeekday && (
                          <div className="glass-tile flex items-center gap-3 rounded-2xl p-3.5">
                            <span
                              aria-hidden="true"
                              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-accent/14 text-accent"
                            >
                              <CalendarHeart size={20} />
                            </span>
                            <div>
                              <div className="text-[11px] text-muted">最活跃的拾光日</div>
                              <div className="mt-0.5 text-sm font-bold">
                                最爱在「{data.peakWeekday.label}」记账 · 共 {data.peakWeekday.count} 笔
                              </div>
                            </div>
                          </div>
                        )}

                        {data.peakDay && (
                          <div className="glass-tile flex items-center gap-3 rounded-2xl p-3.5">
                            <span
                              aria-hidden="true"
                              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-amber-500/16 text-amber-800 dark:text-amber-300"
                            >
                              🔥
                            </span>
                            <div>
                              <div className="text-[11px] text-muted">月度消费波峰</div>
                              <div className="num mt-0.5 text-sm font-bold">
                                {dayLabel(data.peakDay.date)} · 共支出 ¥{money(data.peakDay.total)}
                              </div>
                            </div>
                          </div>
                        )}

                        {data.familySynergy && (
                          <div className="glass-tile flex items-center gap-3 rounded-2xl p-3.5">
                            <span
                              aria-hidden="true"
                              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-emerald-500/15 text-income"
                            >
                              <Users size={20} />
                            </span>
                            <div>
                              <div className="text-[11px] text-muted">家庭同频默契</div>
                              <div className="num mt-0.5 text-sm font-bold">
                                全家共点亮 {data.familySynergy.familyLitDays} 天
                                {data.familySynergy.coLitDays > 0
                                  ? ` · ${data.familySynergy.coLitDays} 天同频拾光 ✨`
                                  : ''}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {slide === 3 && (
                    <motion.div
                      key="slide-3"
                      initial={{ opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.94 }}
                      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                      className="flex flex-col items-center py-2 text-center"
                    >
                      <div className="text-xs font-semibold text-accent">终幕 · 月度拾光称号</div>

                      <div
                        className="mt-4 rounded-[30px] p-[2.5px] shadow-xl"
                        style={{
                          background: `conic-gradient(from 200deg, ${data.persona.accentA}, ${data.persona.accentB}, #fde68a, ${data.persona.accentA})`,
                          boxShadow: `0 20px 44px -14px ${data.persona.accentA}88`,
                        }}
                      >
                        <div className="sheet-surface grid size-24 place-items-center rounded-[28px] text-5xl">
                          {data.persona.badgeIcon}
                        </div>
                      </div>

                      <h3 className="font-editorial text-gradient mt-4 text-3xl font-extrabold tracking-tight">
                        {data.persona.title}
                      </h3>
                      <p className="mt-2.5 max-w-[260px] text-xs leading-relaxed text-muted">
                        「{data.persona.tagline}」
                      </p>

                      <div className="glass-tile num mt-5 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[11px] font-medium text-muted">
                        <span>{monthLabel(data.month)}</span>
                        <span>·</span>
                        <span>{data.litDays} 天拾光</span>
                        <span>·</span>
                        <span>{data.txCount} 笔记录</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              )}
            </div>

            {/* 底部翻页操作栏 */}
            <div className="relative z-10 flex items-center justify-between gap-2.5 pt-2">
              <button
                type="button"
                disabled={slide === 0}
                onClick={prev}
                className="glass-tile flex min-h-11 items-center gap-1 rounded-full px-4 text-xs font-medium text-muted transition-all hover:text-fg active:scale-95 disabled:opacity-30"
              >
                <ChevronLeft size={15} aria-hidden="true" />
                <span>上一页</span>
              </button>

              <span className="num text-xs font-medium text-muted">
                {slide + 1} / {SLIDE_COUNT}
              </span>

              <button
                type="button"
                onClick={next}
                className="btn-primary flex min-h-11 items-center gap-1 !rounded-full px-5 text-xs"
              >
                <span>{slide === SLIDE_COUNT - 1 ? '珍藏拾光 ✦' : '下一页'}</span>
                {slide < SLIDE_COUNT - 1 && <ChevronRight size={15} aria-hidden="true" />}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
