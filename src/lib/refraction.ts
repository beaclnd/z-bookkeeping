import { useEffect, type RefObject } from 'react';

/**
 * 液态玻璃的真折射：给悬浮控件（底栏胶囊、回到顶部）的背景模糊前面叠一个 SVG 位移滤镜，
 * 让背后滚过的内容在玻璃边缘像透过凸透镜一样弯折、压缩。
 *
 * - 只有 Chrome 内核支持 backdrop-filter: url(#svg)；Safari / Firefox / iOS 上任何浏览器都不加，保持普通液态玻璃。
 * - 低端机（CPU 少于 6 核或内存小于 4GB）、开启「减少透明度」时也不加。
 * - 位移贴图按元素尺寸生成一次并缓存，尺寸变化（转屏）才重新生成，不随滚动重算。
 *   贴图是 data: URL 的 PNG，CSP 的 img-src 已允许 data:。
 */

interface Opts {
  /** 折射边宽（px）：从边缘向内多宽的一圈会弯折 */
  bezel: number;
  /** 位移强度：最大位移约为它的一半（px） */
  scale: number;
  /** 叠加的少量模糊 */
  blur: string;
}

function detectSupport() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const nav = navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] }; deviceMemory?: number };
  const chromium = nav.userAgentData?.brands?.some((b) => /Chromium/.test(b.brand)) ?? /Chrome\/\d/.test(ua);
  if (!chromium || /iPhone|iPad|iPod|CriOS|FxiOS|EdgiOS/.test(ua)) return false;
  if ((nav.hardwareConcurrency || 0) < 6) return false;
  if (nav.deviceMemory !== undefined && nav.deviceMemory < 4) return false;
  if (window.matchMedia?.('(prefers-reduced-transparency: reduce)').matches) return false;
  return true;
}

let supported: boolean | null = null;
export function refractionSupported() {
  if (supported === null) supported = detectSupport();
  return supported;
}

const NS = 'http://www.w3.org/2000/svg';
let defs: SVGDefsElement | null = null;
const filters = new Map<string, string>();

function getDefs() {
  if (defs?.isConnected) return defs;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.style.position = 'absolute';
  svg.style.pointerEvents = 'none';
  defs = document.createElementNS(NS, 'defs');
  svg.append(defs);
  document.body.append(svg);
  filters.clear();
  return defs;
}

/** 位移贴图：R / G 通道编码 x / y 位移，128 为不动；越靠边位移越大，方向朝内（边缘显示被压缩的内侧内容） */
function makeMap(w: number, h: number, r: number, bezel: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5 - w / 2;
      const py = y + 0.5 - h / 2;
      const qx = Math.abs(px) - (w / 2 - r);
      const qy = Math.abs(py) - (h / 2 - r);
      // 到圆角矩形边缘的距离（内部为正）
      const dist = -(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r);
      let dx = 0;
      let dy = 0;
      if (dist > 0 && dist < bezel) {
        let nx: number;
        let ny: number;
        if (qx > 0 && qy > 0) {
          const l = Math.hypot(qx, qy);
          nx = qx / l;
          ny = qy / l;
        } else if (qx > qy) {
          nx = 1;
          ny = 0;
        } else {
          nx = 0;
          ny = 1;
        }
        nx *= Math.sign(px) || 1;
        ny *= Math.sign(py) || 1;
        const s = Math.pow(1 - dist / bezel, 1.6);
        dx = -nx * s;
        dy = -ny * s;
      }
      const i = (y * w + x) * 4;
      d[i] = 128 + dx * 127;
      d[i + 1] = 128 + dy * 127;
      d[i + 2] = 128;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

function filterFor(w: number, h: number, r: number, bezel: number, scale: number) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  r = Math.round(Math.min(r, w / 2, h / 2));
  const key = `${w}x${h}x${r}x${bezel}x${scale}`;
  const root = getDefs();
  const hit = filters.get(key);
  if (hit) return hit;
  const map = makeMap(w, h, r, bezel);
  if (!map) return null;
  const id = `lg-refract-${filters.size}`;
  const f = document.createElementNS(NS, 'filter');
  const attrs = (el: Element, a: Record<string, string | number>) => Object.entries(a).forEach(([k, v]) => el.setAttribute(k, String(v)));
  attrs(f, { id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' });
  const im = document.createElementNS(NS, 'feImage');
  attrs(im, { href: map, x: 0, y: 0, width: w, height: h, preserveAspectRatio: 'none', result: 'map' });
  const dm = document.createElementNS(NS, 'feDisplacementMap');
  attrs(dm, { in: 'SourceGraphic', in2: 'map', scale, xChannelSelector: 'R', yChannelSelector: 'G' });
  f.append(im, dm);
  root.append(f);
  filters.set(key, id);
  return id;
}

/** 给元素挂上真折射；不支持时什么都不做（元素保持 .glass-float 的普通液态玻璃） */
export function useRefraction(ref: RefObject<HTMLElement | null>, { bezel, scale, blur }: Opts) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !refractionSupported() || typeof ResizeObserver === 'undefined') return;
    let timer = 0;
    const apply = () => {
      timer = 0;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!w || !h) return;
      const id = filterFor(w, h, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, bezel, scale);
      if (!id) return;
      el.style.setProperty('--lg', `url(#${id})`);
      el.style.setProperty('--lgb', blur);
      el.setAttribute('data-refract', ''); // 用属性而不是 class：React 重设 className 时会把手动加的 class 冲掉
    };
    apply();
    const ro = new ResizeObserver(() => {
      if (!timer) timer = window.setTimeout(apply, 120);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (timer) window.clearTimeout(timer);
      el.removeAttribute('data-refract');
      el.style.removeProperty('--lg');
      el.style.removeProperty('--lgb');
    };
  }, [ref, bezel, scale, blur]);
}
