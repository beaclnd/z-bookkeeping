import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { isLogoutIntent, redirectTarget, useStore } from './store';
import Background from './components/Background';
import { Skeleton } from './components/ui';
import Login from './pages/Login';
import Intro from './components/Intro';
import { bootPath, bootWeavePending, signalPageReady } from './lib/boot';
import { BootStage } from './components/Weave';

const loadHome = () => import('./pages/Home');
const loadStats = () => import('./pages/Stats');
const loadFamily = () => import('./pages/Family');
const loadMe = () => import('./pages/Me');
const Waiting = lazy(() => import('./pages/Waiting'));
const loadEntrySheet = () => import('./components/EntrySheet');
const loadSaveBurst = () => import('./components/SaveBurst');
const loadStarmapSheet = () => import('./components/StarmapSheet');
const loadMonthlyWrapped = () => import('./components/MonthlyWrappedModal');

const Home = lazy(loadHome);
const Stats = lazy(loadStats);
const Family = lazy(loadFamily);
const Me = lazy(loadMe);
const BottomNav = lazy(() => import('./components/BottomNav'));
const EntrySheet = lazy(loadEntrySheet);

type NetworkConnection = { saveData?: boolean; effectiveType?: string };

/** 放在页面 Suspense 内：懒加载的目标页面首次提交后才挂载，用来通知开场「页面已就绪」 */
function PageReadySignal() {
  useEffect(() => {
    signalPageReady();
  }, []);
  return null;
}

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
      loadStarmapSheet().catch(() => {});
      // 「流光」：掬光点按反馈与事件粒子都在空闲时才加载，不占首屏
      import('./lib/pressGlow').then((m) => m.installPressGlow()).catch(() => {});
      import('./lib/fx').catch(() => {});
      // 明细页也要预取：从统计 / 家庭等深链接冷启动时，首次切回明细不再等待网络加载分包
      loadHome().catch(() => {});
      loadFamily().catch(() => {});
      loadMe().catch(() => {});
      if (!isConstrained) {
        loadStats().catch(() => {});
        loadMonthlyWrapped().catch(() => {});
      }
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
  if (!session) {
    return (
      <>
        <Navigate to="/login" replace state={isLogoutIntent() ? undefined : { from: location }} />
        {bootWeavePending() && <BootStage />}
      </>
    );
  }
  return (
    <>
      <main className="mx-auto min-h-lvh max-w-md px-4 pt-safe pb-nav-safe">
        <Suspense fallback={<TabFallback />}>
          <div key={location.pathname} className="animate-page-in">
            <Outlet />
            <PageReadySignal />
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
  const { loading, joinRequest } = useStore();
  // 已登录（有本地会话缓存）冷启动：「问候 + 光幕升起」开场覆盖在照常渲染的页面之上；
  // 未登录路径的开场（掬光织卡 + 晨光显影）由登录页自身完成
  const [introOn, setIntroOn] = useState(bootPath === 'app');
  const endIntro = useCallback(() => setIntroOn(false), []);

  return (
    <>
      <Background />
      {introOn && <Intro onDone={endIntro} />}
      {/* 等户主同意的申请人：无论访问哪个地址都只显示等待页 */}
      {!loading && joinRequest && (
        <Suspense fallback={null}>
          <Waiting />
        </Suspense>
      )}
      {!loading && !joinRequest && (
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
