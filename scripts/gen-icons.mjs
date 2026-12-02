// 生成应用图标「掬光」：¥ 的双臂化作承接光芒的 V 形，一颗四芒星光落入其中——拾起生活每一束光。
//
// 单一来源：本脚本以参数化 SVG 生成全部图标，并用本机 Chrome（无头模式 + DevTools 协议）
// 按精确尺寸栅格化，零 npm 依赖。需要 Node 22+（内置 WebSocket）与 Google Chrome / Chromium。
//
//   pnpm icons                    生成 public/ 下全部图标
//   pnpm icons -- --sheet out.png 另外输出一张多尺寸预览图（含深浅底色对比）
//
// 可通过环境变量 CHROME_PATH 指定浏览器路径。
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** 超椭圆（|x|^n + |y|^n = 1，n = 5）：接近 iOS 图标的连续曲率圆角，边缘平直、转角柔和，基于 512 画布 */
const SQUIRCLE = (() => {
  const n = 5;
  const pts = [];
  for (let i = 0; i < 128; i++) {
    const t = (i / 128) * Math.PI * 2;
    const c = Math.cos(t);
    const s = Math.sin(t);
    const x = 256 + 256 * Math.sign(c) * Math.abs(c) ** (2 / n);
    const y = 256 + 256 * Math.sign(s) * Math.abs(s) ** (2 / n);
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return `M${pts.join('L')}Z`;
})();

/**
 * @param {object} o
 * @param {'squircle'|'square'} o.shape  squircle：自带圆角（favicon / 常规 PWA 图标）；square：满版（maskable / iOS）
 * @param {number} o.glyph               字形相对画布的缩放（maskable 需收进 80% 安全区）
 * @param {boolean} [o.small]            小尺寸（≤32px）优化：加粗笔画、去掉细节
 */
export function iconSvg({ shape, glyph, small = false }) {
  const clip = shape === 'squircle' ? SQUIRCLE : 'M0 0H512V512H0Z';
  const sw = small ? 54 : 44; // 主笔画粗细
  const bw = small ? 42 : 34; // 横笔粗细
  const g = (256 * (1 - glyph)).toFixed(2);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2a1b86"/>
      <stop offset=".38" stop-color="#5a35d8"/>
      <stop offset=".72" stop-color="#9b30c2"/>
      <stop offset="1" stop-color="#e0467c"/>
    </linearGradient>
    <radialGradient id="dawn" cx="410" cy="70" r="320" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ff9cc6" stop-opacity=".5"/>
      <stop offset="1" stop-color="#ff9cc6" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="dusk" cx="70" cy="480" r="300" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#3ec5f5" stop-opacity=".3"/>
      <stop offset="1" stop-color="#3ec5f5" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".22"/>
      <stop offset=".5" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <!-- userSpaceOnUse：竖直的 ¥ 竖笔包围盒宽度为 0，objectBoundingBox 渐变会令其描边不渲染 -->
    <linearGradient id="ink" x1="0" y1="120" x2="0" y2="410" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="1" stop-color="#eee4ff"/>
    </linearGradient>
    <radialGradient id="starGlow" cx="256" cy="172" r="130" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffe7a8" stop-opacity=".95"/>
      <stop offset=".4" stop-color="#ffb35c" stop-opacity=".34"/>
      <stop offset="1" stop-color="#ffb35c" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="star" cx="256" cy="172" r="62" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset=".35" stop-color="#fff3d1"/>
      <stop offset="1" stop-color="#ffc25a"/>
    </radialGradient>
    <filter id="lift" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="12" stdDeviation="14" flood-color="#1b0a52" flood-opacity=".45"/>
    </filter>
    <clipPath id="clip"><path d="${clip}"/></clipPath>
  </defs>
  <g clip-path="url(#clip)">
    <rect width="512" height="512" fill="url(#bg)"/>
    <rect width="512" height="512" fill="url(#dawn)"/>
    <rect width="512" height="512" fill="url(#dusk)"/>
    <rect width="512" height="512" fill="url(#sheen)"/>
    ${small ? '' : `<path d="${clip}" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="6"/>`}
  </g>
  <g transform="translate(${g} ${g}) scale(${glyph})">
    <circle cx="256" cy="172" r="${small ? 104 : 130}" fill="url(#starGlow)"/>
    <g filter="url(#lift)" fill="none" stroke="url(#ink)" stroke-linecap="round" stroke-linejoin="round">
      <path d="M146 138 L256 278 L366 138" stroke-width="${sw}"/>
      <path d="M256 278 V398" stroke-width="${sw}"/>
      <path d="M180 306 H332 M180 362 H332" stroke-width="${bw}"/>
    </g>
    <!-- 四芒星光：落入 ¥ 双臂形成的 V 形之中（掬光），与双臂保持留白 -->
    <path d="M256 112 C261 156 266 166 308 172 C266 178 261 188 256 232 C251 188 246 178 204 172 C246 166 251 156 256 112Z" fill="url(#star)"/>
    ${small ? '' : '<circle cx="330" cy="104" r="8" fill="#fff" fill-opacity=".9"/><circle cx="184" cy="92" r="5" fill="#ffe7b0" fill-opacity=".75"/>'}
  </g>
</svg>`;
}

const TARGETS = [
  // [文件, 尺寸, 参数]
  ['public/icon-192.png', 192, { shape: 'squircle', glyph: 0.92 }],
  ['public/icon-512.png', 512, { shape: 'squircle', glyph: 0.92 }],
  ['public/icon-maskable-512.png', 512, { shape: 'square', glyph: 0.7 }],
  ['public/apple-touch-icon.png', 180, { shape: 'square', glyph: 0.86 }],
];

const ANDROID_TARGETS = [
  ['android/store_icon.png', 512, { shape: 'squircle', glyph: 0.92 }],
  ['android/app/src/main/res/mipmap-mdpi/ic_launcher.png', 48, { shape: 'squircle', glyph: 0.92 }],
  ['android/app/src/main/res/mipmap-hdpi/ic_launcher.png', 72, { shape: 'squircle', glyph: 0.92 }],
  ['android/app/src/main/res/mipmap-xhdpi/ic_launcher.png', 96, { shape: 'squircle', glyph: 0.92 }],
  ['android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png', 144, { shape: 'squircle', glyph: 0.92 }],
  ['android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png', 192, { shape: 'squircle', glyph: 0.92 }],
  ['android/app/src/main/res/mipmap-mdpi/ic_maskable.png', 82, { shape: 'square', glyph: 0.7 }],
  ['android/app/src/main/res/mipmap-hdpi/ic_maskable.png', 123, { shape: 'square', glyph: 0.7 }],
  ['android/app/src/main/res/mipmap-xhdpi/ic_maskable.png', 164, { shape: 'square', glyph: 0.7 }],
  ['android/app/src/main/res/mipmap-xxhdpi/ic_maskable.png', 246, { shape: 'square', glyph: 0.7 }],
  ['android/app/src/main/res/mipmap-xxxhdpi/ic_maskable.png', 328, { shape: 'square', glyph: 0.7 }],
  ['android/app/src/main/res/drawable-mdpi/splash.png', 300, { shape: 'squircle', glyph: 0.92 }],
  ['android/app/src/main/res/drawable-hdpi/splash.png', 450, { shape: 'squircle', glyph: 0.92 }],
  ['android/app/src/main/res/drawable-xhdpi/splash.png', 600, { shape: 'squircle', glyph: 0.92 }],
  ['android/app/src/main/res/drawable-xxhdpi/splash.png', 900, { shape: 'squircle', glyph: 0.92 }],
  ['android/app/src/main/res/drawable-xxxhdpi/splash.png', 1200, { shape: 'squircle', glyph: 0.92 }],
];

function findChrome() {
  const candidates = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  const hit = candidates.find((p) => p && existsSync(p));
  if (!hit) throw new Error('未找到 Chrome，请通过 CHROME_PATH 指定浏览器路径');
  return hit;
}

async function withChrome(fn) {
  const profile = mkdtempSync(join(tmpdir(), 'zb-icons-'));
  const port = 9400 + Math.floor(Math.random() * 400);
  const proc = spawn(findChrome(), ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    let ver;
    for (let i = 0; i < 60 && !ver; i++) {
      try {
        ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
      } catch {
        await sleep(200);
      }
    }
    if (!ver) throw new Error('Chrome 启动失败');
    const ws = new WebSocket(ver.webSocketDebuggerUrl);
    await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
    let id = 0;
    const pending = new Map();
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pending.has(d.id)) pending.get(d.id)(d), pending.delete(d.id);
    };
    const send = (method, params = {}, sessionId) =>
      new Promise((res) => {
        const i = ++id;
        pending.set(i, res);
        ws.send(JSON.stringify({ id: i, method, params, sessionId }));
      });
    const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' });
    const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => send(m, p, sessionId);
    await S('Page.enable');
    await S('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });

    /** 以精确像素尺寸栅格化一段 HTML */
    const render = async (html, width, height) => {
      await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      const { result: { frameTree } } = await S('Page.getFrameTree');
      await S('Page.setDocumentContent', { frameId: frameTree.frame.id, html });
      await sleep(150);
      const shot = await S('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
      return Buffer.from(shot.result.data, 'base64');
    };
    await fn(render);
    ws.close();
  } finally {
    proc.kill();
    await sleep(300);
    rmSync(profile, { recursive: true, force: true });
  }
}

const page = (svg, size) =>
  `<!doctype html><html><body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px">${svg.replace('<svg ', `<svg width="${size}" height="${size}" `)}</div></body></html>`;

const sheetIdx = process.argv.indexOf('--sheet');
const sheetPath = sheetIdx > 0 ? process.argv[sheetIdx + 1] : null;

await withChrome(async (render) => {
  writeFileSync('public/favicon.svg', iconSvg({ shape: 'squircle', glyph: 0.92, small: true }) + '\n');
  console.log('✓ public/favicon.svg');
  for (const [file, size, opts] of TARGETS) {
    writeFileSync(file, await render(page(iconSvg(opts), size), size, size));
    console.log('✓', file);
  }
  if (existsSync('android')) {
    for (const [file, size, opts] of ANDROID_TARGETS) {
      writeFileSync(file, await render(page(iconSvg(opts), size), size, size));
      console.log('✓', file);
    }
  }

  if (sheetPath) {
    // 预览图：浅色 / 深色桌面背景下的 180、96、64、48、32、16px，以及 maskable 安全区（圆形遮罩）效果
    const sizes = [180, 96, 64, 48, 32, 16];
    const row = (bg, fg) => `<div style="display:flex;align-items:center;gap:28px;padding:28px 32px;background:${bg};color:${fg};font:12px sans-serif">
      ${sizes.map((s) => `<div style="text-align:center">${iconSvg({ shape: 'squircle', glyph: 0.92, small: s <= 32 }).replace('<svg ', `<svg width="${s}" height="${s}" `)}<div style="opacity:.6;margin-top:6px">${s}</div></div>`).join('')}
      <div style="text-align:center"><div style="width:180px;height:180px;border-radius:50%;overflow:hidden">${iconSvg({ shape: 'square', glyph: 0.7 }).replace('<svg ', '<svg width="180" height="180" ')}</div><div style="opacity:.6;margin-top:6px">maskable</div></div>
    </div>`;
    const html = `<!doctype html><html><body style="margin:0">${row('#f2f0ea', '#222')}${row('#0e0d1a', '#eee')}</body></html>`;
    writeFileSync(sheetPath, await render(html, 1040, 520));
    console.log('✓', sheetPath);
  }
});
