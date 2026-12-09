import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Check, ChevronRight, DoorOpen, Download, Eye, EyeOff, FileUp, KeyRound, Leaf, Lock, LogOut, Moon, Palette, Pencil, Plus, Shield, Sparkles, Sun, Tags, Upload, X } from 'lucide-react';
import { useStore } from '../store';
import { api } from '../api';
import { CONSTELLATIONS, CONSTELLATION_MAP, STARS, starsOf } from '../lib/stars';
import { AURORAS, AURORA_MAP } from '../lib/auroras';
import { decodeCsvFile, parseCsvText, type CsvParseResult } from '../lib/csvImport';
import { money } from '../lib/format';
import { readCachedAlbum } from '../lib/offline';
import { syncAlbum } from '../lib/album';
import { Avatar, Card, LightArcWatermark, PageTitle, Segmented } from '../components/ui';
import { StarGlyph } from '../components/StarGlyphs';
import type { TxType, Visibility } from '../types';
import { haptic } from '../lib/haptics';

const StarmapSheet = lazy(() => import('../components/StarmapSheet'));
const PosterAlbumSheet = lazy(() => import('../components/PosterAlbumSheet'));
const MoveOutSheet = lazy(() => import('../components/MoveOutSheet'));
/** 本次启动内已后台同步过画报册的账号 */
const albumSynced = new Set<number>();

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
  role,
  ariaChecked,
  ariaExpanded,
}: {
  icon: ReactNode;
  label: string;
  desc?: string;
  right?: ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  role?: string;
  ariaChecked?: boolean;
  ariaExpanded?: boolean;
}) {
  return (
    <button
      type="button"
      role={role}
      aria-checked={ariaChecked}
      aria-expanded={ariaExpanded}
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-white/20"
    >
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {desc && <span className="mt-0.5 block text-xs text-muted">{desc}</span>}
      </span>
      {right ?? <ChevronRight size={16} aria-hidden="true" className="text-muted" />}
    </button>
  );
}

/**
 * 展开 / 收起：原生 CSS grid-template-rows 过渡（0fr ↔ 1fr）取代 motion 的 JS 逐帧 height 动画，
 * 内容的淡入与轻微下滑只动 opacity / transform（合成器线程）。
 * 首次展开借 @starting-style 从 0fr 起步；收起过渡结束后才卸载内容，平时不常驻 DOM。
 */
function Collapse({
  open,
  children,
  className = '',
  bodyClassName = 'px-4 pb-4',
}: {
  open: boolean;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const [render, setRender] = useState(open);
  if (open && !render) setRender(true);
  if (!render) return null;
  return (
    <div
      className={`collapse-grid ${className}`}
      data-open={open || undefined}
      inert={!open}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && e.propertyName === 'grid-template-rows' && !open) setRender(false);
      }}
    >
      <div className="min-h-0 overflow-hidden">
        <div className={`collapse-body ${bodyClassName}`}>{children}</div>
      </div>
    </div>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          aria-pressed={value === c}
          onClick={() => onChange(c)}
          className={`size-9 rounded-full transition ${value === c ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-transparent' : ''}`}
          style={{ background: c }}
          aria-label={`颜色 ${c}`}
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
            ariaLabel="分类类型"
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
          className="glass-tile flex min-h-11 shrink-0 items-center gap-1 rounded-full px-3 py-2 text-xs font-medium text-accent transition-transform active:scale-95"
        >
          <Sparkles size={13} aria-hidden="true" /> 补全预设
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {categories
          .filter((c) => c.type === type)
          .map((c) => (
            <span key={c.id} className="flex items-center gap-1 rounded-full py-1 pr-1.5 pl-2.5 text-sm" style={{ background: c.color + '26' }}>
              {c.icon} {c.name}
              <button
                type="button"
                onClick={() => remove(c.id, c.name)}
                className="grid size-6 place-items-center rounded-full opacity-60 hover:bg-black/10 hover:opacity-100"
                aria-label={`删除分类 ${c.name}`}
              >
                <X size={12} aria-hidden="true" />
              </button>
            </span>
          ))}
      </div>
      <form onSubmit={add} className="space-y-2">
        <div className="flex gap-2">
          <input className="glass-input !w-16 text-center" aria-label="分类图标" placeholder="😀" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} required />
          <input className="glass-input" aria-label="分类名称" placeholder="分类名称" maxLength={6} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <button className="btn-primary grid size-12 shrink-0 place-items-center" aria-label="添加">
            <Plus size={20} />
          </button>
        </div>
        <ColorPicker value={form.color} onChange={(color) => setForm({ ...form, color })} />
      </form>
    </div>
  );
}

