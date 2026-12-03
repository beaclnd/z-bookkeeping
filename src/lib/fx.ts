/**
 * 「流光」粒子：只为事件出现的一小撮光（金尘、火花、光尘、清风）。
 *
 * - 按需动态 import，首屏不加载
 * - DOM 粒子 + WAAPI，只动 transform / opacity，全程合成器执行，不逐帧占用主线程
 * - 粒子池复用，同时存在的粒子不超过 MAX；池满时多余的粒子直接省略
 * - 系统开启「减少动态效果」或静心模式时全部跳过
 */

const MAX = 48;

let layer: HTMLDivElement | null = null;
const pool: HTMLSpanElement[] = [];
let live = 0;

/** 减少动态效果或静心模式下，所有粒子都不出现 */
const reduced = () =>
  typeof window === 'undefined' ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
  document.documentElement.dataset.calm !== undefined;

function getLayer() {
  if (layer?.isConnected) return layer;
  layer = document.createElement('div');
  layer.className = 'fx-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  return layer;
}

function take(): HTMLSpanElement | null {
  if (live >= MAX) return null;
  live += 1;
  const el = pool.pop() ?? document.createElement('span');
  el.className = 'fx-p';
  el.removeAttribute('style');
  getLayer().appendChild(el);
  return el;
}

function give(el: HTMLSpanElement) {
  live -= 1;
  el.remove();
  pool.push(el);
}

interface Particle {
  x: number;
  y: number;
  size: number;
  color: string;
  /** 'dot' 圆形光点；'streak' 拉长的光丝（清风） */
  shape?: 'dot' | 'streak';
  frames: Keyframe[];
  duration: number;
  delay?: number;
  easing?: string;
}

function spawn(p: Particle) {
  const el = take();
  if (!el) return;
  const s = el.style;
  s.left = `${p.x}px`;
  s.top = `${p.y}px`;
  if (p.shape === 'streak') {
    s.width = `${p.size * 9}px`;
    s.height = `${Math.max(1.5, p.size * 0.35)}px`;
    s.marginLeft = `${-p.size * 4.5}px`;
    s.marginTop = `${-p.size * 0.18}px`;
    s.background = `linear-gradient(90deg, transparent, ${p.color} 40%, #f0fffb 55%, ${p.color} 70%, transparent)`;
    s.boxShadow = `0 0 10px 1px ${p.color}88`;
  } else {
    s.width = s.height = `${p.size}px`;
    s.marginLeft = s.marginTop = `${-p.size / 2}px`;
    s.background = `radial-gradient(circle, #fffdf6 0%, #fffaf0 22%, ${p.color} 52%, ${p.color}00 78%)`;
    // 外发光只在创建时栅格化一次，之后只动 transform / opacity
    s.boxShadow = `0 0 ${Math.round(p.size * 1.1)}px ${Math.round(p.size * 0.3)}px ${p.color}aa`;
  }
  const anim = el.animate(p.frames, { duration: p.duration, delay: p.delay ?? 0, easing: p.easing ?? 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' });
  const done = () => give(el);
  anim.finished.then(done, done);
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];

export const GOLD = ['#ffd48a', '#f5a32c', '#ffe7b0', '#ffc46b'] as const;

/** 迸溅：从一点向四周散开、受重力下坠、熄灭（记一笔 / 点亮星 / 光周格子） */
export function sparkBurst(
  x: number,
  y: number,
  { count = 14, colors = GOLD, spread = 96, gravity = 56, size = [6, 12], duration = 980, delay = 0 }: {
    count?: number;
    colors?: readonly string[];
    spread?: number;
    gravity?: number;
    size?: [number, number];
    duration?: number;
    delay?: number;
  } = {},
) {
  if (reduced()) return;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rand(-0.35, 0.35);
    const r = spread * rand(0.55, 1);
    const dx = Math.cos(a) * r;
    const dy = Math.sin(a) * r;
    spawn({
      x,
      y,
      size: rand(size[0], size[1]),
      color: pick(colors),
      duration: duration * rand(0.8, 1.15),
      delay: delay + rand(0, 60),
      frames: [
        { transform: 'translate3d(0, 0, 0) scale(0.3)', opacity: 0 },
        { transform: `translate3d(${dx * 0.7}px, ${dy * 0.7}px, 0) scale(1.15)`, opacity: 1, offset: 0.32 },
        { transform: `translate3d(${dx}px, ${dy + gravity}px, 0) scale(0.4)`, opacity: 0 },
      ],
    });
  }
}

/** 一圈光尘向外扩散后缓缓飘落（星星点亮） */
export function starDust(x: number, y: number, color: string, ink?: string) {
  if (reduced()) return;
  // 浅色纸面上淡色粒子会看不见：改用星座光色 + 深色 + 金箔色
  const light = document.documentElement.dataset.theme !== 'dark';
  const outer = light ? [color, ink ?? color, '#e8a33a'] : [color, '#fff3d6', color];
  const inner = light ? [ink ?? color, '#d48a1c'] : ['#fffaf0', color];
  sparkBurst(x, y, { count: 14, colors: outer, spread: 110, gravity: 30, size: [6, 12], duration: 1100 });
  sparkBurst(x, y, { count: 10, colors: inner, spread: 52, gravity: 110, size: [4, 7], duration: 1900, delay: 240 });
}

/** 光尘从顶部缓缓洒落（满月 / 集齐星座，最隆重的一档） */
export function dustShower({ colors = GOLD, count = 40, duration = 3000 }: { colors?: readonly string[]; count?: number; duration?: number } = {}) {
  if (reduced()) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let i = 0; i < count; i++) {
    const x = rand(0.06, 0.94) * w;
    const fall = h * rand(0.35, 0.7);
    const sway = rand(-28, 28);
    spawn({
      x,
      y: rand(-12, h * 0.12),
      size: rand(5, 11),
      color: pick(colors),
      duration: duration * rand(0.7, 1),
      delay: rand(0, duration * 0.4),
      easing: 'cubic-bezier(0.3, 0.1, 0.4, 1)',
      frames: [
        { transform: 'translate3d(0, 0, 0) scale(0.5)', opacity: 0 },
        { transform: `translate3d(${sway * 0.4}px, ${fall * 0.25}px, 0) scale(1)`, opacity: 1, offset: 0.18 },
        { transform: `translate3d(${-sway * 0.3}px, ${fall * 0.65}px, 0) scale(0.9)`, opacity: 0.85, offset: 0.65 },
        { transform: `translate3d(${sway}px, ${fall}px, 0) scale(0.5)`, opacity: 0 },
      ],
    });
  }
}

