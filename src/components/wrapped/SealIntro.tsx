import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { STAR_PATH } from '../../lib/wrappedScene';

const CN = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const MONTH_CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
export const yearCn = (y: string) => [...y].map((d) => CN[Number(d)]).join('');
export const monthCn = (month: string) => `${MONTH_CN[Number(month.slice(5)) - 1]}月`;

/** 蜡封外缘：带起伏的圆 */
function blob(cx: number, cy: number, r: number) {
  const bumps = [0.95, 1.02, 0.94, 1.03, 0.96, 1.01, 0.93, 1.04, 0.95, 1.02, 0.94, 1.03, 0.96, 1.0, 0.94, 1.04, 0.95, 1.02, 0.93, 1.03, 0.96, 1.01];
  const n = bumps.length;
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * bumps[i % n];
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`;
  }
  return `${d}Z`;
}
const SEAL = blob(50, 50, 36);
const CRACK = '61,18 58,26 66,40 46,54 56,68 48,84';
const LEFT = '-10,-18 72,-18 58,26 66,40 46,54 56,68 36,122 -10,122';
const RIGHT = '72,-18 120,-18 120,122 36,122 56,68 46,54 66,40 58,26';

/** 有厚度的蜡封穹顶：压印星纹、斜面高光；拆开时沿裂缝分成两半 */
function WaxSeal() {
  const half = (side: 'l' | 'r', clip: string) => (
    <g className={`si-half si-half-${side}`}>
      <clipPath id={`si-c${side}`}>
        <polygon points={clip} />
      </clipPath>
      <g clipPath={`url(#si-c${side})`}>
        <path d={SEAL} fill="#4a130a" transform="translate(0 7)" />
        <path d={SEAL} fill="#6e1f12" transform="translate(0 4)" />
        <path d={SEAL} fill="url(#si-wax)" />
        <path d={SEAL} fill="none" stroke="#ffb59c" strokeOpacity=".45" strokeWidth="1.4" transform="translate(-.6 -.8)" />
        <circle cx="50" cy="50" r="24" fill="none" stroke="#5e1a0e" strokeOpacity=".35" strokeWidth="2" />
        <circle cx="50" cy="50" r="24" fill="none" stroke="#ffb59c" strokeOpacity=".3" strokeWidth="1" transform="translate(-.8 -.8)" />
        <path d={STAR_PATH} transform="translate(51 51.5) scale(.3) translate(-256 -172)" fill="#4a130a" opacity=".6" />
        <path d={STAR_PATH} transform="translate(49.2 49.2) scale(.3) translate(-256 -172)" fill="#ffc2ac" opacity=".55" />
        <path d={STAR_PATH} transform="translate(50 50) scale(.3) translate(-256 -172)" fill="#a8341f" />
        <ellipse cx="38" cy="34" rx="11" ry="6" fill="#fff" opacity=".42" transform="rotate(-32 38 34)" filter="url(#si-soft)" />
      </g>
    </g>
  );
  return (
    <svg viewBox="0 0 100 100" width="100" height="100" className="si-wax" aria-hidden="true">
      <defs>
        <radialGradient id="si-wax" cx=".36" cy=".3" r=".85">
          <stop offset="0" stopColor="#ef7a5b" />
          <stop offset=".5" stopColor="#bf432c" />
          <stop offset="1" stopColor="#7d2516" />
        </radialGradient>
        <filter id="si-soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2" />
        </filter>
        <filter id="si-glow" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <ellipse cx="54" cy="64" rx="40" ry="18" fill="#3a1408" opacity=".35" filter="url(#si-glow)" />
      <polyline points={CRACK} fill="none" stroke="#ffe2a0" strokeWidth="10" filter="url(#si-glow)" className="si-crack-glow" />
      {half('l', LEFT)}
      {half('r', RIGHT)}
      <polyline points={CRACK} fill="none" stroke="#fffdf6" strokeWidth="1.2" className="si-crack" />
    </svg>
  );
}

