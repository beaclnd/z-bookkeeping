import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { m, AnimatePresence } from 'motion/react';
import { ArrowRight, CloudOff, Eye, EyeOff, House, KeyRound, LoaderCircle, LockKeyhole, ShieldCheck, Smile, Ticket, UserRound, Users } from 'lucide-react';
import { api } from '../api';
import { clearLogoutIntent, redirectTarget, useStore } from '../store';
import { Segmented } from '../components/ui';
import { BrandAnchor } from '../components/Brand';
import { DawnVeil, WeaveFrame } from '../components/Weave';
import { DAWN_MS, WEAVE_MIN, bootPhase, bootWeavePending, finishBootWeave, introTier, markIntroSeen, signalPageReady, sinceBoot } from '../lib/boot';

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
  // 开场：会话校验完成且「掬光织卡」演完（按档位的最短时长，可轻点跳过）后，晨光显影出真实表单
  const [phase] = useState(bootPhase);
  // 本次页面加载走的是未登录路径、且「掬光织卡」尚未演完（与是否已拿到会话结果无关：会话请求提前发起，常常先于登录页挂载返回）
  const hadWeaveRef = useRef(bootWeavePending());
  const [weaveDone, setWeaveDone] = useState(() => !hadWeaveRef.current || sinceBoot() >= WEAVE_MIN[introTier]);
  const [veilGone, setVeilGone] = useState(!hadWeaveRef.current);
  const showForm = sessionResolved && weaveDone;
  useEffect(() => {
    signalPageReady();
    return () => finishBootWeave();
  }, []);
  useEffect(() => {
    if (weaveDone) return;
    const t = window.setTimeout(() => setWeaveDone(true), Math.max(0, WEAVE_MIN[introTier] - sinceBoot()));
    return () => window.clearTimeout(t);
  }, [weaveDone]);
  // 显影动画只在表单首次出现时播放；之后切换登录 / 注册新增的行不再重放
  const [developing, setDeveloping] = useState(true);
  useEffect(() => {
    if (!showForm) return;
    const t = window.setTimeout(() => setDeveloping(false), DAWN_MS[introTier] + 900);
    return () => window.clearTimeout(t);
  }, [showForm]);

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
    <main className="boot pb-safe" style={{ ['--ag-t' as string]: phase }}>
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

      {/* 会话校验完成前（以及「掬光织卡」演完前）显示同构等待卡：不闪现可交互表单，凭 Cookie 打开深链接时直达目标页 */}
      {!showForm ? (
        <WeaveFrame onSkip={() => setWeaveDone(true)} />
      ) : (
        <>
          <div
            className={`relative mt-8 w-full ${hadWeaveRef.current ? '' : 'login-rise'}`}
            style={{ ['--i' as string]: 0, ['--dawn' as string]: `${DAWN_MS[introTier]}ms` }}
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
                    placeholder={mode === 'login' ? '密码' : '密码（至少 8 位）'}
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
                        <p className="mt-1.5 px-1 text-xs text-muted">提交后需要户主在家庭页同意，才能看到家里的账本</p>
                      </div>
                    )}
                  </m.div>
                )}
              </AnimatePresence>

              <button
                type="submit"
                disabled={busy}
                className="btn-primary relative flex h-12 w-full items-center justify-center gap-1.5 overflow-hidden text-base"
              >
                {/* 晨光扫过按钮后留下的一道收尾高光 */}
                {developing && hadWeaveRef.current && <span aria-hidden="true" className="btn-ready-sweep dawn-sheen" />}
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
            {!veilGone && (
              <DawnVeil
                onGone={() => {
                  setVeilGone(true);
                  finishBootWeave();
                  markIntroSeen();
                }}
              />
            )}
          </div>

          {/* 产品特性一览：轻量文字 + 图标，延后浮现 */}
          <ul
            role="list"
            className={`relative mt-auto flex items-center justify-center gap-4 pt-8 pb-4 text-[11px] text-muted ${
              hadWeaveRef.current ? (developing ? 'auth-develop-feats' : '') : 'login-rise'
            }`}
            style={{ ['--i' as string]: 3, ['--dawn' as string]: `${DAWN_MS[introTier]}ms` }}
          >
            {FEATURES.map(({ Icon, label }) => (
              <li key={label} className="flex items-center gap-1">
                <Icon size={13} aria-hidden="true" className="text-accent" />
                {label}
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
