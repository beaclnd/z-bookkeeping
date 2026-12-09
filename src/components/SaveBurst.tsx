import { useEffect, useRef, type CSSProperties } from 'react';
import { AnimatePresence, m as motion } from 'motion/react';
import { CONSTELLATION_MAP, DAILY_MOTE_CAP, STAR_MAP } from '../lib/stars';
import { FORTUNE_MAP } from '../lib/fortunes';
import { useStore } from '../store';
import type { TxType } from '../types';
import { RollingMoney } from './ui';
import { StarGlyph } from './StarGlyphs';
import { haptic } from '../lib/haptics';

export interface BurstPayload {
  id: number;
  icon: string;
  name?: string;
  color: string;
  type: TxType;
  amount: number;
  offline?: boolean;
  /** 修改已有账目 */
  edited?: boolean;
  /** 清风日确认专属模式 */
  noSpend?: boolean;
  /** 确认的清风日日期 */
  breezeDate?: string;
  /** 本次新点亮的星（拾光星图） */
  newlyStars?: string[];
  /** 今天第几笔计入「今日之光」（1–3；超过 3 笔不再计入） */
  mote?: number;
  /** 本周光谱已点亮天数 */
  weekLit?: number;
  /** 幸运流星赠送的拾光签 */
  fortune?: string;
  /** 飞入起点（视口坐标）：记账面板中所选分类图标的位置 */
  from?: { x: number; y: number };
}

type MotionKind = 'steam' | 'rain' | 'zoom' | 'firework' | 'float';

interface ThemeSpec {
  headline: string;
  subtitle: string;
  motionKind: MotionKind;
  emojis: string[];
  accentA: string;
  accentB: string;
  showStreaks?: boolean;
  ringCount?: number;
}

