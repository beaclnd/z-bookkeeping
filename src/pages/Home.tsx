import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { useStore } from '../store';
import { api } from '../api';
import { dayLabel, daysInMonth, money, thisMonth, today } from '../lib/format';
import { Avatar, Card, Empty, MemberChips, MonthSwitcher, Skeleton, fadeUp } from '../components/ui';
import type { Transaction } from '../types';

function greeting() {
  const h = new Date().getHours();
  if (h < 6) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}

export default function Home() {
  const { session, month, memberFilter, version, openEntry, memberById, toast } = useStore();
  const [txs, setTxs] = useState<Transaction[] | null>(null);

  useEffect(() => {
    let alive = true;
    setTxs(null);
    api<Transaction[]>(`/transactions?month=${month}&userId=${memberFilter}`)
      .then((r) => alive && setTxs(r))
      .catch((e) => alive && (setTxs([]), toast(e.message)));
    return () => {
      alive = false;
    };
  }, [month, memberFilter, version, toast]);

  const { expense, income } = useMemo(() => {
    let expense = 0;
    let income = 0;
    for (const t of txs ?? []) t.type === 'expense' ? (expense += t.amount) : (income += t.amount);
    return { expense, income };
  }, [txs]);

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const t of txs ?? []) map.set(t.date, [...(map.get(t.date) ?? []), t]);
    return [...map.entries()];
  }, [txs]);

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

      {txs === null ? (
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
                      onClick={() => (mine ? openEntry(t) : toast(`这是 ${m?.nickname ?? '家人'} 记的账，只能查看哦`))}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-white/20"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-2xl text-lg" style={{ background: t.categoryColor + '2a' }}>
                        {t.categoryIcon}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">{t.categoryName}</div>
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
