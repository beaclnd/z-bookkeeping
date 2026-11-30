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
  peakY: number;
  endY: number;
  rot: number;
  scale: number;
  delay: number;
  kind: 'dot' | 'ribbon' | 'star' | 'coin';
  colorIdx: number;
}

// 18 颗重力弧线星光礼花微粒：先轻盈上扬再柔和飘落，全 GPU transform/opacity 120fps 丝滑
const PARTICLES: Particle[] = [
  { x: -86, peakY: -74, endY: -22, rot: -55, scale: 1.1, delay: 0.01, kind: 'star', colorIdx: 0 },
  { x: 86, peakY: -76, endY: -24, rot: 50, scale: 1.1, delay: 0.02, kind: 'star', colorIdx: 1 },
  { x: -112, peakY: -34, endY: 16, rot: -95, scale: 0.95, delay: 0.04, kind: 'ribbon', colorIdx: 2 },
  { x: 112, peakY: -36, endY: 14, rot: 90, scale: 0.95, delay: 0.03, kind: 'ribbon', colorIdx: 3 },
  { x: -56, peakY: -102, endY: -46, rot: -35, scale: 1.0, delay: 0.0, kind: 'ribbon', colorIdx: 1 },
  { x: 58, peakY: -100, endY: -44, rot: 38, scale: 1.0, delay: 0.01, kind: 'ribbon', colorIdx: 0 },
  { x: 0, peakY: -112, endY: -58, rot: 18, scale: 1.2, delay: 0.0, kind: 'star', colorIdx: 2 },
  { x: -94, peakY: 6, endY: 52, rot: -120, scale: 0.9, delay: 0.05, kind: 'dot', colorIdx: 3 },
  { x: 96, peakY: 4, endY: 50, rot: 120, scale: 0.9, delay: 0.05, kind: 'dot', colorIdx: 0 },
  { x: -34, peakY: -78, endY: -30, rot: -65, scale: 0.85, delay: 0.06, kind: 'coin', colorIdx: 2 },
  { x: 36, peakY: -80, endY: -32, rot: 65, scale: 0.85, delay: 0.06, kind: 'coin', colorIdx: 1 },
  { x: -70, peakY: 28, endY: 68, rot: -40, scale: 0.88, delay: 0.08, kind: 'star', colorIdx: 1 },
  { x: 70, peakY: 26, endY: 66, rot: 42, scale: 0.88, delay: 0.08, kind: 'star', colorIdx: 2 },
  { x: -18, peakY: -94, endY: -44, rot: -20, scale: 0.78, delay: 0.04, kind: 'dot', colorIdx: 3 },
  { x: 20, peakY: -92, endY: -42, rot: 22, scale: 0.78, delay: 0.05, kind: 'dot', colorIdx: 0 },
  { x: -124, peakY: -8, endY: 36, rot: -75, scale: 0.82, delay: 0.07, kind: 'star', colorIdx: 0 },
  { x: 124, peakY: -10, endY: 34, rot: 75, scale: 0.82, delay: 0.07, kind: 'star', colorIdx: 3 },
  { x: 0, peakY: 44, endY: 78, rot: 25, scale: 0.8, delay: 0.09, kind: 'dot', colorIdx: 1 },
];

const EXPENSE_TAGS = ['拾光记好啦 ✦', '入账完成 ✦', '已收好啦 ✦'];
const INCOME_TAGS = ['进账啦 ✦', '小金库 +1 ✦', '好运入袋 ✦'];

