import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { AnimatePresence, m as motion } from 'motion/react';
import { api, ApiError } from './api';
import { thisMonth, today } from './lib/format';
import type { BurstPayload } from './components/SaveBurst';
import {
  cacheCategories,
  cacheStarmap,
  writeBackfillPending,
  cacheNoteHistory,
  cacheSession,
  clearUserCaches,
  readCachedCategories,
  readBackfillPending,
  readCachedStarmap,
  readCachedNoteHistory,
  readCachedSession,
  readPendingTxs,
  writePendingTxs,
  type NoteHistoryMap,
  type PendingTx,
} from './lib/offline';
import { STAR_MAP, STARS, CONSTELLATION_MAP } from './lib/stars';
import { AURORA_MAP } from './lib/auroras';
import type { Category, JoinRequest, Member, Session, StarmapData, StarmapResult, Transaction, User } from './types';
import { haptic } from './lib/haptics';

const SaveBurst = lazy(() => import('./components/SaveBurst'));

type Theme = 'light' | 'dark';

interface Store {
  session: Session | null;
  /** 已用邀请码注册、还在等户主同意：此时 session 为 null，只显示等待页 */
  joinRequest: JoinRequest | null;
  /** 撤回加入申请（删除这个还没被同意的账号） */
  withdrawRequest: () => Promise<void>;
  loading: boolean;
  /** 首次会话校验是否已完成（有本地缓存会话时视为已完成） */
  sessionResolved: boolean;
  refreshSession: () => Promise<void>;
  patchUser: (patch: Partial<User>) => void;
  logout: () => Promise<void>;
  categories: Category[];
  reloadCategories: () => Promise<void>;
  /** 数据版本号，增删改账目或离线同步后 +1，页面据此刷新 */
  version: number;
  bump: () => void;
  month: string;
  setMonth: (m: string) => void;
  /** 0 = 全家 */
  memberFilter: number;
  setMemberFilter: (id: number) => void;
  memberById: (id: number) => Member | undefined;
  theme: Theme;
  /** 静心模式：隐藏光谱、星图入口、流星、周仪式、月相与所有特效，只保留记账与普通保存反馈 */
  calm: boolean;
  /** 修改静心模式 / 极光主题（乐观更新，失败回滚） */
  setPrefs: (patch: { calmMode?: boolean; aurora?: string }) => Promise<void>;
  /** origin：触发点（视口坐标），用于圆形揭幕主题切换 */
  toggleTheme: (origin?: { x: number; y: number }) => void;
  toast: (text: string) => void;
  celebrate: (payload: Omit<BurstPayload, 'id'>) => void;
  patchBurst: (patch: Partial<BurstPayload>) => void;
  /** 拾光星图：光周、星、清风日、周复盘（服务端推导） */
  starmap: StarmapData | null;
  reloadStarmap: () => Promise<void>;
  /** 写入最新星图，返回本次新点亮的星 */
  applyStarmap: (r: StarmapResult) => string[];
  confirmBreeze: (date: string, from?: { x: number; y: number }) => Promise<void>;
  undoBreeze: (date: string) => Promise<void>;
  /** 记录星图事件（周复盘 / 拆阅画报），新点亮的星以轻提示告知 */
  logStarEvent: (kind: 'review' | 'wrapped', ref: string) => Promise<void>;
  entry: { open: boolean; tx?: Transaction };
  openEntry: (tx?: Transaction) => void;
  closeEntry: () => void;
  online: boolean;
  syncing: boolean;
  pendingTxs: PendingTx[];
  enqueueTx: (tx: PendingTx) => void;
  removePendingTx: (clientId: string) => void;
  /** 列表里已出现同 clientId 的真实条目：把它们移出离线队列（只清队列，不触发列表刷新） */
  settlePendingTxs: (clientIds: string[]) => void;
  /** 在线记账的乐观条目：保存瞬间即出现在明细里，列表刷新包含真实条目后由其无缝接替 */
  optimisticTxs: PendingTx[];
  addOptimisticTx: (tx: PendingTx) => void;
  dropOptimisticTx: (clientId: string) => void;
  syncPending: (opts?: { silent?: boolean }) => Promise<void>;
  noteHistory: NoteHistoryMap;
  rememberNote: (categoryId: number, note: string) => void;
}