/** 按分类名称与类型匹配大面积趣味主题（覆盖全部 40 个内置分类及常见自定义关键词） */
function resolveTheme(burst: BurstPayload): ThemeSpec {
  if (burst.noSpend) {
    return {
      headline: '清风徐来',
      subtitle: '不花钱的日子同样闪光 · 光谱已点亮',
      motionKind: 'float',
      emojis: ['🍃', '✨', '🌿', '💫', '🎐'],
      accentA: '#10b981',
      accentB: '#14b8a6',
      ringCount: 3,
    };
  }

  const n = (burst.name ?? '').trim();
  const icon = burst.icon || '✨';
  const isIncome = burst.type === 'income';

  // ---- 收入主题 ----
  if (isIncome) {
    if (/工资|薪/.test(n)) {
      return {
        headline: '发薪大吉！',
        subtitle: '辛苦付出，满载而归',
        motionKind: 'rain',
        emojis: ['💰', '🪙', '💵', '✨', '🎉'],
        accentA: '#10b981',
        accentB: '#f59e0b',
      };
    }
    if (/奖金|分红|提成/.test(n)) {
      return {
        headline: '喜提奖金！',
        subtitle: '实力在线，实至名归',
        motionKind: 'rain',
        emojis: ['🏆', '✨', '🪙', '🎊', '💰'],
        accentA: '#f59e0b',
        accentB: '#10b981',
      };
    }
    if (/红包|礼金|压岁/.test(n)) {
      return {
        headline: '好运爆棚！',
        subtitle: '锦鲤附体，喜气洋洋',
        motionKind: 'rain',
        emojis: ['🧧', '🪙', '✨', '🧨', '🎉'],
        accentA: '#ef4444',
        accentB: '#f59e0b',
      };
    }
    if (/理财|股|基金|利息|收益/.test(n)) {
      return {
        headline: '生财有道！',
        subtitle: '复利生花，稳稳增值',
        motionKind: 'rain',
        emojis: ['📈', '💎', '🪙', '✨', '💰'],
        accentA: '#06b6d4',
        accentB: '#10b981',
      };
    }
    return {
      headline: '小金库 +1！',
      subtitle: '财富入袋，心情大好',
      motionKind: 'rain',
      emojis: [icon, '🪙', '✨', '💵', '🎉'],
      accentA: '#10b981',
      accentB: '#34d399',
    };
  }

  // ---- 支出主题 ----
  if (/餐饮|餐|饭|吃|外卖|火锅|烧烤|早|午|晚/.test(n)) {
    return {
      headline: '干饭啦！',
      subtitle: '好好吃饭，元气满满',
      motionKind: 'steam',
      emojis: ['🍜', '🍚', '🥢', '🥟', '🔥', '😋'],
      accentA: '#f97316',
      accentB: '#f59e0b',
    };
  }
  if (/饮品|奶茶|咖啡|茶|水/.test(n) && !/水电|水果/.test(n)) {
    return {
      headline: '续命成功！',
      subtitle: '快乐水到位，灵感加满',
      motionKind: 'steam',
      emojis: ['🧋', '☕', '🧊', '✨', '🥤'],
      accentA: '#fb923c',
      accentB: '#f472b6',
    };
  }
  if (/买菜|生鲜|菜/.test(n)) {
    return {
      headline: '烟火人间！',
      subtitle: '新鲜食材，回家开火',
      motionKind: 'steam',
      emojis: ['🥬', '🥕', '🍅', '🍳', '🌿'],
      accentA: '#22c55e',
      accentB: '#84cc16',
    };
  }
  if (/水果/.test(n)) {
    return {
      headline: '鲜果时光！',
      subtitle: '维 C 补给，甜度满分',
      motionKind: 'firework',
      emojis: ['🍓', '🍑', '🍒', '🍊', '✨'],
      accentA: '#f43f5e',
      accentB: '#fb923c',
    };
  }
  if (/零食|甜品|蛋糕/.test(n)) {
    return {
      headline: '解馋时刻！',
      subtitle: '生活需要一点小甜头',
      motionKind: 'firework',
      emojis: ['🍿', '🍩', '🍪', '🍬', '✨'],
      accentA: '#f59e0b',
      accentB: '#ec4899',
    };
  }
  if (/购物|百货|网购|日用/.test(n)) {
    return {
      headline: '拿下好物！',
      subtitle: '心仪清单又勾掉一项',
      motionKind: 'firework',
      emojis: ['🛍️', '✨', '🎀', '📦', '💫'],
      accentA: '#ec4899',
      accentB: '#8b5cf6',
    };
  }
  if (/服饰|衣|鞋|包/.test(n)) {
    return {
      headline: '焕新穿搭！',
      subtitle: '今天也是闪闪发光的一天',
      motionKind: 'firework',
      emojis: ['👗', '✨', '🎀', '👠', '💐'],
      accentA: '#e11d48',
      accentB: '#f472b6',
    };
  }
  if (/美容|美妆|护肤|理发/.test(n)) {
    return {
      headline: '美美哒！',
      subtitle: '精致悦己，光彩照人',
      motionKind: 'firework',
      emojis: ['💄', '✨', '🌸', '💅', '💫'],
      accentA: '#f472b6',
      accentB: '#c084fc',
    };
  }
  if (/交通|地铁|公交|打车|出行/.test(n)) {
    return {
      headline: '出发在路上！',
      subtitle: '一路畅行，平安抵达',
      motionKind: 'zoom',
      emojis: ['🚇', '💨', '✨', '🚌', '🏙️'],
      accentA: '#3b82f6',
      accentB: '#06b6d4',
      showStreaks: true,
    };
  }
  if (/汽车|加油|停车|车/.test(n)) {
    return {
      headline: '稳步驰骋！',
      subtitle: '油门轻踩，奔赴热爱',
      motionKind: 'zoom',
      emojis: ['🚗', '💨', '🛣️', '✨', '⛽'],
      accentA: '#2563eb',
      accentB: '#38bdf8',
      showStreaks: true,
    };
  }
  if (/旅行|旅游|机票|酒店/.test(n)) {
    return {
      headline: '奔赴山海！',
      subtitle: '世界很大，步履不停',
      motionKind: 'zoom',
      emojis: ['✈️', '☁️', '🌍', '✨', '🌴'],
      accentA: '#0ea5e9',
      accentB: '#6366f1',
      showStreaks: true,
    };
  }
  if (/住房|房租|房贷|居家|水电|物业|维修/.test(n)) {
    return {
      headline: '温暖小家！',
      subtitle: '把日子过成喜欢的样子',
      motionKind: 'float',
      emojis: [icon, '🏠', '💡', '💛', '✨'],
      accentA: '#8b5cf6',
      accentB: '#f59e0b',
      ringCount: 3,
    };
  }
  if (/数码|通讯|电子|手机|电脑/.test(n)) {
    return {
      headline: '装备升级！',
      subtitle: '科技感拉满，效率翻倍',
      motionKind: 'firework',
      emojis: ['💻', '⚡', '📱', '✨', '🚀'],
      accentA: '#0284c7',
      accentB: '#7c3aed',
    };
  }
  if (/娱乐|游戏|电影|订阅/.test(n)) {
    return {
      headline: '快乐充值！',
      subtitle: '劳逸结合，开心最重要',
      motionKind: 'firework',
      emojis: ['🎮', '🎬', '⭐', '⚡', '🎉'],
      accentA: '#9333ea',
      accentB: '#ec4899',
    };
  }
  if (/运动|健身|球|跑/.test(n)) {
    return {
      headline: '燃脂打卡！',
      subtitle: '自律发光，活力满格',
      motionKind: 'firework',
      emojis: ['🏃', '🔥', '💪', '⚡', '🏅'],
      accentA: '#10b981',
      accentB: '#f97316',
      ringCount: 3,
    };
  }
  if (/医疗|药|体检|医院|保险/.test(n)) {
    return {
      headline: '健康守护！',
      subtitle: '照顾好自己，平安顺遂',
      motionKind: 'float',
      emojis: [icon, '🌿', '💚', '✨', '🛡️'],
      accentA: '#14b8a6',
      accentB: '#10b981',
      ringCount: 3,
    };
  }
  if (/教育|学习|书|课|办公/.test(n)) {
    return {
      headline: '投资自己！',
      subtitle: '每一步成长都算数',
      motionKind: 'float',
      emojis: ['📚', '✏️', '💡', '⭐', '🎓'],
      accentA: '#6366f1',
      accentB: '#8b5cf6',
    };
  }
  if (/宠物|猫|狗/.test(n)) {
    return {
      headline: '主子开心！',
      subtitle: '毛孩子快乐，全家快乐',
      motionKind: 'firework',
      emojis: ['🐱', '🐾', '🐟', '💛', '✨'],
      accentA: '#d97706',
      accentB: '#f59e0b',
    };
  }
  if (/育儿|长辈|人情|礼|社交|聚会/.test(n)) {
    return {
      headline: '爱与相伴！',
      subtitle: '把温柔留给重要的人',
      motionKind: 'float',
      emojis: [icon, '💛', '💐', '🎁', '✨'],
      accentA: '#ec4899',
      accentB: '#f59e0b',
    };
  }

  return {
    headline: '拾光记好啦！',
    subtitle: '从容记录生活每一束光',
    motionKind: 'firework',
    emojis: [icon, '✦', '✨', '💫', '🌟'],
    accentA: burst.color || '#6344e6',
    accentB: '#ec4899',
  };
}

