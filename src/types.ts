export type TxType = 'expense' | 'income';
export type Visibility = 'details' | 'total' | 'private';

export interface User {
  id: number;
  username: string;
  nickname: string;
  color: string;
  role: 'owner' | 'member';
  visibility: Visibility;
  /** 静心模式：隐藏所有游戏化元素与特效（旧缓存可能没有） */
  calmMode?: boolean;
  /** 当前极光主题（集齐对应星座后解锁；'' 为默认晨曦） */
  aurora?: string;
  /** 刚被移出 / 自己退出原家庭：首页显示一次说明卡（旧缓存没有） */
  leftFamily?: LeftFamilyNote | null;
}

export interface LeftFamilyNote {
  kind: 'removed' | 'left';
  /** 原家庭名称 */
  family: string;
  /** 随本人搬到新账本的账目笔数 */
  count: number;
}

export interface Member {
  id: number;
  nickname: string;
  color: string;
  role: 'owner' | 'member';
  visibility: Visibility;
}

export interface Family {
  id: number;
  name: string;
  inviteCode: string;
  /** 邀请码到期时间（unix 秒；旧缓存没有） */
  inviteExpiresAt?: number;
  monthlyBudget: number;
  /** 等待户主确认的加入申请数（只有户主 > 0） */
  pendingRequests?: number;
}

/** 已用邀请码注册、还在等户主同意的申请 */
export interface JoinRequest {
  username: string;
  nickname: string;
  familyName: string;
  ownerNickname: string | null;
  /** 申请作废时间（unix 秒） */
  expiresAt: number;
}

/** 户主看到的一条加入申请 */
export interface JoinRequestItem {
  id: number;
  username: string;
  nickname: string;
  createdAt: string;
}

export interface Session {
  user: User;
  family: Family;
  members: Member[];
}

export interface Category {
  id: number;
  type: TxType;
  name: string;
  icon: string;
  color: string;
}

export interface Transaction {
  id: number;
  type: TxType;
  amount: number;
  note: string;
  date: string;
  userId: number;
  categoryId: number;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  /** 客户端生成的幂等 ID（明细列表返回），用于乐观条目与服务端条目无缝交接 */
  clientId?: string | null;
}

export interface HiddenMemberSummary {
  userId: number;
  expense: number;
  income: number;
}

export interface TransactionsResponse {
  items: Transaction[];
  totals: { expense: number; income: number };
  hiddenMembers: HiddenMemberSummary[];
}

export interface Stats {
  month: string;
  expense: number;
  income: number;
  byCategory: { id: number; name: string; icon: string; color: string; total: number; count: number; hidden?: boolean }[];
  daily: { date: string; total: number }[];
  byMember: { userId: number; total: number }[];
  trend: { month: string; type: TxType; total: number }[];
  topTransactions?: Transaction[];
  hasHiddenDetails?: boolean;
  hiddenTotal?: number;
}

export interface AnnualMonthItem {
  month: string;
  expense: number;
  income: number;
  count: number;
}

export interface AnnualTopDay {
  date: string;
  total: number;
  count: number;
  topNote: string;
  topCategoryName: string;
  topCategoryIcon: string;
}

export interface AnnualStats {
  year: number;
  expense: number;
  income: number;
  expenseCount: number;
  incomeCount: number;
  byMonth: AnnualMonthItem[];
  topDays: AnnualTopDay[];
  hasHiddenDetails?: boolean;
}

/* ---------------- 拾光星图（游戏性） ---------------- */

/** 光谱上一天的状态：记过账 / 确认的清风日 / 未点亮 / 未来 */
export type LightDayState = 'tx' | 'breeze' | 'none' | 'future';

export interface LightWeek {
  /** 周一日期 */
  start: string;
  days: { date: string; state: LightDayState }[];
  litCount: number;
  /** 是否已达成光周（点亮 ≥ 4 天） */
  achieved: boolean;
}

export interface LightInfo {
  /** 连续光周（单周未达成只「暂歇」不打断，连续两周未达成才重新计数） */
  run: number;
  /** 当前是否处于暂歇（上一个完整周未达成） */
  resting: boolean;
  longestRun: number;
  totalWeeks: number;
  thisWeek: LightWeek;
}

export interface StarUnlock {
  id: string;
  /** 点亮日期 YYYY-MM-DD（从历史记录推算的为当年达成的日子） */
  date: string;
  source: 'live' | 'backfill';
}

export interface BreezeState {
  today: string;
  yesterday: string;
  todayConfirmed: boolean;
  yesterdayConfirmed: boolean;
  /** 当天没有任何个人支出、可以确认为清风日 */
  todayEligible: boolean;
  yesterdayEligible: boolean;
}

