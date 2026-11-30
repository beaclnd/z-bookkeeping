import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { m, AnimatePresence } from 'motion/react';
import { ArrowRight, CloudOff, Eye, EyeOff, House, KeyRound, LoaderCircle, LockKeyhole, ShieldCheck, Smile, Ticket, UserRound, Users } from 'lucide-react';
import { api } from '../api';
import { clearLogoutIntent, redirectTarget, useStore } from '../store';
import { Segmented } from '../components/ui';
import { BrandAnchor } from '../components/Brand';

/** 品牌徽标周围缓缓漂浮的光点（仅 transform/opacity，且远离毛玻璃表单，避免其背景模糊逐帧重算） */
const FLOATERS = [
  { left: '-34%', top: '8%', size: 6, color: '#a78bfa', fx: '6px', fy: '-12px', dur: '5.2s', delay: '0s' },
  { left: '118%', top: '18%', size: 5, color: '#f472b6', fx: '-8px', fy: '-10px', dur: '6s', delay: '0.8s' },
  { left: '-18%', top: '82%', size: 4, color: '#38bdf8', fx: '8px', fy: '-8px', dur: '5.6s', delay: '1.4s' },
  { left: '128%', top: '78%', size: 6, color: '#fb923c', fx: '-6px', fy: '-14px', dur: '6.4s', delay: '0.4s' },
  { left: '48%', top: '-26%', size: 4, color: '#c084fc', fx: '4px', fy: '-8px', dur: '4.8s', delay: '1s' },
];

const FEATURES = [
  { Icon: Users, label: '家人共享' },
  { Icon: ShieldCheck, label: '三档隐私' },
  { Icon: CloudOff, label: '离线可记' },
];

/** 登录表单「光织」占位卡：结构与 index.html 静态壳完全相同（样式在 critical.css），React 接管时原样延续 */
function GhostCard({ overlay = false, onGone }: { overlay?: boolean; onGone?: () => void }) {
  return (
    <div
      aria-hidden="true"
      className={`ag-card ${overlay ? 'ag-overlay' : ''}`}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget && e.animationName === 'ag-out') onGone?.();
      }}
    >
      <span className="ag-seg">
        <span className="ag-pill" />
        <span className="ag-tab" />
        <span className="ag-tab" />
      </span>
      <span className="ag-field">
        <span className="ag-dot" />
        <span className="ag-line" style={{ width: '56%' }} />
      </span>
      <span className="ag-field">
        <span className="ag-dot" />
        <span className="ag-line" style={{ width: '38%' }} />
      </span>
      <span className="ag-btn">
        <span className="ag-line" />
      </span>
      <span className="ag-sweep" />
    </div>
  );
}

function GhostFeats({ overlay = false }: { overlay?: boolean }) {
  return (
    <div aria-hidden="true" className={`ag-feats ${overlay ? 'ag-feats-overlay' : ''}`}>
      <span />
      <span />
      <span />
    </div>
  );
}

/** 与静态壳的动画时间原点对齐：React 替换 DOM 后入场 / 光扫动画从当前相位继续，而不是从头重放 */
function ghostPhase() {
  const t0 = (window as Window & { __zbT0?: number }).__zbT0;
  return typeof t0 === 'number' ? `${Math.round(t0 - performance.now())}ms` : '0ms';
}

function Field({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="auth-field">
      <span className="auth-icon" aria-hidden="true">
        {icon}
      </span>
      {children}
    </div>
  );
}