interface SpriteSlot {
  left: string;
  top: string;
  dx: number;
  dy: number;
  rot: number;
  delay: number;
  dur: number;
  size: number;
}

// 16 组大面积分布槽位：横跨视口 8%–92%，呈现饱满却不遮挡底层视觉的大场面动效
const STEAM_SLOTS: SpriteSlot[] = [
  { left: '12%', top: '62%', dx: -18, dy: -220, rot: -18, delay: 0.0, dur: 1.48, size: 28 },
  { left: '24%', top: '68%', dx: 20, dy: -260, rot: 22, delay: 0.06, dur: 1.56, size: 32 },
  { left: '38%', top: '60%', dx: -16, dy: -240, rot: -14, delay: 0.03, dur: 1.44, size: 24 },
  { left: '52%', top: '70%', dx: 12, dy: -280, rot: 16, delay: 0.08, dur: 1.6, size: 30 },
  { left: '66%', top: '62%', dx: -20, dy: -250, rot: -20, delay: 0.02, dur: 1.5, size: 26 },
  { left: '78%', top: '68%', dx: 24, dy: -230, rot: 24, delay: 0.09, dur: 1.54, size: 32 },
  { left: '88%', top: '60%', dx: -14, dy: -210, rot: -16, delay: 0.05, dur: 1.42, size: 26 },
  { left: '16%', top: '44%', dx: -28, dy: -160, rot: -26, delay: 0.14, dur: 1.46, size: 22 },
  { left: '32%', top: '50%', dx: 22, dy: -190, rot: 20, delay: 0.12, dur: 1.52, size: 28 },
  { left: '68%', top: '48%', dx: -24, dy: -180, rot: -22, delay: 0.11, dur: 1.48, size: 28 },
  { left: '84%', top: '44%', dx: 26, dy: -160, rot: 24, delay: 0.15, dur: 1.44, size: 22 },
  { left: '46%', top: '52%', dx: -12, dy: -210, rot: -12, delay: 0.16, dur: 1.52, size: 20 },
  { left: '20%', top: '76%', dx: 18, dy: -250, rot: 18, delay: 0.18, dur: 1.5, size: 24 },
  { left: '80%', top: '76%', dx: -18, dy: -240, rot: -18, delay: 0.17, dur: 1.52, size: 24 },
];

const RAIN_SLOTS: SpriteSlot[] = [
  { left: '8%', top: '12%', dx: 18, dy: 340, rot: 160, delay: 0.0, dur: 1.48, size: 28 },
  { left: '18%', top: '8%', dx: -14, dy: 390, rot: -180, delay: 0.08, dur: 1.56, size: 32 },
  { left: '28%', top: '14%', dx: 22, dy: 360, rot: 210, delay: 0.03, dur: 1.44, size: 24 },
  { left: '38%', top: '6%', dx: -16, dy: 410, rot: -150, delay: 0.12, dur: 1.6, size: 30 },
  { left: '50%', top: '10%', dx: 14, dy: 380, rot: 190, delay: 0.05, dur: 1.52, size: 26 },
  { left: '62%', top: '6%', dx: -20, dy: 400, rot: -200, delay: 0.1, dur: 1.58, size: 32 },
  { left: '72%', top: '14%', dx: 16, dy: 350, rot: 170, delay: 0.02, dur: 1.46, size: 26 },
  { left: '82%', top: '8%', dx: -18, dy: 390, rot: -190, delay: 0.07, dur: 1.54, size: 30 },
  { left: '92%', top: '14%', dx: -12, dy: 330, rot: 150, delay: 0.14, dur: 1.48, size: 24 },
  { left: '14%', top: '24%', dx: 24, dy: 310, rot: -140, delay: 0.18, dur: 1.46, size: 22 },
  { left: '34%', top: '22%', dx: -18, dy: 330, rot: 175, delay: 0.16, dur: 1.5, size: 26 },
  { left: '66%', top: '22%', dx: 18, dy: 330, rot: -175, delay: 0.15, dur: 1.5, size: 26 },
  { left: '86%', top: '24%', dx: -22, dy: 310, rot: 145, delay: 0.19, dur: 1.46, size: 22 },
  { left: '48%', top: '20%', dx: 10, dy: 350, rot: 220, delay: 0.2, dur: 1.52, size: 24 },
];

const ZOOM_SLOTS: SpriteSlot[] = [
  { left: '18%', top: '18%', dx: 260, dy: -22, rot: 10, delay: 0.0, dur: 1.24, size: 30 },
  { left: '12%', top: '30%', dx: 310, dy: -12, rot: 6, delay: 0.06, dur: 1.32, size: 34 },
  { left: '24%', top: '44%', dx: 280, dy: 10, rot: -8, delay: 0.03, dur: 1.28, size: 26 },
  { left: '14%', top: '58%', dx: 320, dy: 16, rot: 12, delay: 0.09, dur: 1.36, size: 32 },
  { left: '22%', top: '70%', dx: 270, dy: -14, rot: -6, delay: 0.05, dur: 1.26, size: 28 },
  { left: '38%', top: '24%', dx: 240, dy: -18, rot: 8, delay: 0.12, dur: 1.3, size: 24 },
  { left: '44%', top: '52%', dx: 250, dy: 12, rot: -10, delay: 0.14, dur: 1.32, size: 24 },
  { left: '36%', top: '64%', dx: 260, dy: -8, rot: 14, delay: 0.16, dur: 1.34, size: 26 },
  { left: '56%', top: '20%', dx: 200, dy: -24, rot: 12, delay: 0.1, dur: 1.26, size: 22 },
  { left: '54%', top: '68%', dx: 210, dy: 18, rot: -12, delay: 0.18, dur: 1.3, size: 22 },
];