function CsvImporter({ onDone }: { onDone: () => void }) {
  const { categories, reloadCategories, refreshSession, bump, toast } = useStore();
  const [fileName, setFileName] = useState('');
  const [rawText, setRawText] = useState('');
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [mergeSynonyms, setMergeSynonyms] = useState(true);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const existingCatSet = useMemo(() => new Set(categories.map((c) => `${c.type}:${c.name}`)), [categories]);

  const parsed = useMemo<CsvParseResult | null>(
    () => (rawText.trim() ? parseCsvText(rawText, { mergeSynonyms, existingNames: existingCatSet }) : null),
    [rawText, mergeSynonyms, existingCatSet],
  );

  const newCatNames = useMemo(() => {
    if (!parsed) return [];
    const missing = new Set<string>();
    for (const r of parsed.rows) {
      if (!existingCatSet.has(`${r.type}:${r.categoryName}`)) missing.add(r.categoryName);
    }
    return [...missing];
  }, [parsed, existingCatSet]);

  const aliasEntries = useMemo(() => (parsed ? Object.entries(parsed.mergedAliases) : []), [parsed]);

  async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setPasteText('');
    try {
      const text = await decodeCsvFile(file);
      setRawText(text);
    } catch {
      toast('读取文件失败，请确认是有效的 CSV 文件');
      setRawText('');
    }
  }

  async function runImport() {
    if (!parsed || parsed.rows.length === 0 || importing) return;
    setImporting(true);
    let totalImported = 0;
    let totalDuplicates = 0;
    const CHUNK = 300;
    try {
      for (let i = 0; i < parsed.rows.length; i += CHUNK) {
        const batch = parsed.rows.slice(i, i + CHUNK);
        setProgress(`正在导入 ${Math.min(i + batch.length, parsed.rows.length)} / ${parsed.rows.length}…`);
        const res = await api<{ imported: number; duplicates: number; createdCategories: string[] }>(
          '/transactions/import',
          'POST',
          { items: batch },
        );
        totalImported += res.imported;
        totalDuplicates += res.duplicates;
      }
      await Promise.all([reloadCategories(), refreshSession()]);
      bump();
      toast(
        totalDuplicates > 0
          ? `导入完成：新增 ${totalImported} 笔，跳过重复 ${totalDuplicates} 笔 ✨`
          : `成功导入 ${totalImported} 笔账目 ✨`,
      );
      setRawText('');
      setFileName('');
      setPasteText('');
      if (inputRef.current) inputRef.current.value = '';
      onDone();
    } catch (err) {
      toast((err as Error).message || '导入失败，请稍后重试');
    } finally {
      setImporting(false);
      setProgress('');
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex gap-2">
        <label className="glass-tile flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl border-dashed px-3 py-3 text-sm font-medium text-accent transition-transform active:scale-98">
          <FileUp size={16} />
          <span className="truncate">{fileName || '选择 CSV / TSV 文件'}</span>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain,*/*"
            onChange={onPickFile}
            className="hidden"
          />
        </label>
        <button
          type="button"
          onClick={() => setPasteMode((v) => !v)}
          aria-pressed={pasteMode}
          className={`glass-tile min-h-11 shrink-0 rounded-2xl px-3 text-xs font-medium transition-colors active:scale-95 ${
            pasteMode ? 'text-accent ring-1 ring-accent/40' : 'text-muted'
          }`}
        >
          粘贴文本
        </button>
      </div>

      {pasteMode && (
        <textarea
          rows={4}
          aria-label="粘贴账单文本"
          value={pasteText}
          onChange={(e) => {
            const v = e.target.value;
            setPasteText(v);
            setFileName('');
            setRawText(v);
          }}
          placeholder="直接粘贴账单表格文本（支持逗号或制表符分隔）…"
          className="glass-input resize-none text-base leading-relaxed"
        />
      )}

      <p className="px-1 text-[11px] leading-relaxed text-muted">
        自动兼容 UTF-8 / UTF-16 / GBK 编码、逗号或制表符分隔，以及带前置说明行的账单文件；重复导入自动去重。
      </p>

      {parsed && (
        <div className="glass-tile space-y-2.5 rounded-2xl p-3 text-xs">
          {parsed.rows.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-fg">解析成功 {parsed.rows.length} 笔</span>
                <span className="num text-muted">
                  支 {parsed.expenseCount}笔 ¥{money(parsed.expenseTotal)}
                  {parsed.incomeCount > 0 && ` · 收 ${parsed.incomeCount}笔 ¥${money(parsed.incomeTotal)}`}
                </span>
              </div>

              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-black/4 px-2.5 py-2 dark:bg-white/6">
                <span className="text-[11px] font-medium">自动归并相近分类（如 蔬菜→买菜、亲友/礼物→人情）</span>
                <input
                  type="checkbox"
                  checked={mergeSynonyms}
                  onChange={(e) => setMergeSynonyms(e.target.checked)}
                  className="size-4 accent-[var(--accent)]"
                />
              </label>

              {aliasEntries.length > 0 && (
                <div className="rounded-xl bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-income">
                  已智能归并：{aliasEntries.map(([from, to]) => `${from}→${to}`).join('、')}
                </div>
              )}

              {newCatNames.length > 0 && (
                <div className="rounded-xl bg-accent/10 px-2.5 py-1.5 text-[11px] text-accent">
                  将自动创建新分类：{newCatNames.slice(0, 6).join('、')}
                  {newCatNames.length > 6 ? ` 等 ${newCatNames.length} 个` : ''}
                </div>
              )}

              <div className="space-y-1">
                {parsed.rows.slice(0, 3).map((r) => (
                  <div key={r.clientId} className="flex items-center justify-between gap-2 rounded-xl bg-black/4 px-2.5 py-1.5 dark:bg-white/6">
                    <span className="min-w-0 truncate">
                      <span className="num text-muted">{r.date}</span> · <span className="font-medium">{r.categoryName}</span>
                      {r.note && <span className="text-muted">（{r.note}）</span>}
                    </span>
                    <span className={`num shrink-0 font-semibold ${r.type === 'income' ? 'text-income' : ''}`}>
                      {r.type === 'income' ? '+' : '-'}¥{money(r.amount)}
                    </span>
                  </div>
                ))}
                {parsed.rows.length > 3 && (
                  <div className="text-center text-[11px] text-muted">… 共 {parsed.rows.length} 条记录</div>
                )}
              </div>

              {parsed.skipped > 0 && (
                <div className="text-[11px] text-amber-800 dark:text-amber-300">
                  已跳过 {parsed.skipped} 行（{parsed.errors.join('；')}）
                </div>
              )}

              <button type="button" onClick={runImport} disabled={importing} className="btn-primary h-10 w-full text-sm">
                {importing ? progress || '导入中…' : `确认导入 ${parsed.rows.length} 笔`}
              </button>
            </>
          ) : (
            <div className="text-expense">{parsed.errors[0] || '未解析出有效账目'}</div>
          )}
        </div>
      )}
    </div>
  );
}

export default function Me() {
  const { session, refreshSession, patchUser, logout, theme, toggleTheme, toast, bump, starmap, calm, setPrefs } = useStore();
  const [starmapMounted, setStarmapMounted] = useState(false);
  const [starmapOpen, setStarmapOpen] = useState(false);
  const [albumOpen, setAlbumOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [leaveMounted, setLeaveMounted] = useState(false);
  const closeLeave = useCallback(() => setLeaving(false), []);
  const navigate = useNavigate();
  const uid = session?.user.id ?? 0;
  const [albumCount, setAlbumCount] = useState(() => (readCachedAlbum(uid) ?? []).length);
  // 每次启动后第一次进「我的」时在后台同步一次画报册（顺带把老用户的往期画报自动补录进来）
  useEffect(() => {
    if (!uid || !navigator.onLine || albumSynced.has(uid)) return;
    albumSynced.add(uid);
    let alive = true;
    syncAlbum(uid, (list) => alive && setAlbumCount(list.length)).catch(() => albumSynced.delete(uid));
    return () => {
      alive = false;
    };
  }, [uid]);
  useEffect(() => {
    if (!albumOpen) setAlbumCount((readCachedAlbum(uid) ?? []).length);
  }, [albumOpen, uid]);
  const litStars = useMemo(() => new Set((starmap?.stars ?? []).map((s) => s.id)), [starmap]);
  const [open, setOpen] = useState<'' | 'profile' | 'privacy' | 'aurora' | 'cats' | 'import' | 'export' | 'password'>('');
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
    haptic('tap');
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
      toast('密码已修改，其他设备已退出登录');
    } catch (err) {
      toast((err as Error).message);
    }
  }

  async function leaveFamily() {
    try {
      await api('/family/leave', 'POST');
      setLeaving(false);
      await refreshSession();
      navigate('/', { replace: true });
    } catch (err) {
      toast((err as Error).message);
    }
  }

  return (
    <div className="stagger-children space-y-4">
      <PageTitle title="我的" subtitle="偏好与隐私" />

      <div className="animate-fade-up">
        <Card variant="hero" className="flex items-center gap-4 !p-5">
          <LightArcWatermark />
          <Avatar name={user.nickname} color={user.color} size={60} />
          <div className="relative min-w-0 flex-1">
            <div className="font-editorial text-[22px] leading-tight font-bold">{user.nickname}</div>
            <div className="mt-0.5 text-sm text-muted">@{user.username}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              setProfile({ nickname: user.nickname, color: user.color });
              toggle('profile');
            }}
            aria-expanded={open === 'profile'}
            className="glass-tile relative grid size-11 place-items-center rounded-full transition-transform active:scale-90"
            aria-label="编辑资料"
          >
            <Pencil size={16} aria-hidden="true" />
          </button>
        </Card>
      </div>

      {/* !mb-0 + 内层 pb-4：收起到 0 高时不残留列表间距，卸载前后零跳动 */}
      <Collapse open={open === 'profile'} className="!mb-0" bodyClassName="pb-4">
        <form onSubmit={saveProfile} className="glass space-y-3 rounded-3xl p-4">
          <input className="glass-input" aria-label="昵称" value={profile.nickname} maxLength={12} onChange={(e) => setProfile({ ...profile, nickname: e.target.value })} placeholder="昵称" />
          <div className="text-xs text-muted">头像颜色</div>
          <ColorPicker value={profile.color} onChange={(color) => setProfile({ ...profile, color })} />
          <button className="btn-primary h-11 w-full">保存</button>
        </form>
      </Collapse>

      {/* 「拾光星图」入口卡：连续光周与五个星座的点亮进度（静心模式下隐藏） */}
      {!calm && (
        <div className="animate-fade-up">
          <button
            type="button"
            onClick={() => {
              haptic('tap');
              setStarmapMounted(true);
              setStarmapOpen(true);
            }}
            className="glass flex w-full items-center justify-between gap-3 rounded-3xl p-4 text-left transition-transform active:scale-[0.99]"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-amber-500/12 ring-1 ring-amber-500/22">
                <StarGlyph color="#f5a32c" size={24} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold">拾光星图</div>
                <div className="num mt-0.5 truncate text-xs text-muted">
                  连续 {starmap?.light.run ?? 0} 个光周 · 已点亮 {litStars.size} / {STARS.length} 颗星
                </div>
                <div className="mt-1.5 flex items-center gap-2.5">
                  {CONSTELLATIONS.map((c) => {
                    const all = starsOf(c.id);
                    const n = all.filter((st) => litStars.has(st.id)).length;
                    return (
                      <span key={c.id} className="num flex items-center gap-0.5 text-[10px] text-muted" title={c.name}>
                        <StarGlyph color={c.color} size={9} lit={n > 0} />
                        {n}/{all.length}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
            <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-muted" />
          </button>
        </div>
      )}

      <div className="animate-fade-up">
        <div className="glass divide-y divide-black/5 overflow-hidden rounded-3xl dark:divide-white/5">
          {/* 画报册：每月收进来的藏书票排成一圈立体年轮 */}
          <Row
            icon={<BookOpen size={16} />}
            label="画报册"
            desc={albumCount ? `已收藏 ${albumCount} 个月的藏书票` : '把每个月的拾光画报收成一圈年轮'}
            onClick={() => {
              haptic('tap');
              setAlbumOpen(true);
            }}
          />
          <div>
            <Row
              icon={vis === 'private' ? <Shield size={16} /> : vis === 'total' ? <EyeOff size={16} /> : <Eye size={16} />}
              label="账本隐私设置"
              desc={VISIBILITY_META[vis].desc}
              ariaExpanded={open === 'privacy'}
              onClick={() => toggle('privacy')}
              right={
                <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-accent">
                  {VISIBILITY_META[vis].label}
                  <ChevronRight size={15} aria-hidden="true" className={`transition-transform ${open === 'privacy' ? 'rotate-90' : ''}`} />
                </span>
              }
            />
            <Collapse open={open === 'privacy'}>
              <div className="space-y-2">
                <div role="tablist" aria-label="账本隐私模式" className="glass-tile grid grid-cols-3 gap-1 rounded-full p-1">
                  {(['details', 'total', 'private'] as Visibility[]).map((v) => {
                    const active = vis === v;
                    return (
                      <button
                        key={v}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setVisibility(v)}
                        className={`min-h-11 rounded-full py-2 text-xs font-medium transition-colors duration-150 active:scale-95 ${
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
            role="switch"
            ariaChecked={theme === 'dark'}
            onClick={(e) => toggleTheme(e.detail > 0 ? { x: e.clientX, y: e.clientY } : undefined)}
            right={
              <span aria-hidden="true" className={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${theme === 'dark' ? 'bg-accent' : 'bg-black/15'}`}>
                {/* 旋钮用 transform 过渡（合成器线程），不再做 layout 动画 */}
                <span className={`theme-knob size-5 rounded-full bg-white shadow ${theme === 'dark' ? 'translate-x-5' : ''}`} />
              </span>
            }
          />
          <Row
            icon={<Leaf size={16} />}
            label="静心模式"
            desc="隐藏光谱、星图、流星、周复盘、月相与所有特效，只安静记账"
            role="switch"
            ariaChecked={calm}
            onClick={() => {
              haptic('tap');
              void setPrefs({ calmMode: !calm });
              toast(calm ? '已退出静心模式，星图与光影回来了' : '已开启静心模式，只保留记账本身');
            }}
            right={
              <span aria-hidden="true" className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition ${calm ? 'bg-accent' : 'bg-black/15'}`}>
                <span className={`theme-knob size-5 rounded-full bg-white shadow ${calm ? 'translate-x-5' : ''}`} />
              </span>
            }
          />
          {!calm && (
            <div>
              <Row
                icon={<Palette size={16} />}
                label="极光主题"
                desc="集齐一个星座，解锁一套总览卡极光"
                ariaExpanded={open === 'aurora'}
                onClick={() => toggle('aurora')}
                right={
                  <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-accent">
                    {AURORA_MAP.get(user.aurora ?? '')?.name ?? '晨曦'}
                    <ChevronRight size={15} aria-hidden="true" className={`transition-transform ${open === 'aurora' ? 'rotate-90' : ''}`} />
                  </span>
                }
              />
              <Collapse open={open === 'aurora'}>
                <div role="radiogroup" aria-label="极光主题" className="grid grid-cols-3 gap-2">
                  {AURORAS.map((a) => {
                    const spec = a.id ? CONSTELLATION_MAP.get(a.id) : undefined;
                    const unlocked = !a.id || starsOf(a.id).every((st) => litStars.has(st.id));
                    const active = (user.aurora ?? '') === a.id;
                    return (
                      <button
                        key={a.id || 'dawn'}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        aria-disabled={!unlocked}
                        onClick={() => {
                          if (!unlocked) {
                            toast(`集齐${spec?.name ?? ''}后解锁「${a.name}」`);
                            return;
                          }
                          if (!active) void setPrefs({ aurora: a.id });
                        }}
                        className={`aurora-tile relative flex flex-col items-center gap-1.5 rounded-2xl px-2 pt-3 pb-2.5 text-xs transition-transform active:scale-95 ${
                          active ? 'ring-2 ring-accent' : 'ring-1 ring-black/[0.06] dark:ring-white/[0.08]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`aurora-swatch grid size-11 place-items-center rounded-full ${unlocked ? '' : 'opacity-35 grayscale'}`}
                          style={{ background: `radial-gradient(circle at 30% 30%, #fff8 0%, transparent 40%), linear-gradient(140deg, ${a.a}, ${a.b})` }}
                        >
                          {!unlocked && <Lock size={14} className="text-white drop-shadow" />}
                          {active && <Check size={16} strokeWidth={3} className="text-white drop-shadow" />}
                        </span>
                        <span className={`font-semibold ${unlocked ? '' : 'text-muted'}`}>{a.name}</span>
                        <span className="text-[11px] leading-tight text-muted">{spec ? (unlocked ? spec.name : `集齐${spec.name}`) : '默认'}</span>
                      </button>
                    );
                  })}
                </div>
              </Collapse>
            </div>
          )}
          <div>
            <Row icon={<Tags size={16} />} label="分类管理" ariaExpanded={open === 'cats'} onClick={() => toggle('cats')} />
            <Collapse open={open === 'cats'}>
              <CategoryManager />
            </Collapse>
          </div>
          <div>
            <Row icon={<Upload size={16} />} label="导入账单 (CSV)" ariaExpanded={open === 'import'} onClick={() => toggle('import')} />
            <Collapse open={open === 'import'}>
              <CsvImporter onDone={() => setOpen('')} />
            </Collapse>
          </div>
          <div>
            <Row icon={<Download size={16} />} label="导出账单 (CSV)" ariaExpanded={open === 'export'} onClick={() => toggle('export')} />
            <Collapse open={open === 'export'}>
              <div className="flex gap-2">
                <select className="glass-input" aria-label="导出年份" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                  {Array.from({ length: 5 }, (_, i) => thisYear - i).map((y) => (
                    <option key={y} value={y}>
                      {y} 年
                    </option>
                  ))}
                </select>
                <a href={`/api/export?year=${year}`} className="btn-primary flex min-h-11 shrink-0 items-center px-5 text-sm">
                  下载
                </a>
              </div>
            </Collapse>
          </div>
          <div>
            <Row icon={<KeyRound size={16} />} label="修改密码" ariaExpanded={open === 'password'} onClick={() => toggle('password')} />
            <Collapse open={open === 'password'}>
              <form onSubmit={changePassword} className="space-y-2">
                <input
                  className="glass-input"
                  aria-label="原密码"
                  type="password"
                  autoComplete="current-password"
                  placeholder="原密码"
                  value={pw.oldPassword}
                  onChange={(e) => setPw({ ...pw, oldPassword: e.target.value })}
                  required
                />
                <input
                  className="glass-input"
                  aria-label="新密码"
                  type="password"
                  autoComplete="new-password"
                  placeholder="新密码（至少 8 位）"
                  value={pw.newPassword}
                  onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
                  required
                />
                <button className="btn-primary h-11 w-full">确认修改</button>
              </form>
            </Collapse>
          </div>
          {session?.user.role === 'member' && (
            <Row
              icon={<DoorOpen size={16} />}
              label="退出家庭"
              desc={session.family.name}
              onClick={() => {
                setLeaveMounted(true);
                setLeaving(true);
              }}
            />
          )}
          <Row icon={<LogOut size={16} />} label="退出登录" onClick={() => confirm('确定退出登录吗？') && logout()} right={<span />} />
        </div>
      </div>

      <p className="pt-2 text-center text-xs text-muted">拾光记账 v0.1 · 拾起生活每一束光</p>

      {starmapMounted && (
        <Suspense fallback={null}>
          <StarmapSheet open={starmapOpen} onClose={() => setStarmapOpen(false)} />
        </Suspense>
      )}
      {albumOpen && (
        <Suspense fallback={null}>
          <PosterAlbumSheet open={albumOpen} onClose={() => setAlbumOpen(false)} />
        </Suspense>
      )}
      {leaveMounted && session && (
        <Suspense fallback={null}>
          <MoveOutSheet
            target={leaving ? { id: session.user.id, nickname: session.user.nickname, color: session.user.color } : null}
            self
            familyName={session.family.name}
            onClose={closeLeave}
            onConfirm={leaveFamily}
          />
        </Suspense>
      )}
    </div>
  );
}
