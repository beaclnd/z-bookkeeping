/**
 * 「保存为图片」：用 Canvas 自绘一张竖版藏书票分享图（不引入截图库，点击时才加载本模块）。
 * 只呈现节奏与称号（点亮天数、笔数、清风日、立体星盘），不出现任何金额。
 */
import type { MonthlyWrappedData } from '../types';
import { GOLD, STAR_PATH, TEAL, circleOnPlane, layoutSpiral, linksOf, parseMarks, personaColors, project, type Projection } from './wrappedScene';

const W = 1080;
const H = 1620;
const SERIF = "'Songti SC', 'STSong', 'Noto Serif SC', 'Noto Serif CJK SC', Georgia, serif";
const SANS = "'PingFang SC', 'Noto Sans SC', 'Noto Sans CJK SC', system-ui, sans-serif";
const CN = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const MONTH_CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

function polygon(ctx: CanvasRenderingContext2D, pts: readonly (readonly number[])[]) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
  ctx.closePath();
}

function orb(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: { color: string; ink: string }, dark: boolean, star: Path2D) {
  const halo = ctx.createRadialGradient(x, y, 0, x, y, r * (dark ? 3.3 : 2.4));
  halo.addColorStop(0, `${c.color}${dark ? '99' : '66'}`);
  halo.addColorStop(1, `${c.color}00`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, r * (dark ? 3.3 : 2.4), 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.36, y - r * 0.4, r * 0.05, x, y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.32, c.color);
  g.addColorStop(1, c.ink);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(x, y);
  const k = (r * 3.4) / 104;
  ctx.scale(k, k);
  ctx.translate(-256, -172);
  ctx.fillStyle = 'rgba(255,253,246,0.92)';
  ctx.fill(star);
  ctx.restore();
}