/** 青色微风从左向右吹过（清风日） */
export function breezeSweep(color = '#2dd4bf') {
  if (reduced()) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let i = 0; i < 16; i++) {
    const y = h * rand(0.12, 0.7);
    const lift = rand(-26, 10);
    spawn({
      x: -40,
      y,
      size: rand(9, 15),
      color: i % 3 === 0 ? '#a7f3d0' : color,
      shape: 'streak',
      duration: rand(900, 1300),
      delay: i * 70 + rand(0, 60),
      easing: 'cubic-bezier(0.4, 0, 0.3, 1)',
      frames: [
        { transform: 'translate3d(0, 0, 0)', opacity: 0 },
        { transform: `translate3d(${w * 0.4}px, ${lift * 0.5}px, 0)`, opacity: 0.9, offset: 0.35 },
        { transform: `translate3d(${w + 80}px, ${lift}px, 0)`, opacity: 0 },
      ],
    });
  }
}

/** 在元素中心迸溅（元素不在视口内时省略） */
export function burstAt(el: Element | null, opts?: Parameters<typeof sparkBurst>[2]) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (r.width === 0 || r.bottom < 0 || r.top > window.innerHeight) return;
  sparkBurst(r.left + r.width / 2, r.top + r.height / 2, opts);
}

/** 光周达成：顶栏胶囊里七个光点依次亮起、各迸一点火花，最后整条光带扫过 */
export function weekCeremony() {
  const capsule = document.querySelector<HTMLElement>('[data-light-capsule]');
  if (!capsule || reduced()) return;
  capsule.classList.remove('week-ceremony');
  void capsule.offsetWidth;
  capsule.classList.add('week-ceremony');
  const dots = capsule.querySelectorAll('.light-dot');
  dots.forEach((d, i) => {
    window.setTimeout(() => burstAt(d, { count: 5, spread: 30, gravity: 18, size: [4, 7], duration: 700 }), 90 * i);
  });
  window.setTimeout(() => capsule.classList.remove('week-ceremony'), 90 * dots.length + 900);
}