export default function SaveBurst({ burst }: { burst: BurstPayload | null }) {
  const isIncome = burst?.type === 'income';
  const accentRing = isIncome ? '#10b981' : burst?.color || '#7c5cff';
  const palette = burst
    ? isIncome
      ? ['#10b981', '#f59e0b', '#34d399', '#fbbf24']
      : [burst.color, '#7c5cff', '#ec4899', '#f59e0b']
    : [];

  const amountText = burst ? money(burst.amount) : '';
  const dotIdx = amountText.lastIndexOf('.');
  const intPart = dotIdx >= 0 ? amountText.slice(0, dotIdx) : amountText;
  const decPart = dotIdx >= 0 ? amountText.slice(dotIdx) : '';

  const tag = burst
    ? burst.offline
      ? '离线暂存 ☁️'
      : (isIncome ? INCOME_TAGS : EXPENSE_TAGS)[burst.id % 3]
    : '';

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-[15vh] z-[65] flex justify-center px-6">
      <AnimatePresence>
        {burst && (
          <motion.div
            key={burst.id}
            initial={{ opacity: 0, y: 34, scale: 0.68 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -34, scale: 0.9 }}
            transition={{
              opacity: { duration: 0.22, ease: 'easeOut' },
              scale: { type: 'spring', stiffness: 420, damping: 22, mass: 0.75 },
              y: { type: 'spring', stiffness: 360, damping: 24, mass: 0.8 },
            }}
            className="relative flex flex-col items-center"
          >
            {/* 柔和星芒底晕 */}
            <motion.span
              className="absolute -top-3 size-24 rounded-full"
              style={{
                background: `radial-gradient(circle, ${accentRing}44 0%, ${isIncome ? '#f59e0b22' : '#c084fc24'} 52%, transparent 72%)`,
              }}
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: [0.4, 1.35, 1.05], opacity: [0, 0.95, 0.55] }}
              transition={{ duration: 0.68, ease: [0.22, 1, 0.36, 1] }}
            />

            {/* 双重扩散流光波纹环 */}
            <motion.span
              className="absolute top-1 size-[68px] rounded-full"
              style={{ border: `2px solid ${accentRing}` }}
              initial={{ scale: 0.6, opacity: 0.9 }}
              animate={{ scale: 2.55, opacity: 0 }}
              transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
            />
            <motion.span
              className="absolute top-1 size-[68px] rounded-full"
              style={{ border: `1.5px solid ${isIncome ? '#fbbf24' : '#e879f9'}` }}
              initial={{ scale: 0.6, opacity: 0.75 }}
              animate={{ scale: 2.05, opacity: 0 }}
              transition={{ duration: 0.68, delay: 0.09, ease: [0.22, 1, 0.36, 1] }}
            />

            {/* 18 颗重力抛物线星光礼花 */}
            {PARTICLES.map((p, i) => {
              const color = palette[p.colorIdx % palette.length];
              return (
                <motion.span
                  key={i}
                  className="absolute top-9 left-1/2 -translate-x-1/2 -translate-y-1/2"
                  initial={{ x: 0, y: 0, scale: 0, rotate: 0, opacity: 0 }}
                  animate={{
                    x: [0, p.x * 0.68, p.x * 0.92, p.x],
                    y: [0, p.peakY, (p.peakY + p.endY) * 0.5, p.endY],
                    scale: [0, p.scale * 1.18, p.scale * 0.85, 0],
                    rotate: [0, p.rot * 0.8, p.rot * 1.5, p.rot * 2.1],
                    opacity: [0, 1, 0.95, 0],
                  }}
                  transition={{
                    duration: 0.92,
                    delay: p.delay,
                    times: [0, 0.42, 0.76, 1],
                    ease: [0.2, 0.9, 0.3, 1],
                  }}
                >
                  {p.kind === 'star' ? (
                    <span className="block text-[12px] leading-none" style={{ color }}>
                      ✦
                    </span>
                  ) : p.kind === 'coin' ? (
                    <span
                      className="block size-2.5 rounded-full ring-1 ring-white/70"
                      style={{ background: `linear-gradient(135deg, ${color}, #fef3c7)` }}
                    />
                  ) : p.kind === 'ribbon' ? (
                    <span className="block h-3 w-1.5 rounded-full" style={{ background: color }} />
                  ) : (
                    <span className="block size-2 rounded-full" style={{ background: color }} />
                  )}
                </motion.span>
              );
            })}

            {/* 弹跳挤压勋章（带斜向扫光 + 主题光晕） */}
            <motion.div
              initial={{ rotate: -14, scaleX: 0.72, scaleY: 0.58 }}
              animate={{
                rotate: [0, 9, -5, 2, 0],
                scaleX: [0.72, 1.14, 0.94, 1.03, 1],
                scaleY: [0.58, 0.92, 1.12, 0.98, 1],
              }}
              transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
              className="hero-ledger relative grid size-[72px] place-items-center overflow-hidden rounded-[24px]"
              style={{
                boxShadow: `0 18px 40px -10px ${accentRing}88, inset 0 1px 0 rgba(255,255,255,0.85)`,
              }}
            >
              {/* 斜向流光扫过 */}
              <motion.span
                initial={{ x: '-140%' }}
                animate={{ x: '240%' }}
                transition={{ duration: 0.65, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute inset-y-0 w-9 skew-x-[-22deg]"
                style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.68), transparent)' }}
              />

              {/* 分类图标跳跃登场 */}
              <motion.span
                initial={{ y: 12, scale: 0.65, rotate: -12 }}
                animate={{ y: [12, -8, 2, 0], scale: [0.65, 1.24, 0.95, 1], rotate: [-12, 10, -4, 0] }}
                transition={{ duration: 0.54, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
                className="relative text-[34px] leading-none"
              >
                {burst.icon}
              </motion.span>
            </motion.div>

            {/* 右下角灵动描边对勾印章（放在勋章外层防止 overflow-hidden 裁切） */}
            <motion.span
              initial={{ scale: 0, rotate: -25 }}
              animate={{ scale: [0, 1.26, 0.95, 1], rotate: [-25, 8, 0] }}
              transition={{ duration: 0.42, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="absolute top-[52px] left-[calc(50%+16px)] grid size-6.5 place-items-center rounded-full ring-2 ring-white/90 shadow-md dark:ring-[#15132b]"
              style={{
                background: isIncome
                  ? 'linear-gradient(135deg, #10b981, #f59e0b)'
                  : 'linear-gradient(135deg, #5639cf, #10b981)',
              }}
            >
              <svg viewBox="0 0 16 16" className="size-3.5">
                <motion.path
                  d="M3.4 8.5 L6.6 11.5 L12.6 4.7"
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.3, delay: 0.2, ease: 'easeOut' }}
                />
              </svg>
            </motion.span>

            {/* 悬浮光学金额琉璃胶囊 */}
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.88 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.32, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="hero-ledger mt-3 flex items-center gap-2 rounded-full px-4 py-1.5"
            >
              {burst.name && <span className="text-xs font-medium text-muted">{burst.name}</span>}
              <span className={`num text-[17px] font-extrabold ${isIncome ? 'text-income' : 'text-expense'}`}>
                {isIncome ? '+' : '-'}¥{intPart}
                {decPart && <span className="text-[0.72em] font-semibold opacity-70">{decPart}</span>}
              </span>
              <span className="rounded-full bg-accent/12 px-2 py-0.5 text-[10px] font-semibold text-accent">{tag}</span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
