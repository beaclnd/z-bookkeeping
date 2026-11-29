import { AnimatePresence, motion } from 'motion/react';
import { Check } from 'lucide-react';
import { money } from '../lib/format';
import type { TxType } from '../types';

export interface BurstPayload {
  id: number;
  icon: string;
  color: string;
  type: TxType;
  amount: number;
  offline?: boolean;
}

const RAYS = Array.from({ length: 8 }, (_, i) => {
  const rad = (i * Math.PI) / 4;
  return { x: Math.cos(rad) * 52, y: Math.sin(rad) * 34 };
});

export default function SaveBurst({ burst }: { burst: BurstPayload | null }) {
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-[65] flex justify-center">
      <AnimatePresence>
        {burst && (
          <motion.div
            key={burst.id}
            initial={{ opacity: 0, y: 20, scale: 0.78 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -18, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="relative"
          >
            {/* 8 道轻盈光粒绽放（纯 transform/opacity） */}
            {RAYS.map((r, i) => (
              <motion.span
                key={i}
                className="absolute top-1/2 left-1/2 size-1.5 rounded-full"
                style={{ background: i % 2 === 0 ? burst.color : '#a78bfa' }}
                initial={{ x: 0, y: 0, scale: 0, opacity: 1 }}
                animate={{ x: r.x, y: r.y, scale: [0, 1.2, 0], opacity: [1, 0.9, 0] }}
                transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
              />
            ))}

            <div className="glass-strong flex items-center gap-2.5 rounded-full py-2 pr-4 pl-2.5 shadow-xl">
              <span
                className="relative grid size-8 place-items-center rounded-full text-base"
                style={{ background: burst.color + '28' }}
              >
                {burst.icon}
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 22, delay: 0.06 }}
                  className="absolute -right-0.5 -bottom-0.5 grid size-4 place-items-center rounded-full bg-emerald-500 text-white"
                >
                  <Check size={10} strokeWidth={3} />
                </motion.span>
              </span>
              <div className="leading-tight">
                <div className={`num text-sm font-bold ${burst.type === 'income' ? 'text-income' : 'text-expense'}`}>
                  {burst.type === 'income' ? '+' : '-'}¥{money(burst.amount)}
                </div>
                <div className="text-[10px] text-muted">{burst.offline ? '已暂存本地，联网自动同步' : '已记入账本'}</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
