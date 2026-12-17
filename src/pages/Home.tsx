import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, m as motion } from 'motion/react';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CloudOff, Lock, RefreshCw, Shield, Sparkles, X } from 'lucide-react';
import { useStore } from '../store';
import { api, ApiError } from '../api';
import {
  cacheTransactions,
  cacheWrapped,
  hasStarFlag,
  readBackfillPending,
  isWrappedDismissed,
  markWrappedDismissed,
  readCachedTransactions,
  readCachedWrapped,
  setStarFlag,
  writeBackfillPending,
  type PendingTx,
} from '../lib/offline';
import { dayLabel, daysInMonth, greeting, money, shiftMonth, thisMonth, today } from '../lib/format';
import {
  AnimatedMoney,
  Avatar,
  Card,
  CategoryGlyph,
  Empty,
  LightArcWatermark,
  MemberChips,
  MemberScopeBadge,
  MonthPickerModal,
  RollingMoney,
  Skeleton,
} from '../components/ui';
import { Sparkline } from '../components/charts';
import SwipeTxRow from '../components/SwipeTxRow';
import MonthSwipe from '../components/MonthSwipe';
import { WaxEnvelopeMark } from '../components/GamificationGlyphs';
import { LightDots, StarGlyph } from '../components/StarGlyphs';
import type { MonthlyWrappedData, Transaction, TransactionsResponse, WeekReview } from '../types';
import { haptic } from '../lib/haptics';

const StarmapSheet = lazy(() => import('../components/StarmapSheet'));
const loadWrapped = () => import('../components/MonthlyWrappedModal');
const MonthlyWrappedModal = lazy(loadWrapped);

/** pending：离线待同步；optimistic：在线已提交、等待写库确认的乐观副本（外观与已同步条目一致） */
type DisplayTx = (Transaction & { pending?: false }) | (PendingTx & { id: string; pending: true; optimistic?: boolean });

/** 行 key 统一用 clientId（离线 / 乐观 / 已同步三态共用），状态切换时同一行原地更新、不重放进出场 */
const rowKeyOf = (t: DisplayTx) => (t.pending ? t.clientId : (t.clientId ?? String(t.id)));

/** 入场时参与交错动画的日分组数量（约一屏） */
const ANIMATED_GROUPS = 4;

const EMPTY_PAGE: TransactionsResponse = { items: [], totals: { expense: 0, income: 0 }, hiddenMembers: [] };

