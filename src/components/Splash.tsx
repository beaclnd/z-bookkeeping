import type { CSSProperties } from 'react';
import { BrandAnchor } from './Brand';

/** 汇聚光点：从四周飞向徽标中心（拾光 = 把散落的光拾起来） */
const MOTES = [
  { x: -96, y: -64, size: 7, delay: 0.04, color: '#f472b6' },
  { x: 100, y: -52, size: 6, delay: 0.12, color: '#a78bfa' },
  { x: -108, y: 42, size: 5, delay: 0.2, color: '#38bdf8' },
  { x: 92, y: 64, size: 7, delay: 0.08, color: '#fb923c' },
  { x: 0, y: -112, size: 5, delay: 0.16, color: '#c084fc' },
  { x: -40, y: 104, size: 4, delay: 0.26, color: '#34d399' },
  { x: 56, y: -100, size: 4, delay: 0.3, color: '#fbbf24' },
  { x: 116, y: 6, size: 5, delay: 0.22, color: '#f472b6' },
];

/**
 * 艺术启动页（仅 PWA 独立模式冷启动 / 会话加载时出现）。
 * 纯 CSS 动画、零 motion 依赖：品牌块与 index.html 静态壳及登录页位置完全重合，
 * 在静态品牌之上叠加「光点汇聚 → 徽章绽放 → 双层反旋光轨」，退场仅淡出。
 */
export default function Splash({ leaving = false }: { leaving?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-50 overflow-hidden ${leaving ? 'splash-leave' : ''}`}
      style={{ background: 'var(--base)' }}
    >
      <div className="bg-scene !z-0" />
      <div className="boot z-10">
        <BrandAnchor
          glowClassName="splash-bloom"
          markClassName="splash-mark-pulse"
          around={
            <>
              <span className="splash-ring splash-ring-a">
                <svg viewBox="0 0 180 180">
                  <defs>
                    <linearGradient id="sp-orbit-1" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.7" />
                      <stop offset="50%" stopColor="#ec4899" stopOpacity="0.16" />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.62" />
                    </linearGradient>
                  </defs>
                  <circle cx="90" cy="90" r="86" fill="none" stroke="url(#sp-orbit-1)" strokeWidth="1.2" strokeDasharray="110 38 42 28" strokeLinecap="round" />
                  <circle cx="90" cy="4" r="2.6" fill="#a78bfa" />
                </svg>
              </span>
              <span className="splash-ring splash-ring-b">
                <svg viewBox="0 0 140 140">
                  <defs>
                    <linearGradient id="sp-orbit-2" x1="100%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#fb7185" stopOpacity="0.6" />
                      <stop offset="100%" stopColor="#a78bfa" stopOpacity="0.12" />
                    </linearGradient>
                  </defs>
                  <circle cx="70" cy="70" r="66" fill="none" stroke="url(#sp-orbit-2)" strokeWidth="1.2" strokeDasharray="72 48" strokeLinecap="round" />
                  <circle cx="136" cy="70" r="2" fill="#fb7185" />
                </svg>
              </span>
              {MOTES.map((m, i) => (
                <span
                  key={i}
                  className="splash-mote"
                  style={
                    {
                      width: m.size,
                      height: m.size,
                      marginLeft: -m.size / 2,
                      marginTop: -m.size / 2,
                      background: m.color,
                      boxShadow: `0 0 10px ${m.color}`,
                      '--x': `${m.x}px`,
                      '--y': `${m.y}px`,
                      '--delay': `${m.delay}s`,
                    } as CSSProperties
                  }
                />
              ))}
            </>
          }
        >
          <div className="splash-progress">
            <span />
          </div>
        </BrandAnchor>
      </div>
    </div>
  );
}
