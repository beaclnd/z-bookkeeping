import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { m, AnimatePresence } from 'motion/react';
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
  const configLoadedRef = useRef(false);

  useEffect(() => {
    if (mode !== 'register' || configLoadedRef.current) return;
    configLoadedRef.current = true;
    api<{ requireCreatePasscode: boolean }>('/auth/config')
      .then((cfg) => setRequireCreatePasscode(Boolean(cfg.requireCreatePasscode)))
      .catch(() => {
        configLoadedRef.current = false;
      });
  }, [mode]);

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
      <div className="mb-8 text-center">
        <div className="relative mx-auto mb-5 grid size-22 place-items-center">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[28px] opacity-80"
            style={{
              background: 'radial-gradient(circle, rgba(124,92,255,0.32) 0%, rgba(232,121,84,0.14) 55%, transparent 74%)',
            }}
          />
          <div
            className="relative grid size-18 place-items-center overflow-hidden rounded-[24px] shadow-[0_18px_38px_-10px_rgba(98,54,196,0.58)]"
            style={{
              background: 'linear-gradient(135deg, #4f35c8 0%, #862ac6 54%, #c42364 100%)',
              border: '1px solid rgba(255,255,255,0.45)',
            }}
          >
            <div
              aria-hidden="true"
              className="animate-shimmer pointer-events-none absolute inset-y-0 w-8"
              style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.42), transparent)' }}
            />
            <svg viewBox="0 0 64 64" className="relative size-11" aria-hidden="true">
              <circle cx="32" cy="32" r="22" fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.82)" strokeWidth="2.2" />
              <path
                d="M23 20 L32 32 L41 20 M32 32 L32 45 M24 35 L40 35 M24 41 L40 41"
                fill="none"
                stroke="#ffffff"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
        <h1 className="font-editorial text-gradient text-[34px] leading-tight font-bold tracking-tight">拾光记账</h1>
        <p className="font-editorial mt-2 text-sm text-muted">拾起生活每一束光 · 从容记录每一笔收支</p>
      </div>

      <form onSubmit={submit} className="hero-ledger space-y-3 rounded-[30px] p-5">
        <Segmented
          layoutId="auth-mode"
          surface="tile"
          ariaLabel="登录或注册"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'login', label: '登录' },
            { value: 'register', label: '注册' },
          ]}
        />

        <div>
          <label htmlFor="login-username" className="sr-only">
            用户名
          </label>
          <input
            id="login-username"
            className="glass-input"
            placeholder="用户名（支持中文/字母/数字）"
            autoComplete="username"
            maxLength={20}
            value={form.username}
            onChange={set('username')}
            required
          />
        </div>
        <div>
          <label htmlFor="login-password" className="sr-only">
            密码
          </label>
          <input
            id="login-password"
            className="glass-input"
            type="password"
            placeholder="密码（至少 6 位）"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={form.password}
            onChange={set('password')}
            required
          />
        </div>

        <AnimatePresence initial={false}>
          {mode === 'register' && (
            <m.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="space-y-3 overflow-hidden">
              <div>
                <label htmlFor="register-nickname" className="sr-only">
                  昵称
                </label>
                <input id="register-nickname" className="glass-input" placeholder="昵称（家人看到的名字）" value={form.nickname} onChange={set('nickname')} required maxLength={12} />
              </div>
              <Segmented
                layoutId="family-mode"
                surface="tile"
                ariaLabel="创建或加入家庭"
                value={familyMode}
                onChange={setFamilyMode}
                options={[
                  { value: 'create', label: '创建家庭' },
                  { value: 'join', label: '加入家庭' },
                ]}
              />
              {familyMode === 'create' ? (
                <>
                  <div>
                    <label htmlFor="register-family" className="sr-only">
                      家庭名称
                    </label>
                    <input id="register-family" className="glass-input" placeholder="家庭名称，如：温馨小家" value={form.familyName} onChange={set('familyName')} required maxLength={20} />
                  </div>
                  {requireCreatePasscode && (
                    <div>
                      <label htmlFor="register-passcode" className="sr-only">
                        建家口令
                      </label>
                      <input
                        id="register-passcode"
                        className="glass-input"
                        type="password"
                        placeholder="建家口令（防止陌生人创建家庭）"
                        value={form.createPasscode}
                        onChange={set('createPasscode')}
                        required
                      />
                    </div>
                  )}
                </>
              ) : (
                <div>
                  <label htmlFor="register-invite" className="sr-only">
                    6 位邀请码
                  </label>
                  <input
                    id="register-invite"
                    className="glass-input uppercase tracking-[0.3em]"
                    placeholder="6 位邀请码"
                    value={form.inviteCode}
                    onChange={set('inviteCode')}
                    required
                    maxLength={6}
                  />
                </div>
              )}
            </m.div>
          )}
        </AnimatePresence>

        <button type="submit" disabled={busy} className="btn-primary h-12 w-full text-base">
          {busy ? '请稍候…' : mode === 'login' ? '登录' : '注册并进入'}
        </button>
      </form>
    </main>
  );
}