/**
 * 主动退出登录标记：路由守卫据此决定跳转登录页时是否记住来源页面。
 * 主动退出后重新登录应回到首页，而会话过期 / 冷启动深链接则应回到原页面。
 */
let logoutIntent = false;
export const isLogoutIntent = () => logoutIntent;
export const clearLogoutIntent = () => {
  logoutIntent = false;
};

/** 读取路由 state 中记录的来源页面，返回安全的站内回跳地址 */
export function redirectTarget(state: unknown) {
  const from = (state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from;
  if (!from?.pathname || !from.pathname.startsWith('/') || from.pathname.startsWith('/login')) return '/';
  return `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`;
}

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => readCachedSession());
  const [joinRequest, setJoinRequest] = useState<JoinRequest | null>(null);
  const [loading, setLoading] = useState(false);
  const [sessionResolved, setSessionResolved] = useState(() => Boolean(readCachedSession()));
  const [categories, setCategories] = useState<Category[]>(() => readCachedCategories());
  const [version, setVersion] = useState(0);
  const [month, setMonth] = useState(thisMonth());
  const [memberFilter, setMemberFilter] = useState(0);
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme as Theme) || 'light');
  const [entry, setEntry] = useState<{ open: boolean; tx?: Transaction }>({ open: false });
  const [toastMsg, setToastMsg] = useState<{ id: number; text: string } | null>(null);
  const [burst, setBurst] = useState<BurstPayload | null>(null);
  const [burstMounted, setBurstMounted] = useState(false);
  const [online, setOnline] = useState<boolean>(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [syncing, setSyncing] = useState(false);
  const [pendingTxs, setPendingTxs] = useState<PendingTx[]>(() => readPendingTxs());
  const [optimisticTxs, setOptimisticTxs] = useState<PendingTx[]>([]);
  const [noteHistory, setNoteHistory] = useState<NoteHistoryMap>(() => readCachedNoteHistory());
  const [starmap, setStarmap] = useState<StarmapData | null>(() => readCachedStarmap());

  const timer = useRef<number | undefined>(undefined);
  const burstTimer = useRef<number | undefined>(undefined);
  const syncingRef = useRef(false);
  const refreshInFlightRef = useRef<Promise<void> | null>(null);
  const lastRefreshRef = useRef(0);
  const joinRequestRef = useRef<JoinRequest | null>(null);
  const sessionRef = useRef(session);
  const calm = !!session?.user.calmMode;
  const aurora = session?.user.aurora ?? '';
  // 静心模式与极光主题写到 <html> 上：CSS 与特效模块据此生效（首帧由 index.html 内联脚本按缓存先行设置）
  useEffect(() => {
    const root = document.documentElement;
    if (calm) root.dataset.calm = '';
    else delete root.dataset.calm;
    if (aurora) root.dataset.aurora = aurora;
    else delete root.dataset.aurora;
  }, [calm, aurora]);
  sessionRef.current = session;

  const toast = useCallback((text: string) => {
    setToastMsg({ id: Date.now(), text });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToastMsg(null), 2400);
  }, []);

  const celebrate = useCallback((payload: Omit<BurstPayload, 'id'>) => {
    setBurstMounted(true);
    setBurst({ ...payload, id: Date.now() });
    window.clearTimeout(burstTimer.current);
    const dur = payload.newlyStars?.length ? 2900 : 2300;
    burstTimer.current = window.setTimeout(() => setBurst(null), dur);
  }, []);

  const patchBurst = useCallback((patch: Partial<BurstPayload>) => {
    setBurst((prev) => {
      if (!prev) return prev;
      return { ...prev, ...patch };
    });
    if (patch.fortune && !sessionRef.current?.user.calmMode) {
      // 幸运流星：留足时间看清拾光签
      haptic('celebrate');
      window.clearTimeout(burstTimer.current);
      burstTimer.current = window.setTimeout(() => setBurst(null), 4600);
    } else if (patch.newlyStars?.length) {
      haptic('success');
      window.clearTimeout(burstTimer.current);
      burstTimer.current = window.setTimeout(() => setBurst(null), 2600);
    }
  }, []);

  // 「流光」里程碑：和上一次的星图比较，光周刚达成、月相刚满、星座刚集齐时补一场仪式（等记账庆祝收尾后再播）
  const prevStarmapRef = useRef<StarmapData | null>(starmap);
  const applyStarmap = useCallback((r: StarmapResult) => {
    const prev = prevStarmapRef.current;
    const next = r.starmap;
    prevStarmapRef.current = next;
    if (prev) {
      const weekJustLit = prev.light.thisWeek.start === next.light.thisWeek.start && !prev.light.thisWeek.achieved && next.light.thisWeek.achieved;
      const moonJustFull =
        !!prev.family && !!next.family && prev.family.moon.month === next.family.moon.month && !prev.family.moon.full && next.family.moon.full;
      const litIds = new Set(next.stars.map((s) => s.id));
      const completed = (r.newlyStars ?? [])
        .map((id) => STAR_MAP.get(id)?.constellation)
        .find((c) => c && STARS.filter((s) => s.constellation === c).every((s) => litIds.has(s.id)));
      const calmNow = !!sessionRef.current?.user.calmMode;
      if (!calmNow && (weekJustLit || moonJustFull || completed)) {
        void import('./lib/fx').then((fx) => {
          if (weekJustLit) window.setTimeout(fx.weekCeremony, 1850);
          if (moonJustFull || completed) {
            const c = completed ? CONSTELLATION_MAP.get(completed) : undefined;
            window.setTimeout(() => fx.dustShower(c ? { colors: [c.color, '#fff3d6', '#ffd48a'] } : undefined), 2450);
          }
        });
      }
      // 集齐星座：解锁对应的极光主题
      if (!calmNow && completed) {
        const aurora = AURORA_MAP.get(completed);
        if (aurora) {
          window.setTimeout(() => {
            setToastMsg({ id: Date.now(), text: `✦ 集齐${CONSTELLATION_MAP.get(completed)?.name ?? ''}，解锁极光主题「${aurora.name}」，可在「我的」里切换` });
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => setToastMsg(null), 3600);
          }, 3400);
        }
      }
    }
    setStarmap(r.starmap);
    cacheStarmap(r.starmap);
    if (r.starmap.backfilled > 0) writeBackfillPending(readBackfillPending() + r.starmap.backfilled);
    return r.newlyStars ?? [];
  }, []);

  /** 非记账场景新点亮的星（月末结算、复盘等）：以一句轻提示告知，不打断操作 */
  const announceStars = useCallback((ids: string[]) => {
    const first = ids.map((id) => STAR_MAP.get(id)).find(Boolean);
    if (!first || sessionRef.current?.user.calmMode) return;
    const c = CONSTELLATION_MAP.get(first.constellation);
    haptic('success');
    window.setTimeout(() => {
      setToastMsg({ id: Date.now(), text: `✦ 点亮${c?.name ?? ''}「${first.name}」${ids.length > 1 ? ` 等 ${ids.length} 颗星` : ''}` });
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setToastMsg(null), 2800);
    }, 300);
  }, []);

  const reloadStarmap = useCallback(async () => {
    try {
      const r = await api<StarmapResult>(`/starmap?today=${today()}`);
      announceStars(applyStarmap(r));
    } catch {
      /* 离线或接口暂不可用时沿用本地缓存 */
    }
  }, [applyStarmap, announceStars]);

  const bump = useCallback(() => setVersion((v) => v + 1), []);

  const confirmBreeze = useCallback(
    async (date: string, from?: { x: number; y: number }) => {
      const todayStr = today();
      const r = await api<StarmapResult>('/starmap/breeze', 'POST', { date, today: todayStr });
      const newly = applyStarmap(r);
      celebrate({
        icon: '🍃',
        name: '清风日',
        color: '#14b8a6',
        type: 'income',
        amount: 0,
        noSpend: true,
        breezeDate: date,
        newlyStars: newly,
        weekLit: r.starmap.light.thisWeek.litCount,
        from,
      });
    },
    [applyStarmap, celebrate],
  );

  const undoBreeze = useCallback(
    async (date: string) => {
      const todayStr = today();
      const r = await api<StarmapResult>(`/starmap/breeze?date=${date}&today=${todayStr}`, 'DELETE');
      applyStarmap(r);
      toast('已撤回清风日');
    },
    [applyStarmap, toast],
  );

  const logStarEvent = useCallback(
    async (kind: 'review' | 'wrapped', ref: string) => {
      try {
        const r = await api<StarmapResult>('/starmap/event', 'POST', { kind, ref, today: today() });
        announceStars(applyStarmap(r));
      } catch {
        /* 离线时忽略：事件不影响记账本身 */
      }
    },
    [applyStarmap, announceStars],
  );

  const patchUser = useCallback((patch: Partial<User>) => {
    setSession((prev) => {
      if (!prev) return prev;
      const nextUser: User = { ...prev.user, ...patch };
      const next: Session = {
        ...prev,
        user: nextUser,
        members: prev.members.map((m) =>
          m.id === nextUser.id
            ? {
                ...m,
                nickname: nextUser.nickname,
                color: nextUser.color,
                visibility: nextUser.visibility,
              }
            : m,
        ),
      };
      sessionRef.current = next;
      cacheSession(next);
      return next;
    });
  }, []);

  const setPrefs = useCallback(
    async (patch: { calmMode?: boolean; aurora?: string }) => {
      const prev = sessionRef.current?.user;
      if (!prev) return;
      patchUser(patch);
      try {
        await api('/me', 'PUT', patch);
      } catch (e) {
        patchUser({ calmMode: prev.calmMode, aurora: prev.aurora });
        toast((e as Error).message || '保存失败，请重试');
      }
    },
    [patchUser, toast],
  );

  const reloadNoteHistory = useCallback(async () => {
    try {
      const map = await api<NoteHistoryMap>('/notes/history');
      setNoteHistory(map);
      cacheNoteHistory(map);
    } catch {
      /* 离线时沿用本地缓存 */
    }
  }, []);

  const rememberNote = useCallback((categoryId: number, rawNote: string) => {
    const note = rawNote.trim();
    if (!note) return;
    setNoteHistory((prev) => {
      const list = [note, ...(prev[categoryId] ?? []).filter((n) => n !== note)].slice(0, 8);
      const next = { ...prev, [categoryId]: list };
      cacheNoteHistory(next);
      return next;
    });
  }, []);

  const reloadCategories = useCallback(async () => {
    try {
      const list = await api<Category[]>('/categories');
      setCategories(list);
      cacheCategories(list);
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        const cached = readCachedCategories();
        if (cached.length) setCategories(cached);
        return;
      }
      throw err;
    }
  }, []);

  const enqueueTx = useCallback(
    (tx: PendingTx) => {
      setPendingTxs((prev) => {
        const next = [...prev, tx];
        writePendingTxs(next);
        return next;
      });
      bump();
    },
    [bump],
  );

  const addOptimisticTx = useCallback((tx: PendingTx) => setOptimisticTxs((prev) => [...prev, tx]), []);
  const dropOptimisticTx = useCallback((clientId: string) => {
    setOptimisticTxs((prev) => (prev.some((t) => t.clientId === clientId) ? prev.filter((t) => t.clientId !== clientId) : prev));
  }, []);

  const removePendingTx = useCallback(
    (clientId: string) => {
      setPendingTxs((prev) => {
        const next = prev.filter((p) => p.clientId !== clientId);
        writePendingTxs(next);
        return next;
      });
      bump();
    },
    [bump],
  );

  const settlePendingTxs = useCallback((clientIds: string[]) => {
    if (clientIds.length === 0) return;
    const ids = new Set(clientIds);
    const stored = readPendingTxs();
    if (stored.some((p) => ids.has(p.clientId))) writePendingTxs(stored.filter((p) => !ids.has(p.clientId)));
    setPendingTxs((prev) => (prev.some((p) => ids.has(p.clientId)) ? prev.filter((p) => !ids.has(p.clientId)) : prev));
  }, []);

  const syncPending = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (syncingRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const currentSession = sessionRef.current;
      if (!currentSession) return;

      const all = readPendingTxs();
      const mine = all.filter((p) => p.familyId === currentSession.family.id && p.userId === currentSession.user.id);
      if (mine.length === 0) return;

      syncingRef.current = true;
      setSyncing(true);
      let synced = 0;
      let dropped = 0;
      const doneIds = new Set<string>();
      const syncedIds = new Set<string>();

      try {
        for (const item of mine) {
          try {
            await api('/transactions', 'POST', {
              type: item.type,
              amount: item.amount,
              categoryId: item.categoryId,
              note: item.note,
              date: item.date,
              clientId: item.clientId,
              localHour: item.localHour,
              today: today(),
            });
            doneIds.add(item.clientId);
            syncedIds.add(item.clientId);
            synced++;
          } catch (err) {
            if (err instanceof ApiError && (err.status === 0 || err.status >= 500 || err.status === 429)) {
              // 网络异常或服务暂时不可用，停止本轮同步，稍后自动重试
              break;
            }
            if (err instanceof ApiError && err.status === 401) {
              break;
            }
            // 其他 4xx（例如分类已被删除），移除该异常条目避免阻塞后续同步
            doneIds.add(item.clientId);
            dropped++;
          }
        }
      } finally {
        if (doneIds.size > 0) {
          const remaining = readPendingTxs().filter((p) => !doneIds.has(p.clientId));
          writePendingTxs(remaining);
          setPendingTxs(remaining);
          // 已入库的条目转为乐观副本继续显示，直到列表刷新拿到真实条目，避免同步瞬间整行消失再出现
          const handoff = mine.filter((p) => syncedIds.has(p.clientId));
          if (handoff.length) {
            setOptimisticTxs((prev) => [...prev, ...handoff]);
            window.setTimeout(() => handoff.forEach((p) => dropOptimisticTx(p.clientId)), 60_000);
          }
          bump();
        }
        syncingRef.current = false;
        setSyncing(false);
      }

      if (synced > 0) {
        toast(`已自动同步 ${synced} 笔离线账目 ✨`);
      } else if (dropped > 0 && !opts?.silent) {
        toast(`有 ${dropped} 笔离线账目因分类变动未能同步`);
      }
    },
    [bump, toast, dropOptimisticTx],
  );

  const refreshSession = useCallback(async () => {
    if (refreshInFlightRef.current) return refreshInFlightRef.current;
    const task = (async () => {
      lastRefreshRef.current = Date.now();
      try {
        const { session: s, request } = await api<{ session: Session | null; request?: JoinRequest | null }>('/auth/session');
        const wasWaiting = joinRequestRef.current;
        joinRequestRef.current = s ? null : (request ?? null);
        setJoinRequest(joinRequestRef.current);
        if (wasWaiting && s) toast(`户主已同意，欢迎加入「${s.family.name}」`);
        else if (wasWaiting && !s && !request) toast('申请没有通过或已过期，可以联系户主重新申请');
        if (!s) {
          setSession(null);
          sessionRef.current = null;
          clearUserCaches();
          setPendingTxs([]);
          setNoteHistory({});
          return;
        }
        // 换了家庭（被移出 / 退出后切到自己的新账本）：旧家庭的缓存与筛选全部作废
        const prev = sessionRef.current;
        if (prev && prev.family.id !== s.family.id) {
          clearUserCaches();
          setPendingTxs([]);
          setOptimisticTxs([]);
          setMemberFilter(0);
          setVersion((v) => v + 1);
        }
        setSession(s);
        sessionRef.current = s;
        cacheSession(s);
        setOnline(true);
        await Promise.all([reloadCategories(), reloadNoteHistory(), reloadStarmap()]);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 0 || err.status >= 500 || err.status === 429)) {
          // 离线冷启动或服务暂时不可用：保留本地缓存的登录态和分类，支持离线查看与记账（不能当成已退出而清掉待同步账目）
          if (err.status === 0) setOnline(false);
          const cached = readCachedSession();
          if (cached) {
            setSession(cached);
            sessionRef.current = cached;
            const cachedCats = readCachedCategories();
            if (cachedCats.length) setCategories(cachedCats);
            setNoteHistory(readCachedNoteHistory());
            const cachedStar = readCachedStarmap();
            if (cachedStar) {
              prevStarmapRef.current = cachedStar;
              setStarmap(cachedStar);
            }
          }
        } else {
          setSession(null);
          sessionRef.current = null;
          clearUserCaches();
          setPendingTxs([]);
          setNoteHistory({});
          prevStarmapRef.current = null;
          setStarmap(null);
        }
      } finally {
        setLoading(false);
        setSessionResolved(true);
        refreshInFlightRef.current = null;
      }
    })();
    refreshInFlightRef.current = task;
    return task;
  }, [reloadCategories, reloadNoteHistory, reloadStarmap, toast]);

  // 删改或批量导入账单触发 version 变化时，静默同步一次星图
  useEffect(() => {
    if (version > 0 && sessionRef.current && navigator.onLine) {
      reloadStarmap();
    }
  }, [version, reloadStarmap]);

  // 清理旧版游戏化缓存（已由「拾光星图」取代）
  useEffect(() => {
    try {
      localStorage.removeItem('zb:v1:gamification');
    } catch {
      /* 隐私模式忽略 */
    }
  }, []);

  useEffect(() => {
    refreshSession().then(() => syncPending({ silent: true }));
    const onUnauthorized = () => {
      setSession(null);
      sessionRef.current = null;
    };
    const onOnline = () => {
      setOnline(true);
      refreshSession().then(() => syncPending());
    };
    const onOffline = () => setOnline(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        // 回到前台：隔一分钟以上就顺带刷新会话（新的加入申请、被移出家庭、申请被同意都靠它及时呈现）
        if (Date.now() - lastRefreshRef.current > 60_000) refreshSession().then(() => syncPending({ silent: true }));
        else syncPending({ silent: true });
      }
    };

    window.addEventListener('zb:unauthorized', onUnauthorized);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('zb:unauthorized', onUnauthorized);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refreshSession, syncPending]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('zb-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#090913' : '#f5f3ee');
  }, [theme]);

  // 主题切换：支持 View Transitions API 时从点击处以圆形揭幕扩散；否则（或减少动态效果时）直接切换
  const toggleTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      const next: Theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => { ready: Promise<void> };
      };
      if (!doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setTheme(next);
        return;
      }
      const x = origin?.x ?? window.innerWidth / 2;
      const y = origin?.y ?? window.innerHeight / 2;
      const r = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
      const vt = doc.startViewTransition(() => {
        document.documentElement.dataset.theme = next;
        flushSync(() => setTheme(next));
      });
      vt.ready
        .then(() => {
          document.documentElement.animate(
            { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
            { duration: 620, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', pseudoElement: '::view-transition-new(root)' },
          );
        })
        .catch(() => {});
    },
    [],
  );

  const memberMap = useMemo(() => new Map(session?.members.map((m) => [m.id, m]) ?? []), [session]);

  const value: Store = {
    session,
    joinRequest,
    withdrawRequest: async () => {
      await api('/auth/request', 'DELETE');
      logoutIntent = true;
      joinRequestRef.current = null;
      setJoinRequest(null);
      clearUserCaches();
    },
    loading,
    sessionResolved,
    refreshSession,
    patchUser,
    calm,
    setPrefs,
    logout: async () => {
      logoutIntent = true;
      await api('/auth/logout', 'POST').catch(() => {});
      clearUserCaches();
      joinRequestRef.current = null;
      setJoinRequest(null);
      setSession(null);
      sessionRef.current = null;
      setPendingTxs([]);
      setOptimisticTxs([]);
      setNoteHistory({});
      prevStarmapRef.current = null;
      setStarmap(null);
      setMemberFilter(0);
    },
    categories,
    reloadCategories,
    version,
    bump,
    month,
    setMonth,
    memberFilter,
    setMemberFilter,
    memberById: (id) => memberMap.get(id),
    theme,
    toggleTheme,
    toast,
    celebrate,
    patchBurst,
    starmap,
    reloadStarmap,
    applyStarmap,
    confirmBreeze,
    undoBreeze,
    logStarEvent,
    entry,
    openEntry: (tx) => setEntry({ open: true, tx }),
    closeEntry: () => setEntry((e) => ({ ...e, open: false })),
    online,
    syncing,
    pendingTxs,
    enqueueTx,
    removePendingTx,
    settlePendingTxs,
    optimisticTxs,
    addOptimisticTx,
    dropOptimisticTx,
    syncPending,
    noteHistory,
    rememberNote,
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      {burstMounted && (
        <Suspense fallback={null}>
          <SaveBurst burst={burst} />
        </Suspense>
      )}
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center pt-safe"
      >
        <AnimatePresence>
          {toastMsg && (
            <motion.div
              key={toastMsg.id}
              initial={{ opacity: 0, y: -16, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.95 }}
              className="glass glass-strong rounded-full px-5 py-2.5 text-sm font-medium"
            >
              {toastMsg.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