/** 周复盘内容（遵循家庭三档隐私：金额只统计自己与非完全私密成员） */
export interface WeekReview {
  start: string;
  label: string;
  days: { date: string; state: LightDayState }[];
  litCount: number;
  achieved: boolean;
  expense: number;
  /** 预算周均额度（无预算为 null） */
  budgetPace: number | null;
  topCategory: { name: string; icon: string; color: string; total: number } | null;
  reviewed: boolean;
}

/** 家庭月相：随全家「点亮过的天数」盈满（只计天数，不涉及金额） */
export interface MoonInfo {
  month: string;
  /** 全家点亮过的天数（任一成员记账或确认清风日） */
  litDays: number;
  days: number;
  /** 0–1 */
  illumination: number;
  /** 完整月份：是否在月末成为满月；本月：是否已经达成 */
  full: boolean;
}

export interface FamilyLight {
  memberCount: number;
  moon: MoonInfo;
  /** 年轮：最近 12 个完整月份的月相（旧 → 新） */
  ring: MoonInfo[];
  /** 今天记过账的成员（不含其他「完全私密」成员） */
  presentToday: number[];
}

export interface StarmapData {
  light: LightInfo;
  stars: StarUnlock[];
  breeze: BreezeState;
  /** 今天自己记了几笔（前 3 笔计入「今日之光」） */
  todayRecords: number;
  /** 待复盘的周（周一回看上周 / 周日晚间回看本周），已复盘或无记录时为 null */
  reviewPending: WeekReview | null;
  /** 首次同步时从历史记录中点亮的星数（只在那一次返回 > 0） */
  backfilled: number;
  family: FamilyLight;
  /** 收藏的拾光签（旧缓存可能没有） */
  fortunes?: { id: string; date: string }[];
}

/** 写操作的响应：最新星图 + 本次新点亮的星（不含历史推算） */
export interface StarmapResult {
  starmap: StarmapData;
  newlyStars: string[];
  /** 本次幸运流星赠送的拾光签 */
  fortune?: string;
}

export interface WrappedPersona {
  id: string;
  title: string;
  /** 称号徽记：星座光色四芒星（ConstellationId）或月相；旧缓存只有 badgeIcon */
  glyph?: 'heng' | 'zhi' | 'cha' | 'tong' | 'yan' | 'moon';
  badgeIcon?: string;
  tagline: string;
  /** 得到这个称号的依据（只讲节奏与习惯，不讲金额） */
  basis?: string;
  accentA: string;
  accentB: string;
}

export interface MonthlyWrappedData {
  month: string;
  isLivePreview: boolean;
  scopeLabel: string;
  expense: number;
  income: number;
  txCount: number;
  litDays: number;
  noSpendDays: number;
  prevExpense: number | null;
  topCategories: { id: number; name: string; icon: string; color: string; total: number; count: number; share: number }[];
  biggestTx: {
    amount: number;
    note: string;
    date: string;
    categoryName: string;
    categoryIcon: string;
    categoryColor: string;
  } | null;
  peakWeekday: { weekday: number; label: string; count: number } | null;
  peakDay: { date: string; total: number; count: number } | null;
  weekdayCounts?: number[];
  dayStates?: ('lit' | 'breeze' | 'none' | 'future')[];
  familySynergy: {
    memberCount: number;
    familyLitDays: number;
    coLitDays: number;
  } | null;
  persona: WrappedPersona;
  /** 本月光周（周日落在本月的完整周）：达成数 / 总数 */
  lightWeeks?: { achieved: number; total: number };
  /** 本月确认的清风日 */
  breezeDays?: number;
  /** 本月点亮的星（只在画报范围包含自己时返回） */
  stars?: { id: string; date: string }[];
  /** 本月家庭月相 */
  moon?: MoonInfo | null;
  /** 家庭月相逐日刻记：1 = 全家有人点亮，. = 没有，- = 还没到 */
  moonMarks?: string;
  /** 每天一个字符：1–9 = 记了几笔（上限 9），b = 清风日，. = 未点亮，- = 还没到 */
  dayMarks?: string;
  /** 光谱棱镜：前五个支出分类 + 其他（占比按可见分类合计） */
  spectrum?: { name: string; color: string; total: number; count: number; share: number }[];
  /** 家人同频的日子按星期分布（周日在前，仅多成员家庭） */
  coLitWeekdays?: number[];
  /** 这一期在我的画报册里的那张藏书票（没收藏为 null；旧缓存里没有这个字段） */
  album?: AlbumItem | null;
}

/** 画报册里的一张藏书票 */
export interface AlbumItem {
  month: string;
  scopeUser: number;
  scopeLabel: string;
  personaId: string;
  glyph: string;
  title: string;
  basis: string;
  dayMarks: string;
  litDays: number;
  collectedOn: string;
}
