import { useId } from 'react';
import type { BadgeSpec } from '../lib/badges';

/** 四芒星核心路径（与 Brand「掬光」同源几何） */
const STAR_PATH = 'M12 3.2 C12.75 8.85 15.15 11.25 20.8 12 C15.15 12.75 12.75 15.15 12 20.8 C11.25 15.15 8.85 12.75 3.2 12 C8.85 11.25 11.25 8.85 12 3.2Z';

/** 分级拾光星火矢量徽标：0=待点亮，1-2=微光，3-6=流光琥珀，7-29=星轨流光，30+=满月星冕 */
export function StarfireMark({ streak, size = 18 }: { streak: number; size?: number }) {
  const uid = useId().replace(/:/g, '');
  const gStar = `${uid}-s`;
  const gOrbit = `${uid}-o`;
  const tier = streak >= 30 ? 4 : streak >= 7 ? 3 : streak >= 3 ? 2 : streak >= 1 ? 1 : 0;

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={gStar} x1="4" y1="3" x2="20" y2="21" gradientUnits="userSpaceOnUse">
          {tier >= 4 ? (
            <>
              <stop offset="0%" stopColor="#fff7d6" />
              <stop offset="45%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#f97316" />
            </>
          ) : tier === 3 ? (
            <>
              <stop offset="0%" stopColor="#e9d5ff" />
              <stop offset="50%" stopColor="#a78bfa" />
              <stop offset="100%" stopColor="#ec4899" />
            </>
          ) : tier === 2 ? (
            <>
              <stop offset="0%" stopColor="#fef3c7" />
              <stop offset="50%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#f97316" />
            </>
          ) : tier === 1 ? (
            <>
              <stop offset="0%" stopColor="#fff3d1" />
              <stop offset="100%" stopColor="#f59e0b" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.55" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0.28" />
            </>
          )}
        </linearGradient>
        <linearGradient id={gOrbit} x1="2" y1="4" x2="22" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={tier >= 4 ? '#fde68a' : '#8b5cf6'} stopOpacity="0.95" />
          <stop offset="50%" stopColor={tier >= 4 ? '#f472b6' : '#ec4899'} stopOpacity="0.85" />
          <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.7" />
        </linearGradient>
      </defs>

      {tier === 0 ? (
        <>
          <path d={STAR_PATH} stroke="currentColor" strokeOpacity="0.52" strokeWidth="1.6" strokeLinejoin="round" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" fillOpacity="0.5" />
        </>
      ) : (
        <>
          {/* 3-6天：掬光双焰翼 */}
          {tier === 2 && (
            <path
              d="M5.4 13.8 C4.6 17.8 8.2 20.6 12 20.8 C15.8 20.6 19.4 17.8 18.6 13.8"
              stroke={`url(#${gStar})`}
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          )}

          {/* 7-29天：星轨光环 + 伴星 */}
          {tier >= 3 && (
            <ellipse
              cx="12"
              cy="12"
              rx="10"
              ry="4.2"
              transform="rotate(-24 12 12)"
              stroke={`url(#${gOrbit})`}
              strokeWidth="1.45"
            />
          )}

          {/* 30天+：逆向双星轨与三角伴星 */}
          {tier >= 4 && (
            <>
              <ellipse
                cx="12"
                cy="12"
                rx="9.5"
                ry="3.8"
                transform="rotate(28 12 12)"
                stroke={`url(#${gOrbit})`}
                strokeOpacity="0.72"
                strokeWidth="1.15"
              />
              <circle cx="4.5" cy="6.2" r="1.15" fill="#fde68a" />
              <circle cx="19.6" cy="17.8" r="1.05" fill="#f9a8d4" />
            </>
          )}

          <path d={STAR_PATH} fill={`url(#${gStar})`} />
          <circle cx="12" cy="12" r="1.5" fill="#ffffff" fillOpacity="0.9" />
          {tier >= 3 && <circle cx="19" cy="5.5" r="1.1" fill="#fde68a" />}
        </>
      )}
    </svg>
  );
}

