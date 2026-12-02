/**
 * 「拾光星图」星座与星的定义（前后端共用的纯数据）
 *
 * 原则：只奖励记录的习惯、对节奏的掌控与觉察；不奖励消费金额或消费次数。
 * 每颗星的判定都能由账本数据验证（见 server/starmap.ts），首次同步时从历史记录推算点亮日期。
 */
export type ConstellationId = 'heng' | 'zhi' | 'cha' | 'tong' | 'yan';

export interface ConstellationSpec {
  id: ConstellationId;
  name: string;
  /** 一句话主题 */
  theme: string;
  /** 星座主光色 */
  color: string;
  /** 浅色主题下的文字色（保证 AA 对比度） */
  ink: string;
  /** 集齐后获得的称号 */
  title: string;
  /** 隐藏星座：未点亮的星只显示谜语式线索 */
  secret?: boolean;
  /** 星的位置（0–100 × 0–64 画布）与星间连线（按星序号） */
  layout: { points: [number, number][]; lines: [number, number][] };
}

export interface StarSpec {
  id: string;
  constellation: ConstellationId;
  name: string;
  /** 点亮后的故事 */
  story: string;
  /** 未点亮时的达成条件（隐藏星为谜语） */
  hint: string;
  /**
   * 星所属的版本（默认 1）。后续版本新增的星，对已同步过的用户也先按历史静默回溯一次，
   * 避免上线时把早已达成的成就当作「刚点亮」来庆祝
   */
  since?: number;
}

export const CONSTELLATIONS: readonly ConstellationSpec[] = [
  {
    id: 'heng',
    name: '恒心座',
    theme: '记录的习惯',
    color: '#f5a32c',
    ink: '#9a5a06',
    title: '恒光守夜人',
    layout: {
      points: [
        [10, 50],
        [24, 34],
        [40, 42],
        [52, 22],
        [66, 30],
        [80, 14],
        [92, 26],
      ],
      lines: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 6],
      ],
    },
  },
  {
    id: 'zhi',
    name: '知止座',
    theme: '对节奏的掌控',
    color: '#14b8a6',
    ink: '#0b6e64',
    title: '从容掌舵者',
    layout: {
      points: [
        [14, 18],
        [30, 12],
        [48, 16],
        [50, 34],
        [34, 46],
        [56, 54],
        [84, 40],
      ],
      lines: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [3, 5],
        [5, 6],
      ],
    },
  },
  {
    id: 'cha',
    name: '明察座',
    theme: '觉察与复盘',
    color: '#8b6cff',
    ink: '#5a3fd0',
    title: '澄明观星人',
    layout: {
      points: [
        [10, 32],
        [32, 16],
        [62, 14],
        [90, 32],
        [60, 50],
        [46, 32],
      ],
      lines: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 0],
        [1, 5],
        [5, 2],
      ],
    },
  },
  {
    id: 'tong',
    name: '同心座',
    theme: '家人一起',
    color: '#ff8a5c',
    ink: '#b0461a',
    title: '同心灯塔',
    layout: {
      points: [
        [50, 56],
        [24, 36],
        [26, 14],
        [50, 24],
        [74, 14],
        [76, 36],
      ],
      lines: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 0],
      ],
    },
  },
  {
    id: 'yan',
    name: '烟火座',
    theme: '生活的小确幸',
    color: '#e8608f',
    ink: '#b02a5c',
    title: '人间拾光客',
    secret: true,
    layout: {
      points: [
        [50, 32],
        [50, 6],
        [80, 18],
        [86, 48],
        [20, 50],
        [16, 16],
      ],
      lines: [
        [0, 1],
        [0, 2],
        [0, 3],
        [0, 4],
        [0, 5],
      ],
    },
  },
];

