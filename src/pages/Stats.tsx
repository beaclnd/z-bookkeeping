import { useEffect, useMemo, useState } from 'react';
import { m as motion } from 'motion/react';
import { Shield } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { useStore } from '../store';
import { api, ApiError } from '../api';
import { cacheStats, readCachedStats } from '../lib/offline';
import { compactMoney, daysInMonth, money, shiftMonth } from '../lib/format';
import { AnimatedMoney, Avatar, Card, LightArcWatermark, MemberChips, MonthSwitcher, PageTitle, Segmented, Skeleton } from '../components/ui';
import type { Stats as StatsData, TxType } from '../types';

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

export default function Stats() {
  const { month, memberFilter, version, toast, session, theme, memberById, online } = useStore();
  const [type, setType] = useState<TxType>('expense');
  const [data, setData] = useState<StatsData | null>(() => readCachedStats(month, 'expense', memberFilter));

  useEffect(() => {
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
  }, [month, type, memberFilter, version, online, toast]);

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
  const pie = data?.byCategory.map((c) => ({ name: c.name, value: c.total / 100, color: c.color })) ?? [];
  const memberTotal = data?.byMember.reduce((s, m) => s + m.total, 0) ?? 0;
  const filteredMember = memberFilter > 0 ? memberById(memberFilter) : undefined;
  const viewingTotalsOnlyMember = Boolean(filteredMember && filteredMember.id !== session.user.id && filteredMember.visibility === 'total');
  const viewingFullyPrivateMember = Boolean(filteredMember && filteredMember.id !== session.user.id && filteredMember.visibility === 'private');

  return (
    <div className="space-y-4">
      <PageTitle title="统计" subtitle="收支洞察" right={<MonthSwitcher />} />
      <Segmented
        layoutId="stats-type"
        ariaLabel="收支类型"
        value={type}
        onChange={setType}
        options={[
          { value: 'expense', label: '支出' },
          { value: 'income', label: '收入' },
        ]}
      />
      <MemberChips />

      {viewingFullyPrivateMember ? (
        <div className="animate-fade-up">
          <Card className="flex flex-col items-center gap-2.5 py-12 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-accent/14 text-accent">
              <Shield size={26} />
            </span>
            <div className="text-base font-semibold">{filteredMember?.nickname} 已开启「完全私密」</div>
            <p className="max-w-[250px] text-xs leading-relaxed text-muted">
              该成员已隐藏明细、总额与趋势统计，仅其本人可见
            </p>
          </Card>
        </div>
      ) : !data ? (
        <>
          <Skeleton className="h-72" />
          <Skeleton className="h-48" />
        </>
      ) : (
        <>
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
                <ul role="list" className="mt-2 space-y-3">
                  {data.byCategory.map((c, i) => {
                    const pct = total ? c.total / total : 0;
                    return (
                      <li key={c.id} className="flex items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl text-base" style={{ background: c.color + '2a' }}>
                          {c.icon}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between text-sm">
                            <span className="font-medium">
                              {c.name}
                              <span className="ml-1.5 text-xs text-muted">
                                {(pct * 100).toFixed(1)}%{c.hidden ? ' · 仅公开总额' : ` · ${c.count}笔`}
                              </span>
                            </span>
                            <span className="num font-semibold">{money(c.total)}</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                            <motion.div
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: pct }}
                              transition={{ duration: 0.5, delay: Math.min(i * 0.04, 0.25), ease: [0.22, 1, 0.36, 1] }}
                              style={{ transformOrigin: 'left', background: c.color }}
                              className="h-full w-full rounded-full"
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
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