/** 拾光琥珀护盾宝石 */
export function AmberShieldMark({ intact, size = 18 }: { intact: boolean; size?: number }) {
  const uid = useId().replace(/:/g, '');
  const gFill = `${uid}-sf`;
  const gFacet = `${uid}-fc`;

  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={gFill} x1="5" y1="3" x2="19" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <linearGradient id={gFacet} x1="12" y1="3" x2="12" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.05" />
        </linearGradient>
      </defs>
      {intact ? (
        <>
          <path
            d="M12 2.5 L19.2 5.4 V11.4 C19.2 16 16.1 19.6 12 21.5 C7.9 19.6 4.8 16 4.8 11.4 V5.4 L12 2.5Z"
            fill={`url(#${gFill})`}
          />
          <path
            d="M12 2.5 L19.2 5.4 V11.4 C19.2 16 16.1 19.6 12 21.5 V2.5Z"
            fill={`url(#${gFacet})`}
          />
          <path
            d="M12 7.2 C12.4 10 13.5 11.1 16.3 11.5 C13.5 11.9 12.4 13 12 15.8 C11.6 13 10.5 11.9 7.7 11.5 C10.5 11.1 11.6 10 12 7.2Z"
            fill="#ffffff"
            fillOpacity="0.92"
          />
        </>
      ) : (
        <path
          d="M12 2.8 L18.9 5.6 V11.4 C18.9 15.8 15.9 19.3 12 21.1 C8.1 19.3 5.1 15.8 5.1 11.4 V5.6 L12 2.8Z"
          stroke="currentColor"
          strokeOpacity="0.32"
          strokeWidth="1.5"
          strokeDasharray="2.5 2"
        />
      )}
    </svg>
  );
}

/** 「清风星」翡翠微风托起四芒星 */
export function BreezeStarMark({ size = 20 }: { size?: number }) {
  const uid = useId().replace(/:/g, '');
  const gWind = `${uid}-w`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={gWind} x1="2" y1="6" x2="21" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <path
        d="M3.5 13.5 C7.5 13.5 10.5 11 13.5 11 C15.8 11 17 12.4 16.4 13.8 C15.8 15 14 15.2 13 14.3"
        stroke={`url(#${gWind})`}
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M4.5 17.5 C9.2 17.5 13.5 16.5 17.5 16.5 C19.4 16.5 20.5 17.6 20 18.8"
        stroke={`url(#${gWind})`}
        strokeOpacity="0.7"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M16.5 3.2 C16.95 6.4 18.1 7.55 21.3 8 C18.1 8.45 16.95 9.6 16.5 12.8 C16.05 9.6 14.9 8.45 11.7 8 C14.9 7.55 16.05 6.4 16.5 3.2Z"
        fill={`url(#${gWind})`}
      />
    </svg>
  );
}

/** 火漆封缄画报信封 */
export function WaxEnvelopeMark({ size = 28 }: { size?: number }) {
  const uid = useId().replace(/:/g, '');
  const gPaper = `${uid}-p`;
  const gSeal = `${uid}-s`;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={gPaper} x1="4" y1="6" x2="28" y2="26" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#ede9fe" />
        </linearGradient>
        <linearGradient id={gSeal} x1="12" y1="12" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f43f5e" />
          <stop offset="55%" stopColor="#a855f7" />
          <stop offset="100%" stopColor="#5a35d8" />
        </linearGradient>
      </defs>
      <rect
        x="3.5"
        y="6.5"
        width="25"
        height="19"
        rx="4.5"
        fill={`url(#${gPaper})`}
        stroke="#7c5cff"
        strokeOpacity="0.32"
        strokeWidth="1.2"
      />
      <path
        d="M5 8.5 L16 17 L27 8.5"
        stroke="#7c5cff"
        strokeOpacity="0.36"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="17.2" r="4.8" fill={`url(#${gSeal})`} stroke="#ffffff" strokeWidth="1.2" />
      <path
        d="M16 14.2 C16.25 16.1 16.9 16.75 18.8 17 C16.9 17.25 16.25 17.9 16 19.8 C15.75 17.9 15.1 17.25 13.2 17 C15.1 16.75 15.75 16.1 16 14.2Z"
        fill="#fff7d6"
      />
    </svg>
  );
}

