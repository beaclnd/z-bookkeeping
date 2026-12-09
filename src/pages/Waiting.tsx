import { useEffect, useState } from 'react';
import { Check, LoaderCircle, RefreshCw } from 'lucide-react';
import { useStore } from '../store';
import { Card } from '../components/ui';
import { finishBootWeave, signalPageReady } from '../lib/boot';

function dateCn(unixSec: number) {
  const d = new Date(unixSec * 1000);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

/** 已用邀请码注册、等户主同意时只显示这一页：看不到任何家庭数据。回到前台或每 30 秒自动刷新一次状态 */
export default function Waiting() {
  const { joinRequest, refreshSession, withdrawRequest, logout, toast } = useStore();
  const [busy, setBusy] = useState<'' | 'refresh' | 'withdraw'>('');

  useEffect(() => {
    signalPageReady();
    finishBootWeave();
  }, []);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) refreshSession();
    };
    const id = window.setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refreshSession]);

  if (!joinRequest) return null;
  const { familyName, ownerNickname, username, expiresAt } = joinRequest;
  const owner = ownerNickname ? `户主${ownerNickname}` : '户主';

  async function refresh() {
    setBusy('refresh');
    await refreshSession();
    setBusy('');
  }

  async function withdraw() {
    if (!confirm(`撤回后这个账号会被删除，确定撤回加入「${familyName}」的申请吗？`)) return;
    setBusy('withdraw');
    try {
      await withdrawRequest();
      toast('已撤回申请');
    } catch (e) {
      toast((e as Error).message);
      setBusy('');
    }
  }

  return (
    <main className="mx-auto flex min-h-lvh max-w-md flex-col justify-center px-5 pt-safe pb-safe">
      <div className="animate-fade-up text-center">
        <div
          aria-hidden="true"
          className="mx-auto grid size-[76px] place-items-center rounded-full text-3xl shadow-[0_14px_30px_-12px_rgba(160,100,20,0.55),inset_0_2px_0_rgba(255,255,255,0.7)]"
          style={{ background: 'radial-gradient(circle at 35% 30%, #fff6dc, #f3d79c 55%, #d9a650)' }}
        >
          ✉️
        </div>
        <h1 className="font-editorial mt-5 text-2xl font-bold">已向「{familyName}」递上门帖</h1>
        <p className="mt-2 text-sm text-muted">等{owner}同意后，就能和家人一起记账了</p>
      </div>

      <div className="animate-fade-up mt-6">
        <Card className="!p-5">
          <ol className="space-y-4 text-sm">
            <li className="flex items-start gap-3">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                <Check size={15} strokeWidth={3} />
              </span>
              <div className="pt-1">
                账号已创建 <span className="text-muted">· @{username}</span>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-accent text-xs font-bold text-white shadow-[0_0_0_4px_rgba(122,48,198,0.15)]">
                2
              </span>
              <div className="pt-1">
                <div className="font-semibold">等待户主确认</div>
                <div className="mt-0.5 text-xs text-muted">可以直接告诉{owner}你已提交申请</div>
              </div>
            </li>
            <li className="flex items-start gap-3 opacity-45">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full border border-current/30 text-xs font-bold">
                3
              </span>
              <div className="pt-1">加入家庭，开始记账</div>
            </li>
          </ol>
        </Card>
      </div>

      <div className="animate-fade-up mt-6 space-y-2">
        <button type="button" onClick={refresh} disabled={busy !== ''} className="btn-primary flex h-12 w-full items-center justify-center gap-2 font-semibold">
          {busy === 'refresh' ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <RefreshCw size={16} aria-hidden="true" />}
          刷新状态
        </button>
        <div className="flex justify-center gap-2 text-sm">
          <button type="button" onClick={withdraw} disabled={busy !== ''} className="min-h-11 rounded-full px-4 text-muted transition-colors hover:text-fg">
            撤回申请
          </button>
          <span aria-hidden="true" className="self-center text-muted">·</span>
          <button type="button" onClick={() => logout()} disabled={busy !== ''} className="min-h-11 rounded-full px-4 text-muted transition-colors hover:text-fg">
            退出登录
          </button>
        </div>
        <p className="text-center text-xs text-muted">申请在 {dateCn(expiresAt)}前没被处理会自动作废</p>
      </div>
    </main>
  );
}
