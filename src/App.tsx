import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { useStore } from './store';
import Background from './components/Background';
import BottomNav from './components/BottomNav';
import EntrySheet from './components/EntrySheet';
import Splash from './components/Splash';
import { Skeleton } from './components/ui';
import Login from './pages/Login';
import Home from './pages/Home';

const Stats = lazy(() => import('./pages/Stats'));
const Family = lazy(() => import('./pages/Family'));
const Me = lazy(() => import('./pages/Me'));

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
  if (!session) return <Navigate to="/login" replace />;
  return (
    <>
      <main className="mx-auto min-h-lvh max-w-md px-4 pt-safe pb-nav-safe">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          <Suspense fallback={<TabFallback />}>
            <Outlet />
          </Suspense>
        </motion.div>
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
  // 让开屏艺术动效至少优雅展示 900ms，避免闪烁
  const [introReady, setIntroReady] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setIntroReady(true), 900);
    return () => window.clearTimeout(t);
  }, []);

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