/** 立体星盘（与画报里的同一份布局） */
function drawDisc(ctx: CanvasRenderingContext2D, data: MonthlyWrappedData, dark: boolean, cy: number) {
  const R = 330;
  const P: Projection = { cx: W / 2, cy, a: 58, D: 1700 };
  const days = parseMarks(data.dayMarks);
  const nodes = layoutSpiral(days, R, data.month);
  const links = linksOf(data.month, days);
  const star = new Path2D(STAR_PATH);
  const ink = dark ? '243,236,220' : '43,36,24';

  // 地面投影
  ctx.save();
  ctx.filter = 'blur(22px)';
  ctx.fillStyle = dark ? 'rgba(0,0,0,0.7)' : 'rgba(60,40,15,0.3)';
  ctx.beginPath();
  ctx.ellipse(W / 2, project(0, 0, -30, P)[1] + 60, R + 40, 110, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // 厚度与盘面
  polygon(ctx, circleOnPlane(R + 40, -30, P));
  ctx.fillStyle = dark ? '#06071a' : '#b99d6a';
  ctx.fill();
  polygon(ctx, circleOnPlane(R + 40, 0, P));
  const face = ctx.createLinearGradient(0, cy - 200, 0, cy + 200);
  face.addColorStop(0, dark ? 'rgba(70,64,160,0.55)' : '#f6ecd5');
  face.addColorStop(1, dark ? 'rgba(40,34,110,0.55)' : '#e4d0a4');
  ctx.fillStyle = face;
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(242,196,109,0.6)' : 'rgba(120,90,40,0.5)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.lineWidth = 2;
  for (const r of [R * 0.36, R * 0.72, R * 1.06]) {
    polygon(ctx, circleOnPlane(r, 0, P));
    ctx.strokeStyle = `rgba(${ink},0.14)`;
    ctx.stroke();
  }
  // 螺旋轨迹与落点
  ctx.setLineDash([4, 10]);
  ctx.beginPath();
  nodes.forEach((d, i) => {
    const p = project(d.u, d.v, 0, P);
    if (i) ctx.lineTo(p[0], p[1]);
    else ctx.moveTo(p[0], p[1]);
  });
  ctx.strokeStyle = `rgba(${ink},0.2)`;
  ctx.stroke();
  ctx.setLineDash([]);
  for (const d of nodes) {
    const p = project(d.u, d.v, 0, P);
    ctx.beginPath();
    ctx.ellipse(p[0], p[1], 6 * p[2], 3 * p[2], 0, 0, Math.PI * 2);
    ctx.fillStyle = d.state === 'lit' ? GOLD.color : d.state === 'breeze' ? TEAL.color : `rgba(${ink},0.3)`;
    ctx.fill();
  }
  // 光柱
  for (const d of nodes) {
    if (d.h <= 0) continue;
    const b = project(d.u, d.v, 0, P);
    const t = project(d.u, d.v, d.h, P);
    ctx.strokeStyle = d.state === 'breeze' ? `${TEAL.color}88` : `${GOLD.color}88`;
    ctx.lineWidth = 2.6 * t[2];
    ctx.beginPath();
    ctx.moveTo(b[0], b[1]);
    ctx.lineTo(t[0], t[1]);
    ctx.stroke();
  }
  // 星线
  for (const [a, b] of links) {
    const p = project(nodes[a].u, nodes[a].v, nodes[a].h, P);
    const q = project(nodes[b].u, nodes[b].v, nodes[b].h, P);
    const breeze = nodes[a].state === 'breeze' || nodes[b].state === 'breeze';
    ctx.strokeStyle = breeze ? TEAL.color : GOLD.color;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3.4;
    ctx.setLineDash(breeze ? [8, 8] : []);
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    ctx.lineTo(q[0], q[1]);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.setLineDash([]);
  // 光球（由远及近）
  nodes
    .filter((d) => d.h > 0)
    .map((d) => ({ d, p: project(d.u, d.v, d.h, P) }))
    .sort((x, y) => x.p[3] - y.p[3])
    .forEach(({ d, p }) => orb(ctx, p[0], p[1], (d.state === 'breeze' ? 11 : 9 + d.n * 2.3) * p[2], d.state === 'breeze' ? TEAL : GOLD, dark, star));
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const lines: string[] = [];
  let line = '';
  for (const ch of text) {
    // 句读不落在行首：标点挤进上一行
    if (ctx.measureText(line + ch).width > maxW && line && !/[，。、！？；：”』」）]/.test(ch)) {
      lines.push(line);
      line = ch;
    } else line += ch;
  }
  if (line) lines.push(line);
  return lines;
}

export async function makeShareImage(data: MonthlyWrappedData, dark: boolean): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器不支持生成图片');
  const fg = dark ? '#f3ecdc' : '#2b2418';
  const muted = dark ? 'rgba(243,236,220,0.66)' : 'rgba(64,52,34,0.72)';
  const line = dark ? 'rgba(242,196,109,0.6)' : 'rgba(154,90,6,0.5)';
  const { color } = personaColors(data.persona.glyph);

  // 纸面 / 夜空
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, dark ? '#0c1230' : '#fbf4e4');
  bg.addColorStop(1, dark ? '#17123a' : '#ecdcbc');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 640, 0, W / 2, 640, 620);
  glow.addColorStop(0, dark ? 'rgba(245,163,44,0.22)' : 'rgba(255,226,160,0.7)');
  glow.addColorStop(1, 'rgba(255,226,160,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  if (dark) {
    let s = Number(data.month.replace('-', ''));
    for (let i = 0; i < 140; i++) {
      s = (s * 9301 + 49297) % 233280;
      const x = (s / 233280) * W;
      s = (s * 9301 + 49297) % 233280;
      const y = (s / 233280) * H;
      ctx.fillStyle = `rgba(255,255,255,${0.2 + (i % 5) * 0.12})`;
      ctx.fillRect(x, y, i % 9 === 0 ? 3 : 2, i % 9 === 0 ? 3 : 2);
    }
  }
  // 藏书票双线框
  ctx.strokeStyle = line;
  ctx.lineWidth = 3;
  ctx.strokeRect(48, 48, W - 96, H - 96);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(64, 64, W - 128, H - 128);

  ctx.textAlign = 'center';
  ctx.fillStyle = muted;
  ctx.font = `500 30px ${SANS}`;
  ctx.letterSpacing = '14px';
  ctx.fillText('EX LIBRIS', W / 2 + 7, 160);
  ctx.letterSpacing = '6px';
  const [y, m] = data.month.split('-');
  ctx.font = `600 38px ${SERIF}`;
  ctx.fillText(`${[...y].map((d) => CN[Number(d)]).join('')} · ${MONTH_CN[Number(m) - 1]}月`, W / 2, 222);
  ctx.letterSpacing = '0px';

  drawDisc(ctx, data, dark, 640);

  // 称号
  ctx.fillStyle = fg;
  ctx.font = `900 104px ${SERIF}`;
  ctx.letterSpacing = '12px';
  ctx.fillText(data.persona.title, W / 2 + 6, 1080);
  ctx.letterSpacing = '0px';
  if (data.persona.basis) {
    ctx.fillStyle = color;
    ctx.font = `700 34px ${SANS}`;
    ctx.fillText(data.persona.basis, W / 2, 1150);
  }
  ctx.fillStyle = fg;
  ctx.font = `500 42px ${SERIF}`;
  wrapText(ctx, data.persona.tagline, W - 260).forEach((l, i) => ctx.fillText(l, W / 2, 1240 + i * 64));

  // 节奏数据（不含金额）
  const stats = [
    [`${data.litDays}`, '点亮天数'],
    [`${data.txCount}`, '记下笔数'],
    [`${data.breezeDays ?? 0}`, '清风日'],
  ];
  stats.forEach(([v, label], i) => {
    const x = W / 2 + (i - 1) * 260;
    ctx.fillStyle = fg;
    ctx.font = `800 64px ${SERIF}`;
    ctx.fillText(v, x, 1428);
    ctx.fillStyle = muted;
    ctx.font = `500 28px ${SANS}`;
    ctx.fillText(label, x, 1472);
  });
  ctx.fillStyle = muted;
  ctx.font = `500 26px ${SANS}`;
  ctx.letterSpacing = '6px';
  ctx.fillText('拾光记账 · 一起认真生活', W / 2 + 3, H - 96);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('图片生成失败'))), 'image/png'));
}
