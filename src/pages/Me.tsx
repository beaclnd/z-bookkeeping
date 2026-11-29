import { useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronRight, Download, Eye, EyeOff, KeyRound, LogOut, Moon, Pencil, Plus, Shield, Sparkles, Sun, Tags, X } from 'lucide-react';
import { useStore } from '../store';
import { api } from '../api';
import { Avatar, Card, PageTitle, Segmented, fadeUp } from '../components/ui';
import type { TxType, Visibility } from '../types';

const PALETTE = ['#8b5cf6', '#ec4899', '#06b6d4', '#f59e0b', '#10b981', '#6366f1', '#ef4444', '#14b8a6', '#f97316', '#64748b'];

const VISIBILITY_META: Record<Visibility, { label: string; desc: string; toast: string }> = {
  details: {
    label: '公开明细',
    desc: '家人可查看你的每笔分类、备注与收支总额',
    toast: '已切换为「公开明细」',
  },
  total: {
    label: '仅公开总额',
    desc: '家人仅能看到你的月度收支总额，隐藏单笔明细与分类',
    toast: '已切换为「仅公开总额」🔒',
  },
  private: {
    label: '完全私密',
    desc: '明细与收支总额均不对其他家人公开，仅自己可见',
    toast: '已切换为「完全私密」🛡️',
  },
};

function Row({
  icon,
  label,
  desc,
  right,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  desc?: string;
  right?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-white/20">
      <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {desc && <span className="mt-0.5 block text-xs text-muted">{desc}</span>}
      </span>
      {right ?? <ChevronRight size={16} className="text-muted" />}
    </button>
  );
}

function Collapse({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
          <div className="px-4 pb-4">{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={`size-7 rounded-full transition ${value === c ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-transparent' : ''}`}
          style={{ background: c }}
          aria-label={c}
        />
      ))}
    </div>
  );
}

function CategoryManager() {
  const { categories, reloadCategories, toast } = useStore();
  const [type, setType] = useState<TxType>('expense');
  const [form, setForm] = useState({ icon: '', name: '', color: PALETTE[0] });

  async function add(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api('/categories', 'POST', { type, ...form });
      await reloadCategories();
      setForm({ icon: '', name: '', color: form.color });
      toast('已添加分类');
    } catch (err) {
      toast((err as Error).message);
    }
  }

  async function remove(id: number, name: string) {
    if (!confirm(`删除分类「${name}」？历史账目不受影响。`)) return;
    try {
      await api(`/categories/${id}`, 'DELETE');
      await reloadCategories();
    } catch (err) {
      toast((err as Error).message);
    }
  }

  async function syncDefaults() {
    try {
      const { added } = await api<{ added: number }>('/categories/sync-defaults', 'POST');
      await reloadCategories();
      toast(added > 0 ? `已补充 ${added} 个预设分类 ✨` : '预设分类已是最新');
    } catch (err) {
      toast((err as Error).message);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <Segmented
            layoutId="cat-type"
            surface="tile"
            value={type}
            onChange={setType}
            options={[
              { value: 'expense', label: '支出分类' },
              { value: 'income', label: '收入分类' },
            ]}
          />
        </div>
        <button
          type="button"
          onClick={syncDefaults}
          className="glass-tile flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs font-medium text-accent transition-transform active:scale-95"
        >
          <Sparkles size={13} /> 补全预设
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {categories
          .filter((c) => c.type === type)
          .map((c) => (
            <span key={c.id} className="flex items-center gap-1 rounded-full py-1 pr-1.5 pl-2.5 text-sm" style={{ background: c.color + '26' }}>
              {c.icon} {c.name}
              <button onClick={() => remove(c.id, c.name)} className="grid size-5 place-items-center rounded-full opacity-50 hover:bg-black/10 hover:opacity-100" aria-label="删除">
                <X size={12} />
              </button>
            </span>
          ))}
      </div>
      <form onSubmit={add} className="space-y-2">
        <div className="flex gap-2">
          <input className="glass-input !w-16 text-center" placeholder="😀" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} required />
          <input className="glass-input" placeholder="分类名称" maxLength={6} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <button className="btn-primary grid size-12 shrink-0 place-items-center" aria-label="添加">
            <Plus size={20} />
          </button>
        </div>
        <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} />
      </form>
    </div>
  );
}

