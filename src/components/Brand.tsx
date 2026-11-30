import type { ReactNode } from 'react';

/** ¥ 光币品牌徽标（与 index.html 静态启动壳中的 SVG 保持一致） */
export function BrandCoin() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="22" fill="rgba(255,255,255,0.15)" stroke="rgba(255,255,255,0.82)" strokeWidth="2.2" />
      <path
        d="M23 20 L32 32 L41 20 M32 32 L32 45 M24 35 L40 35 M24 41 L40 41"
        fill="none"
        stroke="#fff"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * 品牌锚点块：静态启动壳 / 启动页 / 登录页共用同一盒模型与位置。
 * - around：围绕徽标的装饰层（光轨、光点）
 * - markClassName / glowClassName：为徽标与光晕挂载各自页面的动效
 */
export function BrandAnchor({
  around,
  markClassName = '',
  glowClassName = '',
  children,
}: {
  around?: ReactNode;
  markClassName?: string;
  glowClassName?: string;
  children?: ReactNode;
}) {
  return (
    <div className="brand-anchor">
      <div className="brand-mark-wrap" aria-hidden="true">
        {around}
        <span className={`brand-glow ${glowClassName}`} />
        <div className={`brand-mark ${markClassName}`}>
          <span
            className="animate-shimmer pointer-events-none absolute inset-y-0 w-8"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.42), transparent)' }}
          />
          <BrandCoin />
        </div>
      </div>
      <h1 className="brand-title">拾光记账</h1>
      <p className="brand-sub">拾起生活每一束光 · 从容记录每一笔收支</p>
      {children}
    </div>
  );
}
