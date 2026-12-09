import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { m } from 'motion/react';
import { Check, Copy, Ellipsis, Link2, Pencil, RefreshCw, UserMinus } from 'lucide-react';
import { useStore } from '../store';
import { api, ApiError } from '../api';
import { money, thisMonth } from '../lib/format';
import { cacheStats, readCachedStats } from '../lib/offline';
import { Avatar, Card, LightArcWatermark, PageTitle, PresenceAvatar } from '../components/ui';
import { FamilyMoonCard } from '../components/FamilyMoon';
import type { JoinRequestItem, Member, Stats } from '../types';
import type { MoveOutTarget } from '../components/MoveOutSheet';

const MoveOutSheet = lazy(() => import('../components/MoveOutSheet'));
const DAY = 24 * 60 * 60;

function dateCn(unixSec: number) {
  const d = new Date(unixSec * 1000);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

/** 申请时间：今天 / 昨天 / N 天前（服务端存的是 UTC 时间） */
function agoCn(createdAt: string) {
  const t = Date.parse(createdAt.replace(' ', 'T') + 'Z');
  if (Number.isNaN(t)) return '';
  const days = Math.floor((Date.now() - t) / (DAY * 1000));
  return days <= 0 ? '今天申请' : days === 1 ? '昨天申请' : `${days} 天前申请`;
}

/** 户主看到的加入申请卡：同意 / 拒绝 */
function RequestsCard({ items, onDecide }: { items: JoinRequestItem[]; onDecide: (r: JoinRequestItem, action: 'approve' | 'reject') => Promise<void> }) {
  const [busyId, setBusyId] = useState(0);
  const decide = async (r: JoinRequestItem, action: 'approve' | 'reject') => {
    if (action === 'reject' && !confirm(`拒绝后「${r.nickname}」的账号会被删除，确定拒绝吗？`)) return;
    setBusyId(r.id);
    await onDecide(r, action);
    setBusyId(0);
  };
  return (
    <Card className="!p-5 ring-1 ring-amber-500/30">
      <h2 className="flex items-center gap-2 font-semibold">
        <span aria-hidden="true" className="size-2 rounded-full bg-rose-500" />
        加入申请 · {items.length} 位等待确认
      </h2>
      <ul role="list" className="mt-3 space-y-3">
        {items.map((r) => (
          <li key={r.id} className="glass-tile rounded-2xl p-3">
            <div className="flex items-center gap-3">
              <Avatar name={r.nickname} color="#9ca3af" size={40} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{r.nickname}</div>
                <div className="truncate text-xs text-muted">
                  @{r.username} · {agoCn(r.createdAt)}
                </div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-[1fr_1.6fr] gap-2">
              <button
                type="button"
                disabled={busyId !== 0}
                onClick={() => decide(r, 'reject')}
                className="glass-tile min-h-11 rounded-2xl text-sm font-medium transition-transform active:scale-95"
              >
                拒绝
              </button>
              <button
                type="button"
                disabled={busyId !== 0}
                onClick={() => decide(r, 'approve')}
                className="btn-primary min-h-11 rounded-2xl text-sm font-semibold"
              >
                {busyId === r.id ? '请稍候…' : '同意加入'}
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-muted">不认识这个人？拒绝后对方的账号会被删除，并建议重置邀请码。</p>
    </Card>
  );
}

function Ring({ pct, size = 148, stroke = 14 }: { pct: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const over = pct > 1;
  return (
    <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
      <defs>
        <linearGradient id="ringG" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={over ? '#e11d48' : '#5639cf'} />
          <stop offset="55%" stopColor={over ? '#f43f5e' : '#a82cc4'} />
          <stop offset="100%" stopColor={over ? '#fb923c' : '#e87954'} />
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.08} strokeWidth={stroke} />
      {/* 内圈精密刻度：表盘质感 */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r - stroke / 2 - 6}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.18}
        strokeWidth={3}
        strokeDasharray={`1 ${((2 * Math.PI * (r - stroke / 2 - 6)) / 60 - 1).toFixed(3)}`}
      />
      <m.circle
        style={{ filter: `drop-shadow(0 3px 8px ${over ? 'rgba(225,29,72,0.45)' : 'rgba(130,60,210,0.4)'})` }}
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="url(#ringG)"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - Math.min(pct, 1)) }}
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

/** 数字占位：骨架流光条嵌在文字行内，行高仍由原文字决定——数据到达前后卡片高度完全一致 */
function NumSlot({ ready, width, children }: { ready: boolean; width: string; children: ReactNode }) {
  if (!ready) {
    return (
      <span
        aria-hidden="true"
        className="skeleton inline-block h-[0.78em] rounded-md bg-black/[0.06] align-[-0.06em] dark:bg-white/[0.08]"
        style={{ width }}
      />
    );
  }
  return <span className="animate-num-in inline-block">{children}</span>;
}

export default function Family() {
  const { session, refreshSession, toast, version, online, starmap, calm } = useStore();
  // 静心模式：不显示家庭月相与同心在场
  const present = new Set(calm ? [] : (starmap?.family?.presentToday ?? []));
  const month = thisMonth();
  // 与统计页共用「全家 · 本月支出」缓存：再次进入时首帧即为上次数值，不再从 0 跳变
  const [stats, setStats] = useState<Stats | null>(() => readCachedStats(month, 'expense', 0));
  const [editingBudget, setEditingBudget] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [requests, setRequests] = useState<JoinRequestItem[]>([]);
  const [menuFor, setMenuFor] = useState(0);
  const [removing, setRemoving] = useState<MoveOutTarget | null>(null);
  const [sheetMounted, setSheetMounted] = useState(false);
  const isOwnerNow = session?.user.role === 'owner';
  const pendingCount = session?.family.pendingRequests ?? 0;

  // 户主：拉取加入申请（会话里的申请数变化时重新拉）
  const loadRequests = useCallback(async () => {
    try {
      setRequests(await api<JoinRequestItem[]>('/family/requests'));
    } catch {
      /* 离线时不显示 */
    }
  }, []);
  useEffect(() => {
    if (isOwnerNow && online) loadRequests();
  }, [isOwnerNow, online, pendingCount, loadRequests]);

  // 成员菜单：点别处收起
  useEffect(() => {
    if (!menuFor) return;
    const close = () => setMenuFor(0);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [menuFor]);

  const closeSheet = useCallback(() => setRemoving(null), []);

  useEffect(() => {
    if (!online) return;
    let alive = true;
    api<Stats>(`/stats?month=${month}&type=expense&userId=0`)
      .then((r) => {
        if (!alive) return;
        setStats(r);
        cacheStats(month, 'expense', 0, r);
      })
      .catch((e) => {
        if (alive && !(e instanceof ApiError && e.status === 0)) toast(e.message);
      });
    return () => {
      alive = false;
    };
  }, [month, version, online, toast]);

  if (!session) return null;
  const { family, members, user } = session;
  const ready = stats !== null;
  const expense = stats?.expense ?? 0;
  const budget = family.monthlyBudget;
  const pct = budget ? expense / budget : 0;
  // 家庭名称和预算只有创建者能改（服务端同样校验）
  const isOwner = user.role === 'owner';
  const expiresAt = family.inviteExpiresAt ?? 0;
  const nowSec = Date.now() / 1000;
  const expired = expiresAt > 0 && expiresAt <= nowSec;
  const daysLeft = Math.max(1, Math.ceil((expiresAt - nowSec) / DAY));
  const ownerName = members.find((x) => x.role === 'owner')?.nickname ?? '';

  async function saveFamily(body: Record<string, unknown>, done: () => void) {
    try {
      await api('/family', 'PUT', body);
      await refreshSession();
      done();
      toast('已保存');
    } catch (e) {
      toast((e as Error).message);
    }
  }

  async function copy(text: string, msg: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast(msg);
    } catch {
      toast('复制失败，请手动复制');
    }
  }

  async function decide(r: JoinRequestItem, action: 'approve' | 'reject') {
    try {
      await api(`/family/requests/${r.id}`, 'POST', { action });
      toast(action === 'approve' ? `${r.nickname}已加入家庭` : '已拒绝申请');
    } catch (e) {
      toast((e as Error).message);
    }
    await Promise.all([loadRequests(), refreshSession()]);
  }

  function openRemove(mem: Member) {
    setMenuFor(0);
    setSheetMounted(true);
    setRemoving({ id: mem.id, nickname: mem.nickname, color: mem.color });
  }

  async function confirmRemove() {
    if (!removing) return;
    try {
      const r = await api<{ moved: number }>(`/family/members/${removing.id}`, 'DELETE');
      toast(`已把${removing.nickname}移出家庭${r.moved ? `，TA 的 ${r.moved} 笔账已随 TA 转走` : ''}`);
      setRemoving(null);
      await refreshSession();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  async function resetCode(expired = false) {
    if (!expired && !confirm('重置后旧邀请码将失效，确定吗？')) return;
    try {
      await api('/family/invite-code', 'POST');
      await refreshSession();
      toast('邀请码已更新');
    } catch (e) {
      toast((e as Error).message);
    }
  }

  return (
    <div className="stagger-children space-y-4">
      <PageTitle title="家庭" subtitle="共享账本" />

      {isOwner && requests.length > 0 && (
        <div className="animate-fade-up">
          <RequestsCard items={requests} onDecide={decide} />
        </div>
      )}


      <div className="animate-fade-up">
        <Card variant="hero" className="!p-5">
          <LightArcWatermark />
          <div className="relative flex items-center justify-between">
            {editingName ? (
              <form
                className="flex flex-1 gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  saveFamily({ name: nameInput }, () => setEditingName(false));
                }}
              >
                <input
                  aria-label="家庭名称"
                  className="glass-input !py-2"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  maxLength={20}
                  autoFocus
                />
                <button type="submit" aria-label="保存家庭名称" className="btn-primary grid size-11 shrink-0 place-items-center">
                  <Check size={18} aria-hidden="true" />
                </button>
              </form>
            ) : (
              <>
                <div>
                  <div className="eyebrow">我的家庭 · {members.length} 位成员</div>
                  <div className="font-editorial text-gradient mt-0.5 text-2xl font-bold">{family.name}</div>
                </div>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setNameInput(family.name);
                      setEditingName(true);
                    }}
                    className="glass-tile grid size-11 place-items-center rounded-full transition-transform active:scale-90"
                    aria-label="修改家庭名称"
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </button>
                )}
              </>
            )}
          </div>

          <div className="mt-5 flex items-center gap-5">
            <div className="relative shrink-0">
              <Ring pct={pct} />
              <div className="absolute inset-0 grid place-items-center text-center">
                <div>
                  <div className="num text-2xl font-bold">
                    {budget ? (
                      <NumSlot ready={ready} width="2.2em">
                        {Math.round(pct * 100)}%
                      </NumSlot>
                    ) : (
                      '—'
                    )}
                  </div>
                  <div className="text-[11px] text-muted">预算已用</div>
                </div>
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-2 text-sm">
              <div>
                <div className="text-xs text-muted">本月全家支出</div>
                <div className="num text-lg font-semibold">
                  <NumSlot ready={ready} width="5.5em">
                    ¥{money(expense)}
                  </NumSlot>
                </div>
              </div>
              {editingBudget ? (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const yuan = Number(budgetInput);
                    if (!(yuan >= 0)) return toast('请输入有效金额');
                    saveFamily({ monthlyBudget: Math.round(yuan * 100) }, () => setEditingBudget(false));
                  }}
                >
                  <input
                    aria-label="月度预算金额"
                    className="glass-input !px-3 !py-1.5"
                    inputMode="decimal"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    placeholder="元"
                    autoFocus
                  />
                  <button type="submit" aria-label="保存月度预算" className="btn-primary grid size-11 shrink-0 place-items-center">
                    <Check size={16} aria-hidden="true" />
                  </button>
                </form>
              ) : !isOwner ? (
                <div>
                  <div className="text-xs text-muted">月度预算</div>
                  <div className="num text-lg font-semibold">{budget ? `¥${money(budget)}` : '未设置'}</div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setBudgetInput(budget ? String(budget / 100) : '');
                    setEditingBudget(true);
                  }}
                  className="min-h-11 text-left"
                >
                  <div className="text-xs text-muted">月度预算（点击修改）</div>
                  <div className="num text-lg font-semibold">{budget ? `¥${money(budget)}` : '未设置'}</div>
                </button>
              )}
            </div>
          </div>
        </Card>
      </div>

      {starmap?.family && !calm && (
        <div className="animate-fade-up">
          <Card>
            <FamilyMoonCard family={starmap.family} />
          </Card>
        </div>
      )}

      <div className="animate-fade-up">
        <Card>
          <h2 className="mb-3 font-semibold">家庭成员</h2>
          <ul role="list" className="space-y-3">
            {members.map((m) => {
              const isOtherPrivate = m.id !== user.id && m.visibility === 'private';
              const t = stats?.byMember.find((b) => b.userId === m.id)?.total ?? 0;
              return (
                <li key={m.id} className="flex items-center gap-3">
                  <PresenceAvatar name={m.nickname} color={m.color} size={40} present={present.has(m.id)} />
                  {/* 固定两行结构：名字行与标签行都不换行，右侧金额宽度变化不会把标签挤到第三行 */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 font-medium">
                      <span className="truncate">{m.nickname}</span>
                      {m.id === user.id && <span className="shrink-0 rounded-full bg-accent/15 px-1.5 text-[10px] text-accent">我</span>}
                    </div>
                    <div className="mt-0.5 flex h-4 items-center gap-1.5 overflow-hidden text-[10px] whitespace-nowrap">
                      {m.role === 'owner' && (
                        <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 text-amber-800 dark:text-amber-300">创建者</span>
                      )}
                      {m.visibility === 'total' && <span className="shrink-0 rounded-full bg-slate-500/15 px-1.5 text-muted">🔒 仅公开总额</span>}
                      {m.visibility === 'private' && <span className="shrink-0 rounded-full bg-violet-500/15 px-1.5 text-accent">🛡️ 完全私密</span>}
                      {m.role !== 'owner' && m.visibility === 'details' && <span className="text-xs text-muted">家庭成员</span>}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className={`num font-semibold ${isOtherPrivate ? 'text-sm text-muted' : ''}`}>
                      {isOtherPrivate ? (
                        '已隐藏'
                      ) : (
                        <NumSlot ready={ready} width="4.5em">
                          ¥{money(t)}
                        </NumSlot>
                      )}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-4 text-muted">本月支出</div>
                  </div>
                  {isOwner && m.role !== 'owner' && (
                    <div className="relative -mr-2 shrink-0">
                      <button
                        type="button"
                        aria-label={`管理成员 ${m.nickname}`}
                        aria-haspopup="menu"
                        aria-expanded={menuFor === m.id}
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => setMenuFor(menuFor === m.id ? 0 : m.id)}
                        className="grid size-11 place-items-center rounded-full text-muted transition-colors hover:text-fg"
                      >
                        <Ellipsis size={18} aria-hidden="true" />
                      </button>
                      {menuFor === m.id && (
                        <div
                          role="menu"
                          onPointerDown={(e) => e.stopPropagation()}
                          className="glass glass-strong absolute top-11 right-0 z-20 w-36 overflow-hidden rounded-2xl py-1 shadow-xl"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            autoFocus
                            onClick={() => openRemove(m)}
                            className="flex min-h-11 w-full items-center gap-2 px-4 text-sm font-medium text-rose-600 dark:text-rose-300"
                          >
                            <UserMinus size={15} aria-hidden="true" /> 移出家庭
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="animate-fade-up">
        <Card className="!p-5">
          <div className="eyebrow">家庭邀请凭证</div>
          <h2 className="font-editorial mt-0.5 text-lg font-bold">邀请家人</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">家人注册时选择「加入家庭」并填写邀请码，或直接打开邀请链接</p>
          <div
            className={`glass-tile my-4 rounded-2xl border border-dashed px-4 py-4 text-center ${expired ? 'border-rose-500/30' : 'border-accent/25'}`}
          >
            <div className="eyebrow mb-1">专属邀请码</div>
            <div
              className={`num text-[34px] leading-none font-bold tracking-[0.34em] pl-[0.34em] ${expired ? 'text-muted line-through decoration-2' : 'text-gradient'}`}
            >
              {family.inviteCode}
            </div>
            {expiresAt > 0 && (
              <div className={`mt-2 text-xs ${expired ? 'font-medium text-rose-600 dark:text-rose-300' : 'text-muted'}`}>
                {expired ? `已于 ${dateCn(expiresAt)}过期` : `${dateCn(expiresAt)}前有效 · 还剩 ${daysLeft} 天`}
              </div>
            )}
          </div>
          {expired ? (
            isOwner ? (
              <button type="button" onClick={() => resetCode(true)} className="btn-primary flex min-h-11 w-full items-center justify-center gap-1.5 rounded-2xl text-sm font-semibold">
                <RefreshCw size={15} aria-hidden="true" /> 重新生成邀请码
              </button>
            ) : (
              <p className="text-center text-sm text-muted">请{ownerName ? `户主${ownerName}` : '户主'}在家庭页重新生成邀请码</p>
            )
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => copy(family.inviteCode, '邀请码已复制')}
                className="glass-tile flex min-h-11 items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm font-medium transition-transform active:scale-95"
              >
                <Copy size={15} aria-hidden="true" /> 复制邀请码
              </button>
              <button
                type="button"
                onClick={() => copy(`${location.origin}/login?invite=${family.inviteCode}`, '邀请链接已复制')}
                className="glass-tile flex min-h-11 items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm font-medium transition-transform active:scale-95"
              >
                <Link2 size={15} aria-hidden="true" /> 复制链接
              </button>
            </div>
          )}
          {isOwner && !expired && (
            <>
              <p className="mt-3 text-center text-xs leading-relaxed text-muted">家人用邀请码注册后，需要你在这里同意才能加入</p>
              <button
                type="button"
                onClick={() => resetCode()}
                className="mx-auto flex min-h-11 items-center gap-1.5 rounded-full px-3 text-xs text-muted transition-colors hover:text-fg"
              >
                <RefreshCw size={12} aria-hidden="true" /> 重置邀请码
              </button>
            </>
          )}
        </Card>
      </div>

      {sheetMounted && (
        <Suspense fallback={null}>
          <MoveOutSheet target={removing} self={false} familyName={family.name} onClose={closeSheet} onConfirm={confirmRemove} />
        </Suspense>
      )}
    </div>
  );
}
