export type TxType = 'expense' | 'income';
export type Visibility = 'details' | 'total' | 'private';

export interface User {
  id: number;
  username: string;
  nickname: string;
  color: string;
  role: 'owner' | 'member';
  visibility: Visibility;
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
  monthlyBudget: number;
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

export interface UnlockedBadge {
  badgeId: string;
  unlockedAt: string;
}

export interface StreakDayCell {
  date: string;
  status: 'tx' | 'no_spend' | 'shield' | 'none';
}

export interface StreakInfo {
  current: number;
  longest: number;
  todayLit: boolean;
  todayNoSpend: boolean;
  todayHasExpense: boolean;
  shieldsLeft: number;
  shieldsUsed: number;
  /** 最近 14 天星火轨迹（按日期升序，末尾为今天） */
  recentDays: StreakDayCell[];
}

export interface GamificationData {
  streak: StreakInfo;
  badges: UnlockedBadge[];
  totalLitDays: number;
}

export interface WrappedPersona {
  id: string;
  title: string;
  badgeIcon: string;
  tagline: string;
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
}
