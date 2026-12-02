import { useId } from 'react';

/** 四芒星核心路径（与 Brand「掬光」同源几何） */
const STAR_PATH = 'M12 3.2 C12.75 8.85 15.15 11.25 20.8 12 C15.15 12.75 12.75 15.15 12 20.8 C11.25 15.15 8.85 12.75 3.2 12 C8.85 11.25 11.25 8.85 12 3.2Z';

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

