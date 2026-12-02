/**
 * 开场系统（与 index.html 内联脚本 / critical.css 协同）
 *
 * - 档位 tier：index.html 依据 localStorage「zb-intro」判定并写入 html[data-intro]
 *   · full   首次打开 / 开场版本更新后：完整演出
 *   · medium 每天第一次打开：精简版
 *   · quick  其余：只有转场本身
 * - 路径 path：有本地会话缓存 → 'app'（问候 + 光幕升起）；否则 → 'auth'（光丝织卡 + 晨光显影）
 * - 相位：静态壳动画以 __zbT0 为时间原点；React 版同构元素用负的 --ag-t 延迟从当前进度继续，接管时不重放
 * - 原则：开场与加载并行、绝不阻塞；页面在下方照常渲染；轻点即可跳过；减少动态效果时一律 quick
 */
export type IntroTier = 'full' | 'medium' | 'quick';

type BootWindow = Window & {
  __zbT0?: number;
  __zbIntro?: { tier: IntroTier; v: string; day: string };
};
const w = window as BootWindow;
const root = document.documentElement;

export const introTier: IntroTier = w.__zbIntro?.tier ?? 'quick';
export const bootPath: 'app' | 'auth' = root.dataset.boot === 'app' ? 'app' : 'auth';

/** 距静态壳动画时间原点的毫秒数 */
export const sinceBoot = () => performance.now() - (w.__zbT0 ?? 0);
/** 供同构元素对齐动画相位的 --ag-t 值（负延迟） */
export const bootPhase = () => (typeof w.__zbT0 === 'number' ? `${Math.round(-sinceBoot())}ms` : '0ms');

/** 登录卡「光丝织卡」完整演完所需时间（从时间原点算起）；显影最早从此刻开始 */
export const WEAVE_MIN: Record<IntroTier, number> = { full: 1750, medium: 1080, quick: 0 };
/** 已登录开场：问候至少停留到此刻（从时间原点算起），之后光幕升起 */
// 日常版也留出约半秒让问候被看清（页面就绪后最多再挡约 0.3s 点击；光幕升起即放行点击，转场本身不挡操作）
export const INTRO_MIN: Record<IntroTier, number> = { full: 1400, medium: 700, quick: 500 };
/** 光幕升起时长 */
// 人眼看清一段位移约需 0.5–1s：转场不挡操作，因此宁可从容一些
export const CURTAIN_MS: Record<IntroTier, number> = { full: 1350, medium: 1100, quick: 850 };
/** 光幕升起前「光从徽标倾泻」的预备时长 */
export const CURTAIN_LEAD: Record<IntroTier, number> = { full: 300, medium: 260, quick: 220 };
/** 转场编排：品牌先随光消散，问候语稍后起飞（避免文字叠着文字），幕布再晚一步抬起（问候语始终领先） */
export const BRAND_DISSOLVE_MS = 300;
export const GREET_TAKEOFF_DELAY = 160;
/** 晨光显影时长 */
export const DAWN_MS: Record<IntroTier, number> = { full: 640, medium: 560, quick: 500 };

/* 「掬光织卡」只属于本次页面加载的未登录冷启动：演完（或登录页卸载）后，之后再进入登录页直接显示表单 */
let weaveFinished = bootPath !== 'auth';
export const bootWeavePending = () => !weaveFinished;
export function finishBootWeave() {
  weaveFinished = true;
}

let seen = false;
/** 演出结束：记下版本与日期，决定下次打开的档位 */
export function markIntroSeen() {
  if (seen || !w.__zbIntro) return;
  seen = true;
  try {
    localStorage.setItem('zb-intro', JSON.stringify({ v: w.__zbIntro.v, day: w.__zbIntro.day }));
  } catch {
    /* 隐私模式忽略 */
  }
}

/* ---------- 页面就绪信号：目标页面（含懒加载分包）首次提交后由 <PageReadySignal> 触发 ---------- */
let pageReady = false;
const readyListeners = new Set<() => void>();
export function signalPageReady() {
  if (pageReady) return;
  pageReady = true;
  readyListeners.forEach((fn) => fn());
  readyListeners.clear();
}
export function onPageReady(fn: () => void) {
  if (pageReady) fn();
  else readyListeners.add(fn);
  return () => readyListeners.delete(fn);
}

/* ---------- 入场暂停：完整 / 精简开场期间，页面自己的入场动画暂停在首帧，光幕升起时再播放 ---------- */
export const introHoldActive = () => root.classList.contains('intro-hold');
export function releaseIntroHold() {
  if (!introHoldActive()) return;
  root.classList.remove('intro-hold');
  window.dispatchEvent(new Event('zb:intro-release'));
}
