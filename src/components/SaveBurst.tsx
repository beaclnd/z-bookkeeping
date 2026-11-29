import { AnimatePresence, m as motion } from 'motion/react';
import { money } from '../lib/format';
import type { TxType } from '../types';

export interface BurstPayload {
  id: number;
  icon: string;
  name?: string;
  color: string;
  type: TxType;
  amount: number;
  offline?: boolean;
}

interface Particle {
  x: number;
  y: number;
  rot: number;
  scale: number;
  delay: number;
  kind: 'dot' | 'ribbon' | 'star';
  colorIdx: number;
}

// 14 颗轻盈礼花微粒：弧形喷泉散开，全部使用纯 GPU transform/opacity
const PARTICLES: Particle[] = [
  { x: -78, y: -56, rot: -45, scale: 1.0, delay: 0.02, kind: 'star', colorIdx: 0 },
  { x: 76, y: -58, rot: 40, scale: 1.0, delay: 0.03, kind: 'star', colorIdx: 1 },
  { x: -102, y: -14, rot: -80, scale: 0.9, delay: 0.05, kind: 'ribbon', colorIdx: 2 },
  { x: 102, y: -16, rot: 75, scale: 0.9, delay: 0.04, kind: 'ribbon', colorIdx: 3 },
  { x: -52, y: -84, rot: -25, scale: 0.95, delay: 0.01, kind: 'ribbon', colorIdx: 1 },
  { x: 54, y: -82, rot: 30, scale: 0.95, delay: 0.02, kind: 'ribbon', colorIdx: 0 },
  { x: 0, y: -96, rot: 12, scale: 1.1, delay: 0.0, kind: 'star', colorIdx: 2 },
  { x: -86, y: 28, rot: -110, scale: 0.85, delay: 0.06, kind: 'dot', colorIdx: 3 },
  { x: 88, y: 26, rot: 110, scale: 0.85, delay: 0.06, kind: 'dot', colorIdx: 0 },
  { x: -34, y: -62, rot: -55, scale: 0.75, delay: 0.08, kind: 'dot', colorIdx: 2 },
  { x: 36, y: -64, rot: 55, scale: 0.75, delay: 0.07, kind: 'dot', colorIdx: 3 },
  { x: -64, y: 46, rot: -30, scale: 0.8, delay: 0.09, kind: 'star', colorIdx: 1 },
  { x: 64, y: 44, rot: 35, scale: 0.8, delay: 0.09, kind: 'star', colorIdx: 2 },
  { x: 0, y: 58, rot: 20, scale: 0.75, delay: 0.1, kind: 'dot', colorIdx: 0 },
];

export default function SaveBurst({ burst }: { burst: BurstPayload | null }) {
  const isIncome = burst?.type === 'income';
  const palette = burst
    ? isIncome
      ? ['#10b981', '#f59e0b', '#34d399', '#fbbf24']
      : [burst.color, '#a78bfa', '#f472b6', '#38bdf8']
    : [];

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[14vh] z-[65] flex justify-center px-6">
      <AnimatePresence>
        {burst && (
          <motion.div
            key={burst.id}
            initial={{ opacity: 0, y: 26, scale: 0.72 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -28, scale: 0.9 }}
            transition={{
              opacity: { duration: 0.22 },
              scale: { type: 'spring', stiffness: 420, damping: 24 },
              y: { type: 'spring', stiffness: 380, damping: 26 },
            }}
            className="relative flex flex-col items-center"
          >
            {/* 主题色光波扩散双环 */}
            <motion.span
              className="absolute top-3 size-16 rounded-full"
              style={{ border: `2px solid ${isIncome ? '#10b981' : burst.color}` }}
              initial={{ scale: 0.65, opacity: 0.85 }}
              animate={{ scale: 2.35, opacity: 0 }}
              transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
            />
            <motion.span
              className="absolute top-3 size-16 rounded-full"
              style={{ border: `1.5px solid ${isIncome ? '#fbbf24' : '#c084fc'}` }}
              initial={{ scale: 0.65, opacity: 0.7 }}
              animate={{ scale: 1.9, opacity: 0 }}
              transition={{ duration: 0.62, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            />

            {/* 礼花星光微粒 */}
            {PARTICLES.map((p, i) => {
              const color = palette[p.colorIdx % palette.length];
              return (
                <motion.span
                  key={i}
                  className="absolute top-10 left-1/2 -translate-x-1/2 -translate-y-1/2"
                  initial={{ x: 0, y: 0, scale: 0, rotate: 0, opacity: 1 }}
                  animate={{
                    x: [0, p.x * 0.85, p.x],
                    y: [0, p.y - 14, p.y + 16],
                    scale: [0, p.scale * 1.15, 0],
                    rotate: [0, p.rot, p.rot * 1.8],
                    opacity: [0, 1, 1, 0],
                  }}
                  transition={{
                    duration: 0.82,
                    delay: p.delay,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  {p.kind === 'star' ? (
                    <span className="block text-[11px] leading-none" style={{ color }}>
                      ✦
                    </span>
                  ) : p.kind === 'ribbon' ? (
                    <span className="block h-2.5 w-1.5 rounded-full" style={{ background: color }} />
                  ) : (
                    <span className="block size-2 rounded-full" style={{ background: color }} />
                  )}
                </motion.span>
              );
            })}

            {/* 弹跳分类圆章 + 描边对勾 */}
            <motion.div
              initial={{ rotate: -14, scale: 0.6 }}
              animate={{ rotate: [0, 8, -4, 0], scale: [0.6, 1.12, 0.96, 1] }}
              transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
              className="glass-strong relative grid size-16 place-items-center rounded-[22px] shadow-[0_16px_38px_-10px_rgba(88,70,180,0.42)]"
              style={{
                boxShadow: `0 16px 36px -10px ${isIncome ? '#10b98188' : burst.color + '88'}`,
              }}
            >
              <motion.span
                initial={{ y: 8, scale: 0.7 }}
                animate={{ y: [8, -6, 2, 0], scale: [0.7, 1.2, 0.95, 1] }}
                transition={{ duration: 0.5, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                className="text-3xl leading-none"
              >
                {burst.icon}
              </motion.span>

              {/* 右下角灵动描边对勾 */}
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: [0, 1.22, 1] }}
                transition={{ duration: 0.36, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                className="absolute -right-1.5 -bottom-1.5 grid size-6 place-items-center rounded-full shadow-md"
                style={{
                  background: isIncome
                    ? 'linear-gradient(135deg, #10b981, #f59e0b)'
                    : 'linear-gradient(135deg, #10b981, #06b6d4)',
                }}
              >
                <svg viewBox="0 0 16 16" className="size-3.5">
                  <motion.path
                    d="M3.5 8.5 L6.6 11.4 L12.5 4.8"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="2.3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.28, delay: 0.18, ease: 'easeOut' }}
                  />
                </svg>
              </motion.span>
            </motion.div>

            {/* 悬浮金额毛玻璃胶囊 */}
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.28, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="glass-strong mt-2.5 flex items-center gap-2 rounded-full px-4 py-1.5 shadow-lg"
            >
              {burst.name && <span className="text-xs font-medium text-muted">{burst.name}</span>}
              <span className={`num text-base font-extrabold ${isIncome ? 'text-income' : 'text-expense'}`}>
                {isIncome ? '+' : '-'}¥{money(burst.amount)}
              </span>
              <span className="rounded-full bg-accent/12 px-2 py-0.5 text-[10px] font-semibold text-accent">
                {burst.offline ? '已暂存 ☁️' : isIncome ? '进账啦 ✨' : '记好啦 ✨'}
              </span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