const FIREWORK_SLOTS: SpriteSlot[] = [
  { left: '50%', top: '38%', dx: -155, dy: -135, rot: -45, delay: 0.0, dur: 1.42, size: 30 },
  { left: '50%', top: '38%', dx: 155, dy: -135, rot: 45, delay: 0.01, dur: 1.44, size: 30 },
  { left: '50%', top: '38%', dx: -178, dy: -28, rot: -70, delay: 0.04, dur: 1.48, size: 26 },
  { left: '50%', top: '38%', dx: 178, dy: -28, rot: 70, delay: 0.03, dur: 1.46, size: 26 },
  { left: '50%', top: '38%', dx: -108, dy: -188, rot: -32, delay: 0.02, dur: 1.5, size: 28 },
  { left: '50%', top: '38%', dx: 108, dy: -188, rot: 32, delay: 0.02, dur: 1.5, size: 28 },
  { left: '50%', top: '38%', dx: 0, dy: -206, rot: 14, delay: 0.0, dur: 1.46, size: 32 },
  { left: '50%', top: '38%', dx: -152, dy: 96, rot: -95, delay: 0.06, dur: 1.52, size: 26 },
  { left: '50%', top: '38%', dx: 152, dy: 96, rot: 95, delay: 0.06, dur: 1.52, size: 26 },
  { left: '50%', top: '38%', dx: -82, dy: 156, rot: -55, delay: 0.08, dur: 1.5, size: 24 },
  { left: '50%', top: '38%', dx: 82, dy: 156, rot: 55, delay: 0.08, dur: 1.5, size: 24 },
  { left: '50%', top: '38%', dx: -124, dy: -88, rot: -40, delay: 0.1, dur: 1.44, size: 22 },
  { left: '50%', top: '38%', dx: 124, dy: -88, rot: 40, delay: 0.1, dur: 1.44, size: 22 },
  { left: '50%', top: '38%', dx: -68, dy: -130, rot: -20, delay: 0.12, dur: 1.46, size: 20 },
  { left: '50%', top: '38%', dx: 68, dy: -130, rot: 20, delay: 0.12, dur: 1.46, size: 20 },
  { left: '50%', top: '38%', dx: 0, dy: 175, rot: 24, delay: 0.1, dur: 1.48, size: 24 },
];

const FLOAT_SLOTS: SpriteSlot[] = [
  { left: '14%', top: '58%', dx: -16, dy: -170, rot: -16, delay: 0.0, dur: 1.5, size: 28 },
  { left: '28%', top: '66%', dx: 18, dy: -200, rot: 18, delay: 0.05, dur: 1.56, size: 30 },
  { left: '42%', top: '62%', dx: -12, dy: -185, rot: -12, delay: 0.08, dur: 1.52, size: 24 },
  { left: '58%', top: '64%', dx: 14, dy: -195, rot: 14, delay: 0.04, dur: 1.54, size: 26 },
  { left: '72%', top: '66%', dx: -18, dy: -205, rot: -18, delay: 0.07, dur: 1.56, size: 30 },
  { left: '86%', top: '58%', dx: 16, dy: -170, rot: 16, delay: 0.02, dur: 1.48, size: 28 },
  { left: '20%', top: '36%', dx: -24, dy: -120, rot: -22, delay: 0.12, dur: 1.44, size: 22 },
  { left: '80%', top: '36%', dx: 24, dy: -120, rot: 22, delay: 0.12, dur: 1.44, size: 22 },
  { left: '34%', top: '46%', dx: 12, dy: -150, rot: 12, delay: 0.14, dur: 1.48, size: 24 },
  { left: '66%', top: '46%', dx: -12, dy: -150, rot: -12, delay: 0.14, dur: 1.48, size: 24 },
  { left: '50%', top: '72%', dx: 0, dy: -210, rot: 8, delay: 0.1, dur: 1.54, size: 26 },
  { left: '16%', top: '74%', dx: 20, dy: -180, rot: 20, delay: 0.16, dur: 1.5, size: 22 },
  { left: '84%', top: '74%', dx: -20, dy: -180, rot: -20, delay: 0.16, dur: 1.5, size: 22 },
];

const SLOTS_BY_KIND: Record<MotionKind, SpriteSlot[]> = {
  steam: STEAM_SLOTS,
  rain: RAIN_SLOTS,
  zoom: ZOOM_SLOTS,
  firework: FIREWORK_SLOTS,
  float: FLOAT_SLOTS,
};

const CLASS_BY_KIND: Record<MotionKind, string> = {
  steam: 'burst-steam',
  rain: 'burst-rain',
  zoom: 'burst-zoom',
  firework: 'burst-firework',
  float: 'burst-float',
};

