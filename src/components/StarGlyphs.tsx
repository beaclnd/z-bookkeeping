import { useId, type CSSProperties } from 'react';
import { starsOf, type ConstellationSpec } from '../lib/stars';
import type { LightDayState } from '../types';

/** 品牌「掬光」四芒星（与徽标、开场同一造型） */
const STAR_PATH = 'M256 112 C261 156 266 166 308 172 C266 178 261 188 256 232 C251 188 246 178 204 172 C246 166 251 156 256 112Z';

/**
 * 四芒星：白芯渐变至星座光色；lit = false 时只显示淡淡的剪影。
 * 浅色星图纸里（见 styles.css）点亮的星多一道星座墨色描边，未点亮的星变为空心墨星
 */
export function StarGlyph({
  color = '#f5a32c',
  ink,
  size = 18,
  lit = true,
  className = '',
}: {
  color?: string;
  /** 星座深色（浅色星图纸的描边色） */
  ink?: string;
  size?: number;
  lit?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg viewBox="200 108 112 128" width={size} height={size * (128 / 112)} aria-hidden="true" className={className}>
      <defs>
        <radialGradient id={`sg-${uid}`} cx="256" cy="172" r="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.38" stopColor={lit ? color : 'currentColor'} stopOpacity={lit ? 1 : 0.35} />
          <stop offset="1" stopColor={lit ? color : 'currentColor'} stopOpacity={lit ? 0.85 : 0.18} />
        </radialGradient>
      </defs>
      {lit ? (
        <path d={STAR_PATH} className="star-lit" fill={`url(#sg-${uid})`} stroke={ink ?? color} strokeWidth={3.5} />
      ) : (
        <path d={STAR_PATH} className="star-unlit" fill="currentColor" fillOpacity={0.22} />
      )}
    </svg>
  );
}

/** 七日光谱：每格一颗小星，记过账为金、清风日为青、未点亮为淡点、未来为空 */
export function LightDots({ days, size = 6, gap = 3, className = '' }: { days: { state: LightDayState }[]; size?: number; gap?: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-flex items-center ${className}`} style={{ gap }}>
      {days.map((d, i) => (
        <span
          key={i}
          className="light-dot"
          data-state={d.state}
          style={{ width: size, height: size } as CSSProperties}
        />
      ))}
    </span>
  );
}

/**
 * 星座图：点亮的星带呼吸光晕与旋转星芒，两端都点亮的连线以光色连起、并有光点沿线流过；未点亮的星为剪影。
 * 只动 transform / opacity（光晕呼吸、星芒、流光、入场弹亮），不逐帧重绘。
 * 容器设为 size 容器：流光的位移用 cqw / cqh 表达，随卡片宽度自适应
 */
export function ConstellationArt({
  spec,
  litIds,
  freshIds,
  selectedId,
  onSelect,
  className = '',
}: {
  spec: ConstellationSpec;
  litIds: Set<string>;
  /** 本次刚点亮的星（播放一次点亮动画） */
  freshIds?: Set<string>;
  selectedId?: string | null;
  onSelect?: (starId: string, el: HTMLElement) => void;
  className?: string;
}) {
  const stars = starsOf(spec.id);
  const { points, lines } = spec.layout;
  return (
    <div className={`constellation-art relative ${className}`} style={{ aspectRatio: '100 / 64', '--ci': spec.ink } as CSSProperties}>
      <svg viewBox="0 0 100 64" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
        {lines.map(([a, b]) => {
          const on = litIds.has(stars[a]?.id) && litIds.has(stars[b]?.id);
          return (
            <line
              key={`${a}-${b}`}
              className={on ? 'cline-on' : 'cline-off'}
              x1={points[a][0]}
              y1={points[a][1]}
              x2={points[b][0]}
              y2={points[b][1]}
              stroke={on ? spec.color : 'currentColor'}
              strokeOpacity={on ? 0.75 : 0.14}
              strokeWidth={on ? 0.7 : 0.45}
              strokeDasharray={on ? undefined : '1.2 1.6'}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      {/* 星线流光：沿每条点亮的连线流过一颗光点，依次接力 */}
      {lines
        .filter(([a, b]) => litIds.has(stars[a]?.id) && litIds.has(stars[b]?.id))
        .map(([a, b], i) => (
          <span
            key={`spark-${a}-${b}`}
            aria-hidden="true"
            className="line-spark"
            style={
              {
                left: `${points[a][0]}%`,
                top: `${(points[a][1] / 64) * 100}%`,
                '--dx': points[b][0] - points[a][0],
                '--dy': ((points[b][1] - points[a][1]) / 64) * 100,
                '--i': i,
                color: spec.color,
              } as CSSProperties
            }
          />
        ))}
      {stars.map((s, i) => {
        const [x, y] = points[i];
        const lit = litIds.has(s.id);
        const fresh = freshIds?.has(s.id);
        const selected = selectedId === s.id;
        return (
          <button
            key={s.id}
            type="button"
            onClick={(e) => onSelect?.(s.id, e.currentTarget)}
            aria-label={`${s.name}${lit ? '（已点亮）' : '（未点亮）'}`}
            aria-pressed={selected}
            className="star-node absolute grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full"
            style={{ left: `${x}%`, top: `${(y / 64) * 100}%`, color: spec.color, '--k': i } as CSSProperties}
            data-lit={lit || undefined}
            data-fresh={fresh || undefined}
            data-selected={selected || undefined}
          >
            {lit && <span aria-hidden="true" className="star-halo" style={{ background: `radial-gradient(circle, ${spec.color}80 0%, transparent 68%)` }} />}
            {lit && <span aria-hidden="true" className="star-flare" />}
            {selected && <span aria-hidden="true" className="star-sel-ring" />}
            <StarGlyph color={spec.color} ink={spec.ink} lit={lit} size={lit ? 17 : 12} className={lit ? 'star-core relative' : 'relative text-fg'} />
          </button>
        );
      })}
    </div>
  );
}
