import { m as motion } from 'motion/react';

const MOTES = [
  { x: -72, y: -54, size: 7, delay: 0.05, color: '#f472b6' },
  { x: 76, y: -44, size: 6, delay: 0.14, color: '#a78bfa' },
  { x: -82, y: 36, size: 5, delay: 0.22, color: '#38bdf8' },
  { x: 68, y: 52, size: 7, delay: 0.1, color: '#fb923c' },
  { x: 0, y: -86, size: 5, delay: 0.18, color: '#c084fc' },
  { x: -34, y: 74, size: 4, delay: 0.28, color: '#34d399' },
];

export default function Splash() {
  return (
    <motion.div
      key="splash-screen"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.04 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-6"
      style={{ background: 'var(--base)' }}
    >
      {/* 极光柔光背景层（纯 CSS 渐变，零 blur 滤镜开销） */}
      <div className="bg-scene !z-0" aria-hidden />

      <div className="relative z-10 flex flex-col items-center">
        {/* 中心艺术徽章 + 双层光轨 + 拾光微粒 */}
        <div className="relative grid size-44 place-items-center">
          {/* 外层细光环 */}
          <motion.svg
            aria-hidden="true"
            viewBox="0 0 180 180"
            className="absolute inset-0 size-full"
            initial={{ opacity: 0, scale: 0.78, rotate: -30 }}
            animate={{ opacity: 1, scale: 1, rotate: 330 }}
            transition={{
              opacity: { duration: 0.5 },
              scale: { duration: 0.7, ease: [0.22, 1, 0.36, 1] },
              rotate: { duration: 16, repeat: Infinity, ease: 'linear' },
            }}
          >
            <defs>
              <linearGradient id="sp-orbit-1" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.65" />
                <stop offset="50%" stopColor="#ec4899" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.6" />
              </linearGradient>
            </defs>
            <circle cx="90" cy="90" r="82" fill="none" stroke="url(#sp-orbit-1)" strokeWidth="1.2" strokeDasharray="110 38 42 28" strokeLinecap="round" />
          </motion.svg>

          {/* 内层反旋光环 */}
          <motion.svg
            aria-hidden="true"
            viewBox="0 0 180 180"
            className="absolute inset-0 size-full"
            initial={{ opacity: 0, scale: 0.85, rotate: 20 }}
            animate={{ opacity: 0.85, scale: 1, rotate: -340 }}
            transition={{
              opacity: { duration: 0.55 },
              scale: { duration: 0.7, ease: [0.22, 1, 0.36, 1] },
              rotate: { duration: 22, repeat: Infinity, ease: 'linear' },
            }}
          >
            <defs>
              <linearGradient id="sp-orbit-2" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fb7185" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.12" />
              </linearGradient>
            </defs>
            <circle cx="90" cy="90" r="64" fill="none" stroke="url(#sp-orbit-2)" strokeWidth="1.2" strokeDasharray="72 48" strokeLinecap="round" />
          </motion.svg>

          {/* 拾光汇聚光粒 */}
          {MOTES.map((m, idx) => (
            <motion.span
              key={idx}
              className="absolute rounded-full"
              style={{
                width: m.size,
                height: m.size,
                background: m.color,
                boxShadow: `0 0 10px ${m.color}`,
              }}
              initial={{ x: m.x, y: m.y, opacity: 0, scale: 0.4 }}
              animate={{
                x: [m.x, m.x * 0.45, m.x * 0.65],
                y: [m.y, m.y * 0.45, m.y * 0.65],
                opacity: [0, 0.9, 0.55],
                scale: [0.4, 1.15, 0.85],
              }}
              transition={{ duration: 1.1, delay: m.delay, ease: [0.22, 1, 0.36, 1] }}
            />
          ))}

          {/* 中心琉璃毛玻璃徽章 */}
          <motion.div
            initial={{ opacity: 0, scale: 0.68, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22, delay: 0.05 }}
            className="relative grid size-24 place-items-center overflow-hidden rounded-[28px] shadow-[0_20px_48px_-12px_rgba(139,92,246,0.55)]"
            style={{
              background: 'linear-gradient(135deg, #8b5cf6 0%, #d946ef 55%, #fb7185 100%)',
              border: '1px solid rgba(255,255,255,0.45)',
            }}
          >
            {/* 玻璃高光扫光 */}
            <div
              className="animate-shimmer pointer-events-none absolute inset-y-0 w-10"
              style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.42), transparent)' }}
            />
            {/* 内部玻璃柔光圆币 + 描边绘制的 ¥ */}
            <svg viewBox="0 0 64 64" className="relative size-14" aria-hidden="true">
              <motion.circle
                cx="32"
                cy="32"
                r="22"
                fill="rgba(255,255,255,0.16)"
                stroke="rgba(255,255,255,0.78)"
                strokeWidth="2.2"
                initial={{ pathLength: 0, opacity: 0.4 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1], delay: 0.12 }}
              />
              <motion.path
                d="M23 20 L32 32 L41 20 M32 32 L32 45 M24 35 L40 35 M24 41 L40 41"
                fill="none"
                stroke="#ffffff"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1], delay: 0.24 }}
              />
            </svg>
          </motion.div>
        </div>

        {/* 品牌文字优雅浮现 */}
        <motion.h1
          initial={{ opacity: 0, y: 10, letterSpacing: '0.22em' }}
          animate={{ opacity: 1, y: 0, letterSpacing: '0.08em' }}
          transition={{ duration: 0.65, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="text-gradient mt-5 text-[28px] font-extrabold"
        >
          拾光记账
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.38, ease: 'easeOut' }}
          className="mt-2 text-xs tracking-[0.14em] text-muted"
        >
          拾起生活每一束光 · 从容记录每一笔收支
        </motion.p>

        {/* 流光进度条 */}
        <div className="mt-7 h-1 w-28 overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '100%' }}
            transition={{ duration: 1.15, repeat: Infinity, ease: 'easeInOut' }}
            className="h-full w-2/3 rounded-full"
            style={{ background: 'linear-gradient(90deg, transparent, #8b5cf6, #ec4899, transparent)' }}
          />
        </div>
      </div>
    </motion.div>
  );
}
