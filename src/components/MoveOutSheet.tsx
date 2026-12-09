import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, m } from 'motion/react';
import { api } from '../api';
import { Avatar } from './ui';
import { haptic } from '../lib/haptics';

const HOLD_MS = 1000;

/** 长按 1 秒确认：进度走满才执行，中途松手取消；键盘回车 / 空格直接执行（与画报收藏同款手势） */
function HoldConfirm({ label, busy, onDone }: { label: string; busy: boolean; onDone: () => void }) {
  const fillRef = useRef<HTMLSpanElement>(null);
  const anim = useRef<Animation | null>(null);
  const [hint, setHint] = useState(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const start = () => {
    if (busy || anim.current || !fillRef.current) return;
    haptic('tap');
    setHint(false);
    const a = fillRef.current.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: HOLD_MS, easing: 'linear', fill: 'forwards' });
    anim.current = a;
    a.finished.then(
      () => {
        anim.current = null;
        a.cancel();
        haptic('success');
        doneRef.current();
      },
      () => {},
    );
  };
  const stop = () => {
    const a = anim.current;
    if (!a) return;
    anim.current = null;
    a.cancel();
    setHint(true);
  };
  useEffect(() => () => anim.current?.cancel(), []);

  return (
    <>
      <button
        type="button"
        disabled={busy}
        onPointerDown={(e) => {
          if (e.isPrimary && e.button === 0) start();
        }}
        onPointerUp={stop}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          if (e.detail === 0) doneRef.current();
        }}
        className="relative flex h-12 w-full touch-none items-center justify-center overflow-hidden rounded-2xl bg-rose-600 font-semibold text-white select-none disabled:opacity-60"
      >
        <span ref={fillRef} aria-hidden="true" className="absolute inset-0 origin-left scale-x-0 bg-rose-900/45" />
        <span className="relative">{busy ? '正在处理…' : label}</span>
      </button>
      <p aria-live="polite" className="mt-2 h-4 text-center text-xs text-rose-600 dark:text-rose-300">
        {hint && !busy ? '需要按住不放，直到进度走满' : ''}
      </p>
    </>
  );
}

export interface MoveOutTarget {
  id: number;
  nickname: string;
  color: string;
}

/**
 * 移出成员（户主视角，第三人称）/ 退出家庭（本人视角，第一人称）的确认弹层。
 * 账跟人走：对方记的账随对方转到对方自己的新账本。
 */
export default function MoveOutSheet({
  target,
  self,
  familyName,
  onClose,
  onConfirm,
}: {
  target: MoveOutTarget | null;
  /** true = 本人退出家庭 */
  self: boolean;
  familyName: string;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [count, setCount] = useState<number | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const id = target?.id;

  useEffect(() => {
    if (id === undefined) return;
    setCount(undefined);
    setBusy(false);
    let alive = true;
    api<{ count: number | null }>(`/family/members/${id}/tx-count`)
      .then((r) => alive && setCount(r.count))
      .catch(() => alive && setCount(null));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    panelRef.current?.focus();
    return () => {
      alive = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [id, onClose]);

  async function confirm() {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  }

  const ta = self ? '我' : 'TA';
  const counted = typeof count === 'number' ? `的 ${count} 笔账` : '的账';
  const none = count === 0;
  const title = self ? `退出「${familyName}」？` : `把${target?.nickname ?? ''}移出家庭？`;
  const items = self
    ? [
        ['🚪', `我会立即看不到「${familyName}」的任何账目`],
        ['📦', none ? '我会得到一个只有自己的新账本，分类一起带过去' : `我记${counted}会跟我转到我自己的新账本，分类一起带过去`],
        ['🔑', '账号和密码不变，退出后照常登录、照常记账'],
      ]
    : [
        ['🚪', `${target?.nickname ?? ''}立即看不到这个家庭的任何账目，邀请码也对 TA 失效`],
        ['📦', none ? 'TA 还没记过账，会得到一个只有 TA 自己的新账本' : `TA 记${counted}会随 TA 转到 TA 自己的新账本，家庭统计里不再包含这些账`],
        ['🔑', `TA 的账号和密码不受影响，TA 仍可以登录`],
      ];

  return createPortal(
    <AnimatePresence>
      {target && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <m.div
            className="absolute inset-0 bg-black/45"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !busy && onClose()}
          />
          <m.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="move-out-title"
            tabIndex={-1}
            className="glass glass-strong relative w-full max-w-md rounded-t-[28px] px-5 pt-3 pb-safe outline-none"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
          >
            <div aria-hidden="true" className="mx-auto mb-4 h-1 w-10 rounded-full bg-current opacity-15" />
            <div className="flex items-center gap-3">
              <Avatar name={target.nickname} color={target.color} size={44} />
              <h2 id="move-out-title" className="font-editorial text-xl font-bold">
                {title}
              </h2>
            </div>
            <ul className="mt-4 space-y-3 text-sm">
              {items.map(([icon, text]) => (
                <li key={icon} className="flex gap-3">
                  <span aria-hidden="true" className="shrink-0">
                    {icon}
                  </span>
                  <span>{text}</span>
                </li>
              ))}
            </ul>
            <div className="mt-5">
              <HoldConfirm label={self ? '长按 1 秒，退出家庭' : '长按 1 秒，移出家庭'} busy={busy || count === undefined} onDone={confirm} />
            </div>
            <p className="pb-4 text-center text-xs text-muted">
              这个操作不能撤销；之后想{self ? '回来，需要另注册账号重新申请' : `让 ${ta} 回来，${ta} 需要另注册账号重新申请`}
            </p>
          </m.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
