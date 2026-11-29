import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, LazyMotion, MotionConfig } from 'motion/react';
import { useStore } from './store';
import Background from './components/Background';
import { Skeleton } from './components/ui';
import Login from './pages/Login';

const loadMotionFeatures = () => import('./lib/motionFeatures').then((m) => m.default);
const loadHome = () => import('./pages/Home');
const loadStats = () => import('./pages/Stats');
const loadFamily = () => import('./pages/Family');
const loadMe = () => import('./pages/Me');
const loadEntrySheet = () => import('./components/EntrySheet');

const Home = lazy(loadHome);
const Stats = lazy(loadStats);
const Family = lazy(loadFamily);
const Me = lazy(loadMe);
const BottomNav = lazy(() => import('./components/BottomNav'));
const EntrySheet = lazy(loadEntrySheet);
const Splash = lazy(() => import('./components/Splash'));

type NetworkConnection = { saveData?: boolean; effectiveType?: string };

function TabFallback() {
  return (
    <div className="space-y-4 pt-2">
      <Skeleton className="h-10 w-36" />
      <Skeleton className="h-56" />
      <Skeleton className="h-40" />
    </div>
  );
}

function Protected() {
  const { session, entry } = useStore();
  const location = useLocation();
  const [sheetMounted, setSheetMounted] = useState(false);

  useEffect(() => {
    if (entry.open) setSheetMounted(true);
  }, [entry.open]);

  // 等待首屏加载并稳定（load + 2s）后再在空闲时静默预加载其他 Tab 与记账面板，避免抢占首屏 LCP 带宽与主线程
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: NetworkConnection }).connection;
    const isConstrained = Boolean(conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g');

    let cancelled = false;
    let delayTimer: number | undefined;
    let idleId: number | undefined;

    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const prefetch = () => {
      if (cancelled) return;
      loadEntrySheet().catch(() => {});
      loadFamily().catch(() => {});
      loadMe().catch(() => {});
      if (!isConstrained) loadStats().catch(() => {});
    };

    const scheduleAfterLoad = () => {
      delayTimer = window.setTimeout(() => {
        if (cancelled) return;
        if (win.requestIdleCallback) {
          idleId = win.requestIdleCallback(prefetch, { timeout: 3000 });
        } else {
          prefetch();
        }
      }, 2000);
    };

    if (document.readyState === 'complete') {
      scheduleAfterLoad();
    } else {
      window.addEventListener('load', scheduleAfterLoad, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', scheduleAfterLoad);
      if (delayTimer !== undefined) window.clearTimeout(delayTimer);
      if (idleId !== undefined) win.cancelIdleCallback?.(idleId);
    };
  }, []);

  if (!session) return <Navigate to="/login" replace />;
  return (
    <>
      <main className="mx-auto min-h-lvh max-w-md px-4 pt-safe pb-nav-safe">
        <Suspense fallback={<TabFallback />}>
          <div key={location.pathname} className="animate-page-in">
            <Outlet />
          </div>
        </Suspense>
      </main>
      <Suspense fallback={null}>
        <BottomNav />
        {(sheetMounted || entry.open) && <EntrySheet />}
      </Suspense>
    </>
  );
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { session } = useStore();
  if (session) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  const { loading } = useStore();
  // 仅在手机独立 PWA 模式下保留 850ms 艺术开屏展示，普通浏览器冷启动零人为延迟（优化 LCP / Speed Index）
  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);
  const [introReady, setIntroReady] = useState(!isStandalone);

  useEffect(() => {
    if (!isStandalone) return;
    const t = window.setTimeout(() => setIntroReady(true), 850);
    return () => window.clearTimeout(t);
  }, [isStandalone]);

  const showSplash = loading || !introReady;

  return (
    <LazyMotion features={loadMotionFeatures} strict>
      <MotionConfig reducedMotion="user">
        <Background />
        <AnimatePresence>
          {showSplash && (
            <Suspense fallback={null}>
              <Splash />
            </Suspense>
          )}
        </AnimatePresence>
        {!loading && (
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnly>
                  <Login />
                </PublicOnly>
              }
            />
            <Route element={<Protected />}>
              <Route index element={<Home />} />
              <Route path="stats" element={<Stats />} />
              <Route path="family" element={<Family />} />
              <Route path="me" element={<Me />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </MotionConfig>
    </LazyMotion>
  );
}