/** 家庭双星同频轨矢量图标 */
export function CoOrbitMark({ size = 28 }: { size?: number }) {
  const uid = useId().replace(/:/g, '');
  const gA = `${uid}-a`;
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={gA} x1="3" y1="5" x2="25" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <circle cx="10.5" cy="14" r="6.8" stroke={`url(#${gA})`} strokeWidth="1.6" strokeOpacity="0.85" />
      <circle cx="17.5" cy="14" r="6.8" stroke={`url(#${gA})`} strokeWidth="1.6" strokeOpacity="0.65" />
      <path
        d="M14 9.5 C14.35 12.2 15.2 13.05 17.9 13.4 C15.2 13.75 14.35 14.6 14 17.3 C13.65 14.6 12.8 13.75 10.1 13.4 C12.8 13.05 13.65 12.2 14 9.5Z"
        fill={`url(#${gA})`}
      />
    </svg>
  );
}

/** 鎏金/蚀刻琉璃成就徽章原件：已解锁呈锥面光环宝石勋章，未解锁呈神秘星图蚀刻 */
export function BadgeMedallion({
  spec,
  unlocked,
  size = 'md',
}: {
  spec: BadgeSpec;
  unlocked: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dim = size === 'lg' ? 68 : size === 'sm' ? 30 : 52;
  const radius = size === 'lg' ? 22 : size === 'sm' ? 11 : 18;
  const emojiCls = size === 'lg' ? 'text-[30px]' : size === 'sm' ? 'text-sm' : 'text-[22px]';

  if (!unlocked) {
    return (
      <div
        aria-hidden="true"
        className="relative grid shrink-0 place-items-center overflow-hidden"
        style={{
          width: dim,
          height: dim,
          borderRadius: radius,
          background: 'rgba(148, 163, 184, 0.08)',
          boxShadow: 'inset 0 0 0 1px rgba(148, 163, 184, 0.22)',
        }}
      >
        <svg viewBox="0 0 40 40" className="pointer-events-none absolute inset-0 size-full">
          <circle
            cx="20"
            cy="20"
            r="15.5"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.16"
            strokeWidth="0.9"
            strokeDasharray="2.5 2.5"
          />
        </svg>
        <span className={`${emojiCls} leading-none opacity-30 grayscale saturate-0 select-none`}>
          {spec.icon}
        </span>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="relative shrink-0 p-[2px]"
      style={{
        width: dim,
        height: dim,
        borderRadius: radius,
        background: `conic-gradient(from 210deg, ${spec.accentA}, ${spec.accentB}, #fde68a, ${spec.accentA})`,
        boxShadow:
          size === 'lg'
            ? `0 14px 30px -10px ${spec.accentA}88`
            : `0 8px 18px -8px ${spec.accentA}77`,
      }}
    >
      <div
        className="cabinet-surface relative grid size-full place-items-center overflow-hidden"
        style={{ borderRadius: radius - 2 }}
      >
        {/* 内部色晕底光 */}
        <span
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(circle at 50% 28%, ${spec.accentA}32 0%, ${spec.accentB}14 55%, transparent 80%)`,
          }}
        />
        {/* 精密星轨内环 */}
        <svg viewBox="0 0 40 40" className="pointer-events-none absolute inset-0 size-full">
          <circle
            cx="20"
            cy="20"
            r="16.2"
            fill="none"
            stroke={spec.accentA}
            strokeOpacity="0.28"
            strokeWidth="0.8"
            strokeDasharray="2 2.5"
          />
          {size !== 'sm' && (
            <path
              d="M31.5 6.5 C31.8 8.2 32.3 8.7 34 9 C32.3 9.3 31.8 9.8 31.5 11.5 C31.2 9.8 30.7 9.3 29 9 C30.7 8.7 31.2 8.2 31.5 6.5Z"
              fill="#fde68a"
              fillOpacity="0.95"
            />
          )}
        </svg>
        <span className={`relative leading-none select-none ${emojiCls}`}>{spec.icon}</span>
      </div>
    </div>
  );
}
