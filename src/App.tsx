import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { isLogoutIntent, redirectTarget, useStore } from './store';
import Background from './components/Background';
import { Skeleton } from './components/ui';
import Login from './pages/Login';
import Splash from './components/Splash';

const loadHome = () => import('./pages/Home');
const loadStats = () => import('./pages/Stats');
const loadFamily = () => import('./pages/Family');
const loadMe = () => import('./pages/Me');
const loadEntrySheet = () => import('./components/EntrySheet');
const loadSaveBurst = () => import('./components/SaveBurst');

const Home = lazy(loadHome);
const Stats = lazy(loadStats);
const Family = lazy(loadFamily);
const Me = lazy(loadMe);
const BottomNav = lazy(() => import('./components/BottomNav'));
const EntrySheet = lazy(loadEntrySheet);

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
      loadEntrySheet()
        .then(() => {
          if (!cancelled) setSheetMounted(true);
        })
        .catch(() => {});
      loadSaveBurst().catch(() => {});
      // 明细页也要预取：从统计 / 家庭等深链接冷启动时，首次切回明细不再等待网络加载分包
      loadHome().catch(() => {});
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

  // 记住来源页面（含查询参数），登录或会话校验通过后回到这里；主动退出登录除外
  if (!session) return <Navigate to="/login" replace state={isLogoutIntent() ? undefined : { from: location }} />;
  return (
    <>
      <main className="mx-auto min-h-lvh max-w-md px-4 pt-safe pb-nav-safe">
        <Suspense fallback={<TabFallback />}>
          <div key={location.pathname} className="animate-page-in">
            <Outlet />
          </div>
        </Suspense>
      </main>
      {/* 底栏与记账面板必须各自独立的 Suspense 边界：面板懒加载首次挂载时会挂起一次，
          若共用边界，React 会把已显示的底栏一并隐藏为 fallback，造成「底栏消失再出现」 */}
      <Suspense fallback={null}>
        <BottomNav />
      </Suspense>
      <Suspense fallback={null}>{(sheetMounted || entry.open) && <EntrySheet />}</Suspense>
    </>
  );
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { session } = useStore();
  const location = useLocation();
  if (session) return <Navigate to={redirectTarget(location.state)} replace />;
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
  // 启动页同步打包（~2KB，纯 CSS 动画），避免懒加载期间出现空白；退场淡出 450ms 后卸载
  const [splashMounted, setSplashMounted] = useState(showSplash);
  useEffect(() => {
    if (showSplash) {
      setSplashMounted(true);
      return;
    }
    const t = window.setTimeout(() => setSplashMounted(false), 460);
    return () => window.clearTimeout(t);
  }, [showSplash]);

  return (
    <>
      <Background />
      {splashMounted && <Splash leaving={!showSplash} />}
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
