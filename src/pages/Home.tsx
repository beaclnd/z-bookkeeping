import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { CloudOff, RefreshCw } from 'lucide-react';
import { useStore } from '../store';
import { api, ApiError } from '../api';
import { cacheTransactions, readCachedTransactions, type PendingTx } from '../lib/offline';
import { dayLabel, daysInMonth, money, thisMonth, today } from '../lib/format';
import { Avatar, Card, Empty, MemberChips, MonthSwitcher, Skeleton, fadeUp } from '../components/ui';
import type { Transaction } from '../types';

type DisplayTx = (Transaction & { pending?: false }) | (PendingTx & { id: string; pending: true });

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export default function Home() {
  const {
    session,
    month,
    memberFilter,
    version,
    openEntry,
    memberById,
    toast,
    online,
    syncing,
    pendingTxs,
    removePendingTx,
    syncPending,
  } = useStore();
  const [txs, setTxs] = useState<Transaction[] | null>(() => readCachedTransactions(month, memberFilter));

  useEffect(() => {
    let alive = true;
    const cached = readCachedTransactions(month, memberFilter);
    setTxs(cached);

    if (!online) {
      if (!cached) setTxs([]);
      return;
    }

    api<Transaction[]>(`/transactions?month=${month}&userId=${memberFilter}`)
      .then((r) => {
        if (!alive) return;
        setTxs(r);
        cacheTransactions(month, memberFilter, r);
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 0) {
          setTxs(cached ?? []);
        } else {
          setTxs(cached ?? []);
          toast(e.message);
        }
      });
    return () => {
      alive = false;
    };
  }, [month, memberFilter, version, online, toast]);

  const familyPending = useMemo(
    () => (session ? pendingTxs.filter((p) => p.familyId === session.family.id) : []),
    [pendingTxs, session],
  );

  const visiblePending = useMemo<DisplayTx[]>(
    () =>
      familyPending
        .filter((p) => p.date.startsWith(month) && (memberFilter === 0 || p.userId === memberFilter))
        .slice()
        .reverse()
        .map((p) => ({ ...p, id: `pending:${p.clientId}`, pending: true as const })),
    [familyPending, month, memberFilter],
  );

  const merged = useMemo<DisplayTx[]>(() => {
    const synced: DisplayTx[] = (txs ?? []).map((t) => ({ ...t, pending: false as const }));
    return [...visiblePending, ...synced];
  }, [visiblePending, txs]);

  const { expense, income } = useMemo(() => {
    let expense = 0;
    let income = 0;
    for (const t of merged) t.type === 'expense' ? (expense += t.amount) : (income += t.amount);
    return { expense, income };
  }, [merged]);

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

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between pt-2">
        <div>
          <div className="text-sm text-muted">{family.name}</div>
          <h1 className="text-xl font-bold">
            {greeting()}，{user.nickname}
          </h1>
        </div>
        <Link to="/me">
          <Avatar name={user.nickname} color={user.color} size={42} />
        </Link>
      </header>

      <div className="flex items-center justify-between">
        <MonthSwitcher />
      </div>
      <MemberChips />

      {(!online || familyPending.length > 0) && (
        <div className="glass flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-muted">
            {!online ? (
              <>
                <CloudOff size={15} className="shrink-0 text-amber-500" />
                <span>
                  当前离线 · 记账会先保存在本地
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
              className="shrink-0 rounded-full bg-accent/15 px-3 py-1 font-medium text-accent disabled:opacity-50"
            >
              {syncing ? '同步中' : '立即同步'}
            </button>
          )}
        </div>
      )}

      <motion.div {...fadeUp}>
        <Card className="relative overflow-hidden !p-5">
          <div className="pointer-events-none absolute -top-16 -right-10 size-48 rounded-full bg-gradient-to-br from-violet-400/40 to-pink-400/30 blur-2xl" />
          <div className="relative">
            <div className="text-sm text-muted">本月支出</div>
            <div className="num mt-1 text-4xl font-extrabold">
              <span className="mr-1 text-xl font-semibold">¥</span>
              {money(expense)}
            </div>
            <div className="mt-4 grid grid-cols-3 gap-2 text-sm">
              <div>
                <div className="text-xs text-muted">收入</div>
                <div className="num font-semibold text-income">{money(income)}</div>
              </div>
              <div>
                <div className="text-xs text-muted">结余</div>
                <div className="num font-semibold">{money(income - expense)}</div>
              </div>
              <div>
                <div className="text-xs text-muted">日均支出</div>
                <div className="num font-semibold">{money(Math.round(expense / Math.max(elapsedDays, 1)))}</div>
              </div>
            </div>
            {showBudget && (
              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-xs text-muted">
                  <span>预算 ¥{money(budget, { decimals: false })}</span>
                  <span className={pct > 1 ? 'font-semibold text-expense' : ''}>
                    {pct > 1 ? `超支 ¥${money(expense - budget)}` : `剩余 ¥${money(budget - expense)}`}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(pct, 1) * 100}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                    className={`h-full rounded-full ${pct > 1 ? 'bg-expense' : pct > 0.8 ? 'bg-gradient-to-r from-amber-400 to-orange-500' : 'bg-gradient-to-r from-violet-500 to-pink-500'}`}
                  />
                </div>
              </div>
            )}
          </div>
        </Card>
      </motion.div>

      {txs === null && visiblePending.length === 0 ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      ) : groups.length === 0 ? (
        <Empty icon="🌱" title="这个月还没有记账">
          <button onClick={() => openEntry()} className="btn-primary mt-3 px-6 py-2.5 text-sm">
            记下第一笔
          </button>
        </Empty>
      ) : (
        groups.map(([date, list], gi) => {
          const dayOut = list.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
          const dayIn = list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
          return (
            <motion.section key={date} {...fadeUp} transition={{ ...fadeUp.transition, delay: Math.min(gi * 0.04, 0.3) }}>
              <div className="mb-1.5 flex items-baseline justify-between px-1 text-xs text-muted">
                <span className="font-medium">{dayLabel(date)}</span>
                <span className="num">
                  {dayOut > 0 && `支 ${money(dayOut)}`}
                  {dayOut > 0 && dayIn > 0 && ' · '}
                  {dayIn > 0 && `收 ${money(dayIn)}`}
                </span>
              </div>
              <div className="glass divide-y divide-black/5 overflow-hidden rounded-3xl dark:divide-white/5">
                {list.map((t) => {
                  const m = memberById(t.userId);
                  const mine = t.userId === user.id;
                  return (
                    <motion.button
                      key={t.id}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        if (t.pending) {
                          if (confirm('这笔离线账目尚未同步，要删除它吗？')) {
                            removePendingTx(t.clientId);
                            toast('已移除待同步账目');
                          }
                          return;
                        }
                        if (mine) openEntry(t);
                        else toast(`这是 ${m?.nickname ?? '家人'} 记的账，只能查看哦`);
                      }}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/20"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-2xl text-lg" style={{ background: t.categoryColor + '2a' }}>
                        {t.categoryIcon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 font-medium">
                          <span>{t.categoryName}</span>
                          {t.pending && (
                            <span className="rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                              待同步
                            </span>
                          )}
                        </div>
                        {t.note && <div className="truncate text-xs text-muted">{t.note}</div>}
                      </div>
                      {memberFilter === 0 && m && session.members.length > 1 && <Avatar name={m.nickname} color={m.color} size={22} />}
                      <div className={`num shrink-0 font-semibold ${t.type === 'income' ? 'text-income' : ''}`}>
                        {t.type === 'income' ? '+' : '-'}
                        {money(t.amount)}
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.section>
          );
        })
      )}
    </div>
  );
}