function Chip({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 20 16" width="20" height="16" className={`si-chip ${className}`} aria-hidden="true">
      <polygon points="2,9 9,2 18,6 14,14 5,15" fill="#5e1a0e" transform="translate(0 2)" />
      <polygon points="2,9 9,2 18,6 14,14 5,15" fill="url(#si-wax)" />
      <polyline points="2,9 9,2 18,6" fill="none" stroke="#ffc2ac" strokeOpacity=".7" strokeWidth="1" />
    </svg>
  );
}

const BEAMS: [number, number, number][] = [
  [-118, 230, 16],
  [-92, 270, 11],
  [-64, 240, 14],
  [-36, 200, 9],
  [-150, 190, 9],
  [168, 150, 8],
  [12, 170, 8],
  [-12, 120, 6],
];
const BOKEH: [number, number, number, boolean][] = [
  [128, 196, 8, true],
  [430, 210, 6, true],
  [392, 420, 9, true],
  [176, 402, 3, false],
  [220, 150, 2.4, false],
  [360, 168, 2, false],
  [460, 330, 2.6, false],
  [96, 300, 2.2, false],
  [300, 120, 1.8, false],
  [250, 440, 2.4, false],
  [470, 250, 1.6, false],
  [150, 260, 1.8, false],
];

/** 迸射的光束与近大远小的光尘（近处的光尘带虚化，营造景深） */
function Rays() {
  const cx = 280;
  const cy = 300;
  return (
    <svg viewBox="0 0 560 560" className="si-rays" aria-hidden="true">
      <defs>
        <radialGradient id="si-rg" cx={cx} cy={cy} r="280" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#fff6dc" />
          <stop offset=".45" stopColor="#ffd48a" stopOpacity=".55" />
          <stop offset="1" stopColor="#ffc46b" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="si-dz">
          <stop offset="0" stopColor="#fffdf6" />
          <stop offset=".45" stopColor="#ffd48a" />
          <stop offset="1" stopColor="#f5a32c" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="si-core">
          <stop offset="0" stopColor="#fffdf6" />
          <stop offset=".3" stopColor="#ffe2a0" stopOpacity=".85" />
          <stop offset="1" stopColor="#ffc46b" stopOpacity="0" />
        </radialGradient>
        <filter id="si-rb" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <filter id="si-bk" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
      </defs>
      <g filter="url(#si-rb)" className="si-beams">
        {BEAMS.map(([a, len, w]) => {
          const t = (a * Math.PI) / 180;
          const n = ((a + 90) * Math.PI) / 180;
          const ex = cx + Math.cos(t) * len;
          const ey = cy + Math.sin(t) * len;
          return (
            <polygon
              key={a}
              points={`${cx},${cy} ${(ex + Math.cos(n) * w).toFixed(1)},${(ey + Math.sin(n) * w).toFixed(1)} ${(ex - Math.cos(n) * w).toFixed(1)},${(ey - Math.sin(n) * w).toFixed(1)}`}
              fill="url(#si-rg)"
            />
          );
        })}
      </g>
      <circle cx={cx} cy={cy} r="90" fill="url(#si-core)" className="si-core" />
      {BOKEH.map(([x, y, r, near], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="url(#si-dz)" opacity={near ? 0.55 : 0.9} filter={near ? 'url(#si-bk)' : undefined} />
      ))}
    </svg>
  );
}

/**
 * 开场「拆火漆」：信封带纸张厚度、以透视平放在光里；按住火漆向下拉（或轻点）即拆开。
 * 蜡封裂成两半、碎屑飞向镜头、光束迸出，随后信封淡出、长卷展开（由父组件编排）
 */