export default function Login() {
  const [params] = useSearchParams();
  const invite = params.get('invite') ?? '';
  const { refreshSession, toast, sessionResolved } = useStore();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    clearLogoutIntent();
  }, []);
  const [mode, setMode] = useState<'login' | 'register'>(invite ? 'register' : 'login');
  const [familyMode, setFamilyMode] = useState<'create' | 'join'>(invite ? 'join' : 'create');
  const [requireCreatePasscode, setRequireCreatePasscode] = useState(false);
  const [form, setForm] = useState({ username: '', password: '', nickname: '', familyName: '', createPasscode: '', inviteCode: invite });
  const [busy, setBusy] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const configLoadedRef = useRef(false);
  // 会话校验完成前显示占位卡；完成后真实表单在同一张卡里「显影」，占位卡作为覆盖层淡出后卸载
  const [ghostT] = useState(ghostPhase);
  const hadGhostRef = useRef(!sessionResolved);
  const [ghostGone, setGhostGone] = useState(!hadGhostRef.current);
  // 「显影」动画只在表单首次出现时播放；之后切换登录 / 注册新增的行不再重放
  const [developing, setDeveloping] = useState(true);
  useEffect(() => {
    if (!sessionResolved) return;
    const t = window.setTimeout(() => setDeveloping(false), 1000);
    return () => window.clearTimeout(t);
  }, [sessionResolved]);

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
      navigate(redirectTarget(location.state), { replace: true });
    } catch (err) {
      toast((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="boot pb-safe">
      {/* 品牌块与 index.html 静态启动壳位置完全重合：React 接管时纹丝不动 */}
      <BrandAnchor
        around={FLOATERS.map((f, i) => (
          <span
            key={i}
            className="login-mote"
            style={
              {
                left: f.left,
                top: f.top,
                width: f.size,
                height: f.size,
                background: f.color,
                boxShadow: `0 0 10px ${f.color}`,
                '--fx': f.fx,
                '--fy': f.fy,
                '--dur': f.dur,
                '--delay': f.delay,
              } as CSSProperties
            }
          />
        ))}
      />

      {/* 首次会话校验完成前显示「光织」占位（与静态壳同构、同相位）：不闪现可交互表单，凭 Cookie 打开深链接时直达目标页 */}
      {!sessionResolved ? (
        <div className="auth-ghost is-live" style={{ ['--ag-t' as string]: ghostT }}>
          <GhostCard />
          <GhostFeats />
        </div>
      ) : (
        <>
          <div
            className={`relative mt-8 w-full ${hadGhostRef.current ? '' : 'login-rise'}`}
            style={{ ['--i' as string]: 0, ['--ag-t' as string]: ghostT }}
          >
            <form onSubmit={submit} className={`hero-ledger w-full space-y-3 rounded-[30px] p-5 ${developing ? 'auth-develop' : ''}`}>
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
                <Field icon={<UserRound size={17} />}>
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
                </Field>
              </div>
              <div>
                <label htmlFor="login-password" className="sr-only">
                  密码
                </label>
                <Field icon={<LockKeyhole size={17} />}>
                  <input
                    id="login-password"
                    className="glass-input !pr-12"
                    type={showPwd ? 'text' : 'password'}
                    placeholder="密码（至少 6 位）"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={form.password}
                    onChange={set('password')}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    aria-label={showPwd ? '隐藏密码' : '显示密码'}
                    aria-pressed={showPwd}
                    className="absolute top-1/2 right-0.5 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted transition-colors hover:text-fg"
                  >
                    {showPwd ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                  </button>
                </Field>
              </div>

              <AnimatePresence initial={false}>
                {mode === 'register' && (
                  <m.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-3 overflow-hidden"
                  >
                    <div>
                      <label htmlFor="register-nickname" className="sr-only">
                        昵称
                      </label>
                      <Field icon={<Smile size={17} />}>
                        <input id="register-nickname" className="glass-input" placeholder="昵称（家人看到的名字）" value={form.nickname} onChange={set('nickname')} required maxLength={12} />
                      </Field>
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
                          <Field icon={<House size={17} />}>
                            <input id="register-family" className="glass-input" placeholder="家庭名称，如：温馨小家" value={form.familyName} onChange={set('familyName')} required maxLength={20} />
                          </Field>
                        </div>
                        {requireCreatePasscode && (
                          <div>
                            <label htmlFor="register-passcode" className="sr-only">
                              建家口令
                            </label>
                            <Field icon={<KeyRound size={17} />}>
                              <input
                                id="register-passcode"
                                className="glass-input"
                                type="password"
                                placeholder="建家口令（防止陌生人创建家庭）"
                                value={form.createPasscode}
                                onChange={set('createPasscode')}
                                required
                              />
                            </Field>
                          </div>
                        )}
                      </>
                    ) : (
                      <div>
                        <label htmlFor="register-invite" className="sr-only">
                          6 位邀请码
                        </label>
                        <Field icon={<Ticket size={17} />}>
                          <input
                            id="register-invite"
                            className="glass-input uppercase tracking-[0.3em]"
                            placeholder="6 位邀请码"
                            value={form.inviteCode}
                            onChange={set('inviteCode')}
                            required
                            maxLength={6}
                          />
                        </Field>
                      </div>
                    )}
                  </m.div>
                )}
              </AnimatePresence>

              <button type="submit" disabled={busy} className="btn-primary flex h-12 w-full items-center justify-center gap-1.5 text-base">
                {busy ? (
                  <>
                    <LoaderCircle size={18} aria-hidden="true" className="animate-spin" />
                    请稍候…
                  </>
                ) : (
                  <>
                    {mode === 'login' ? '登录' : '注册并进入'}
                    <ArrowRight size={18} aria-hidden="true" className="btn-arrow" />
                  </>
                )}
              </button>
            </form>
            {!ghostGone && <GhostCard overlay onGone={() => setGhostGone(true)} />}
          </div>

          {/* 产品特性一览：轻量文字 + 图标，延后浮现 */}
          <ul
            role="list"
            className={`relative mt-auto flex items-center justify-center gap-4 pt-8 pb-4 text-[11px] text-muted ${
              hadGhostRef.current ? (developing ? 'auth-develop-feats' : '') : 'login-rise'
            }`}
            style={{ ['--i' as string]: 3, ['--ag-t' as string]: ghostT }}
          >
            {FEATURES.map(({ Icon, label }) => (
              <li key={label} className="flex items-center gap-1">
                <Icon size={13} aria-hidden="true" className="text-accent" />
                {label}
              </li>
            ))}
            {!ghostGone && <GhostFeats overlay />}
          </ul>
        </>
      )}
    </main>
  );
}
