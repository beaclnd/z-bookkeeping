import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { api } from '../api';
import { useStore } from '../store';
import { Segmented } from '../components/ui';

export default function Login() {
  const [params] = useSearchParams();
  const invite = params.get('invite') ?? '';
  const { refreshSession, toast } = useStore();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>(invite ? 'register' : 'login');
  const [familyMode, setFamilyMode] = useState<'create' | 'join'>(invite ? 'join' : 'create');
  const [requireCreatePasscode, setRequireCreatePasscode] = useState(false);
  const [form, setForm] = useState({ username: '', password: '', nickname: '', familyName: '', createPasscode: '', inviteCode: invite });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ requireCreatePasscode: boolean }>('/auth/config')
      .then((cfg) => setRequireCreatePasscode(Boolean(cfg.requireCreatePasscode)))
      .catch(() => {});
  }, []);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        await api('/auth/login', 'POST', { username: form.username, password: form.password });
      } else {
        await api('/auth/register', 'POST', {
          username: form.username,
          password: form.password,
          nickname: form.nickname,
          ...(familyMode === 'join'
            ? { inviteCode: form.inviteCode }
            : { familyName: form.familyName, ...(requireCreatePasscode ? { createPasscode: form.createPasscode } : {}) }),
        });
      }
      await refreshSession();
      navigate('/', { replace: true });
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-7 text-center">
        <div
          className="relative mx-auto mb-4 grid size-18 place-items-center overflow-hidden rounded-[22px] shadow-[0_14px_34px_-8px_rgba(139,92,246,0.55)]"
          style={{
            background: 'linear-gradient(135deg, #8b5cf6 0%, #d946ef 55%, #fb7185 100%)',
            border: '1px solid rgba(255,255,255,0.42)',
          }}
        >
          <div
            className="animate-shimmer pointer-events-none absolute inset-y-0 w-8"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.38), transparent)' }}
          />
          <svg viewBox="0 0 64 64" className="relative size-11">
            <circle cx="32" cy="32" r="22" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.78)" strokeWidth="2.4" />
            <path
              d="M23 20 L32 32 L41 20 M32 32 L32 45 M24 35 L40 35 M24 41 L40 41"
              fill="none"
              stroke="#ffffff"
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <h1 className="text-gradient text-3xl font-extrabold tracking-tight">拾光记账</h1>
        <p className="mt-2 text-sm text-muted">拾起生活每一束光 · 从容记录每一笔收支</p>
      </motion.div>

      <motion.form
        onSubmit={submit}
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.08 }}
        className="glass space-y-3 rounded-[28px] p-5"
      >
        <Segmented
          layoutId="auth-mode"
          surface="tile"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'login', label: '登录' },
            { value: 'register', label: '注册' },
          ]}
        />

        <input
          className="glass-input"
          aria-label="用户名"
          placeholder="用户名（支持中文/字母/数字）"
          autoComplete="username"
          maxLength={20}
          value={form.username}
          onChange={set('username')}
          required
        />
        <input
          className="glass-input"
          aria-label="密码"
          type="password"
          placeholder="密码（至少 6 位）"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={form.password}
          onChange={set('password')}
          required
        />

        <AnimatePresence initial={false}>
          {mode === 'register' && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="space-y-3 overflow-hidden">
              <input className="glass-input" aria-label="昵称" placeholder="昵称（家人看到的名字）" value={form.nickname} onChange={set('nickname')} required maxLength={12} />
              <Segmented
                layoutId="family-mode"
                surface="tile"
                value={familyMode}
                onChange={setFamilyMode}
                options={[
                  { value: 'create', label: '创建家庭' },
                  { value: 'join', label: '加入家庭' },
                ]}
              />
              {familyMode === 'create' ? (
                <>
                  <input className="glass-input" aria-label="家庭名称" placeholder="家庭名称，如：温馨小家" value={form.familyName} onChange={set('familyName')} required maxLength={20} />
                  {requireCreatePasscode && (
                    <input
                      className="glass-input"
                      aria-label="建家口令"
                      type="password"
                      placeholder="建家口令（防止陌生人创建家庭）"
                      value={form.createPasscode}
                      onChange={set('createPasscode')}
                      required
                    />
                  )}
                </>
              ) : (
                <input
                  className="glass-input uppercase tracking-[0.3em]"
                  aria-label="6 位邀请码"
                  placeholder="6 位邀请码"
                  value={form.inviteCode}
                  onChange={set('inviteCode')}
                  required
                  maxLength={6}
                />
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <button type="submit" disabled={busy} className="btn-primary h-12 w-full text-base">
          {busy ? '请稍候…' : mode === 'login' ? '登录' : '注册并进入'}
        </button>
      </motion.form>
    </main>
  );
}
