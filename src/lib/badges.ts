export interface BadgeSpec {
  id: string;
  name: string;
  icon: string;
  /** 主题渐变主色 */
  accentA: string;
  /** 主题渐变辅色 */
  accentB: string;
  /** 解锁后的成就寄语 */
  desc: string;
  /** 未解锁时的趣味收集线索 */
  hint: string;
}

/** 首批 12 枚「拾光图鉴」成就徽章（前后端共用纯数据定义） */
export const BADGES: readonly BadgeSpec[] = [
  {
    id: 'first_light',
    name: '初见拾光',
    icon: '✨',
    accentA: '#7c5cff',
    accentB: '#ec4899',
    desc: '记下第一笔账目，开启认真生活的拾光之旅',
    hint: '记下你的第一笔账目即可点亮',
  },
  {
    id: 'streak_3',
    name: '三日微光',
    icon: '🔥',
    accentA: '#f97316',
    accentB: '#f59e0b',
    desc: '连续 3 天点亮拾光星火，习惯正在生根发芽',
    hint: '连续 3 天记账或完成零支出打卡',
  },
  {
    id: 'streak_7',
    name: '七日流光',
    icon: '🌈',
    accentA: '#6366f1',
    accentB: '#ec4899',
    desc: '连续 7 天点亮拾光星火，一整周的光影都被你珍藏',
    hint: '连续 7 天点亮拾光星火',
  },
  {
    id: 'streak_30',
    name: '满月星河',
    icon: '👑',
    accentA: '#f59e0b',
    accentB: '#a855f7',
    desc: '连续 30 天不间断拾光，汇聚成属于你的满月星河',
    hint: '连续 30 天点亮拾光星火',
  },
  {
    id: 'breeze_1',
    name: '清风徐来',
    icon: '🍃',
    accentA: '#10b981',
    accentB: '#34d399',
    desc: '首次拾起「清风星」，不花钱的日子同样闪闪发光',
    hint: '完成第 1 次「今日零支出」打卡',
  },
  {
    id: 'breeze_5',
    name: '克制大师',
    icon: '🧘',
    accentA: '#059669',
    accentB: '#14b8a6',
    desc: '单月累计达成 5 个零支出打卡日，从容掌控消费欲',
    hint: '单自然月内累计完成 5 次零支出打卡',
  },
  {
    id: 'late_diner',
    name: '深夜食堂',
    icon: '🌙',
    accentA: '#4f46e5',
    accentB: '#f59e0b',
    desc: '夜深人静时的一口热乎美味，治愈一整天的疲惫',
    hint: '在深夜 22:00 – 04:00 记下一笔餐饮、饮品或零食',
  },
  {
    id: 'early_bird',
    name: '早八续命师',
    icon: '☕',
    accentA: '#d97706',
    accentB: '#f97316',
    desc: '清晨累计 5 次用咖啡或早餐唤醒元气满满的一天',
    hint: '在早晨 05:00 – 09:59 累计记满 5 笔饮品或早餐',
  },
  {
    id: 'home_chef',
    name: '人间烟火家',
    icon: '🥬',
    accentA: '#16a34a',
    accentB: '#84cc16',
    desc: '单月买菜满 8 次，一蔬一饭皆是热气腾腾的生活真味',
    hint: '单自然月内「买菜」相关分类记满 8 笔',
  },
  {
    id: 'lucky_num',
    name: '锦鲤附体',
    icon: '🍀',
    accentA: '#10b981',
    accentB: '#eab308',
    desc: '偶遇吉利数字账单，把生活中的小确幸稳稳接住',
    hint: '记出一笔 .66 / .88 结尾或 520 / 666 / 888 元的账目',
  },
  {
    id: 'budget_sniper',
    name: '预算神射手',
    icon: '🎯',
    accentA: '#e11d48',
    accentB: '#8b5cf6',
    desc: '月末支出精准落在家庭预算黄金区间，花得尽兴又克制',
    hint: '设置家庭预算后，月末（28日后）支出控制在预算 80%–99%',
  },
  {
    id: 'all_rounder',
    name: '生活探索家',
    icon: '🧭',
    accentA: '#0ea5e9',
    accentB: '#6366f1',
    desc: '足迹遍布 8 个以上消费领域，把日子过得丰富多彩',
    hint: '累计在 8 个及以上不同支出分类下记过账',
  },
];

export const BADGE_MAP: ReadonlyMap<string, BadgeSpec> = new Map(BADGES.map((b) => [b.id, b]));
