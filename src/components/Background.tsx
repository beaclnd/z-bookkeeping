import type { CSSProperties } from 'react';

/**
 * 漂浮光尘：[left vw, top %, 时长 s, 延迟 s, 粒径 px, 横向漂移 px]（固定排布，避免每次渲染随机）。
 * 只留 7 颗、横竖都错开铺开：点到为止的氛围，不抢内容
 */
const MOTES: [number, number, number, number, number, number][] = [
  [8, 62, 13, -2, 7, 26], [22, 24, 16, -9, 5, -18], [36, 82, 12, -5, 7, 20], [50, 40, 15, -12, 6, 14],
  [64, 16, 14, -3, 5, -16], [79, 66, 17, -7, 7, 18], [92, 32, 13, -10, 6, -20],
];

export default function Background() {
  return (
    <>
      <div className="bg-scene" aria-hidden="true" />
      {/* 环境光：三团柔光缓慢漂移 + 一束从左上方照进来的晨光（深色为月光），更新统一降到每秒约 8 次 */}
      <div className="bg-drift" aria-hidden="true">
        <i />
        <i />
        <i />
        <span className="bg-beam" />
      </div>
      <div className="bg-grain" aria-hidden="true" />
      {/* 光尘：在晨光里缓缓漂浮的光点，只铺在屏幕上半部（不经过底部导航的毛玻璃） */}
      <div className="bg-motes" aria-hidden="true">
        {MOTES.map((m, i) => (
          <i
            key={i}
            style={{ left: `${m[0]}vw`, top: `${m[1]}%`, '--d': `${m[2]}s`, '--dl': `${m[3]}s`, '--sz': `${m[4]}px`, '--dx': `${m[5]}px` } as CSSProperties}
          />
        ))}
      </div>
    </>
  );
}