export default function Me() {
  const { session, refreshSession, patchUser, logout, theme, toggleTheme, toast, bump } = useStore();
  const [open, setOpen] = useState<'' | 'profile' | 'privacy' | 'cats' | 'export' | 'password'>('');
  const [profile, setProfile] = useState({ nickname: session?.user.nickname ?? '', color: session?.user.color ?? PALETTE[0] });
  const [pw, setPw] = useState({ oldPassword: '', newPassword: '' });
  const privacyReqId = useRef(0);
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);

  if (!session) return null;
  const { user } = session;
  const vis: Visibility = user.visibility ?? 'details';
  const toggle = (k: typeof open) => setOpen(open === k ? '' : k);

  async function setVisibility(next: Visibility) {
    if (next === vis) return;
    const prev = vis;
    const reqId = ++privacyReqId.current;
    navigator.vibrate?.(5);
    // 0ms 乐观更新 UI，后台静默同步服务端（仅 1 次 PUT，不再串联 3 次请求）
    patchUser({ visibility: next });
    toast(VISIBILITY_META[next].toast);
    try {
      await api('/me', 'PUT', { visibility: next });
      if (privacyReqId.current === reqId) bump();
    } catch (err) {
      if (privacyReqId.current === reqId) {
        patchUser({ visibility: prev });
        toast((err as Error).message);
      }
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api('/me', 'PUT', profile);
      await refreshSession();
      setOpen('');
      toast('资料已更新');
    } catch (err) {
      toast((err as Error).message);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api('/me/password', 'PUT', pw);
      setPw({ oldPassword: '', newPassword: '' });
      setOpen('');
      toast('密码已修改');
    } catch (err) {
      toast((err as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <PageTitle title="我的" />

      <motion.div {...fadeUp}>
        <Card className="flex items-center gap-4 !p-5">
          <Avatar name={user.nickname} color={user.color} size={60} />
          <div className="min-w-0 flex-1">
            <div className="text-xl font-bold">{user.nickname}</div>
            <div className="text-sm text-muted">@{user.username}</div>
          </div>
          <button
            onClick={() => {
              setProfile({ nickname: user.nickname, color: user.color });
              toggle('profile');
            }}
            className="glass-tile grid size-9 place-items-center rounded-full transition-transform active:scale-90"
            aria-label="编辑资料"
          >
            <Pencil size={15} />
          </button>
        </Card>
      </motion.div>

      <AnimatePresence>
        {open === 'profile' && (
          <motion.form
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            onSubmit={saveProfile}
            className="glass space-y-3 rounded-3xl p-4"
          >
            <input className="glass-input" value={profile.nickname} maxLength={12} onChange={(e) => setProfile({ ...profile, nickname: e.target.value })} placeholder="昵称" />
            <div className="text-xs text-muted">头像颜色</div>
            <ColorPicker value={profile.color} onChange={(color) => setProfile({ ...profile, color })} />
            <button className="btn-primary h-11 w-full">保存</button>
          </motion.form>
        )}
      </AnimatePresence>

      <motion.div {...fadeUp}>
        <div className="glass divide-y divide-black/5 overflow-hidden rounded-3xl dark:divide-white/5">
          <div>
            <Row
              icon={vis === 'private' ? <Shield size={16} /> : vis === 'total' ? <EyeOff size={16} /> : <Eye size={16} />}
              label="账本隐私设置"
              desc={VISIBILITY_META[vis].desc}
              onClick={() => toggle('privacy')}
              right={
                <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-accent">
                  {VISIBILITY_META[vis].label}
                  <ChevronRight size={15} className={`transition-transform ${open === 'privacy' ? 'rotate-90' : ''}`} />
                </span>
              }
            />
            <Collapse open={open === 'privacy'}>
              <div className="space-y-2">
                <div className="glass-tile grid grid-cols-3 gap-1 rounded-full p-1">
                  {(['details', 'total', 'private'] as Visibility[]).map((v) => {
                    const active = vis === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setVisibility(v)}
                        className={`rounded-full py-1.5 text-xs font-medium transition-colors duration-150 active:scale-95 ${
                          active
                            ? 'bg-white/95 font-semibold text-accent shadow-sm dark:bg-white/18 dark:text-fg'
                            : 'text-muted'
                        }`}
                      >
                        {VISIBILITY_META[v].label}
                      </button>
                    );
                  })}
                </div>
                <p className="px-1 text-xs leading-relaxed text-muted">{VISIBILITY_META[vis].desc}</p>
              </div>
            </Collapse>
          </div>
          <Row
            icon={theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
            label="深色模式"
            onClick={toggleTheme}
            right={
              <span className={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${theme === 'dark' ? 'bg-accent' : 'bg-black/15'}`}>
                <motion.span layout className={`size-5 rounded-full bg-white shadow ${theme === 'dark' ? 'ml-auto' : ''}`} />
              </span>
            }
          />
          <div>
            <Row icon={<Tags size={16} />} label="分类管理" onClick={() => toggle('cats')} />
            <Collapse open={open === 'cats'}>
              <CategoryManager />
            </Collapse>
          </div>
          <div>
            <Row icon={<Download size={16} />} label="导出账单 (CSV)" onClick={() => toggle('export')} />
            <Collapse open={open === 'export'}>
              <div className="flex gap-2">
                <select className="glass-input" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                  {Array.from({ length: 5 }, (_, i) => thisYear - i).map((y) => (
                    <option key={y} value={y}>
                      {y} 年
                    </option>
                  ))}
                </select>
                <a href={`/api/export?year=${year}`} className="btn-primary flex shrink-0 items-center px-5 text-sm">
                  下载
                </a>
              </div>
            </Collapse>
          </div>
          <div>
            <Row icon={<KeyRound size={16} />} label="修改密码" onClick={() => toggle('password')} />
            <Collapse open={open === 'password'}>
              <form onSubmit={changePassword} className="space-y-2">
                <input
                  className="glass-input"
                  type="password"
                  autoComplete="current-password"
                  placeholder="原密码"
                  value={pw.oldPassword}
                  onChange={(e) => setPw({ ...pw, oldPassword: e.target.value })}
                  required
                />
                <input
                  className="glass-input"
                  type="password"
                  autoComplete="new-password"
                  placeholder="新密码（至少 6 位）"
                  value={pw.newPassword}
                  onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
                  required
                />
                <button className="btn-primary h-11 w-full">确认修改</button>
              </form>
            </Collapse>
          </div>
          <Row icon={<LogOut size={16} />} label="退出登录" onClick={() => confirm('确定退出登录吗？') && logout()} right={<span />} />
        </div>
      </motion.div>

      <p className="pt-2 text-center text-xs text-muted">拾光记账 v0.1 · 部署于 Cloudflare</p>
    </div>
  );
}
