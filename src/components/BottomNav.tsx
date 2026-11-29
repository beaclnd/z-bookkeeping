import { NavLink } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChartPie, Plus, ReceiptText, UserRound, Users, type LucideIcon } from 'lucide-react';
import { useStore } from '../store';

function Tab({ to, label, Icon }: { to: string; label: string; Icon: LucideIcon }) {
  return (
    <NavLink to={to} end className="relative flex flex-col items-center justify-center gap-0.5 py-2">
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="nav-active"
              className="absolute inset-x-2 inset-y-1 rounded-2xl bg-white/60 dark:bg-white/10"
              transition={{ type: 'spring', stiffness: 500, damping: 38 }}
            />
          )}
          <Icon size={20} strokeWidth={isActive ? 2.4 : 1.8} className={`relative ${isActive ? 'text-accent' : 'text-muted'}`} />
          <span className={`relative text-[10px] ${isActive ? 'font-semibold text-accent' : 'text-muted'}`}>{label}</span>
        </>
      )}
    </NavLink>
  );
}

export default function BottomNav() {
  const { openEntry } = useStore();
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-safe">
      <div className="glass glass-strong pointer-events-auto mx-auto grid h-16 max-w-md grid-cols-5 items-center rounded-[28px] px-1">
        <Tab to="/" label="明细" Icon={ReceiptText} />
        <Tab to="/stats" label="统计" Icon={ChartPie} />
        <div className="flex justify-center">
          <motion.button
            whileTap={{ scale: 0.88 }}
            whileHover={{ scale: 1.05 }}
            onClick={() => openEntry()}
            aria-label="记一笔"
            className="btn-primary -mt-9 grid size-15 place-items-center rounded-full ring-4 ring-white/40 dark:ring-white/10"
          >
            <Plus size={28} strokeWidth={2.6} />
          </motion.button>
        </div>
        <Tab to="/family" label="家庭" Icon={Users} />
        <Tab to="/me" label="我的" Icon={UserRound} />
      </div>
    </nav>
  );
}