export const STARS: readonly StarSpec[] = [
  // ---- 恒心座：记录的习惯 ----
  { id: 'h_first', constellation: 'heng', name: '初光', story: '记下第一笔，拾光之旅从这一刻开始。', hint: '记下你的第一笔账' },
  { id: 'h_week3', constellation: 'heng', name: '三周微光', story: '三个光周，记账正在长成习惯。', hint: '累计点亮 3 个光周（一周有 4 天记账或清风日）' },
  { id: 'h_tx100', constellation: 'heng', name: '百笔成河', story: '一百笔日常，汇成一条安静的河。', hint: '累计记满 100 笔' },
  { id: 'h_run8', constellation: 'heng', name: '八周恒光', story: '连续八个光周，光从未真正熄灭。', hint: '连续 8 个光周（偶尔歇一周不打断）' },
  { id: 'h_week10', constellation: 'heng', name: '十周星火', story: '十个光周，星火已经可以燎原。', hint: '累计点亮 10 个光周' },
  { id: 'h_tx500', constellation: 'heng', name: '五百长卷', story: '五百笔，一卷属于你的生活长卷。', hint: '累计记满 500 笔' },
  { id: 'h_run26', constellation: 'heng', name: '半载恒光', story: '连续二十六个光周，半年如一日。', hint: '连续 26 个光周' },

  // ---- 知止座：对节奏的掌控 ----
  { id: 'z_breeze', constellation: 'zhi', name: '清风初至', story: '第一个清风日：不花钱的日子同样闪光。', hint: '确认第一个清风日' },
  { id: 'z_calmweek', constellation: 'zhi', name: '从容一周', story: '整整一周，花销稳稳落在预算节奏之内。', hint: '设置家庭预算后，有一整周的支出不超过预算的周均额度' },
  { id: 'z_budget', constellation: 'zhi', name: '知止一月', story: '一个月花得尽兴，又恰好守住了预算。', hint: '有一个完整月份，家庭支出在预算的 60%–100% 之间，且记账满 10 天' },
  { id: 'z_less', constellation: 'zhi', name: '节流有方', story: '比上个月少花一成，克制带来余裕。', hint: '有一个完整月份比上月少花 10% 以上（两个月都记账满 10 天）' },
  { id: 'z_breeze10', constellation: 'zhi', name: '十日清风', story: '十个清风日，懂得留白的人内心自有清风。', hint: '累计确认 10 个清风日' },
  { id: 'z_budget3', constellation: 'zhi', name: '三月知止', story: '连续三个月守住预算，节奏已经长在心里。', hint: '连续 3 个月达成「知止一月」' },
  { id: 'z_budget6', constellation: 'zhi', name: '六月知止', story: '六个守住预算的月份，从容成了常态。', hint: '累计 6 个月达成「知止一月」' },

  // ---- 明察座：觉察与复盘 ----
  { id: 'c_budgetset', constellation: 'cha', name: '立下预算', story: '为家立下一个预算，花钱从此有了方向。', hint: '为家庭设置月度预算' },
  { id: 'c_review', constellation: 'cha', name: '初次复盘', story: '第一次停下来，看一看这一周的光谱。', hint: '打开一次「本周光谱」复盘' },
  { id: 'c_wrapped', constellation: 'cha', name: '拆阅画报', story: '翻开一个月的画报，看见自己的生活。', hint: '拆阅一次月度拾光画报' },
  { id: 'c_cats', constellation: 'cha', name: '分类井然', story: '八个以上的分类，把生活的每一面都看清。', hint: '累计在 8 个以上的支出分类下记过账' },
  { id: 'c_review4', constellation: 'cha', name: '四周明镜', story: '复盘了四周，心里的账越来越清楚。', hint: '累计复盘 4 个不同的周' },
  { id: 'c_notes', constellation: 'cha', name: '细致入微', story: '大多数账目都留了一句备注，日后翻看如读日记。', hint: '有一个完整月份记满 20 笔，且 70% 以上写了备注' },

  // ---- 同心座：家人一起（只看「有没有一起记」，不涉及任何金额） ----
  { id: 't_invite', constellation: 'tong', name: '同心初聚', story: '家里有了第二盏灯，从此一起拾光。', hint: '邀请一位家人加入家庭', since: 2 },
  { id: 't_sameday', constellation: 'tong', name: '同日同光', story: '同一天里，你和家人都记下了生活。', hint: '和家人在同一天都记账', since: 2 },
  { id: 't_cobuddy', constellation: 'tong', name: '并肩十日', story: '十个并肩记账的日子，默契悄悄长成。', hint: '累计 10 天和家人同一天记账', since: 2 },
  { id: 't_allweek', constellation: 'tong', name: '全家同心周', story: '这一周，家里每个人都点亮了光周。', hint: '有一整周，每位成员都点亮了光周', since: 2 },
  { id: 't_fullmoon', constellation: 'tong', name: '第一轮满月', story: '全家一起，把一个月点成了满月。', hint: '家庭月相第一次在月末成为满月', since: 2 },
  { id: 't_season', constellation: 'tong', name: '月满一季', story: '三轮满月，一整季的同心。', hint: '家庭月相累计 3 轮满月', since: 2 },

  // ---- 烟火座（隐藏）：生活的小确幸，每颗只需偶遇一次，与金额无关 ----
  { id: 'y_night', constellation: 'yan', name: '深夜食堂', story: '夜深时的一口热乎，治愈一整天的疲惫。', hint: '夜色很深时，胃也需要一点温柔……' },
  { id: 'y_dawn', constellation: 'yan', name: '晨光初醒', story: '天刚亮就记下一笔，你比太阳还早。', hint: '比太阳更早醒来的人……' },
  { id: 'y_trip', constellation: 'yan', name: '远方来信', story: '第一次为远方记账，旅途也是生活。', hint: '去看看更远的地方……' },
  { id: 'y_newyear', constellation: 'yan', name: '辞旧迎新', story: '在一年的最后一天或第一天记账，新的一年也认真生活。', hint: '旧的一页与新的一页交界处……' },
  { id: 'y_gift', constellation: 'yan', name: '心意满满', story: '为在乎的人准备一份心意。', hint: '把心意送给在乎的人……' },
  { id: 'y_harvest', constellation: 'yan', name: '初获收成', story: '记下第一笔收入，努力都有回响。', hint: '耕耘之后……' },
];

export const STAR_MAP: ReadonlyMap<string, StarSpec> = new Map(STARS.map((s) => [s.id, s]));
export const CONSTELLATION_MAP: ReadonlyMap<ConstellationId, ConstellationSpec> = new Map(CONSTELLATIONS.map((c) => [c.id, c]));

/** 某星座的星（按定义顺序，对应 layout.points 的序号） */
export const starsOf = (id: ConstellationId) => STARS.filter((s) => s.constellation === id);

/** 家庭月相：月末满月条件 —— 全家点亮 ≥ 当月 80% 的天数；或守住预算且点亮 ≥ 15 天 */
export const FULL_MOON_RATIO = 0.8;
export const FULL_MOON_BUDGET_DAYS = 15;

/** 光周规则 */
export const LIGHT_WEEK_THRESHOLD = 4;
export const BREEZE_CAP_PER_WEEK = 3;
/** 每天计入「今日之光」光粒的前几笔记账 */
export const DAILY_MOTE_CAP = 3;
