import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useDragControls } from 'motion/react';
import { CalendarDays, Delete, Trash2, X } from 'lucide-react';
import { useStore } from '../store';
import { api, ApiError } from '../api';
import { genClientId } from '../lib/offline';
import { money, shortDay, today } from '../lib/format';
import { Segmented } from './ui';
import type { TxType } from '../types';

const KEYS = ['7', '8', '9', 'del', '4', '5', '6', '+', '1', '2', '3', '-', '.', '0'];

/** "12.5+3-1" -> 分 */
function evaluate(expr: string) {
  const parts = expr.match(/[+-]?[^+-]+/g) ?? [];
  return parts.reduce((sum, p) => sum + Math.round((parseFloat(p) || 0) * 100), 0);
}

function centsToExpr(c: number) {
  return c <= 0 ? '' : (c / 100).toFixed(2).replace(/\.?0+$/, '');
}

function nextExpr(e: string, k: string) {
  if (k === 'del') return e.slice(0, -1);
  const seg = e.split(/[+-]/).pop() ?? '';
  if (k === '+' || k === '-') {
    if (!e) return e;
    const last = e.slice(-1);
    if (last === '+' || last === '-' || last === '.') return e.slice(0, -1) + k;
    return e + k;
  }
  if (k === '.') return seg.includes('.') ? e : e + (seg === '' ? '0.' : '.');
  if (seg.includes('.') && seg.split('.')[1].length >= 2) return e;
  if (seg === '0') return e.slice(0, -1) + k;
  if (seg.replace('.', '').length >= 8) return e;
  return e + k;
}

