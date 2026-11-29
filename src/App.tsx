import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { motion } from 'motion/react';
import { useStore } from './store';
import Background from './components/Background';
import BottomNav from './components/BottomNav';
import EntrySheet from './components/EntrySheet';
import Login from './pages/Login';
import Home from './pages/Home';
import Stats from './pages/Stats';
import Family from './pages/Family';
import Me from './pages/Me';

function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <motion.div
        animate={{ scale: [1, 1.08, 1], opacity: [0.7, 1, 0.7] }}
        transition={{ repeat: Infinity, duration: 1.6 }}
        className="text-gradient text-2xl font-bold"
      >
        拾光记账
      </motion.div>
    </div>
  );
}

function Protected() {
  const { session, loading } = useStore();
  if (loading) return <Splash />;
  if (!session) return <Navigate to="/login" replace />;
  return (
    <>
      <main className="mx-auto max-w-md px-4 pt-safe pb-32">
        <Outlet />
      </main>
      <BottomNav />
      <EntrySheet />
    </>
  );
}

function PublicOnly({ children }: { children: React.ReactNode }) {
  const { session, loading } = useStore();
  if (loading) return <Splash />;
  if (session) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <>
      <Background />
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
    </>
  );
}
