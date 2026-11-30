import type { ReactNode } from 'react';

/**
 * 「掬光」品牌字形：¥ 的双臂承接一颗四芒星光（与 scripts/gen-icons.mjs 的应用图标、index.html 静态启动壳一致）。
 * 底色由 .brand-mark 的 CSS 渐变提供，这里只绘制字形与星光。
 */
export function BrandCoin() {
  return (
    <svg viewBox="0 0 512 512" aria-hidden="true">
      <defs>
        <radialGradient id="bm-glow" cx="256" cy="172" r="130" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffe7a8" stopOpacity=".95" />
          <stop offset=".4" stopColor="#ffb35c" stopOpacity=".34" />
          <stop offset="1" stopColor="#ffb35c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="bm-star" cx="256" cy="172" r="62" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".35" stopColor="#fff3d1" />
          <stop offset="1" stopColor="#ffc25a" />
        </radialGradient>
      </defs>
      <g transform="translate(20.48 20.48) scale(.92)">
        <circle cx="256" cy="172" r="130" fill="url(#bm-glow)" />
        <g fill="none" stroke="#fff" strokeLinecap="round" strokeLinejoin="round">
          <path d="M146 138 L256 278 L366 138" strokeWidth="44" />
          <path d="M256 278 V398" strokeWidth="44" />
          <path d="M180 306 H332 M180 362 H332" strokeWidth="34" />
        </g>
        <path d="M256 112 C261 156 266 166 308 172 C266 178 261 188 256 232 C251 188 246 178 204 172 C246 166 251 156 256 112Z" fill="url(#bm-star)" />
      </g>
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
        {/* 开场「星光点燃」（样式与档位见 critical.css；动画相位由祖先的 --ag-t 对齐静态壳） */}
        <span className="ig-rays" />
        <span className={`brand-glow ${glowClassName}`} />
        <div className={`brand-mark ${markClassName}`}>
          <span
            className="animate-shimmer pointer-events-none absolute inset-y-0 w-8"
            style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.42), transparent)' }}
          />
          <BrandCoin />
        </div>
        <span className="ignite" />
      </div>
      <h1 className="brand-title">拾光记账</h1>
      <p className="brand-sub">拾起生活每一束光 · 从容记录每一笔收支</p>
      {children}
    </div>
  );
}
