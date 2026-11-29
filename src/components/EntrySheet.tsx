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
  const { entry, closeEntry, categories, toast, celebrate, bump, session, online, enqueueTx } = useStore();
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
    navigator.vibrate?.(6);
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
        celebrate({ icon: selected.icon, color: selected.color, type, amount: cents });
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
    const saveOffline = () => {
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
      celebrate({ icon: selected.icon, color: selected.color, type, amount: cents, offline: true });
      closeEntry();
    };

    if (!online) {
      saveOffline();
      return;
    }

    setBusy(true);
    try {
      await api('/transactions', 'POST', { type, amount: cents, categoryId, note, date, clientId });
      celebrate({ icon: selected.icon, color: selected.color, type, amount: cents });
      bump();
      closeEntry();
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) {
        saveOffline();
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
            className="fixed inset-0 z-40 bg-black/32"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeEntry}
          />
          <motion.div
            key="sheet"
            className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-md"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 34, stiffness: 360, mass: 0.85 }}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 110 || info.velocity.y > 550) closeEntry();
            }}
          >
            <div className="glass-strong rounded-t-[30px] px-4 pt-1 pb-safe shadow-[0_-12px_40px_-10px_rgba(0,0,0,0.22)]">
              {/* 顶部拖拽指示条 */}
              <div className="flex cursor-grab touch-none justify-center py-2" onPointerDown={(e) => drag.start(e)}>
                <div className="h-1 w-9 rounded-full bg-current opacity-20" />
              </div>

              {/* 顶栏 */}
              <div className="mb-3 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={closeEntry}
                  className="glass-tile grid size-9 place-items-center rounded-full transition-transform active:scale-90"
                  aria-label="关闭"
                >
                  <X size={17} />
                </button>
                <div className="w-44">
                  <Segmented
                    layoutId="entry-type"
                    surface="tile"
                    value={type}
                    onChange={switchType}
                    options={[
                      { value: 'expense', label: '支出' },
                      { value: 'income', label: '收入' },
                    ]}
                  />
                </div>
                {editing ? (
                  <button
                    type="button"
                    onClick={remove}
                    className="glass-tile grid size-9 place-items-center rounded-full text-expense transition-transform active:scale-90"
                    aria-label="删除"
                  >
                    <Trash2 size={16} />
                  </button>
                ) : (
                  <div className="size-9" />
                )}
              </div>

              {/* 分类图标网格（无嵌套 backdrop-filter，丝滑滚动） */}
              <div className="no-scrollbar fade-mask-b grid max-h-[27vh] grid-cols-5 gap-y-1.5 overflow-y-auto pb-3">
                {cats.map((c) => {
                  const active = c.id === categoryId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        navigator.vibrate?.(5);
                        setCategoryId(c.id);
                      }}
                      className="flex flex-col items-center gap-1 rounded-2xl py-1 transition-transform duration-150 active:scale-90"
                    >
                      <span
                        className="grid size-11 place-items-center rounded-[16px] text-xl transition-all duration-200"
                        style={{
                          background: active ? c.color : c.color + '24',
                          boxShadow: active ? `0 8px 18px -5px ${c.color}aa` : undefined,
                          transform: active ? 'scale(1.1) translateY(-1px)' : 'scale(1)',
                        }}
                      >
                        {c.icon}
                      </span>
                      <span className={`text-[11px] transition-colors ${active ? 'font-semibold text-fg' : 'text-muted'}`}>
                        {c.name}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 金额预览条（平滑切换分类徽章，打字零抖动） */}
              <div className="glass-tile mt-1 flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <AnimatePresence mode="popLayout" initial={false}>
                    {selected && (
                      <motion.span
                        key={selected.id}
                        initial={{ scale: 0.7, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.7, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 460, damping: 28 }}
                        className="grid size-8 shrink-0 place-items-center rounded-xl text-base"
                        style={{ background: selected.color + '28' }}
                      >
                        {selected.icon}
                      </motion.span>
                    )}
                  </AnimatePresence>
                  <div className="min-w-0 leading-tight">
                    <div className="truncate text-xs font-medium">{selected ? selected.name : '选择分类'}</div>
                    {hasOp && <div className="num mt-0.5 truncate text-[11px] text-muted">{expr.replace(/-/g, '−')}</div>}
                  </div>
                </div>
                <div className={`num shrink-0 text-[28px] font-bold leading-none ${accent}`}>
                  <span className="mr-0.5 text-base font-semibold">¥</span>
                  {hasOp ? money(cents) : expr || '0.00'}
                </div>
              </div>

              {/* 日期与备注 */}
              <div className="mt-2 flex gap-2">
                <label className="glass-tile relative flex shrink-0 items-center gap-1.5 rounded-[14px] px-3 text-xs font-medium">
                  <CalendarDays size={14} className="text-accent" />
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
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={60}
                  placeholder="添加备注…"
                  className="glass-input !py-2 text-sm"
                />
              </div>

              {/* 轻量极速数字键盘（无嵌套 blur，60/120fps 跟手回弹） */}
              <div className="mt-2.5 grid grid-cols-4 gap-2">
                {KEYS.map((k) => {
                  const isOp = k === '+' || k === '-' || k === 'del';
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => press(k)}
                      className={`glass-tile num grid h-[46px] place-items-center rounded-[15px] text-lg font-semibold transition-transform duration-100 active:scale-92 ${
                        isOp ? 'text-accent' : ''
                      }`}
                    >
                      {k === 'del' ? <Delete size={19} /> : k === '-' ? '−' : k}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={submit}
                  disabled={busy}
                  className="btn-primary col-span-2 h-[46px] rounded-[15px] text-base"
                >
                  {hasOp ? '=' : busy ? '保存中…' : editing ? '保存修改' : '完成'}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