export default function Home() {
  const {
    session,
    month,
    setMonth,
    memberFilter,
    version,
    bump,
    openEntry,
    memberById,
    toast,
    online,
    syncing,
    pendingTxs,
    removePendingTx,
    settlePendingTxs,
    syncPending,
    optimisticTxs,
    dropOptimisticTx,
    starmap,
    confirmBreeze,
    patchUser,
    undoBreeze,
    logStarEvent,
    calm,
  } = useStore();
  // 数据与其所属的「月份 + 成员」绑定：切换时在渲染阶段同步读取新月份缓存（React「渲染期调整 state」模式），
  // 切月后的第一帧就是新月份数据——不会先用旧月份数据挂载一遍列表、等 effect 再换掉
  // （那会让二十余个旧日分组同时跑退场高度动画，正是滑动切月时卡顿的根源）
  const pageKey = `${month}:${memberFilter}`;
  const [txState, setTxState] = useState<{ key: string; page: TransactionsResponse | null }>(() => ({
    key: pageKey,
    page: readCachedTransactions(month, memberFilter),
  }));
  const [openSwipeId, setOpenSwipeId] = useState<string | null>(null);
  if (txState.key !== pageKey) {
    setTxState({ key: pageKey, page: readCachedTransactions(month, memberFilter) });
    setOpenSwipeId(null);
  }
  const txPage = txState.key === pageKey ? txState.page : null;
  const setTxPage = useCallback(
    (next: TransactionsResponse | null | ((prev: TransactionsResponse | null) => TransactionsResponse | null)) =>
      setTxState((s) => ({ key: s.key, page: typeof next === 'function' ? next(s.page) : next })),
    [],
  );
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const inFlightDeletes = useRef(0);

  useEffect(() => {
    let alive = true;
    if (!online) {
      setTxPage((prev) => prev ?? EMPTY_PAGE);
      return;
    }

    api<TransactionsResponse>(`/transactions?month=${month}&userId=${memberFilter}`)
      .then((r) => {
        if (!alive) return;
        const raw = JSON.stringify(r);
        // 与当前数据一致时保留原引用：React 跳过重渲染，入场动画不被整表刷新打断
        setTxPage((prev) => (prev && JSON.stringify(prev) === raw ? prev : r));
        cacheTransactions(month, memberFilter, r);
        // 真实条目已到：清理对应的乐观副本；离线队列里同 clientId 的也已入库（例如保存请求超时、其实服务端已写入），一并移出队列
        const ids = r.items.map((it) => it.clientId).filter((id): id is string => Boolean(id));
        for (const id of ids) dropOptimisticTx(id);
        settlePendingTxs(ids);
      })
      .catch((e) => {
        if (!alive) return;
        setTxPage((prev) => prev ?? EMPTY_PAGE);
        if (!(e instanceof ApiError && e.status === 0)) toast(e.message);
      });
    return () => {
      alive = false;
    };
  }, [month, memberFilter, version, online, toast, dropOptimisticTx, settlePendingTxs, setTxPage]);

  const familyPending = useMemo(
    () => (session ? pendingTxs.filter((p) => p.familyId === session.family.id) : []),
    [pendingTxs, session],
  );

  /** 列表里已有的真实条目的 clientId：同一笔的离线 / 乐观副本不再重复显示 */
  const syncedIds = useMemo(() => new Set((txPage?.items ?? []).map((t) => t.clientId).filter(Boolean)), [txPage]);

  const visiblePending = useMemo<DisplayTx[]>(
    () =>
      familyPending
        .filter((p) => p.date.startsWith(month) && (memberFilter === 0 || p.userId === memberFilter) && !syncedIds.has(p.clientId))
        .slice()
        .reverse()
        .map((p) => ({ ...p, id: `pending:${p.clientId}`, pending: true as const })),
    [familyPending, month, memberFilter, syncedIds],
  );

  const visibleOptimistic = useMemo<DisplayTx[]>(() => {
    if (!session || optimisticTxs.length === 0) return [];
    return optimisticTxs
      .filter(
        (p) =>
          p.familyId === session.family.id &&
          p.date.startsWith(month) &&
          (memberFilter === 0 || p.userId === memberFilter) &&
          !syncedIds.has(p.clientId),
      )
      .slice()
      .reverse()
      .map((p) => ({ ...p, id: `opt:${p.clientId}`, pending: true as const, optimistic: true }));
  }, [optimisticTxs, session, month, memberFilter, syncedIds]);

  const merged = useMemo<DisplayTx[]>(() => {
    const synced: DisplayTx[] = (txPage?.items ?? []).map((t) => ({ ...t, pending: false as const }));
    return [...visibleOptimistic, ...visiblePending, ...synced];
  }, [visibleOptimistic, visiblePending, txPage]);

  const { expense, income } = useMemo(() => {
    let pendingExp = 0;
    let pendingInc = 0;
    for (const p of [...visiblePending, ...visibleOptimistic]) p.type === 'expense' ? (pendingExp += p.amount) : (pendingInc += p.amount);
    return {
      expense: (txPage?.totals.expense ?? 0) + pendingExp,
      income: (txPage?.totals.income ?? 0) + pendingInc,
    };
  }, [txPage, visiblePending, visibleOptimistic]);

  // 当月每日支出节奏（用于总览卡节奏曲线）：本月截至今天，历史月份为整月
  const rhythm = useMemo(() => {
    const isCur = month === thisMonth();
    const total = daysInMonth(month);
    const upto = isCur ? Number(today().slice(8)) : total;
    const values = Array.from({ length: upto }, () => 0);
    let any = false;
    for (const t of merged) {
      if (t.type !== 'expense' || !t.date.startsWith(month)) continue;
      const d = Number(t.date.slice(8)) - 1;
      if (d >= 0 && d < upto) {
        values[d] += t.amount;
        any = true;
      }
    }
    return { values, total, any };
  }, [merged, month]);

  const groups = useMemo(() => {
    const map = new Map<string, DisplayTx[]>();
    const sorted = [...merged].sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
    for (const t of sorted) map.set(t.date, [...(map.get(t.date) ?? []), t]);
    return [...map.entries()];
  }, [merged]);

  if (!session) return null;
  const { user, family } = session;
  const budget = family.monthlyBudget;
  const showBudget = memberFilter === 0 && budget > 0;
  const pct = budget ? expense / budget : 0;
  const elapsedDays = month === thisMonth() ? Number(today().slice(8)) : daysInMonth(month);
  const timePct = elapsedDays / daysInMonth(month);
  const paceAhead = pct - timePct;
  const dailyAvg = Math.round(expense / Math.max(elapsedDays, 1));

  const filteredMember = memberFilter > 0 ? memberById(memberFilter) : undefined;
  const viewingTotalsOnlyMember = Boolean(filteredMember && filteredMember.id !== user.id && filteredMember.visibility === 'total');
  const viewingFullyPrivateMember = Boolean(filteredMember && filteredMember.id !== user.id && filteredMember.visibility === 'private');
  const hiddenMembers = txPage?.hiddenMembers ?? [];
  const hiddenWithActivity = hiddenMembers.filter((h) => h.expense > 0 || h.income > 0);
  const isCurMonth = month === thisMonth();
  const [yearNum, monthNum] = month.split('-').map(Number);
  const monthPrefix = isCurMonth ? '本月' : `${monthNum}月`;

  const [starmapMounted, setStarmapMounted] = useState(false);
  const [starmapOpen, setStarmapOpen] = useState(false);
  /** 从复盘卡进入时，星图里显示这一周的复盘（打开时定格，避免复盘事件写入后内容消失） */
  const [starmapReview, setStarmapReview] = useState<WeekReview | null>(null);
  const [wrappedMonth, setWrappedMonth] = useState<string | null>(null);
  const [breezeBusy, setBreezeBusy] = useState(false);
  const [flagTick, setFlagTick] = useState(0);
  const openStarmap = (review: WeekReview | null = null) => {
    haptic('tap');
    setStarmapReview(review);
    setStarmapMounted(true);
    setStarmapOpen(true);
  };
  const prevMonthStr = useMemo(() => shiftMonth(thisMonth(), -1), []);
  const [bannerDismissed, setBannerDismissed] = useState(() => isWrappedDismissed(prevMonthStr));
  const [prevWrappedReady, setPrevWrappedReady] = useState(() => {
    const c = readCachedWrapped(prevMonthStr, 0);
    return Boolean(c && c.txCount >= 3);
  });

  // 每月 1–7 号静默探测上月是否已积累足够账目生成「拾光画报盲盒」
  useEffect(() => {
    const todayStr = today();
    const dayNum = Number(todayStr.slice(8, 10));
    if (!online || dayNum > 7 || bannerDismissed) return;
    let alive = true;
    api<MonthlyWrappedData>(`/wrapped?month=${prevMonthStr}&userId=0&today=${todayStr}`)
      .then((res) => {
        if (!alive) return;
        cacheWrapped(prevMonthStr, 0, res);
        if (res.txCount >= 3) setPrevWrappedReady(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [online, prevMonthStr, bannerDismissed]);

  const todayStr = today();
  const hasTodayLocalMyExpense = useMemo(() => {
    return (
      familyPending.some((p) => p.userId === user.id && p.date === todayStr && p.type === 'expense') ||
      optimisticTxs.some((p) => p.userId === user.id && p.date === todayStr && p.type === 'expense')
    );
  }, [familyPending, optimisticTxs, user.id, todayStr]);

  // ---------- 拾光星图：光谱胶囊 · 清风日询问 · 周复盘 · 首次推算通知 ----------
  const light = starmap?.light;
  const weekDays = light?.thisWeek.days ?? [];
  // 静心模式：不显示光谱胶囊、清风日询问、周复盘与回溯通知
  const ownScope = !calm && isCurMonth && (memberFilter === 0 || memberFilter === user.id);
  const breeze = starmap?.breeze;
  const nowHour = new Date().getHours();
  void flagTick;
  // 清风日询问：晚间问今天（今天没有支出时），否则问昨天；已确认或已回答过的日子不再打扰
  const breezeAsk = (() => {
    if (!breeze || !ownScope || !online) return null;
    if (nowHour >= 20 && breeze.todayEligible && !breeze.todayConfirmed && !hasTodayLocalMyExpense && !hasStarFlag(`breeze:${breeze.today}`)) {
      return { date: breeze.today, label: '今天' };
    }
    if (breeze.yesterdayEligible && !breeze.yesterdayConfirmed && !hasStarFlag(`breeze:${breeze.yesterday}`)) {
      return { date: breeze.yesterday, label: '昨天' };
    }
    return null;
  })();
  const breezeDone = breeze && ownScope && breeze.todayConfirmed && !hasTodayLocalMyExpense ? breeze.today : null;
  // 周复盘：周一到周三回看上周；周日晚间回看本周
  const review = starmap?.reviewPending ?? null;
  const reviewVisible = Boolean(
    review && ownScope && online && (review.start !== light?.thisWeek.start || nowHour >= 18) && !hasStarFlag(`review:${review.start}`),
  );
  const backfillNotice = starmap && !calm ? readBackfillPending() : 0;

  return (
    <div className="space-y-3.5">
      {/* 杂志级精简顶栏：家庭标识 + 编辑衬线问候 + 星火胶囊 + 光环头像 */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div className="min-w-0">
          <div className="eyebrow flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="inline-block size-1.5 rounded-full bg-gradient-to-r from-[#5639cf] via-[#b821c9] to-[#e87954]"
            />
            <span className="truncate">{family.name}</span>
          </div>
          <h1 data-greet-target className="font-editorial mt-0.5 truncate text-[24px] leading-tight font-bold tracking-tight">
            {greeting()}，{user.nickname}
          </h1>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {/* 光谱胶囊：连续光周 + 本周 7 颗小星；「今日之光」光粒会飞入这里 */}
          {!calm && (
            <button
              type="button"
              data-light-capsule
              aria-label={`拾光星图：连续 ${light?.run ?? 0} 个光周，本周点亮 ${light?.thisWeek.litCount ?? 0} 天`}
              onClick={() => openStarmap()}
              className={`num flex min-h-11 items-center gap-2 rounded-full pr-3 pl-2.5 text-xs font-semibold transition-transform active:scale-95 ${
                light?.thisWeek.achieved ? 'bg-amber-500/14 text-amber-800 ring-1 ring-amber-500/30 dark:text-amber-300' : 'glass-tile text-fg'
              }`}
            >
              <StarGlyph color="#f5a32c" size={14} lit={(light?.run ?? 0) > 0 || (light?.thisWeek.litCount ?? 0) > 0} />
              <span>{light && light.run > 0 ? light.run : '拾光'}</span>
              {weekDays.length > 0 && <LightDots days={weekDays} size={4} gap={2.5} className="text-muted" />}
            </button>
          )}
          <Link
            to="/me"
            aria-label="个人中心"
            className="grid size-11 place-items-center rounded-full transition-transform active:scale-92"
          >
            <Avatar name={user.nickname} color={user.color} size={40} />
          </Link>
        </div>
      </header>

      {/* 刚离开原家庭（被移出或自己退出）：一次性说明，账本已切换为自己的新账本 */}
      {user.leftFamily && (
        <div className="glass animate-fade-up rounded-[22px] p-4 ring-1 ring-amber-500/30">
          <div className="font-semibold">你已离开「{user.leftFamily.family}」</div>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {user.leftFamily.count > 0 ? `你记过的 ${user.leftFamily.count} 笔账已经搬到这个新账本里，分类也一起带过来了。` : '分类已经一起带到这个新账本里了。'}
            现在这个账本只有你自己，照常记账就好。
          </p>
          <button
            type="button"
            onClick={() => {
              patchUser({ leftFamily: null });
              api('/me/left-note', 'DELETE').catch(() => {});
            }}
            className="btn-primary mt-3 min-h-11 rounded-full px-5 text-sm font-semibold"
          >
            知道了
          </button>
        </div>
      )}

      {/* 醒目月度时间导航条 */}
      <div className="glass flex items-center justify-between rounded-[22px] p-1">
        <button
          type="button"
          onClick={() => setMonth(shiftMonth(month, -1))}
          aria-label="上个月"
          className="glass-tile grid size-11 shrink-0 place-items-center rounded-[16px] text-muted transition-all hover:text-fg active:scale-90"
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setMonthPickerOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={monthPickerOpen}
          className="flex min-h-11 min-w-0 items-center justify-center gap-2 rounded-[16px] px-3 transition-colors hover:bg-black/[0.03] active:scale-[0.98] dark:hover:bg-white/[0.05]"
        >
          <CalendarDays size={16} aria-hidden="true" className="shrink-0 text-accent" />
          <div className="flex items-baseline gap-1">
            <span className="num text-xs font-medium text-muted">{yearNum}年</span>
            <span className="font-editorial num text-[21px] leading-none font-bold tracking-tight text-fg">{monthNum}月</span>
          </div>
          {isCurMonth ? (
            <span className="rounded-full bg-accent/12 px-2 py-0.5 text-[11px] font-semibold text-accent">本月</span>
          ) : (
            <span className="rounded-full bg-black/[0.06] px-2 py-0.5 text-[11px] font-medium text-muted dark:bg-white/[0.1]">
              历史账单
            </span>
          )}
          <ChevronDown size={14} aria-hidden="true" className="shrink-0 text-muted" />
        </button>

        <button
          type="button"
          disabled={isCurMonth}
          onClick={() => setMonth(shiftMonth(month, 1))}
          aria-label="下个月"
          className="glass-tile grid size-11 shrink-0 place-items-center rounded-[16px] text-muted transition-all hover:text-fg active:scale-90 disabled:opacity-30"
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
      <MonthPickerModal open={monthPickerOpen} value={month} onSelect={setMonth} onClose={() => setMonthPickerOpen(false)} />

      <MemberChips />

      {/* 离线 / 待同步提示条 */}
      {(!online || familyPending.length > 0) && (
        <div className="glass flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-xs">
          <div className="flex items-center gap-2 text-muted">
            {!online ? (
              <>
                <CloudOff size={14} className="shrink-0 text-amber-500" />
                <span>
                  当前离线 · 记账暂存本地
                  {familyPending.length > 0 ? `（${familyPending.length} 笔待同步）` : ''}
                </span>
              </>
            ) : (
              <>
                <RefreshCw size={14} className={`shrink-0 text-accent ${syncing ? 'animate-spin' : ''}`} />
                <span>{syncing ? `正在同步 ${familyPending.length} 笔离线账目…` : `有 ${familyPending.length} 笔离线账目待同步`}</span>
              </>
            )}
          </div>
          {online && familyPending.length > 0 && (
            <button
              onClick={() => syncPending()}
              disabled={syncing}
              className="shrink-0 rounded-full bg-accent/15 px-3 py-1 font-medium text-accent transition-transform active:scale-95 disabled:opacity-50"
            >
              {syncing ? '同步中' : '立即同步'}
            </button>
          )}
        </div>
      )}

      {/* 核心月度总览卡（当查看“完全私密”的其他成员时直接展示隐私锁卡片，不误导为 0.00） */}
      {viewingFullyPrivateMember ? (
        <div className="animate-fade-up">
          <Card className="flex flex-col items-center gap-2.5 py-12 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-accent/14 text-accent">
              <Shield size={26} />
            </span>
            <div className="text-base font-semibold">{filteredMember?.nickname} 已开启「完全私密」</div>
            <p className="max-w-[250px] text-xs leading-relaxed text-muted">
              该成员已隐藏记账明细与收支总额，仅其本人可见
            </p>
          </Card>
        </div>
      ) : (
        <div className="animate-fade-up">
          {/* 左右滑动卡片切换上下月份 */}
          <MonthSwipe month={month} onChange={setMonth}>
            <Card variant="hero" className="!p-5">
              <LightArcWatermark />
              <span key={`sweep-${month}-${memberFilter}`} aria-hidden="true" className="hero-sweep" />
              {/* 守住预算的完整月份、或本月花销节奏从容：卡片边缘一圈金色流光 */}
              {showBudget && expense > 0 && (isCurMonth ? paceAhead <= 0 : expense <= budget) && (
                <span aria-hidden="true" className="rim-light">
                  <i />
                </span>
              )}
              <div className="relative flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="eyebrow">{monthPrefix}支出</span>
                  <MemberScopeBadge />
                </div>
                {!isCurMonth ? (
                  <button
                    type="button"
                    onClick={() => setMonth(thisMonth())}
                    className="-my-2.5 -mr-1.5 flex min-h-11 items-center rounded-full px-3 text-xs font-semibold text-accent transition-opacity active:opacity-70"
                  >
                    回到本月
                  </button>
                ) : (
                  merged.length > 0 && <span className="num text-xs font-medium text-muted">共 {merged.length} 笔</span>
                )}
              </div>

              <div className="num relative mt-2.5 flex items-start text-[42px] leading-none font-extrabold tracking-tight">
                <span className="mt-1 mr-1.5 text-lg font-semibold opacity-60">¥</span>
                <RollingMoney value={expense} prefix="¥" splitDecimals />
              </div>

              {/* 本月节奏曲线：每日支出起伏，端点光点标记今天。
                  始终占位固定高度（无数据时为平直基线），数据到达时不推挤下方内容，CLS = 0 */}
              <div className="relative mt-3 -mb-1" key={`spark-${month}-${memberFilter}-${txPage === null ? 'wait' : rhythm.any ? 'on' : 'flat'}`}>
                <Sparkline values={rhythm.values} totalDays={rhythm.total} />
              </div>

              {/* 三项核心指标：极简发丝竖线分隔，通透克制 */}
              <div className="hairline-divider relative mt-5 grid grid-cols-3 divide-x divide-black/[0.07] border-t pt-3.5 dark:divide-white/[0.09]">
                <div className="pr-2.5">
                  <div className="text-[11px] text-muted">{monthPrefix}收入</div>
                  <div className="num mt-1 truncate text-[15px] font-bold text-income">
                    <AnimatedMoney value={income} />
                  </div>
                </div>
                <div className="px-2.5">
                  <div className="text-[11px] text-muted">{monthPrefix}结余</div>
                  <div className="num mt-1 truncate text-[15px] font-bold">
                    <AnimatedMoney value={income - expense} />
                  </div>
                </div>
                <div className="pl-2.5">
                  <div className="text-[11px] text-muted">日均支出</div>
                  <div className="num mt-1 truncate text-[15px] font-bold">
                    <AnimatedMoney value={dailyAvg} />
                  </div>
                </div>
              </div>

              {/* 预算进度条 */}
              {showBudget && (
                <div className="hairline-divider relative mt-4 border-t pt-3.5">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="text-muted">
                      预算 ¥{money(budget, { decimals: false })} ·{' '}
                      <strong className={pct > 1 ? 'text-expense' : 'text-fg'}>{Math.round(pct * 100)}%</strong>
                    </span>
                    <span className={`num ${pct > 1 ? 'font-semibold text-expense' : 'text-muted'}`}>
                      {pct > 1 ? `超支 ¥${money(expense - budget)}` : `剩余 ¥${money(budget - expense)}`}
                    </span>
                  </div>
                  <div className="relative">
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--viz-track)]">
                      {/* 纯 CSS 合成器动画：入场从 0 生长到当前比例，数值变化时平滑过渡（不走 JS 逐帧驱动） */}
                      <div
                        key={`budget-${month}`}
                        style={{ transform: `scaleX(${Math.min(pct, 1)})` }}
                        className={`bar-grow bar-sheen relative h-full w-full origin-left overflow-hidden rounded-full ${
                          pct > 1
                            ? 'bg-expense'
                            : pct > 0.8
                              ? 'bg-gradient-to-r from-amber-500 to-orange-500'
                              : 'bg-gradient-to-r from-[#5639cf] via-[#a62dc4] to-[#e0527d]'
                        }`}
                      />
                    </div>
                    {/* 时间进度标尺：此刻按天数均摊“应该”花到的位置 */}
                    {isCurMonth && (
                      <span
                        aria-hidden="true"
                        className="absolute -top-1 -bottom-1 w-[3px] -translate-x-1/2 rounded-full bg-fg/70 ring-2 ring-[var(--base)] transition-[left] duration-700"
                        style={{ left: `${Math.min(timePct, 1) * 100}%` }}
                      />
                    )}
                  </div>
                  {isCurMonth && (
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted">
                      <span className="num">时间进度 {Math.round(timePct * 100)}%</span>
                      <span
                        className={`font-medium ${
                          pct > 1 ? 'text-expense' : paceAhead > 0.05 ? 'text-amber-700 dark:text-amber-300' : 'text-income'
                        }`}
                      >
                        {pct > 1 ? '已超出预算' : paceAhead > 0.05 ? `花费偏快 ${Math.round(paceAhead * 100)}%` : '节奏从容'}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </Card>
          </MonthSwipe>
        </div>
      )}

      {/* 月初「上月拾光画报」盲盒信封条（每月 1–7 号且上月 ≥3 笔记录时出现，可关闭） */}
      {isCurMonth && prevWrappedReady && !bannerDismissed && (
        <div className="glass flex items-center justify-between gap-2 rounded-[22px] p-2.5 pl-3.5 ring-1 ring-accent/22">
          <button
            type="button"
            // 手指一按下就预加载画报代码，松手时已就绪
            onPointerDown={() => void loadWrapped()}
            onClick={() => {
              haptic('tap');
              setBannerDismissed(true);
              setWrappedMonth(prevMonthStr);
            }}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left transition-transform active:scale-[0.99]"
          >
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-accent/12">
              <WaxEnvelopeMark size={28} />
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-fg">
                {Number(prevMonthStr.slice(5))}月拾光画报已封存
              </div>
              <div className="truncate text-[11px] text-muted">点击拆开火漆信封，揭晓你的月度专属称号 ✦</div>
            </div>
          </button>
          <button
            type="button"
            aria-label="暂不查看画报提示"
            onClick={() => {
              markWrappedDismissed(prevMonthStr);
              setBannerDismissed(true);
            }}
            className="grid size-11 shrink-0 place-items-center rounded-full text-muted transition-colors hover:text-fg active:scale-90"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 历史月份拾光画报回顾入口 */}
      {!isCurMonth && !viewingFullyPrivateMember && !viewingTotalsOnlyMember && (expense > 0 || income > 0) && (
        <button
          type="button"
          onPointerDown={() => void loadWrapped()}
          onClick={() => {
            haptic('tap');
            setWrappedMonth(month);
          }}
          className="glass flex min-h-11 w-full items-center justify-between gap-2 rounded-[20px] px-3.5 py-2 text-xs transition-transform active:scale-[0.99]"
        >
          <span className="flex items-center gap-2 font-semibold text-accent">
            <Sparkles size={14} aria-hidden="true" />
            <span>拆开 {monthNum}月拾光画报 · 回顾当月收支称号</span>
          </span>
          <ChevronRight size={15} aria-hidden="true" className="text-muted" />
        </button>
      )}

      {/* 首次推算通知：从过往记录中点亮的星（只出现一次） */}
      {backfillNotice > 0 && (
        <div className="glass flex items-center justify-between gap-2 rounded-[22px] p-2.5 pl-3.5 ring-1 ring-amber-500/22">
          <button
            type="button"
            onClick={() => {
              writeBackfillPending(0);
              setFlagTick((t) => t + 1);
              openStarmap();
            }}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-amber-500/14">
              <StarGlyph color="#f5a32c" size={18} />
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-fg">拾光星图已开启</div>
              <div className="truncate text-[11px] text-muted">从你过往的记录中，已点亮 {backfillNotice} 颗星 · 去看看</div>
            </div>
          </button>
          <button
            type="button"
            aria-label="关闭"
            onClick={() => {
              writeBackfillPending(0);
              setFlagTick((t) => t + 1);
            }}
            className="grid size-11 shrink-0 place-items-center rounded-full text-muted transition-colors hover:text-fg active:scale-90"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* 周复盘：周一到周三回看上周，周日晚间回看本周 */}
      {reviewVisible && review && (
        <button
          type="button"
          onClick={() => {
            setStarFlag(`review:${review.start}`);
            setFlagTick((t) => t + 1);
            openStarmap(review);
            logStarEvent('review', review.start);
          }}
          className="glass flex min-h-11 w-full items-center justify-between gap-3 rounded-[22px] p-2.5 pr-3.5 pl-3.5 text-left transition-transform active:scale-[0.99]"
        >
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-fg">{review.label}的光谱</div>
            <div className="truncate text-[11px] text-muted">
              点亮 {review.litCount} 天{review.achieved ? ' · 光周达成' : ''} · 花 30 秒复盘一下
            </div>
          </div>
          <span className="flex shrink-0 items-center gap-2">
            <LightDots days={review.days} size={6} gap={3} className="text-muted" />
            <ChevronRight size={15} aria-hidden="true" className="text-muted" />
          </span>
        </button>
      )}

      {/* 清风日：不花钱的日子不必打卡，第二天（或当晚）轻轻问一句 */}
      {breezeAsk ? (
        <div className="glass flex items-center justify-between gap-2 rounded-[22px] py-1.5 pr-1.5 pl-3.5 text-xs">
          <div className="flex min-w-0 items-center gap-2 text-muted">
            <StarGlyph color="#14b8a6" size={14} />
            <span className="truncate">{breezeAsk.label}没有支出，是清风日吗？</span>
          </div>
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              disabled={breezeBusy}
              onClick={() => {
                setStarFlag(`breeze:${breezeAsk.date}`);
                setFlagTick((t) => t + 1);
                toast(breezeAsk.label === '昨天' ? '记得把昨天的花销补记上哦' : '好的，今天的花销记得记下来');
              }}
              className="min-h-11 rounded-full px-3 font-medium text-muted transition-colors hover:text-fg active:scale-95"
            >
              不是
            </button>
            <button
              type="button"
              disabled={breezeBusy}
              onClick={async (e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setBreezeBusy(true);
                try {
                  await confirmBreeze(breezeAsk.date, { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
                  setStarFlag(`breeze:${breezeAsk.date}`);
                } catch (err) {
                  toast((err as Error).message || '确认失败');
                } finally {
                  setBreezeBusy(false);
                }
              }}
              className="min-h-11 rounded-full bg-teal-500/15 px-3.5 font-semibold text-income ring-1 ring-teal-500/30 transition-transform active:scale-95 disabled:opacity-50"
            >
              是，清风日
            </button>
          </div>
        </div>
      ) : (
        breezeDone && (
          <div className="glass flex items-center justify-between gap-2 rounded-[22px] py-1.5 pr-1.5 pl-3.5 text-xs">
            <div className="flex min-w-0 items-center gap-2 text-income">
              <StarGlyph color="#14b8a6" size={14} />
              <span className="truncate font-semibold">今天是清风日 · 光谱已点亮</span>
            </div>
            <button
              type="button"
              disabled={breezeBusy}
              onClick={async () => {
                setBreezeBusy(true);
                try {
                  await undoBreeze(breezeDone);
                } catch (err) {
                  toast((err as Error).message || '操作失败');
                } finally {
                  setBreezeBusy(false);
                }
              }}
              className="min-h-11 shrink-0 rounded-full px-3 font-medium text-muted transition-colors hover:text-fg active:scale-95 disabled:opacity-50"
            >
              撤回
            </button>
          </div>
        )
      )}

      {/* 全家视图下，仅公开总额的成员月度汇总提示卡 */}
      {memberFilter === 0 && hiddenWithActivity.length > 0 && (
        <div className="glass space-y-2 rounded-[22px] px-3.5 py-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
            <Lock size={12} className="text-accent" />
            <span>以下成员仅公开月度总额（已计入上方全家汇总）</span>
          </div>
          <div className="space-y-1.5">
            {hiddenWithActivity.map((h) => {
              const m = memberById(h.userId);
              if (!m) return null;
              return (
                <div key={h.userId} className="glass-tile flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-xs">
                  <div className="flex items-center gap-2">
                    <Avatar name={m.nickname} color={m.color} size={22} />
                    <span className="font-medium">{m.nickname}</span>
                  </div>
                  <div className="num text-muted">
                    {h.expense > 0 && <span className="text-fg font-semibold">支 ¥{money(h.expense)}</span>}
                    {h.expense > 0 && h.income > 0 && ' · '}
                    {h.income > 0 && <span className="font-semibold text-income">收 ¥{money(h.income)}</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 按日分组账单列表 */}
      {viewingFullyPrivateMember ? null : txPage === null && visiblePending.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-36" />
        </div>
      ) : viewingTotalsOnlyMember ? (
        <Card className="flex flex-col items-center gap-2 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-accent/12 text-accent">
            <Lock size={22} />
          </span>
          <div className="text-sm font-semibold">{filteredMember?.nickname} 已开启「仅公开总额」</div>
          <p className="max-w-[240px] text-xs text-muted">你可以查看上方月度收支总额，单笔分类与备注已设为私密</p>
        </Card>
      ) : groups.length === 0 ? (
        <Empty
          title={hiddenWithActivity.length > 0 ? '暂无其他公开明细' : '这个月还没有记账'}
          subtitle={hiddenWithActivity.length > 0 ? undefined : '拾起日常点滴微光，从记录第一笔收支开始'}
        >
          {memberFilter === 0 || memberFilter === user.id ? (
            <button type="button" onClick={() => openEntry()} className="btn-primary mt-2.5 min-h-11 px-7 py-2.5 text-sm">
              记下第一笔
            </button>
          ) : null}
        </Empty>
      ) : (
        // 按月份 / 成员筛选重新挂载整个列表：切月时旧列表直接卸载，不再让二十余组逐个做 JS 高度收起动画
        // （每帧布局 + 测量，正是滑动切月时卡片入场掉帧的元凶）；新列表首屏几组照常 CSS 交错浮现
        <AnimatePresence key={`${month}-${memberFilter}`} initial={false}>
          {groups.map(([date, list], groupIdx) => {
            const dayOut = list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
            const dayIn = list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
            return (
              <motion.section
                key={date}
                layout="position"
                initial={false}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0, marginTop: 0, marginBottom: 0 }}
                transition={{
                  opacity: { duration: 0.18, ease: 'easeOut' },
                  height: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
                  layout: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
                }}
                className={`overflow-hidden ${groupIdx >= ANIMATED_GROUPS ? 'cv-auto' : ''}`}
              >
                {/* 仅首屏几组交错浮现；其余直接呈现并由 content-visibility 跳过屏外渲染，
                    避免二十余张毛玻璃卡片同时做入场动画、逐帧重算背景模糊 */}
                <div
                  className={`space-y-1.5 ${groupIdx < ANIMATED_GROUPS ? 'animate-fade-up' : ''}`}
                  style={groupIdx < ANIMATED_GROUPS ? { ['--i' as string]: groupIdx + 1 } : undefined}
                >
                <div className="flex items-baseline justify-between px-1.5 text-xs text-muted">
                  <span className="font-medium">{dayLabel(date)}</span>
                  <span className="num">
                    {dayOut > 0 && `支 ${money(dayOut)}`}
                    {dayOut > 0 && dayIn > 0 && ' · '}
                    {dayIn > 0 && `收 ${money(dayIn)}`}
                  </span>
                </div>
                <div className="glass overflow-hidden rounded-[24px]">
                  <AnimatePresence initial={false}>
                    {list.map((t) => {
                      const m = memberById(t.userId);
                      const mine = t.userId === user.id;
                      const rowKey = rowKeyOf(t);
                      const optimistic = Boolean(t.pending && t.optimistic);
                      const canDelete = !optimistic && Boolean(t.pending || mine);

                      const handleDelete = () => {
                        if (t.pending) {
                          removePendingTx(t.clientId);
                          toast('已移除待同步账目');
                          return;
                        }
                        if (!online) {
                          toast('离线暂不支持删除已同步账目，联网后再试');
                          return;
                        }
                        // 乐观删除：0ms 触发丝滑收拢动效，后台静默同步，失败自动回滚
                        const snapshot = txPage;
                        setTxPage((prev) => {
                          if (!prev) return prev;
                          const next: TransactionsResponse = {
                            ...prev,
                            items: prev.items.filter((item) => item.id !== t.id),
                            totals: {
                              expense: prev.totals.expense - (t.type === 'expense' ? t.amount : 0),
                              income: prev.totals.income - (t.type === 'income' ? t.amount : 0),
                            },
                          };
                          cacheTransactions(month, memberFilter, next);
                          return next;
                        });
                        toast('已删除');

                        inFlightDeletes.current++;
                        api(`/transactions/${t.id}`, 'DELETE')
                          .then(() => {
                            if (--inFlightDeletes.current === 0) bump();
                          })
                          .catch((e) => {
                            inFlightDeletes.current = Math.max(0, inFlightDeletes.current - 1);
                            if (snapshot) {
                              // 仅在仍停留于同一月份 / 成员时回滚界面，避免把旧月份数据写进新月份
                              setTxState((st) => (st.key === pageKey ? { ...st, page: snapshot } : st));
                              cacheTransactions(month, memberFilter, snapshot);
                            }
                            toast((e as Error).message || '删除失败，已恢复');
                          });
                      };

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
                            canDelete={canDelete}
                            isOpen={openSwipeId === rowKey}
                            onOpenChange={(open) => setOpenSwipeId(open ? rowKey : openSwipeId === rowKey ? null : openSwipeId)}
                            onTap={() => {
                              if (optimistic) {
                                toast('正在保存，稍候即可编辑');
                                return;
                              }
                              if (t.pending) {
                                toast('左滑可删除这笔待同步账目');
                                return;
                              }
                              if (mine) openEntry(t);
                              else toast(`这是 ${m?.nickname ?? '家人'} 记的账，只能查看哦`);
                            }}
                            onDelete={handleDelete}
                          >
                            <CategoryGlyph icon={t.categoryIcon} color={t.categoryColor} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-[15px] font-semibold">
                                <span className="truncate">{t.note.trim() || t.categoryName}</span>
                                {t.pending && !optimistic && (
                                  <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                                    待同步
                                  </span>
                                )}
                              </div>
                              {t.note.trim() && (
                                <div className="mt-0.5 truncate text-xs text-muted">{t.categoryName}</div>
                              )}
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
                </div>
              </motion.section>
            );
          })}
        </AnimatePresence>
      )}

      {starmapMounted && (
        <Suspense fallback={null}>
          <StarmapSheet open={starmapOpen} review={starmapReview} onClose={() => setStarmapOpen(false)} />
        </Suspense>
      )}

      {wrappedMonth && (
        <Suspense fallback={null}>
          <MonthlyWrappedModal
            open={Boolean(wrappedMonth)}
            month={wrappedMonth}
            userId={memberFilter}
            onClose={() => setWrappedMonth(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
