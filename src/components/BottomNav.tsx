import { NavLink } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChartPie, Plus, ReceiptText, UserRound, Users, type LucideIcon } from 'lucide-react';
import { useStore } from '../store';

function Tab({ to, label, Icon }: { to: string; label: string; Icon: LucideIcon }) {
  return (
    <NavLink
      to={to}
      end
      className="relative flex flex-col items-center justify-center gap-0.5 rounded-2xl py-2 transition-transform active:scale-92"
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span
              layoutId="nav-active"
              className="absolute inset-x-1.5 inset-y-1 rounded-2xl bg-accent/12 dark:bg-white/12"
              transition={{ type: 'spring', stiffness: 480, damping: 36 }}
            />
          )}
          <Icon
            size={20}
            strokeWidth={isActive ? 2.35 : 1.75}
            className={`relative transition-colors ${isActive ? 'text-accent' : 'text-muted'}`}
          />
          <span className={`relative text-[10px] leading-tight transition-colors ${isActive ? 'font-semibold text-accent' : 'text-muted'}`}>
            {label}
          </span>
        </>
      )}
    </NavLink>
  );
}

export default function BottomNav() {
  const { openEntry, entry } = useStore();
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-safe">
      <div className="glass-strong pointer-events-auto mx-auto grid h-[62px] max-w-md grid-cols-5 items-center rounded-[28px] px-1.5 shadow-[0_12px_36px_-10px_rgba(88,70,180,0.28)]">
        <Tab to="/" label="明细" Icon={ReceiptText} />
        <Tab to="/stats" label="统计" Icon={ChartPie} />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => openEntry()}
            aria-label="记一笔"
            className="btn-primary -mt-7 grid size-14 place-items-center rounded-full shadow-[0_12px_28px_-6px_rgba(168,85,247,0.6)] ring-4 ring-white/75 transition-transform duration-200 active:scale-90 dark:ring-[#15132b]/85"
          >
            <Plus
              size={26}
              strokeWidth={2.6}
              className={`transition-transform duration-300 ${entry.open ? 'rotate-45' : 'rotate-0'}`}
            />
          </button>
        </div>
        <Tab to="/family" label="家庭" Icon={Users} />
        <Tab to="/me" label="我的" Icon={UserRound} />
      </div>
    </nav>
  );
}
