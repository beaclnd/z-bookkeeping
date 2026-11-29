// 生成 PWA 所需的 PNG 图标（零依赖）：渐变底 + 毛玻璃硬币 + ¥ 字形
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
function png(size, pixel) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = pixel(x + 0.5, y + 0.5);
      const o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v) => Math.max(0, Math.min(1, v));
const STOPS = [[0, [139, 92, 246]], [0.55, [217, 70, 239]], [1, [251, 113, 133]]];
function gradient(t) {
  for (let i = 1; i < STOPS.length; i++) {
    if (t <= STOPS[i][0]) {
      const [t0, c0] = STOPS[i - 1];
      const [t1, c1] = STOPS[i];
      const k = (t - t0) / (t1 - t0);
      return c0.map((c, j) => lerp(c, c1[j], k));
    }
  }
  return STOPS.at(-1)[1];
}
// 线段距离
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
// ¥ 字形（单位坐标，中心 0,0）
const YEN = [
  [-0.32, -0.42, 0, -0.02], [0.32, -0.42, 0, -0.02], [0, -0.02, 0, 0.44],
  [-0.26, 0.06, 0.26, 0.06], [-0.26, 0.24, 0.26, 0.24],
];

function draw(size, { rounded, scale }) {
  const R = size * 0.22;
  return (x, y) => {
    // 圆角遮罩
    let a = 1;
    if (rounded) {
      const qx = Math.max(Math.abs(x - size / 2) - (size / 2 - R), 0);
      const qy = Math.max(Math.abs(y - size / 2) - (size / 2 - R), 0);
      a = clamp(R - Math.hypot(qx, qy) + 0.5);
    }
    let [r, g, b] = gradient((x + y) / (2 * size));
    const cx = x - size / 2, cy = y - size / 2;
    const unit = size * 0.5 * scale;
    // 毛玻璃硬币
    const d = Math.hypot(cx, cy);
    const coinR = unit * 0.62;
    const fill = clamp(coinR - d + 0.5) * 0.25;
    const ring = clamp(unit * 0.035 - Math.abs(d - coinR) + 0.5) * 0.75;
    // ¥
    const ux = cx / unit / 0.62, uy = cy / unit / 0.62;
    const sd = Math.min(...YEN.map(([ax, ay, bx, by]) => segDist(ux, uy, ax, ay, bx, by)));
    const glyph = clamp((0.075 - sd) * unit * 0.62 + 0.5);
    const w = Math.min(1, fill + ring + glyph);
    r = lerp(r, 255, w); g = lerp(g, 255, w); b = lerp(b, 255, w);
    return [Math.round(r), Math.round(g), Math.round(b), Math.round(a * 255)];
  };
}

mkdirSync('public', { recursive: true });
const out = [
  ['public/icon-192.png', 192, { rounded: true, scale: 1 }],
  ['public/icon-512.png', 512, { rounded: true, scale: 1 }],
  ['public/icon-maskable-512.png', 512, { rounded: false, scale: 0.78 }],
  ['public/apple-touch-icon.png', 180, { rounded: false, scale: 0.9 }],
];
for (const [file, size, opts] of out) {
  writeFileSync(file, png(size, draw(size, opts)));
  console.log('✓', file);
}