/** 3D 纸屑：确定性伪随机布局（每次一致、无运行时随机开销） */
const CONFETTI = Array.from({ length: 22 }, (_, i) => {
  const a = (i / 22) * Math.PI * 2 + (i % 2 ? 0.18 : -0.12);
  const r = 118 + ((i * 37) % 92);
  return {
    dx: Math.cos(a) * r,
    dy: Math.sin(a) * r * 0.7 - 96,
    fall: 250 + ((i * 53) % 170),
    rot: ((i * 97) % 360) - 180,
    flip: 540 + ((i * 61) % 540),
    delay: (i % 6) * 0.025,
    dur: 1.6 + (i % 5) * 0.08,
    w: 6 + (i % 3) * 2,
    h: 9 + (i % 4) * 3,
    round: i % 4 === 0,
  };
});

/** 环绕勋章的四芒星 */
const SPARKLES = Array.from({ length: 8 }, (_, i) => {
  const a = ((i * 45 + 22) * Math.PI) / 180;
  const r = 66 + ((i * 29) % 34);
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, size: 10 + ((i * 7) % 8), delay: 0.22 + i * 0.06 };
});

const MEDAL = 90;

export default function SaveBurst({ burst: raw }: { burst: BurstPayload | null }) {
  // 静心模式：只保留普通的保存反馈（不计光粒、不弹星、不划流星）
  const { calm } = useStore();
  const burst = raw && calm ? { ...raw, mote: undefined, newlyStars: undefined, fortune: undefined } : raw;
  const isIncome = burst?.type === 'income';
  const theme = burst ? resolveTheme(burst) : null;
  const slots = theme ? SLOTS_BY_KIND[theme.motionKind] : [];
  const spriteClass = theme ? CLASS_BY_KIND[theme.motionKind] : 'burst-firework';
  const withConfetti = theme ? theme.motionKind === 'firework' || theme.motionKind === 'rain' : false;

  // 一记轻快的触感节奏：落定 · 停顿 · 欢呼
  useEffect(() => {
    if (burst) haptic('success');
  }, [burst?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // 「今日之光」光粒：庆祝收尾时飞向首页顶栏的光谱胶囊，当天那一格随之亮起（每个庆祝只飞一次）
  const flownRef = useRef<number | null>(null);
  useEffect(() => {
    const counted = burst && (burst.mote || burst.noSpend);
    if (!burst || !counted || flownRef.current === burst.id) return;
    flownRef.current = burst.id;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = window.setTimeout(() => flyMote(), 1050);
    return () => window.clearTimeout(t);
  }, [burst?.id, burst?.mote, burst?.noSpend]); // eslint-disable-line react-hooks/exhaustive-deps

  // 「流光」粒子：勋章落定时溅起金尘；清风日改为一阵青色微风
  useEffect(() => {
    if (!burst || calm) return;
    const t = window.setTimeout(
      () =>
        void import('../lib/fx').then((fx) => {
          if (burst.noSpend) fx.breezeSweep();
          else {
            const cx = window.innerWidth / 2;
            const cy = window.innerHeight * 0.18 + MEDAL / 2;
            fx.sparkBurst(cx, cy, { count: 18, spread: 140, gravity: 70, size: [7, 13] });
            fx.sparkBurst(cx, cy, { count: 10, spread: 60, gravity: 120, size: [4, 7], duration: 1600, delay: 180 });
          }
        }),
      burst.from ? 300 : 160,
    );
    return () => window.clearTimeout(t);
  }, [burst?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // 幸运流星：一颗金色流星斜划过舞台，拾光签随后翻入
  const fortuneKey = burst?.fortune ?? '';
  useEffect(() => {
    if (!fortuneKey || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    flyLuckyMeteor();
    const t = window.setTimeout(() => {
      const el = document.querySelector('[data-fortune-card]');
      if (!el) return;
      const r = el.getBoundingClientRect();
      void import('../lib/fx').then((fx) => fx.starDust(r.left + r.width / 2, r.top + 18, '#f5a32c', '#9a5a06'));
    }, 900);
    return () => window.clearTimeout(t);
  }, [burst?.id, fortuneKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // 新点亮的星：横幅弹入后，星芒处绽开一圈星座色的光尘
  const starKey = burst?.newlyStars?.join(',') ?? '';
  useEffect(() => {
    if (!starKey) return;
    const first = STAR_MAP.get(starKey.split(',')[0]);
    const color = (first && CONSTELLATION_MAP.get(first.constellation)?.color) ?? '#f5a32c';
    const t = window.setTimeout(() => {
      const el = document.querySelector('[data-star-pop]');
      if (!el) return;
      const r = el.getBoundingClientRect();
      void import('../lib/fx').then((fx) => fx.starDust(r.left + r.width / 2, r.top + r.height / 2, color));
    }, 420);
    return () => window.clearTimeout(t);
  }, [burst?.id, starKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // 勋章从记账面板中所选分类图标的位置飞入舞台中心
  let flyX = 0;
  let flyY = 26;
  if (burst?.from && typeof window !== 'undefined') {
    flyX = burst.from.x - window.innerWidth / 2;
    flyY = burst.from.y - (window.innerHeight * 0.18 + MEDAL / 2);
  }
  const flying = Boolean(burst?.from);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[65] overflow-hidden">
      <AnimatePresence>
        {burst && theme && (
          <motion.div
            key={burst.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.16, ease: 'easeOut' } }}
            exit={{ opacity: 0, y: -24, scale: 0.96, transition: { duration: 0.3, ease: [0.32, 0.72, 0, 1] } }}
            className="relative flex h-full w-full flex-col items-center justify-start pt-[18vh]"
          >
            {/* 1. 全屏柔光主题光晕（大面积氛围渲染，零 backdrop-filter 卡顿） */}
            <div
              className="burst-halo pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 30%, ${theme.accentA}38 0%, ${theme.accentB}1c 36%, transparent 70%)`,
              }}
            />

            {/* 舞台柔光底纱：以底色轻柔托住标语与金额，避免与下方卡片文字互相干扰 */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(60vmin 46vmin at 50% calc(18vh + 120px), color-mix(in srgb, var(--base) 86%, transparent) 0%, color-mix(in srgb, var(--base) 55%, transparent) 50%, transparent 100%)',
              }}
            />

            {/* 2. 交通/出行专属极速风轨流光 */}
            {theme.showStreaks &&
              [22, 34, 48, 60].map((topPct, idx) => (
                <span
                  key={topPct}
                  className="burst-streak pointer-events-none absolute left-1/2 h-[3px] w-44 -translate-x-1/2 rounded-full"
                  style={
                    {
                      top: `${topPct}%`,
                      background: `linear-gradient(90deg, transparent, ${idx % 2 === 0 ? theme.accentA : theme.accentB}, transparent)`,
                      '--delay': `${idx * 0.07}s`,
                    } as CSSProperties
                  }
                />
              ))}

            {/* 3. 全屏大面积主题粒子（纯合成器 CSS @keyframes 120fps） */}
            {slots.map((slot, i) => {
              const glyph = theme.emojis[i % theme.emojis.length];
              return (
                <span
                  key={i}
                  className={`${spriteClass} pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 leading-none select-none`}
                  style={
                    {
                      left: slot.left,
                      top: slot.top,
                      fontSize: `${slot.size}px`,
                      willChange: 'transform, opacity',
                      '--dx': `${slot.dx}px`,
                      '--dy': `${slot.dy}px`,
                      '--rot': `${slot.rot}deg`,
                      '--delay': `${slot.delay + (flying ? 0.12 : 0)}s`,
                      '--dur': `${slot.dur}s`,
                    } as CSSProperties
                  }
                >
                  {glyph}
                </span>
              );
            })}

            {/* 4. 中心舞台 */}
            <div className="relative flex flex-col items-center">
              {/* 以勋章中心为原点的特效层：放射光芒 / 扩散光波 / 3D 纸屑 / 四芒星 */}
              <div className="pointer-events-none absolute left-1/2" style={{ top: MEDAL / 2 }}>
                <span
                  className="burst-rays absolute block size-[400px] rounded-full"
                  style={{
                    left: -200,
                    top: -200,
                    background: `repeating-conic-gradient(from 0deg, ${theme.accentA}3d 0deg 5deg, transparent 5deg 15deg, ${theme.accentB}30 15deg 19deg, transparent 19deg 30deg)`,
                    animationDelay: flying ? '0.18s' : '0s',
                  }}
                />
                {Array.from({ length: theme.ringCount ?? 2 }, (_, idx) => (
                  <span
                    key={idx}
                    className="burst-ring absolute block size-[84px] rounded-full"
                    style={
                      {
                        left: -42,
                        top: -42,
                        border: `${idx === 0 ? 2.2 : 1.5}px solid ${idx % 2 === 0 ? theme.accentA : theme.accentB}`,
                        '--delay': `${idx * 0.14 + (flying ? 0.24 : 0)}s`,
                      } as CSSProperties
                    }
                  />
                ))}
                {withConfetti &&
                  CONFETTI.map((c, i) => (
                    <span
                      key={i}
                      className="burst-confetti absolute block"
                      style={
                        {
                          left: -c.w / 2,
                          top: -c.h / 2,
                          width: c.w,
                          height: c.round ? c.w : c.h,
                          borderRadius: c.round ? 9999 : 2,
                          background: [theme.accentA, theme.accentB, '#fcd34d', burst.color][i % 4],
                          '--dx': `${c.dx}px`,
                          '--dy': `${c.dy}px`,
                          '--fall': `${c.fall}px`,
                          '--rot': `${c.rot}deg`,
                          '--flip': `${c.flip}deg`,
                          '--delay': `${c.delay + (flying ? 0.22 : 0.04)}s`,
                          '--dur': `${c.dur}s`,
                        } as CSSProperties
                      }
                    />
                  ))}
                {SPARKLES.map((sp, i) => (
                  <svg
                    key={i}
                    viewBox="0 0 24 24"
                    className="burst-twinkle absolute"
                    style={
                      {
                        left: sp.x - sp.size / 2,
                        top: sp.y - sp.size / 2,
                        width: sp.size,
                        height: sp.size,
                        '--delay': `${sp.delay + (flying ? 0.15 : 0)}s`,
                      } as CSSProperties
                    }
                  >
                    <path d="M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0Z" fill={i % 3 === 2 ? '#fde68a' : i % 2 ? theme.accentB : theme.accentA} />
                  </svg>
                ))}
              </div>

              {/* 渐变光环描边勋章：从面板分类图标位置飞入，Q 弹落定 */}
              <motion.div
                initial={{ x: flyX, y: flyY, scale: flying ? 0.38 : 0.45, rotate: flying ? 0 : -14 }}
                animate={
                  flying
                    ? { x: 0, y: 0, scale: [0.38, 1.12, 0.96, 1], rotate: [0, -8, 4, 0] }
                    : { scale: [0.45, 1.16, 0.94, 1.03, 1], y: [26, -8, 2, 0], rotate: [-14, 10, -5, 0] }
                }
                transition={
                  flying
                    ? {
                        x: { type: 'spring', stiffness: 260, damping: 24 },
                        y: { type: 'spring', stiffness: 260, damping: 24 },
                        scale: { duration: 0.62, ease: [0.22, 1, 0.36, 1], times: [0, 0.5, 0.78, 1] },
                        rotate: { duration: 0.62, ease: 'easeOut' },
                      }
                    : { duration: 0.62, ease: [0.22, 1, 0.36, 1] }
                }
                className="relative rounded-[30px] p-[2px]"
                style={{
                  width: MEDAL,
                  height: MEDAL,
                  background: `conic-gradient(from 210deg, ${theme.accentA}, ${theme.accentB}, #fde68a, ${theme.accentA})`,
                  boxShadow: `0 22px 46px -12px ${theme.accentA}96`,
                }}
              >
                <div className="sheet-surface relative grid size-full place-items-center overflow-hidden rounded-[28px]">
                  <span
                    className="pointer-events-none absolute inset-0"
                    style={{ background: `radial-gradient(circle at 50% 30%, ${burst.color}2e, transparent 70%)` }}
                  />
                  <span
                    className="animate-shimmer pointer-events-none absolute inset-y-0 w-10"
                    style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.7), transparent)' }}
                  />
                  <motion.span
                    initial={{ scale: 0.6, y: 10 }}
                    animate={{ scale: [0.6, 1.24, 0.96, 1], y: [10, -6, 1, 0] }}
                    transition={{ duration: 0.54, delay: flying ? 0.16 : 0.04, ease: [0.22, 1, 0.36, 1] }}
                    className="relative text-[44px] leading-none"
                  >
                    {burst.icon}
                  </motion.span>
                </div>

                {/* 右下角灵动描边对勾印章 */}
                <motion.span
                  initial={{ scale: 0, rotate: -30 }}
                  animate={{ scale: [0, 1.28, 0.94, 1], rotate: [-30, 8, 0] }}
                  transition={{ duration: 0.44, delay: flying ? 0.34 : 0.14, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute -right-2 -bottom-2 grid size-7 place-items-center rounded-full shadow-lg ring-2 ring-white/95 dark:ring-[#15132b]"
                  style={{ background: `linear-gradient(135deg, ${theme.accentA}, ${theme.accentB})` }}
                >
                  <svg viewBox="0 0 16 16" className="size-4">
                    <motion.path
                      d="M3.4 8.5 L6.6 11.5 L12.6 4.7"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.28, delay: flying ? 0.42 : 0.2, ease: 'easeOut' }}
                    />
                  </svg>
                </motion.span>
              </motion.div>

              {/* 主题趣味大字标语：逐字弹跳登场 */}
              <div className="mt-5 text-center">
                <div
                  className="font-editorial text-[30px] leading-tight font-extrabold tracking-tight drop-shadow-[0_6px_18px_rgba(23,21,40,0.16)]"
                  aria-label={theme.headline}
                >
                  {[...theme.headline].map((ch, i) => (
                    <motion.span
                      key={i}
                      initial={{ opacity: 0, y: 22, scale: 0.6, rotate: i % 2 ? 8 : -8 }}
                      animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
                      transition={{ type: 'spring', stiffness: 520, damping: 20, delay: (flying ? 0.2 : 0.08) + i * 0.045 }}
                      className="inline-block"
                      style={{
                        backgroundImage: `linear-gradient(135deg, ${theme.accentA}, ${theme.accentB})`,
                        WebkitBackgroundClip: 'text',
                        backgroundClip: 'text',
                        color: 'transparent',
                      }}
                    >
                      {ch}
                    </motion.span>
                  ))}
                </div>
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.34, delay: flying ? 0.36 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-1 text-xs font-medium text-muted"
                >
                  {burst.edited ? `账目已更新 · ${theme.subtitle}` : theme.subtitle}
                </motion.div>
              </div>

              {/* 悬浮光学金额/打卡胶囊 */}
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.34, delay: flying ? 0.3 : 0.14, ease: [0.22, 1, 0.36, 1] }}
                className="sheet-surface mt-3 flex items-center gap-2 rounded-full border border-white/80 px-4 py-1.5 shadow-lg dark:border-white/15"
              >
                {burst.noSpend ? (
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-income">
                    <StarGlyph color="#14b8a6" size={13} />
                    {burst.breezeDate && burst.breezeDate !== todayStr() ? '昨天' : '今天'}是清风日
                  </span>
                ) : (
                  <>
                    {burst.name && <span className="text-xs font-medium text-muted">{burst.name}</span>}
                    <span className={`num flex items-baseline text-[18px] font-extrabold ${isIncome ? 'text-income' : 'text-expense'}`}>
                      <span>{isIncome ? '+' : '-'}¥</span>
                      <RollingMoney value={burst.amount} prefix="¥" splitDecimals />
                    </span>
                  </>
                )}
                {burst.mote && burst.mote <= DAILY_MOTE_CAP ? (
                  <span className="num flex items-center gap-1 rounded-full bg-amber-500/14 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                    <StarGlyph color="#f5a32c" size={10} />
                    今日之光 {burst.mote}/{DAILY_MOTE_CAP}
                  </span>
                ) : null}
                {burst.offline && (
                  <span className="rounded-full bg-amber-500/18 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                    离线暂存 ☁️
                  </span>
                )}
              </motion.div>

              {/* 新点亮的星：星座光色描边 + 品牌四芒星（接口返回后弹入） */}
              <AnimatePresence>
                {burst.newlyStars && burst.newlyStars.length > 0 && (() => {
                  const specs = burst.newlyStars.map((id) => STAR_MAP.get(id)).filter((s) => s !== undefined);
                  const first = specs[0];
                  if (!first) return null;
                  const c = CONSTELLATION_MAP.get(first.constellation);
                  const color = c?.color ?? '#f5a32c';
                  const extra = specs.length - 1;
                  return (
                    <motion.div
                      key={first.id}
                      initial={{ opacity: 0, y: 16, scale: 0.86 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.94 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                      className="mt-2.5 rounded-full p-[1.5px] shadow-xl"
                      style={{ background: `linear-gradient(135deg, #fff3d6, ${color}, ${color}88)` }}
                    >
                      <div className="sheet-surface flex items-center gap-2 rounded-full px-3.5 py-1.5">
                        <span data-star-pop className="star-pop grid place-items-center">
                          <StarGlyph color={color} size={16} />
                        </span>
                        <span className="text-[11px] font-semibold" style={{ color: c?.ink }}>
                          点亮{c?.name}
                        </span>
                        <span className="text-xs font-bold text-fg">「{first.name}」</span>
                        {extra > 0 && (
                          <span className="num rounded-full bg-accent/14 px-1.5 py-0.5 text-[10px] font-bold text-accent">+{extra}</span>
                        )}
                      </div>
                    </motion.div>
                  );
                })()}
              </AnimatePresence>

              {/* 幸运流星赠送的拾光签：签纸翻入 */}
              <AnimatePresence>
                {burst.fortune && FORTUNE_MAP.get(burst.fortune) && (
                  <motion.div
                    key={burst.fortune}
                    data-fortune-card
                    initial={{ opacity: 0, y: 24, rotateX: -70, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ type: 'spring', stiffness: 260, damping: 22, delay: 0.62 }}
                    className="fortune-slip mt-3 w-[min(78vw,300px)] rounded-[20px] px-5 pt-3.5 pb-4 text-center"
                    style={{ transformPerspective: 700 }}
                  >
                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold tracking-[0.18em] text-amber-700 dark:text-amber-300">
                      <StarGlyph color="#f5a32c" ink="#9a5a06" size={11} />
                      幸运流星 · 拾光签
                      <StarGlyph color="#f5a32c" ink="#9a5a06" size={11} />
                    </div>
                    <p className="font-editorial mt-2 text-[17px] leading-relaxed font-bold text-fg">{FORTUNE_MAP.get(burst.fortune)!.text}</p>
                    <div className="mt-1.5 text-[11px] text-muted">已收进星图的拾光签</div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** 光粒从庆祝舞台飞向顶栏光谱胶囊（WAAPI，仅 transform / opacity）；页面上没有胶囊时不飞 */
function flyMote() {
  const target = document.querySelector<HTMLElement>('[data-light-capsule]');
  if (!target) return;
  const tr = target.getBoundingClientRect();
  if (tr.width === 0) return;
  const sx = window.innerWidth / 2;
  const sy = window.innerHeight * 0.18 + 150;
  const tx = tr.left + tr.width / 2;
  const ty = tr.top + tr.height / 2;
  const mote = document.createElement('span');
  mote.className = 'light-mote';
  mote.style.left = `${sx - 6}px`;
  mote.style.top = `${sy - 6}px`;
  document.body.appendChild(mote);
  const dx = tx - sx;
  const dy = ty - sy;
  const anim = mote.animate(
    [
      { transform: 'translate3d(0, 0, 0) scale(0.4)', opacity: 0 },
      { transform: `translate3d(${dx * 0.18}px, ${dy * 0.1 - 36}px, 0) scale(1.15)`, opacity: 1, offset: 0.22 },
      { transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.55)`, opacity: 0.95 },
    ],
    { duration: 720, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', fill: 'forwards' },
  );
  const done = () => {
    mote.remove();
    target.classList.remove('capsule-catch');
    void target.offsetWidth;
    target.classList.add('capsule-catch');
    void import('../lib/fx').then((fx) => fx.sparkBurst(tx, ty, { count: 10, spread: 46, gravity: 24, size: [5, 9], duration: 760 }));
  };
  anim.finished.then(done, done);
}

/** 幸运流星：从舞台右上方斜划向左下，金色光头 + 长尾（WAAPI，仅 transform / opacity） */
function flyLuckyMeteor() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const el = document.createElement('i');
  el.className = 'lucky-meteor';
  el.style.left = `${w * 0.92}px`;
  el.style.top = `${h * 0.06}px`;
  document.body.appendChild(el);
  const dist = Math.hypot(w, h) * 0.9;
  const anim = el.animate(
    [
      { transform: 'rotate(-35deg) translate3d(0, 0, 0) scaleX(0.15)', opacity: 0 },
      { transform: `rotate(-35deg) translate3d(${-dist * 0.25}px, 0, 0) scaleX(1)`, opacity: 1, offset: 0.2 },
      { transform: `rotate(-35deg) translate3d(${-dist * 0.75}px, 0, 0) scaleX(1)`, opacity: 1, offset: 0.72 },
      { transform: `rotate(-35deg) translate3d(${-dist}px, 0, 0) scaleX(0.4)`, opacity: 0 },
    ],
    { duration: 1300, easing: 'cubic-bezier(0.35, 0, 0.55, 1)' },
  );
  const done = () => el.remove();
  anim.finished.then(done, done);
}
