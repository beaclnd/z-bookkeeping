import type { CSSProperties } from 'react';

/** 漂浮光尘：[left vw, top %, 时长 s, 延迟 s, 粒径 px, 横向漂移 px]（固定排布，避免每次渲染随机） */
const MOTES: [number, number, number, number, number, number][] = [
  [8, 62, 13, -2, 7, 26], [18, 30, 16, -9, 5, -18], [27, 78, 12, -5, 8, 20], [36, 18, 15, -12, 6, 14],
  [45, 54, 14, -1, 5, -22], [53, 86, 11, -7, 7, 18], [62, 36, 17, -3, 6, -16], [70, 70, 13, -10, 8, 24],
  [79, 22, 15, -6, 5, -20], [87, 58, 12, -4, 7, 16], [93, 82, 16, -13, 6, -14], [14, 92, 14, -8, 6, 22],
  [4, 24, 15, -11, 5, 18], [40, 72, 13, -6.5, 6, -20], [58, 12, 14, -2.5, 5, 16], [84, 40, 16, -9.5, 7, -18],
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
