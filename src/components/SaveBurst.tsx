import type { CSSProperties } from 'react';
import { AnimatePresence, m as motion } from 'motion/react';
import { money } from '../lib/format';
import type { TxType } from '../types';

export interface BurstPayload {
  id: number;
  icon: string;
  name?: string;
  color: string;
  type: TxType;
  amount: number;
  offline?: boolean;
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

export default function SaveBurst({ burst }: { burst: BurstPayload | null }) {
  const isIncome = burst?.type === 'income';
  const theme = burst ? resolveTheme(burst) : null;
  const slots = theme ? SLOTS_BY_KIND[theme.motionKind] : [];
  const spriteClass = theme ? CLASS_BY_KIND[theme.motionKind] : 'burst-firework';

  const amountText = burst ? money(burst.amount) : '';
  const dotIdx = amountText.lastIndexOf('.');
  const intPart = dotIdx >= 0 ? amountText.slice(0, dotIdx) : amountText;
  const decPart = dotIdx >= 0 ? amountText.slice(dotIdx) : '';

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[65] overflow-hidden">
      <AnimatePresence>
        {burst && theme && (
          <motion.div
            key={burst.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.16, ease: 'easeOut' } }}
            exit={{ opacity: 0, y: -24, scale: 0.96, transition: { duration: 0.28, ease: [0.32, 0.72, 0, 1] } }}
            className="relative flex h-full w-full flex-col items-center justify-start pt-[18vh]"
          >
            {/* 1. 全屏柔光主题光晕（大面积氛围渲染，零 backdrop-filter 卡顿） */}
            <div
              className="burst-halo pointer-events-none absolute inset-0"
              style={{
                background: `radial-gradient(circle at 50% 34%, ${theme.accentA}34 0%, ${theme.accentB}1a 38%, transparent 72%)`,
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
                      '--delay': `${slot.delay}s`,
                      '--dur': `${slot.dur}s`,
                    } as CSSProperties
                  }
                >
                  {glyph}
                </span>
              );
            })}

            {/* 4. 中心舞台：扩散光波 + 弹跳主勋章 + 主题大字标语 + 光学金额胶囊 */}
            <div className="relative flex flex-col items-center">
              {/* 多层扩散光波环 */}
              {Array.from({ length: theme.ringCount ?? 2 }, (_, idx) => (
                <span
                  key={idx}
                  className="burst-ring pointer-events-none absolute top-2 size-[84px] rounded-full"
                  style={
                    {
                      border: `${idx === 0 ? 2.2 : 1.5}px solid ${idx % 2 === 0 ? theme.accentA : theme.accentB}`,
                      '--delay': `${idx * 0.14}s`,
                    } as CSSProperties
                  }
                />
              ))}

              {/* Q 弹主题大勋章 */}
              <motion.div
                initial={{ scale: 0.45, y: 26, rotate: -14 }}
                animate={{
                  scale: [0.45, 1.16, 0.94, 1.03, 1],
                  y: [26, -8, 2, 0],
                  rotate: [-14, 10, -5, 0],
                }}
                transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
                className="sheet-surface relative grid size-[90px] place-items-center overflow-hidden rounded-[28px]"
                style={{
                  boxShadow: `0 22px 46px -12px ${theme.accentA}90, 0 0 0 1.5px ${theme.accentA}38`,
                }}
              >
                <span
                  className="animate-shimmer pointer-events-none absolute inset-y-0 w-10"
                  style={{ background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.68), transparent)' }}
                />
                <motion.span
                  initial={{ scale: 0.6, y: 10 }}
                  animate={{ scale: [0.6, 1.24, 0.96, 1], y: [10, -6, 1, 0] }}
                  transition={{ duration: 0.54, delay: 0.04, ease: [0.22, 1, 0.36, 1] }}
                  className="relative text-[44px] leading-none"
                >
                  {burst.icon}
                </motion.span>
              </motion.div>

              {/* 右下角灵动描边对勾印章 */}
              <motion.span
                initial={{ scale: 0, rotate: -30 }}
                animate={{ scale: [0, 1.28, 0.94, 1], rotate: [-30, 8, 0] }}
                transition={{ duration: 0.44, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
                className="absolute top-[66px] left-[calc(50%+24px)] grid size-7 place-items-center rounded-full shadow-lg ring-2 ring-white/95 dark:ring-[#15132b]"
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
                    transition={{ duration: 0.28, delay: 0.2, ease: 'easeOut' }}
                  />
                </svg>
              </motion.span>

              {/* 主题趣味大字标语（如「干饭啦！」「发薪大吉！」「奔赴山海！」） */}
              <motion.div
                initial={{ opacity: 0, y: 18, scale: 0.82 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.38, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="mt-4 text-center"
              >
                <div
                  className="font-editorial text-[30px] leading-tight font-extrabold tracking-tight drop-shadow-[0_6px_18px_rgba(23,21,40,0.16)]"
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${theme.accentA}, ${theme.accentB})`,
                    WebkitBackgroundClip: 'text',
                    backgroundClip: 'text',
                    color: 'transparent',
                  }}
                >
                  {theme.headline}
                </div>
                <div className="mt-1 text-xs font-medium text-muted">{theme.subtitle}</div>
              </motion.div>

              {/* 悬浮光学金额胶囊 */}
              <motion.div
                initial={{ opacity: 0, y: 14, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.32, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
                className="sheet-surface mt-3 flex items-center gap-2 rounded-full border border-white/80 px-4 py-1.5 shadow-lg dark:border-white/15"
              >
                {burst.name && <span className="text-xs font-medium text-muted">{burst.name}</span>}
                <span className={`num text-[18px] font-extrabold ${isIncome ? 'text-income' : 'text-expense'}`}>
                  {isIncome ? '+' : '-'}¥{intPart}
                  {decPart && <span className="text-[0.72em] font-semibold opacity-70">{decPart}</span>}
                </span>
                {burst.offline && (
                  <span className="rounded-full bg-amber-500/18 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                    离线暂存 ☁️
                  </span>
                )}
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
