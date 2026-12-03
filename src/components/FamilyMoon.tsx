import { useId } from 'react';
import { FULL_MOON_BUDGET_DAYS, FULL_MOON_RATIO } from '../lib/stars';
import type { FamilyLight } from '../types';

/**
 * 盈亏月：按离满月的进度 k（0–1）从右侧盈满，满月即整轮。
 * 右半圆 + 明暗分界线（半椭圆，横半轴 r·|1−2k|）围成亮面；k < 0.5 分界线向右凸（蛾眉），k > 0.5 向左凸（盈凸）。
 */
export function MoonGlyph({ illumination, size = 40, full = false, className = '' }: { illumination: number; size?: number; full?: boolean; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const k = full ? 1 : Math.max(0, Math.min(1, illumination));
  const r = 20;
  const c = 24;
  const rx = Math.abs(1 - 2 * k) * r;
  const sweep = k > 0.5 ? 1 : 0;
  const lit =
    k >= 0.999
      ? `M${c} ${c - r} A${r} ${r} 0 1 1 ${c} ${c + r} A${r} ${r} 0 1 1 ${c} ${c - r}Z`
      : `M${c} ${c - r} A${r} ${r} 0 0 1 ${c} ${c + r} A${rx.toFixed(2)} ${r} 0 0 ${sweep} ${c} ${c - r}Z`;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" className={className}>
      <defs>
        <radialGradient id={`mg-${uid}`} cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="0.55" stopColor="#ffe6b8" />
          <stop offset="1" stopColor="#f5c46a" />
        </radialGradient>
        <radialGradient id={`mh-${uid}`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.6" stopColor="#ffd48a" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffd48a" stopOpacity="0" />
        </radialGradient>
      </defs>
      {full && <circle cx={c} cy={c} r={24} fill={`url(#mh-${uid})`} />}
      {/* 浅色星图纸：满月外圈一道朱砂虚线，像在星图上圈注（其余场景隐藏） */}
      {full && <circle className="moon-cinnabar" cx={c} cy={c} r={23} fill="none" stroke="#b8402c" strokeOpacity={0.4} strokeWidth={0.9} strokeDasharray="1.5 2" />}
      <circle cx={c} cy={c} r={r} fill="currentColor" fillOpacity={0.1} stroke="currentColor" strokeOpacity={0.16} strokeWidth={0.8} />
      {k > 0.005 && <path d={lit} fill={`url(#mg-${uid})`} />}
    </svg>
  );
}

/** 家庭月相卡：本月月相 + 满月进度 + 年轮（最近 12 个完整月份） */
export function FamilyMoonCard({ family, className = '' }: { family: FamilyLight; className?: string }) {
  const { moon, ring } = family;
  const target = Math.ceil(moon.days * FULL_MOON_RATIO);
  const need = Math.max(0, target - moon.litDays);
  return (
    <div className={className}>
      <div className="flex items-center gap-3.5">
        <span className={`relative grid shrink-0 place-items-center ${moon.full ? 'moon-full' : ''}`}>
          <MoonGlyph illumination={moon.illumination} full={moon.full} size={64} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="eyebrow">家庭月相 · {Number(moon.month.slice(5))}月</div>
          <div className="num mt-0.5 text-[15px] font-bold">
            全家点亮 {moon.litDays} / {moon.days} 天
          </div>
          <div className="mt-0.5 text-xs leading-relaxed text-muted">
            {moon.full ? '本月已是满月，全家同心' : `还差 ${need} 天满月 · 守住预算则 ${FULL_MOON_BUDGET_DAYS} 天即满`}
          </div>
        </div>
      </div>
      {ring.length > 0 && (
        <div className="mt-3.5">
          <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
            <span>年轮 · 最近 {ring.length} 个月</span>
            <span className="num">满月 {ring.filter((m) => m.full).length} 轮</span>
          </div>
          <div className="flex items-end justify-between gap-1">
            {ring.map((m) => (
              <span key={m.month} className="flex min-w-0 flex-1 flex-col items-center gap-0.5" title={`${m.month}：点亮 ${m.litDays} 天${m.full ? '，满月' : ''}`}>
                <MoonGlyph illumination={m.illumination} full={m.full} size={20} />
                <span className="num text-xs text-muted">{Number(m.month.slice(5))}</span>
              </span>
            ))}
          </div>
        </div>
      )}
      <p className="mt-2.5 text-xs leading-relaxed text-muted">只计全家有没有记，不比较任何金额；完全私密的成员只贡献天数，不显示是谁。</p>
    </div>
  );
}
