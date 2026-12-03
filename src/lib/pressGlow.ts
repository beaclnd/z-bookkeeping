/**
 * 掬光：点按按钮、卡片时，从手指位置漾开一圈柔光，按元素自身的圆角裁切。
 *
 * - 用 click（而非 pointerdown）触发：滚动手势不会误亮，键盘触发时从元素中心漾开
 * - 光晕是固定定位的独立合成层（不插入目标元素，不改变布局与层叠），WAAPI 只动 transform / opacity
 * - 同时最多 3 圈；减少动态效果时不启用，静心模式下暂停
 */
const SELECTOR = 'button, a[href], [role="button"], [role="tab"], label[for], [data-glow]';
const MAX_LIVE = 3;
let live = 0;

function glow(e: MouseEvent) {
  if (document.documentElement.dataset.calm !== undefined) return;
  const target = (e.target as Element | null)?.closest<HTMLElement>(SELECTOR);
  if (!target || target.closest('[data-no-glow]') || (target as HTMLButtonElement).disabled) return;
  if (live >= MAX_LIVE) return;
  const r = target.getBoundingClientRect();
  if (r.width < 24 || r.height < 24) return;
  const cs = getComputedStyle(target);
  const x = e.clientX || r.left + r.width / 2;
  const y = e.clientY || r.top + r.height / 2;
  const clip = document.createElement('span');
  clip.className = 'press-glow';
  clip.setAttribute('aria-hidden', 'true');
  const s = clip.style;
  s.left = `${r.left}px`;
  s.top = `${r.top}px`;
  s.width = `${r.width}px`;
  s.height = `${r.height}px`;
  s.borderRadius = cs.borderRadius;
  const dot = document.createElement('i');
  const d = Math.max(r.width, r.height) * 1.6;
  dot.style.width = dot.style.height = `${d}px`;
  dot.style.left = `${x - r.left - d / 2}px`;
  dot.style.top = `${y - r.top - d / 2}px`;
  // 一道向外扩散的光环，让反馈在手指离开后依然看得见
  const ring = document.createElement('b');
  const rd = Math.min(Math.max(r.width, r.height) * 0.9, 220);
  ring.style.width = ring.style.height = `${rd}px`;
  ring.style.left = `${x - r.left - rd / 2}px`;
  ring.style.top = `${y - r.top - rd / 2}px`;
  clip.append(dot, ring);
  document.body.appendChild(clip);
  live += 1;
  ring.animate(
    [
      { transform: 'scale(0.2)', opacity: 1 },
      { transform: 'scale(1.1)', opacity: 0 },
    ],
    { duration: 600, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' },
  );
  // 光先迅速漾开并保持亮度，后半程才淡去（整体缓动作用在不透明度上会让光一闪即逝）
  const anim = dot.animate(
    [
      { transform: 'scale(0.15)', opacity: 1, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      { transform: 'scale(0.82)', opacity: 0.85, offset: 0.45, easing: 'cubic-bezier(0.4, 0, 0.7, 1)' },
      { transform: 'scale(1)', opacity: 0 },
    ],
    { duration: 820 },
  );
  const done = () => {
    live -= 1;
    clip.remove();
  };
  anim.finished.then(done, done);
}

export function installPressGlow() {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.addEventListener('click', glow, { capture: true, passive: true });
}