export function SealIntro({ month, scopeLabel, opening, onOpen }: { month: string; scopeLabel: string; opening: boolean; onOpen: (x: number, y: number) => void }) {
  const sealRef = useRef<HTMLButtonElement>(null);
  const flapRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ y: number; moved: boolean } | null>(null);
  const firedRef = useRef(false);

  const fire = () => {
    if (firedRef.current) return;
    firedRef.current = true;
    navigator.vibrate?.(10);
    const r = sealRef.current?.getBoundingClientRect();
    onOpen(r ? r.left + r.width / 2 : window.innerWidth / 2, r ? r.top + r.height / 2 : window.innerHeight / 2);
  };
  const reset = () => {
    const seal = sealRef.current;
    const flap = flapRef.current;
    if (seal) {
      seal.style.transition = 'transform .35s cubic-bezier(.22,1,.36,1)';
      seal.style.transform = '';
    }
    if (flap) {
      flap.style.transition = 'transform .35s cubic-bezier(.22,1,.36,1)';
      flap.style.transform = '';
    }
  };
  const onDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (firedRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, moved: false };
  };
  const onMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const g = drag.current;
    if (!g) return;
    const dy = Math.max(0, Math.min(96, e.clientY - g.y));
    if (dy > 4) g.moved = true;
    const seal = sealRef.current;
    const flap = flapRef.current;
    if (seal) {
      seal.style.transition = 'none';
      seal.style.transform = `translateZ(44px) translateY(${dy.toFixed(1)}px) scale(1.22)`;
    }
    if (flap) {
      flap.style.transition = 'none';
      flap.style.transform = `translateZ(1px) rotateX(${(18 + dy * 0.16).toFixed(1)}deg)`;
    }
    if (dy > 62) {
      drag.current = null;
      fire();
    }
  };
  const onUp = () => {
    const g = drag.current;
    drag.current = null;
    if (!g) return;
    if (!g.moved) fire();
    else if (!firedRef.current) reset();
  };

  const [y] = month.split('-');
  return (
    <div className="si" data-open={opening || undefined}>
      <div className="si-spot" />
      <div className="si-title">
        <div className="eyebrow">{y} · 拾光画报</div>
        <h2 className="font-editorial">{monthCn(month)}</h2>
        <p>
          已封存 · 收件人：{scopeLabel === '全家共享' ? '我们家' : scopeLabel.replace('的账本', '')}
        </p>
      </div>
      <div className="si-stage">
        <div className="si-floor" />
        <div className="si-env">
          <div className="si-slab" />
          <div className="si-slab si-slab-mid" />
          <svg width="320" height="230" viewBox="0 0 320 230" className="si-body" aria-hidden="true">
            <defs>
              <linearGradient id="si-pa" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className="si-pa1" />
                <stop offset="1" className="si-pa2" />
              </linearGradient>
              <linearGradient id="si-gap" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#000" className="si-gap1" />
                <stop offset="1" stopColor="#000" stopOpacity="0" />
              </linearGradient>
            </defs>
            <rect width="320" height="230" rx="12" fill="url(#si-pa)" className="si-edge" />
            <rect x="1" y="1" width="318" height="228" rx="11" fill="none" className="si-hi" />
            <path d="M0 230 L160 122 L320 230" fill="none" className="si-edge" strokeWidth="1.2" />
            <path d="M2 230 L160 124 L318 230" fill="none" className="si-hi" transform="translate(0 1.5)" />
            <path d="M12 0 L160 150 L308 0 Z" fill="url(#si-gap)" />
          </svg>
          <svg ref={flapRef} width="320" height="150" viewBox="0 0 320 150" className="si-flap" aria-hidden="true">
            <defs>
              <linearGradient id="si-fl" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className="si-fl1" />
                <stop offset="1" className="si-fl2" />
              </linearGradient>
            </defs>
            <path d="M12 0 L160 134 L308 0 Z" fill="url(#si-fl)" className="si-edge" />
            <path d="M14 1 L160 132 L306 1" fill="none" className="si-flap-hi" strokeWidth="1.2" />
          </svg>
          <button
            ref={sealRef}
            type="button"
            className="si-seal"
            aria-label="拆开画报"
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onClick={(e) => {
              // 键盘（Enter / 空格）触发的 click 没有指针坐标
              if (e.detail === 0) fire();
            }}
          >
            <WaxSeal />
          </button>
          <Chip className="si-chip-1" />
          <Chip className="si-chip-2" />
          <Chip className="si-chip-3" />
        </div>
        <Rays />
      </div>
      <div className="si-hint" aria-hidden="true">
        按住火漆，向下拉开
        <small>或轻点火漆直接拆开</small>
      </div>
    </div>
  );
}
