import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { api } from './api';
import { thisMonth } from './lib/format';
import type { Category, Member, Session, Transaction } from './types';

type Theme = 'light' | 'dark';

interface Store {
  session: Session | null;
  loading: boolean;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  categories: Category[];
  reloadCategories: () => Promise<void>;
  /** 数据版本号，增删改账目后 +1，页面据此刷新 */
  version: number;
  bump: () => void;
  month: string;
  setMonth: (m: string) => void;
  /** 0 = 全家 */
  memberFilter: number;
  setMemberFilter: (id: number) => void;
  memberById: (id: number) => Member | undefined;
  theme: Theme;
  toggleTheme: () => void;
  toast: (text: string) => void;
  entry: { open: boolean; tx?: Transaction };
  openEntry: (tx?: Transaction) => void;
  closeEntry: () => void;
}

const Ctx = createContext<Store | null>(null);

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [version, setVersion] = useState(0);
  const [month, setMonth] = useState(thisMonth());
  const [memberFilter, setMemberFilter] = useState(0);
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme as Theme) || 'light');
  const [entry, setEntry] = useState<{ open: boolean; tx?: Transaction }>({ open: false });
  const [toastMsg, setToastMsg] = useState<{ id: number; text: string } | null>(null);
  const timer = useRef<number | undefined>(undefined);

  const toast = useCallback((text: string) => {
    setToastMsg({ id: Date.now(), text });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  const reloadCategories = useCallback(async () => {
    setCategories(await api<Category[]>('/categories'));
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const s = await api<Session>('/me');
      setSession(s);
      await reloadCategories();
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, [reloadCategories]);

  useEffect(() => {
    refreshSession();
    const onUnauthorized = () => setSession(null);
    window.addEventListener('zb:unauthorized', onUnauthorized);
    return () => window.removeEventListener('zb:unauthorized', onUnauthorized);
  }, [refreshSession]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('zb-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b0a1c' : '#eef0fb');
  }, [theme]);

  const memberMap = useMemo(() => new Map(session?.members.map((m) => [m.id, m]) ?? []), [session]);

  const value: Store = {
    session,
    loading,
    refreshSession,
    logout: async () => {
      await api('/auth/logout', 'POST').catch(() => {});
      setSession(null);
      setMemberFilter(0);
    },
    categories,
    reloadCategories,
    version,
    bump: () => setVersion((v) => v + 1),
    month,
    setMonth,
    memberFilter,
    setMemberFilter,
    memberById: (id) => memberMap.get(id),
    theme,
    toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
    toast,
    entry,
    openEntry: (tx) => setEntry({ open: true, tx }),
    closeEntry: () => setEntry((e) => ({ ...e, open: false })),
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center pt-safe">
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
