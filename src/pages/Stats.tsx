import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, m as motion } from 'motion/react';
import { ArrowDownWideNarrow, CalendarRange, ChevronLeft, ChevronRight, Clock, Flame, Shield, Trophy } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { useStore } from '../store';
import { api, ApiError } from '../api';
import {
  cacheAnnualStats,
  cacheStats,
  readCachedAnnualStats,
  readCachedStats,
  readCachedTransactions,
} from '../lib/offline';
import { compactMoney, dayLabel, daysInMonth, money, monthLabel, shiftMonth, shortDay, thisMonth } from '../lib/format';
import {
  AnimatedMoney,
  Avatar,
  Card,
  Empty,
  LightArcWatermark,
  MemberChips,
  MonthSwitcher,
  PageTitle,
  Segmented,
  Skeleton,
} from '../components/ui';
import SwipeTxRow from '../components/SwipeTxRow';
import type { AnnualStats, Stats as StatsData, Transaction, TransactionsResponse, TxType } from '../types';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function Tip({ active, payload, label, unit }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass glass-strong rounded-xl px-3 py-2 text-xs">
      <div className="mb-0.5 text-muted">
        {label}
        {unit}
      </div>
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {payload.map((p: any) => (
        <div key={p.dataKey ?? p.name} className="num font-semibold" style={{ color: p.payload?.color ?? p.color }}>
          {p.name}：¥{Number(p.value).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}
        </div>
      ))}
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-amber-500/20 text-[11px] font-bold text-amber-800 dark:bg-amber-400/22 dark:text-amber-200">
        1
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-slate-500/16 text-[11px] font-bold text-slate-700 dark:bg-slate-300/20 dark:text-slate-200">
        2
      </span>
    );
  }
  if (rank === 3) {
    return (
      <span className="num grid size-6 shrink-0 place-items-center rounded-full bg-orange-500/18 text-[11px] font-bold text-orange-800 dark:bg-orange-400/20 dark:text-orange-200">
        3
      </span>
    );
  }
  return <span className="num grid size-6 shrink-0 place-items-center text-xs font-semibold text-muted">{rank}</span>;
}

function YearSwitcher({ year, onChange }: { year: number; onChange: (y: number) => void }) {
  const maxYear = new Date().getFullYear();
  return (
    <div className="glass inline-flex items-center rounded-full p-0.5">
      <button
        type="button"
        onClick={() => onChange(year - 1)}
        className="grid size-11 place-items-center rounded-full text-muted transition-all hover:text-fg active:scale-90"
        aria-label="上一年"
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      <span className="num min-w-[4.6rem] text-center text-sm font-semibold">{year}年</span>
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
  );
}

