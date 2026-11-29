import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import { useStore } from './store';
import Background from './components/Background';
import BottomNav from './components/BottomNav';
import EntrySheet from './components/EntrySheet';
import Splash from './components/Splash';
import { Skeleton } from './components/ui';
import Login from './pages/Login';
import Home from './pages/Home';

const loadStats = () => import('./pages/Stats');
const loadFamily = () => import('./pages/Family');
const loadMe = () => import('./pages/Me');

const Stats = lazy(loadStats);
const Family = lazy(loadFamily);
const Me = lazy(loadMe);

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
  const { session } = useStore();
  const location = useLocation();

  // 空闲时静默预加载其他 Tab 代码块，切换瞬间响应无卡顿
  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadStats().catch(() => {});
      loadFamily().catch(() => {});
      loadMe().catch(() => {});
    }, 1000);
    return () => window.clearTimeout(timer);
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
      <BottomNav />
      <EntrySheet />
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
    <>
      <Background />
      <AnimatePresence>{showSplash && <Splash />}</AnimatePresence>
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
    </>
  );
}