export default function EntrySheet() {
  const { entry, closeEntry, categories, toast, bump, session, online, enqueueTx } = useStore();
  const editing = entry.tx;
  const [type, setType] = useState<TxType>('expense');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [expr, setExpr] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(today());
  const [busy, setBusy] = useState(false);
  const drag = useDragControls();

  useEffect(() => {
    if (!entry.open) return;
    const tx = entry.tx;
    const t = tx?.type ?? 'expense';
    setType(t);
    setCategoryId(tx?.categoryId ?? categories.find((c) => c.type === t)?.id ?? null);
    setExpr(tx ? centsToExpr(tx.amount) : '');
    setNote(tx?.note ?? '');
    setDate(tx?.date ?? today());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.open, entry.tx]);

  const cats = useMemo(() => categories.filter((c) => c.type === type), [categories, type]);
  const selected = categories.find((c) => c.id === categoryId);
  const hasOp = /[+-]/.test(expr);
  const cents = evaluate(expr);

  const switchType = (t: TxType) => {
    setType(t);
    setCategoryId(categories.find((c) => c.type === t)?.id ?? null);
  };

  const press = (k: string) => {
    navigator.vibrate?.(8);
    setExpr((e) => nextExpr(e, k));
  };

  async function submit() {
    if (busy) return;
    if (hasOp) {
      setExpr(centsToExpr(cents));
      return;
    }
    if (cents <= 0) return toast('请输入金额');
    if (!categoryId || !selected) return toast('请选择分类');

    if (editing) {
      if (!online) return toast('离线暂不支持修改已同步账目，联网后再试');
      setBusy(true);
      try {
        await api(`/transactions/${editing.id}`, 'PUT', { type, amount: cents, categoryId, note, date });
        toast('已更新 ✨');
        bump();
        closeEntry();
      } catch (e) {
        toast((e as Error).message);
      } finally {
        setBusy(false);
      }
      return;
    }

    const clientId = genClientId();
    const saveOffline = (msg: string) => {
      if (!session) return;
      enqueueTx({
        clientId,
        familyId: session.family.id,
        userId: session.user.id,
        type,
        amount: cents,
        categoryId,
        categoryName: selected.name,
        categoryIcon: selected.icon,
        categoryColor: selected.color,
        note: note.trim(),
        date,
        createdAt: Date.now(),
      });
      toast(msg);
      closeEntry();
    };

    if (!online) {
      saveOffline('已离线暂存，联网后自动同步 ☁️');
      return;
    }

    setBusy(true);
    try {
      await api('/transactions', 'POST', { type, amount: cents, categoryId, note, date, clientId });
      toast('记好啦 ✨');
      bump();
      closeEntry();
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) {
        saveOffline('网络波动，已暂存本地，稍后自动同步 ☁️');
      } else {
        toast((e as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!editing || !confirm('确定删除这笔账吗？')) return;
    try {
      await api(`/transactions/${editing.id}`, 'DELETE');
      toast('已删除');
      bump();
      closeEntry();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  // 桌面端键盘输入
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    if (!entry.open) return;
    const onKey = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement)?.tagName === 'INPUT') {
        if (ev.key === 'Enter') submitRef.current();
        return;
      }
      if (/^[0-9.+-]$/.test(ev.key)) press(ev.key);
      else if (ev.key === 'Backspace') press('del');
      else if (ev.key === 'Enter' || ev.key === '=') submitRef.current();
      else if (ev.key === 'Escape') closeEntry();
      else return;
      ev.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry.open]);

  const accent = type === 'expense' ? 'text-expense' : 'text-income';

  return (
    <AnimatePresence>
      {entry.open && (
        <>
          <motion.div
            key="backdrop"
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeEntry}
          />
          <motion.div
            key="sheet"
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) closeEntry();
            }}
          >
            <div className="glass glass-strong rounded-t-[32px] px-4 pt-1 pb-safe">
              <div className="flex cursor-grab touch-none justify-center py-2.5" onPointerDown={(e) => drag.start(e)}>
                <div className="h-1.5 w-10 rounded-full bg-current opacity-20" />
              </div>

              <div className="mb-3 flex items-center justify-between gap-3">
                <button onClick={closeEntry} className="glass grid size-9 place-items-center rounded-full" aria-label="关闭">
                  <X size={18} />
                </button>
                <div className="w-44">
                  <Segmented
                    layoutId="entry-type"
                    value={type}
                    onChange={switchType}
                    options={[
                      { value: 'expense', label: '支出' },
                      { value: 'income', label: '收入' },
                    ]}
                  />
                </div>
                {editing ? (
                  <button onClick={remove} className="glass grid size-9 place-items-center rounded-full text-expense" aria-label="删除">
                    <Trash2 size={17} />
                  </button>
                ) : (
                  <div className="size-9" />
                )}
              </div>

              <div className="no-scrollbar grid max-h-[28vh] grid-cols-5 gap-1.5 overflow-y-auto pb-1">
                {cats.map((c) => {
                  const active = c.id === categoryId;
                  return (
                    <motion.button
                      key={c.id}
                      whileTap={{ scale: 0.88 }}
                      onClick={() => setCategoryId(c.id)}
                      className="flex flex-col items-center gap-1 rounded-2xl py-1.5"
                    >
                      <span
                        className="grid size-11 place-items-center rounded-2xl text-xl transition-all duration-200"
                        style={{
                          background: active ? c.color : c.color + '26',
                          boxShadow: active ? `0 8px 20px -6px ${c.color}` : undefined,
                          transform: active ? 'scale(1.08)' : undefined,
                        }}
                      >
                        {c.icon}
                      </span>
                      <span className={`text-[11px] ${active ? 'font-semibold' : 'text-muted'}`}>{c.name}</span>
                    </motion.button>
                  );
                })}
              </div>

              <div className="glass mt-2 flex items-end justify-between gap-3 rounded-2xl px-4 py-3">
                <div className="min-w-0 pb-1 text-xs text-muted">
                  {selected ? `${selected.icon} ${selected.name}` : '选择分类'}
                  {hasOp && <div className="num mt-0.5 truncate">{expr.replace(/-/g, '−')}</div>}
                </div>
                <motion.div key={expr} initial={{ scale: 0.96 }} animate={{ scale: 1 }} className={`num text-3xl font-bold ${accent}`}>
                  <span className="mr-0.5 text-lg">¥</span>
                  {hasOp ? money(cents) : expr || '0.00'}
                </motion.div>
              </div>

              <div className="mt-2 flex gap-2">
                <label className="glass relative flex shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm">
                  <CalendarDays size={15} className="text-accent" />
                  {shortDay(date)}
                  <input
                    type="date"
                    value={date}
                    max={today()}
                    onChange={(e) => e.target.value && setDate(e.target.value)}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker();
                      } catch {
                        /* 不支持则使用默认行为 */
                      }
                    }}
                    className="absolute inset-0 opacity-0"
                  />
                </label>
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={60} placeholder="添加备注…" className="glass-input !py-2 text-sm" />
              </div>

              <div className="mt-3 grid grid-cols-4 gap-2">
                {KEYS.map((k) => (
                  <motion.button
                    key={k}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => press(k)}
                    className="glass num grid h-12 place-items-center rounded-2xl text-xl font-medium"
                  >
                    {k === 'del' ? <Delete size={20} /> : k === '-' ? '−' : k}
                  </motion.button>
                ))}
                <motion.button whileTap={{ scale: 0.95 }} onClick={submit} disabled={busy} className="btn-primary col-span-2 h-12 text-base">
                  {hasOp ? '=' : busy ? '保存中…' : editing ? '保存' : '完成'}
                </motion.button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