/** 类别下钻明细列表视图（支持月度/成员筛选、按时间/金额排序、点选编辑与左滑删除） */
function CategoryDetailView({
  categoryId,
  type,
  categoryMeta,
  monthlyTotal,
  onBack,
}: {
  categoryId: number;
  type: TxType;
  categoryMeta?: { name: string; icon: string; color: string };
  monthlyTotal: number;
  onBack: () => void;
}) {
  const { month, memberFilter, version, bump, openEntry, memberById, toast, session, online, categories } = useStore();
  const [items, setItems] = useState<Transaction[] | null>(null);
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setOpenSwipeId(null);
    const cached = readCachedTransactions(month, memberFilter);
    const cachedFiltered = cached
      ? cached.items.filter((t) => t.categoryId === categoryId && t.type === type)
      : null;
    if (cachedFiltered) setItems(cachedFiltered);

    if (!online) {
      if (!cachedFiltered) setItems([]);
      return;
    }

    api<TransactionsResponse>(`/transactions?month=${month}&userId=${memberFilter}&categoryId=${categoryId}&type=${type}`)
      .then((r) => {
        if (!alive) return;
        setItems(r.items);
      })
      .catch((e) => {
        if (!alive) return;
        if (!cachedFiltered) setItems([]);
        if (!(e instanceof ApiError && e.status === 0)) toast(e.message);
      });
    return () => {
      alive = false;
    };
  }, [month, memberFilter, categoryId, type, version, online, toast]);

  const sorted = useMemo(() => {
    if (!items) return [];
    const copy = [...items];
    if (sortBy === 'amount') {
      copy.sort((a, b) => (b.amount !== a.amount ? b.amount - a.amount : b.date.localeCompare(a.date)));
    } else {
      copy.sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.id - a.id));
    }
    return copy;
  }, [items, sortBy]);

  if (!session) return null;
  const fallbackCat = categories.find((c) => c.id === categoryId);
  const catName = categoryMeta?.name ?? items?.[0]?.categoryName ?? fallbackCat?.name ?? '类别明细';
  const catIcon = categoryMeta?.icon ?? items?.[0]?.categoryIcon ?? fallbackCat?.icon ?? '✨';
  const catColor = categoryMeta?.color ?? items?.[0]?.categoryColor ?? fallbackCat?.color ?? '#7c5cff';
  const catTotal = sorted.reduce((s, t) => s + t.amount, 0);
  const share = monthlyTotal > 0 && catTotal > 0 ? Math.min(100, (catTotal / monthlyTotal) * 100) : null;
  const isIncome = type === 'income';
  const label = isIncome ? '收入' : '支出';

  const handleDelete = (t: Transaction) => {
    if (!online) {
      toast('离线暂不支持删除已同步账目，联网后再试');
      return;
    }
    const prev = items;
    setItems((list) => (list ? list.filter((x) => x.id !== t.id) : list));
    toast('已删除');
    api(`/transactions/${t.id}`, 'DELETE')
      .then(() => bump())
      .catch((e) => {
        setItems(prev);
        toast((e as Error).message || '删除失败，已恢复');
      });
  };

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-2 pt-1">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="返回统计"
            className="glass-tile grid size-11 shrink-0 place-items-center rounded-full transition-transform active:scale-90"
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <div className="eyebrow">
              {monthLabel(month)} · {label}类别
            </div>
            <h1 className="font-editorial truncate text-[22px] leading-tight font-bold tracking-tight">{catName}</h1>
          </div>
        </div>
        <MonthSwitcher compact />
      </header>

      <MemberChips />

      {/* 类别总览签名卡 */}
      <div className="animate-fade-up">
        <Card variant="hero" className="!p-5">
          <LightArcWatermark />
          <div className="relative flex items-center gap-3.5">
            <span
              aria-hidden="true"
              className="grid size-13 shrink-0 place-items-center rounded-[18px] text-2xl ring-1 ring-inset ring-white/60 dark:ring-white/15"
              style={{
                background: catColor + '26',
                boxShadow: `0 10px 24px -8px ${catColor}70`,
              }}
            >
              {catIcon}
            </span>
            <div className="min-w-0 flex-1">
              <div className="eyebrow">
                {catName} · {sorted.length} 笔{share !== null ? ` · 占当月 ${share.toFixed(1)}%` : ''}
              </div>
              <div className={`num mt-1 text-[34px] leading-none font-extrabold tracking-tight ${isIncome ? 'text-income' : ''}`}>
                <span className="mr-1 align-top text-base font-semibold opacity-65">¥</span>
                <AnimatedMoney value={catTotal} splitDecimals />
              </div>
            </div>
          </div>

          <div className="hairline-divider relative mt-4 flex items-center justify-between gap-2 border-t pt-3">
            <span className="text-xs text-muted">排序方式</span>
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={sortBy === 'date'}
                onClick={() => setSortBy('date')}
                className={`flex min-h-11 items-center gap-1 rounded-full px-3 text-xs font-medium transition-colors ${
                  sortBy === 'date'
                    ? 'bg-accent/14 font-semibold text-accent'
                    : 'glass-tile text-muted'
                }`}
              >
                <Clock size={13} aria-hidden="true" />
                按时间
              </button>
              <button
                type="button"
                aria-pressed={sortBy === 'amount'}
                onClick={() => setSortBy('amount')}
                className={`flex min-h-11 items-center gap-1 rounded-full px-3 text-xs font-medium transition-colors ${
                  sortBy === 'amount'
                    ? 'bg-accent/14 font-semibold text-accent'
                    : 'glass-tile text-muted'
                }`}
              >
                <ArrowDownWideNarrow size={13} aria-hidden="true" />
                按金额
              </button>
            </div>
          </div>
        </Card>
      </div>

      {/* 该类别下的具体账目列表 */}
      {items === null ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-32" />
        </div>
      ) : sorted.length === 0 ? (
        <Empty title={`${monthLabel(month)}暂无「${catName}」${label}`} subtitle="切换上方月份或成员可查看其他记录" />
      ) : (
        <div className="glass overflow-hidden rounded-[26px]">
          <AnimatePresence initial={false}>
            {sorted.map((t) => {
              const m = memberById(t.userId);
              const mine = t.userId === session.user.id;
              const rowKey = String(t.id);
              const noteText = t.note.trim();

              return (
                <motion.div
                  key={rowKey}
                  initial={false}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{
                    opacity: { duration: 0.16, ease: 'easeOut' },
                    height: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
                  }}
                  className="overflow-hidden border-t border-black/5 first:border-t-0 dark:border-white/6"
                >
                  <SwipeTxRow
                    canDelete={mine}
                    isOpen={openSwipeId === rowKey}
                    onOpenChange={(open) => setOpenSwipeId(open ? rowKey : openSwipeId === rowKey ? null : openSwipeId)}
                    onTap={() => {
                      if (mine) openEntry(t);
                      else toast(`这是 ${m?.nickname ?? '家人'} 记的账，只能查看哦`);
                    }}
                    onDelete={() => handleDelete(t)}
                  >
                    <span
                      aria-hidden="true"
                      className="grid size-10 shrink-0 place-items-center rounded-[15px] text-lg ring-1 ring-inset ring-white/55 dark:ring-white/10"
                      style={{ background: t.categoryColor + '22' }}
                    >
                      {t.categoryIcon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold">{noteText || t.categoryName}</div>
                      <div className="mt-0.5 truncate text-xs text-muted">
                        {noteText ? `${t.categoryName} · ${shortDay(t.date)}` : shortDay(t.date)}
                      </div>
                    </div>
                    {memberFilter === 0 && m && session.members.length > 1 && <Avatar name={m.nickname} color={m.color} size={22} />}
                    <div className={`num shrink-0 text-[15px] font-semibold ${t.type === 'income' ? 'text-income' : ''}`}>
                      {t.type === 'income' ? '+' : '-'}
                      {money(t.amount)}
                    </div>
                  </SwipeTxRow>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

/** 年度统计视图：1. 全年总览 + 年内 12 个月记账情况；2. 年内支出/收入单日排行 */
function AnnualView({
  year,
  type,
  axis,
  viewingTotalsOnlyMember,
  filteredMemberName,
  onSelectMonth,
}: {
  year: number;
  type: TxType;
  axis: string;
  viewingTotalsOnlyMember: boolean;
  filteredMemberName?: string;
  onSelectMonth: (m: string) => void;
}) {
  const { memberFilter, version, online, toast, setMonth } = useStore();
  const navigate = useNavigate();
  const [annual, setAnnual] = useState<AnnualStats | null>(() => readCachedAnnualStats(year, type, memberFilter));
  const [showAllMonths, setShowAllMonths] = useState(false);
  const [showAllDays, setShowAllDays] = useState(false);

  useEffect(() => {
    setShowAllDays(false);
  }, [year, type, memberFilter]);

  useEffect(() => {
    let alive = true;
    const cached = readCachedAnnualStats(year, type, memberFilter);
    if (cached) setAnnual(cached);
    if (!online) return;

    api<AnnualStats>(`/stats/annual?year=${year}&type=${type}&userId=${memberFilter}`)
      .then((r) => {
        if (!alive) return;
        setAnnual(r);
        cacheAnnualStats(year, type, memberFilter, r);
      })
      .catch((e) => {
        if (!alive) return;
        if (!(e instanceof ApiError && e.status === 0)) toast(e.message);
      });
    return () => {
      alive = false;
    };
  }, [year, type, memberFilter, version, online, toast]);

  const isExp = type === 'expense';
  const label = isExp ? '支出' : '收入';
  const curMonth = thisMonth();

  const allMonths = useMemo(() => {
    const map = new Map((annual?.byMonth ?? []).map((m) => [m.month, m]));
    return Array.from({ length: 12 }, (_, idx) => {
      const mStr = `${year}-${String(idx + 1).padStart(2, '0')}`;
      const found = map.get(mStr);
      return {
        month: mStr,
        num: idx + 1,
        expense: found?.expense ?? 0,
        income: found?.income ?? 0,
        count: found?.count ?? 0,
      };
    });
  }, [annual, year]);

  const chartData = useMemo(
    () =>
      allMonths.map((m) => ({
        m: `${m.num}月`,
        支出: m.expense / 100,
        收入: m.income / 100,
      })),
    [allMonths],
  );

  if (!annual) {
    return (
      <>
        <Skeleton className="h-44" />
        <Skeleton className="h-72" />
        <Skeleton className="h-56" />
      </>
    );
  }

  const activeMonths = allMonths.filter((m) => m.count > 0);
  const displayMonths = (showAllMonths || activeMonths.length === 0 ? allMonths : activeMonths).slice().reverse();
  const maxMonthPrimary = Math.max(1, ...allMonths.map((m) => (isExp ? m.expense : m.income)));
  const primaryTotal = isExp ? annual.expense : annual.income;
  const primaryCount = isExp ? annual.expenseCount : annual.incomeCount;
  const monthAvg = activeMonths.length > 0 ? Math.round(primaryTotal / activeMonths.length) : 0;
  const topDays = annual.topDays ?? [];
  const visibleDays = showAllDays ? topDays : topDays.slice(0, 5);

  return (
    <>
      {/* 年度收支总览签名卡 */}
      <div className="animate-fade-up">
        <Card variant="hero" className="!p-5">
          <LightArcWatermark />
          <div className="relative flex items-center justify-between gap-2">
            <span className="eyebrow">
              {year}年总{label}
            </span>
            <span className="num text-xs font-medium text-muted">
              {primaryCount} 笔 · {activeMonths.length} 个月有账
            </span>
          </div>

          <div className={`num relative mt-2.5 text-[40px] leading-none font-extrabold tracking-tight ${!isExp ? 'text-income' : ''}`}>
            <span className="mr-1.5 align-top text-lg font-semibold opacity-60">¥</span>
            <AnimatedMoney value={primaryTotal} splitDecimals />
          </div>

          <div className="hairline-divider relative mt-5 grid grid-cols-3 divide-x divide-black/[0.07] border-t pt-3.5 dark:divide-white/[0.09]">
            <div className="pr-2.5">
              <div className="text-[11px] text-muted">{isExp ? '全年收入' : '全年支出'}</div>
              <div className={`num mt-1 truncate text-[15px] font-bold ${isExp ? 'text-income' : ''}`}>
                <AnimatedMoney value={isExp ? annual.income : annual.expense} />
              </div>
            </div>
            <div className="px-2.5">
              <div className="text-[11px] text-muted">全年结余</div>
              <div className="num mt-1 truncate text-[15px] font-bold">
                <AnimatedMoney value={annual.income - annual.expense} />
              </div>
            </div>
            <div className="pl-2.5">
              <div className="text-[11px] text-muted">月均{label}</div>
              <div className="num mt-1 truncate text-[15px] font-bold">
                <AnimatedMoney value={monthAvg} />
              </div>
            </div>
          </div>
        </Card>
      </div>

      {/* 功能 1：年内月度记账情况（12 个月对比图 + 月度清单） */}
      <div className="animate-fade-up">
        <Card>
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <CalendarRange size={16} aria-hidden="true" className="text-accent" />
              <h2 className="font-semibold">{year}年月度记账情况</h2>
            </div>
            {activeMonths.length > 0 && activeMonths.length < 12 && (
              <button
                type="button"
                onClick={() => setShowAllMonths((v) => !v)}
                className="-my-2 -mr-1.5 flex min-h-11 items-center rounded-full px-2.5 text-xs font-medium text-accent transition-opacity active:opacity-70"
              >
                {showAllMonths ? '仅看有账月份' : '显示全部12月'}
              </button>
            )}
          </div>

          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 6, right: 0, left: 0, bottom: 0 }} barGap={2}>
                <defs>
                  <linearGradient id="annExpG" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#8b5cf6" />
                    <stop offset="100%" stopColor="#ec4899" stopOpacity={0.82} />
                  </linearGradient>
                  <linearGradient id="annIncG" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#06b6d4" stopOpacity={0.8} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="m" tickLine={false} axisLine={false} interval={0} tick={{ fill: axis, fontSize: 10 }} />
                <Tooltip content={<Tip />} cursor={{ fill: 'rgba(139,92,246,0.08)', radius: 6 }} />
                <Bar dataKey="支出" fill="url(#annExpG)" radius={[4, 4, 1, 1]} maxBarSize={10} isAnimationActive={false} />
                <Bar dataKey="收入" fill="url(#annIncG)" radius={[4, 4, 1, 1]} maxBarSize={10} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="mb-3 flex items-center justify-center gap-4 text-xs text-muted">
            <span className="flex items-center gap-1">
              <i className="size-2 rounded-full bg-pink-500" />
              支出 {compactMoney(annual.expense)}
            </span>
            <span className="flex items-center gap-1">
              <i className="size-2 rounded-full bg-emerald-500" />
              收入 {compactMoney(annual.income)}
            </span>
          </div>

          <div className="mb-1 flex items-center justify-between text-[11px] text-muted">
            <span>月度明细汇总</span>
            <span>点击月份查看月度统计</span>
          </div>

          <ul role="list" className="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
            {displayMonths.map((m) => {
              const primaryVal = isExp ? m.expense : m.income;
              const ratio = primaryVal > 0 ? Math.max(0.04, primaryVal / maxMonthPrimary) : 0;
              const balance = m.income - m.expense;
              const isCur = m.month === curMonth;
              return (
                <li key={m.month}>
                  <button
                    type="button"
                    onClick={() => onSelectMonth(m.month)}
                    className="-mx-2 flex min-h-[60px] w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-2 text-left transition-colors hover:bg-black/[0.025] active:scale-[0.99] dark:hover:bg-white/[0.04]"
                  >
                    <div
                      className={`num flex size-10 shrink-0 flex-col items-center justify-center rounded-[14px] leading-tight ${
                        isCur
                          ? 'bg-accent/14 font-bold text-accent ring-1 ring-accent/30'
                          : 'glass-tile font-semibold text-fg'
                      }`}
                    >
                      <span className="text-sm">{m.num}月</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2 text-sm">
                        <span className="truncate font-medium">
                          {m.count > 0 ? `${m.count} 笔` : '暂无记账'}
                          {isCur && <span className="ml-1.5 text-[11px] font-semibold text-accent">本月</span>}
                        </span>
                        <span className={`num shrink-0 font-bold ${!isExp && primaryVal > 0 ? 'text-income' : ''}`}>
                          {primaryVal > 0 ? `${isExp ? '-' : '+'}¥${money(primaryVal)}` : '¥0.00'}
                        </span>
                      </div>

                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted">
                        <span className="num truncate">
                          {isExp
                            ? m.income > 0
                              ? `收 ¥${money(m.income)}`
                              : '无收入'
                            : m.expense > 0
                              ? `支 ¥${money(m.expense)}`
                              : '无支出'}
                        </span>
                        <span className={`num shrink-0 ${balance > 0 ? 'text-income' : ''}`}>
                          结余 {balance >= 0 ? '+' : ''}
                          {money(balance)}
                        </span>
                      </div>

                      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-black/[0.05] dark:bg-white/[0.08]">
                        <div
                          className={`h-full rounded-full ${
                            isExp
                              ? 'bg-gradient-to-r from-[#5639cf] via-[#a62dc4] to-[#e0527d]'
                              : 'bg-gradient-to-r from-emerald-500 to-cyan-500'
                          }`}
                          style={{ width: `${ratio * 100}%` }}
                        />
                      </div>
                    </div>

                    <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-muted" />
                  </button>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {/* 功能 2：年内支出 / 收入单日排行 */}
      <div className="animate-fade-up">
        <Card>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Flame size={16} aria-hidden="true" className="text-accent" />
              <h2 className="font-semibold">
                {year}年{label}日排行
              </h2>
            </div>
            {annual.hasHiddenDetails && !viewingTotalsOnlyMember ? (
              <span className="text-[11px] text-muted">仅含已公开明细的成员</span>
            ) : (
              topDays.length > 0 && <span className="eyebrow">TOP {topDays.length}</span>
            )}
          </div>

          {viewingTotalsOnlyMember ? (
            <div className="py-7 text-center text-xs text-muted">
              🔒 {filteredMemberName} 已开启「仅公开总额」，单日排行已隐藏
            </div>
          ) : topDays.length === 0 ? (
            <div className="py-7 text-center text-xs text-muted">
              {year}年暂无{label}日排行记录
            </div>
          ) : (
            <>
              <ul role="list" className="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
                {visibleDays.map((d, idx) => {
                  const highlight = d.topNote.trim() || d.topCategoryName;
                  return (
                    <li key={d.date}>
                      <button
                        type="button"
                        onClick={() => {
                          setMonth(d.date.slice(0, 7));
                          navigate('/');
                        }}
                        className="-mx-2 flex min-h-[58px] w-[calc(100%+1rem)] items-center gap-2.5 rounded-2xl px-2 py-2 text-left transition-colors hover:bg-black/[0.025] active:scale-[0.99] dark:hover:bg-white/[0.04]"
                      >
                        <RankBadge rank={idx + 1} />
                        <span
                          aria-hidden="true"
                          className="glass-tile grid size-9 shrink-0 place-items-center rounded-[13px] text-base"
                        >
                          {d.topCategoryIcon || '✨'}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[14px] font-semibold">
                            <span className="truncate">{dayLabel(d.date)}</span>
                            <span className="shrink-0 rounded-full bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-medium text-muted dark:bg-white/[0.09]">
                              {d.count}笔
                            </span>
                          </div>
                          {highlight && (
                            <div className="mt-0.5 truncate text-xs text-muted">
                              {d.count > 1 ? `最大一笔：${highlight}` : highlight}
                            </div>
                          )}
                        </div>
                        <div className={`num shrink-0 text-[15px] font-bold ${!isExp ? 'text-income' : ''}`}>
                          {isExp ? '-' : '+'}¥{money(d.total)}
                        </div>
                        <ChevronRight size={15} aria-hidden="true" className="shrink-0 text-muted" />
                      </button>
                    </li>
                  );
                })}
              </ul>
              {topDays.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllDays((v) => !v)}
                  className="mt-2 flex min-h-11 w-full items-center justify-center rounded-2xl text-xs font-medium text-accent transition-colors hover:bg-accent/8"
                >
                  {showAllDays ? '收起排行' : `查看全部 Top ${topDays.length}`}
                </button>
              )}
            </>
          )}
        </Card>
      </div>
    </>
  );
}

export default function Stats() {
  const { month, setMonth, memberFilter, version, toast, session, theme, memberById, online, openEntry } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramScope = searchParams.get('scope') === 'year' ? 'year' : 'month';
  const paramType = searchParams.get('type') === 'income' ? 'income' : searchParams.get('type') === 'expense' ? 'expense' : null;
  const selectedCatId = Number(searchParams.get('cat')) || 0;

  const [scope, setScope] = useState<'month' | 'year'>(paramScope);
  const [year, setYear] = useState<number>(() => Number(month.slice(0, 4)) || new Date().getFullYear());
  const [type, setType] = useState<TxType>(paramType ?? 'expense');
  const [showAllRanks, setShowAllRanks] = useState(false);
  const [data, setData] = useState<StatsData | null>(() => readCachedStats(month, paramType ?? 'expense', memberFilter));

  useEffect(() => {
    if (paramType && paramType !== type) setType(paramType);
  }, [paramType, type]);

  useEffect(() => {
    if (paramScope !== scope) setScope(paramScope);
  }, [paramScope, scope]);

  useEffect(() => {
    setShowAllRanks(false);
  }, [month, type, memberFilter]);

  useEffect(() => {
    if (scope === 'year' && selectedCatId === 0) return;
    let alive = true;
    const cached = readCachedStats(month, type, memberFilter);
    if (cached) setData(cached);
    if (!online) return;

    api<StatsData>(`/stats?month=${month}&type=${type}&userId=${memberFilter}`)
      .then((r) => {
        if (!alive) return;
        setData(r);
        cacheStats(month, type, memberFilter, r);
      })
      .catch((e) => {
        if (!alive) return;
        if (!(e instanceof ApiError && e.status === 0)) toast(e.message);
      });
    return () => {
      alive = false;
    };
  }, [scope, selectedCatId, month, type, memberFilter, version, online, toast]);

  const axis = theme === 'dark' ? 'rgba(255,255,255,0.45)' : 'rgba(31,27,58,0.45)';
  const isExp = type === 'expense';
  const label = isExp ? '支出' : '收入';

  const daily = useMemo(() => {
    if (!data) return [];
    const map = new Map(data.daily.map((d) => [d.date, d.total]));
    return Array.from({ length: daysInMonth(month) }, (_, i) => {
      const day = String(i + 1).padStart(2, '0');
      return { day: i + 1, [label]: (map.get(`${month}-${day}`) ?? 0) / 100 };
    });
  }, [data, month, label]);

  const trend = useMemo(() => {
    if (!data) return [];
    return Array.from({ length: 6 }, (_, i) => {
      const m = shiftMonth(month, i - 5);
      const find = (t: TxType) => (data.trend.find((r) => r.month === m && r.type === t)?.total ?? 0) / 100;
      return { m: `${Number(m.slice(5))}月`, 支出: find('expense'), 收入: find('income') };
    });
  }, [data, month]);

  if (!session) return null;
  const total = data ? (isExp ? data.expense : data.income) : 0;

  // 若已点选某个类别，直接展示该类别下的具体记账列表
  if (selectedCatId > 0) {
    const meta = data?.byCategory.find((c) => c.id === selectedCatId);
    return (
      <CategoryDetailView
        categoryId={selectedCatId}
        type={type}
        categoryMeta={meta ? { name: meta.name, icon: meta.icon, color: meta.color } : undefined}
        monthlyTotal={total}
        onBack={() => {
          const next = new URLSearchParams(searchParams);
          next.delete('cat');
          setSearchParams(next);
        }}
      />
    );
  }

  const pie = data?.byCategory.map((c) => ({ name: c.name, value: c.total / 100, color: c.color })) ?? [];
  const memberTotal = data?.byMember.reduce((s, m) => s + m.total, 0) ?? 0;
  const topTransactions = data?.topTransactions ?? [];
  const visibleRanks = showAllRanks ? topTransactions : topTransactions.slice(0, 5);
  const filteredMember = memberFilter > 0 ? memberById(memberFilter) : undefined;
  const viewingTotalsOnlyMember = Boolean(filteredMember && filteredMember.id !== session.user.id && filteredMember.visibility === 'total');
  const viewingFullyPrivateMember = Boolean(filteredMember && filteredMember.id !== session.user.id && filteredMember.visibility === 'private');

  const openCategory = (catId: number) => {
    setSearchParams({ cat: String(catId), type });
  };

  const switchScope = (nextScope: 'month' | 'year') => {
    setScope(nextScope);
    if (nextScope === 'year') {
      setYear(Number(month.slice(0, 4)) || new Date().getFullYear());
      setSearchParams({ scope: 'year', type }, { replace: true });
    } else {
      setSearchParams(type === 'income' ? { type } : {}, { replace: true });
    }
  };

  return (
    <div className="space-y-4">
      <PageTitle
        title="统计"
        subtitle={scope === 'year' ? '年度总览' : '收支洞察'}
        right={scope === 'year' ? <YearSwitcher year={year} onChange={setYear} /> : <MonthSwitcher />}
      />

      <div className="grid grid-cols-2 gap-2.5">
        <Segmented
          layoutId="stats-scope"
          ariaLabel="统计周期"
          value={scope}
          onChange={switchScope}
          options={[
            { value: 'month', label: '按月' },
            { value: 'year', label: '按年' },
          ]}
        />
        <Segmented
          layoutId="stats-type"
          ariaLabel="收支类型"
          value={type}
          onChange={(nextType) => {
            setType(nextType);
            const next = new URLSearchParams(searchParams);
            next.set('type', nextType);
            setSearchParams(next, { replace: true });
          }}
          options={[
            { value: 'expense', label: '支出' },
            { value: 'income', label: '收入' },
          ]}
        />
      </div>

      <MemberChips />

      {viewingFullyPrivateMember ? (
        <div className="animate-fade-up">
          <Card className="flex flex-col items-center gap-2.5 py-12 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-accent/14 text-accent">
              <Shield size={26} aria-hidden="true" />
            </span>
            <div className="text-base font-semibold">{filteredMember?.nickname} 已开启「完全私密」</div>
            <p className="max-w-[250px] text-xs leading-relaxed text-muted">
              该成员已隐藏明细、总额与趋势统计，仅其本人可见
            </p>
          </Card>
        </div>
      ) : scope === 'year' ? (
        <AnnualView
          year={year}
          type={type}
          axis={axis}
          viewingTotalsOnlyMember={viewingTotalsOnlyMember}
          filteredMemberName={filteredMember?.nickname}
          onSelectMonth={(m) => {
            setMonth(m);
            setScope('month');
            setSearchParams(type === 'income' ? { type } : {});
          }}
        />
      ) : !data ? (
        <>
          <Skeleton className="h-72" />
          <Skeleton className="h-48" />
        </>
      ) : (
        <>
          {/* 分类占比环 + 可点击类别排行 */}
          <div className="animate-fade-up">
            <Card variant="hero" className="!p-5">
              <LightArcWatermark />
              <div className="relative h-56">
                {pie.length ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pie}
                        dataKey="value"
                        nameKey="name"
                        innerRadius="68%"
                        outerRadius="92%"
                        paddingAngle={2.5}
                        cornerRadius={7}
                        stroke="none"
                        animationDuration={850}
                        animationEasing="ease-out"
                      >
                        {pie.map((p) => (
                          <Cell key={p.name} fill={p.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<Tip />} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="absolute inset-0 m-auto size-46 rounded-full border-[16px] border-black/[0.045] dark:border-white/[0.08]" />
                )}
                <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                  <div>
                    <div className="eyebrow">总{label}</div>
                    <div className="num mt-0.5 text-[26px] leading-none font-bold">
                      <span className="mr-0.5 text-sm font-semibold opacity-65">¥</span>
                      <AnimatedMoney value={total} splitDecimals />
                    </div>
                  </div>
                </div>
              </div>

              {data.byCategory.length === 0 ? (
                <div className="pt-2 text-center text-xs text-muted">本月暂无{label}记录</div>
              ) : (
                <>
                  <div className="mb-1 flex items-center justify-between text-[11px] text-muted">
                    <span>分类构成</span>
                    <span>点击分类查看明细</span>
                  </div>
                  <ul role="list" className="mt-1 space-y-1">
                    {data.byCategory.map((c, i) => {
                      const pct = total ? c.total / total : 0;
                      const rowContent = (
                        <>
                          <span
                            aria-hidden="true"
                            className="grid size-9 shrink-0 place-items-center rounded-xl text-base ring-1 ring-inset ring-white/50 dark:ring-white/10"
                            style={{ background: c.color + '26' }}
                          >
                            {c.icon}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2 text-sm">
                              <span className="truncate font-medium">
                                {c.name}
                                <span className="ml-1.5 text-xs text-muted">
                                  {(pct * 100).toFixed(1)}%{c.hidden ? ' · 仅公开总额' : ` · ${c.count}笔`}
                                </span>
                              </span>
                              <span className="flex shrink-0 items-center gap-0.5">
                                <span className="num font-semibold">{money(c.total)}</span>
                                {!c.hidden && <ChevronRight size={15} aria-hidden="true" className="text-muted" />}
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                              <motion.div
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: pct }}
                                transition={{ duration: 0.5, delay: Math.min(i * 0.04, 0.25), ease: [0.22, 1, 0.36, 1] }}
                                style={{ transformOrigin: 'left', background: c.color }}
                                className="h-full w-full rounded-full"
                              />
                            </div>
                          </div>
                        </>
                      );

                      return (
                        <li key={c.id}>
                          {c.hidden ? (
                            <div className="flex min-h-[52px] items-center gap-3 px-1.5 py-1.5">{rowContent}</div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openCategory(c.id)}
                              className="-mx-2 flex min-h-[52px] w-[calc(100%+1rem)] items-center gap-3 rounded-2xl px-2 py-1.5 text-left transition-all hover:bg-black/[0.03] active:scale-[0.99] dark:hover:bg-white/[0.05]"
                            >
                              {rowContent}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </Card>
          </div>

          {/* 每月支出 / 收入单笔金额排行 */}
          <div className="animate-fade-up">
            <Card>
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Trophy size={16} aria-hidden="true" className="text-accent" />
                  <h2 className="font-semibold">
                    {Number(month.slice(5))}月{label}排行
                  </h2>
                </div>
                {data.hasHiddenDetails && !viewingTotalsOnlyMember ? (
                  <span className="text-[11px] text-muted">仅含已公开明细的成员</span>
                ) : (
                  topTransactions.length > 0 && <span className="eyebrow">TOP {topTransactions.length}</span>
                )}
              </div>

              {viewingTotalsOnlyMember ? (
                <div className="py-7 text-center text-xs text-muted">
                  🔒 {filteredMember?.nickname} 已开启「仅公开总额」，单笔排行已隐藏
                </div>
              ) : topTransactions.length === 0 ? (
                <div className="py-7 text-center text-xs text-muted">当月暂无{label}排行记录</div>
              ) : (
                <>
                  <ul role="list" className="divide-y divide-black/[0.05] dark:divide-white/[0.07]">
                    {visibleRanks.map((t, idx) => {
                      const m = memberById(t.userId);
                      const mine = t.userId === session.user.id;
                      const noteText = t.note.trim();
                      return (
                        <li key={t.id}>
                          <button
                            type="button"
                            onClick={() => {
                              if (mine) openEntry(t);
                              else toast(`这是 ${m?.nickname ?? '家人'} 记的账，只能查看哦`);
                            }}
                            className="-mx-2 flex min-h-[56px] w-[calc(100%+1rem)] items-center gap-2.5 rounded-2xl px-2 py-2 text-left transition-colors hover:bg-black/[0.025] active:scale-[0.99] dark:hover:bg-white/[0.04]"
                          >
                            <RankBadge rank={idx + 1} />
                            <span
                              aria-hidden="true"
                              className="grid size-9 shrink-0 place-items-center rounded-[13px] text-base ring-1 ring-inset ring-white/50 dark:ring-white/10"
                              style={{ background: t.categoryColor + '22' }}
                            >
                              {t.categoryIcon}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-[14px] font-semibold">{noteText || t.categoryName}</div>
                              <div className="mt-0.5 truncate text-xs text-muted">
                                {noteText ? `${t.categoryName} · ${shortDay(t.date)}` : shortDay(t.date)}
                              </div>
                            </div>
                            {memberFilter === 0 && m && session.members.length > 1 && <Avatar name={m.nickname} color={m.color} size={22} />}
                            <div className={`num shrink-0 text-[15px] font-bold ${t.type === 'income' ? 'text-income' : ''}`}>
                              {t.type === 'income' ? '+' : '-'}¥{money(t.amount)}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  {topTransactions.length > 5 && (
                    <button
                      type="button"
                      onClick={() => setShowAllRanks((v) => !v)}
                      className="mt-2 flex min-h-11 w-full items-center justify-center rounded-2xl text-xs font-medium text-accent transition-colors hover:bg-accent/8"
                    >
                      {showAllRanks ? '收起排行' : `查看全部 Top ${topTransactions.length}`}
                    </button>
                  )}
                </>
              )}
            </Card>
          </div>

          <div className="animate-fade-up">
            <Card>
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <h2 className="font-semibold">每日{label}</h2>
                {data.hasHiddenDetails && !viewingTotalsOnlyMember && (
                  <span className="text-[11px] text-muted">仅含已公开明细的成员</span>
                )}
              </div>
              {viewingTotalsOnlyMember ? (
                <div className="py-8 text-center text-xs text-muted">
                  🔒 {filteredMember?.nickname} 已开启「仅公开总额」，每日明细已隐藏
                </div>
              ) : (
                <div className="h-40">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={daily} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="barG" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={isExp ? '#a78bfa' : '#34d399'} />
                          <stop offset="100%" stopColor={isExp ? '#ec4899' : '#06b6d4'} stopOpacity={0.75} />
                        </linearGradient>
                      </defs>
                      <XAxis dataKey="day" tickLine={false} axisLine={false} interval={4} tick={{ fill: axis, fontSize: 11 }} />
                      <Tooltip content={<Tip unit="日" />} cursor={{ fill: 'rgba(139,92,246,0.08)', radius: 6 }} />
                      <Bar dataKey={label} fill="url(#barG)" radius={[6, 6, 2, 2]} maxBarSize={14} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          {memberFilter === 0 && session.members.length > 1 && (
            <div className="animate-fade-up">
              <Card>
                <h2 className="mb-3 font-semibold">成员{label}</h2>
                <ul role="list" className="space-y-3">
                  {session.members.map((m) => {
                    const isOtherPrivate = m.id !== session.user.id && m.visibility === 'private';
                    const t = data.byMember.find((b) => b.userId === m.id)?.total ?? 0;
                    const pct = memberTotal && !isOtherPrivate ? t / memberTotal : 0;
                    return (
                      <li key={m.id} className="flex items-center gap-3">
                        <Avatar name={m.nickname} color={m.color} size={32} />
                        <div className="flex-1">
                          <div className="flex justify-between text-sm">
                            <span className="font-medium">{memberById(m.id)?.nickname}</span>
                            <span className={`num font-semibold ${isOtherPrivate ? 'text-xs text-muted' : ''}`}>
                              {isOtherPrivate ? '🛡️ 完全私密' : money(t)}
                            </span>
                          </div>
                          {!isOtherPrivate && (
                            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                              <motion.div
                                initial={{ scaleX: 0 }}
                                animate={{ scaleX: pct }}
                                transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                                style={{ transformOrigin: 'left', background: m.color }}
                                className="h-full w-full rounded-full"
                              />
                            </div>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </div>
          )}

          <div className="animate-fade-up">
            <Card>
              <h2 className="mb-2 font-semibold">近 6 个月趋势</h2>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trend} margin={{ top: 6, right: 6, left: 6, bottom: 0 }}>
                    <defs>
                      <linearGradient id="expG" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ec4899" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#ec4899" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="incG" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#10b981" stopOpacity={0.4} />
                        <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <XAxis dataKey="m" tickLine={false} axisLine={false} tick={{ fill: axis, fontSize: 11 }} />
                    <Tooltip content={<Tip />} />
                    <Area type="monotone" dataKey="支出" stroke="#ec4899" strokeWidth={2.5} fill="url(#expG)" isAnimationActive={false} />
                    <Area type="monotone" dataKey="收入" stroke="#10b981" strokeWidth={2.5} fill="url(#incG)" isAnimationActive={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-1 flex justify-center gap-4 text-xs text-muted">
                <span className="flex items-center gap-1">
                  <i className="size-2 rounded-full bg-pink-500" />
                  支出 {compactMoney(data.trend.filter((t) => t.type === 'expense').reduce((s, t) => s + t.total, 0))}
                </span>
                <span className="flex items-center gap-1">
                  <i className="size-2 rounded-full bg-emerald-500" />
                  收入 {compactMoney(data.trend.filter((t) => t.type === 'income').reduce((s, t) => s + t.total, 0))}
                </span>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
