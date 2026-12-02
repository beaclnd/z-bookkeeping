import type { MonthlyWrappedData, WrappedPersona } from '../src/types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/**
 * 「今天」以客户端设备当地日期为准（家人可能跨时区移动，服务端不假设任何固定时区）。
 * 保护：客户端日期必须落在服务器 UTC 日期 ±1 天内（全球时区差最多约 26 小时），
 * 防止设备时间被调错时确认错误日期的清风日、复盘错误的周；不合法或越界时退回 UTC 日期。
 */
export function resolveToday(rawToday?: string): string {
  const utcToday = new Date().toISOString().slice(0, 10);
  if (rawToday && DATE_RE.test(rawToday) && !Number.isNaN(Date.parse(rawToday))) {
    if (rawToday >= shiftDate(utcToday, -1) && rawToday <= shiftDate(utcToday, 1)) return rawToday;
  }
  return utcToday;
}

export function shiftDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function shiftMonthStr(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function daysInMonthOf(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** 根据月度收支特征推导专属「拾光称号」 */
function derivePersona(params: {
  expense: number;
  income: number;
  txCount: number;
  noSpendDays: number;
  elapsedDays: number;
  prevExpense: number | null;
  byCat: { name: string; total: number; count: number }[];
}): WrappedPersona {
  const { expense, income, txCount, noSpendDays, elapsedDays, prevExpense, byCat } = params;
  const totalExp = Math.max(1, expense);

  let travelAmt = 0;
  let homeAmt = 0;
  let foodAmt = 0;
  let shopAmt = 0;
  let drinkCount = 0;
  let groceryCount = 0;

  for (const c of byCat) {
    if (/旅行|交通|汽车|住宿|机票|酒店/.test(c.name)) travelAmt += c.total;
    if (/买菜|菜|生鲜|居家|住房|水电/.test(c.name)) homeAmt += c.total;
    if (/买菜|菜|生鲜/.test(c.name)) groceryCount += c.count;
    if (/餐饮|零食|水果|外卖/.test(c.name)) foodAmt += c.total;
    if (/饮品|奶茶|咖啡/.test(c.name)) drinkCount += c.count;
    if (/购物|服饰|美容|数码|娱乐|运动|宠物/.test(c.name)) shopAmt += c.total;
  }

  if (expense > 0 && travelAmt / totalExp >= 0.32) {
    return {
      id: 'explorer',
      title: '山海奔赴者',
      badgeIcon: '✈️',
      tagline: '脚步丈量过的远方，都化作账本里最辽阔的星光。',
      accentA: '#0ea5e9',
      accentB: '#6366f1',
    };
  }
  if (groceryCount >= 6 || (expense > 0 && homeAmt / totalExp >= 0.36)) {
    return {
      id: 'hearth',
      title: '人间烟火家',
      badgeIcon: '🥬',
      tagline: '一蔬一饭皆是用心，把寻常日子熬成了最暖的汤。',
      accentA: '#16a34a',
      accentB: '#84cc16',
    };
  }
  if (drinkCount >= 6) {
    return {
      id: 'brewer',
      title: '元气续命师',
      badgeIcon: '🧋',
      tagline: '每一杯恰到好处的微甜与醇香，都是给自己的温柔充电。',
      accentA: '#ec4899',
      accentB: '#fb923c',
    };
  }
  if (expense > 0 && foodAmt / totalExp >= 0.4) {
    return {
      id: 'foodie',
      title: '快乐干饭王',
      badgeIcon: '🍜',
      tagline: '唯有美食与热爱不可辜负，好好吃饭就是头等大事。',
      accentA: '#f97316',
      accentB: '#f59e0b',
    };
  }
  if (
    txCount >= 3 &&
    ((elapsedDays >= 5 && noSpendDays / elapsedDays >= 0.55) ||
      (prevExpense !== null && prevExpense > 0 && expense <= prevExpense * 0.75))
  ) {
    return {
      id: 'guardian',
      title: '清风守门员',
      badgeIcon: '🍃',
      tagline: '懂得知足与留白，不为多余的喧嚣买单，内心自有清风。',
      accentA: '#10b981',
      accentB: '#14b8a6',
    };
  }
  if (income > expense && income > 0 && (income - expense) / income >= 0.3) {
    return {
      id: 'navigator',
      title: '稳健掌舵人',
      badgeIcon: '⚓',
      tagline: '收支有度、稳步盈余，每一分克制都在为未来蓄力。',
      accentA: '#3b82f6',
      accentB: '#10b981',
    };
  }
  if (expense > 0 && shopAmt / totalExp >= 0.38) {
    return {
      id: 'aesthete',
      title: '精致生活家',
      badgeIcon: '🛍️',
      tagline: '把欢喜带回日常，让每一个平凡角落都闪着悦己的光。',
      accentA: '#a855f7',
      accentB: '#ec4899',
    };
  }
  return {
    id: 'chronicler',
    title: '拾光记录官',
    badgeIcon: '✨',
    tagline: '认真记下的每一笔收支，都是你热爱生活的温柔凭证。',
    accentA: '#6d4aff',
    accentB: '#db2777',
  };
}

/** 生成指定月份的「月末拾光画报」聚合数据（严格遵循三档家庭隐私） */
export async function buildMonthlyWrapped(
  db: D1Database,
  params: { fid: number; uid: number; userId: number; month: string; todayStr: string },
): Promise<MonthlyWrappedData> {
  const { fid, uid, userId, month, todayStr } = params;
  const start = `${month}-01`;
  const nextMonth = shiftMonthStr(month, 1);
  const end = `${nextMonth}-01`;
  const prevMonth = shiftMonthStr(month, -1);
  const prevStart = `${prevMonth}-01`;

  const curMonth = todayStr.slice(0, 7);
  const isLivePreview = month >= curMonth;
  const totalDaysInMonth = daysInMonthOf(month);
  const elapsedDays =
    month < curMonth
      ? totalDaysInMonth
      : month === curMonth
        ? Math.min(totalDaysInMonth, Math.max(1, Number(todayStr.slice(8, 10))))
        : 1;

  const scope = 't.family_id = ?1 AND t.occurred_on >= ?2 AND t.occurred_on < ?3';
  const byUser = '(?4 = 0 OR t.user_id = ?4)';

  const [
    membersRes,
    totalsRes,
    prevExpRes,
    byCatRes,
    biggestRes,
    dailyExpRes,
    litTxDaysRes,
    checkinDaysRes,
    txDatesAllRes,
    familyCoLitRes,
  ] = await db.batch([
    db.prepare('SELECT id, nickname, visibility FROM users WHERE family_id = ? ORDER BY id').bind(fid),
    db
      .prepare(
        `SELECT t.type, SUM(t.amount) AS total, COUNT(*) AS count
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND (t.user_id = ?5 OR u.visibility != 'private')
         GROUP BY t.type`,
      )
      .bind(fid, start, end, userId, uid),
    db
      .prepare(
        `SELECT SUM(t.amount) AS total, COUNT(*) AS count
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE t.family_id = ?1 AND t.occurred_on >= ?2 AND t.occurred_on < ?3
           AND ${byUser} AND t.type = 'expense' AND (t.user_id = ?5 OR u.visibility != 'private')`,
      )
      .bind(fid, prevStart, start, userId, uid),
    db
      .prepare(
        `SELECT c.id, c.name, c.icon, c.color, SUM(t.amount) AS total, COUNT(*) AS count
         FROM transactions t
         JOIN categories c ON c.id = t.category_id
         JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND t.type = 'expense' AND (t.user_id = ?5 OR u.visibility = 'details')
         GROUP BY c.id ORDER BY total DESC`,
      )
      .bind(fid, start, end, userId, uid),
    db
      .prepare(
        `SELECT t.amount, t.note, t.occurred_on AS date, c.name AS categoryName, c.icon AS categoryIcon, c.color AS categoryColor
         FROM transactions t
         JOIN categories c ON c.id = t.category_id
         JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND t.type = 'expense' AND (t.user_id = ?5 OR u.visibility = 'details')
         ORDER BY t.amount DESC, t.id DESC LIMIT 1`,
      )
      .bind(fid, start, end, userId, uid),
    db
      .prepare(
        `SELECT t.occurred_on AS date, SUM(t.amount) AS total, COUNT(*) AS count
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND t.type = 'expense' AND (t.user_id = ?5 OR u.visibility = 'details')
         GROUP BY t.occurred_on`,
      )
      .bind(fid, start, end, userId, uid),
    db
      .prepare(
        `SELECT DISTINCT t.occurred_on AS d
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND (t.user_id = ?5 OR u.visibility != 'private')`,
      )
      .bind(fid, start, end, userId, uid),
    db
      .prepare(
        `SELECT DISTINCT dc.occurred_on AS d
         FROM daily_checkins dc JOIN users u ON u.id = dc.user_id
         WHERE dc.family_id = ?1 AND dc.occurred_on >= ?2 AND dc.occurred_on < ?3
           AND (?4 = 0 OR dc.user_id = ?4) AND (dc.user_id = ?5 OR u.visibility != 'private')`,
      )
      .bind(fid, start, end, userId, uid),
    db
      .prepare(
        `SELECT t.occurred_on AS date, COUNT(*) AS count
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND (t.user_id = ?5 OR u.visibility = 'details')
         GROUP BY t.occurred_on`,
      )
      .bind(fid, start, end, userId, uid),
    db
      .prepare(
        `SELECT d, COUNT(DISTINCT u_id) AS activeMembers FROM (
           SELECT t.occurred_on AS d, t.user_id AS u_id
           FROM transactions t JOIN users u ON u.id = t.user_id
           WHERE t.family_id = ?1 AND t.occurred_on >= ?2 AND t.occurred_on < ?3
             AND (t.user_id = ?4 OR u.visibility != 'private')
           UNION
           SELECT dc.occurred_on AS d, dc.user_id AS u_id
           FROM daily_checkins dc JOIN users u ON u.id = dc.user_id
           WHERE dc.family_id = ?1 AND dc.occurred_on >= ?2 AND dc.occurred_on < ?3
             AND (dc.user_id = ?4 OR u.visibility != 'private')
         ) GROUP BY d`,
      )
      .bind(fid, start, end, uid),
  ]);

  const members = membersRes.results as { id: number; nickname: string; visibility: string }[];
  const targetMember = userId > 0 ? members.find((m) => m.id === userId) : undefined;
  const scopeLabel =
    members.length < 2
      ? '我的账本'
      : !targetMember
        ? '全家共享'
        : targetMember.id === uid
          ? '我的账本'
          : `${targetMember.nickname}的账本`;

  const totalsRows = totalsRes.results as { type: string; total: number; count: number }[];
  const expRow = totalsRows.find((r) => r.type === 'expense');
  const incRow = totalsRows.find((r) => r.type === 'income');
  const expense = expRow?.total ?? 0;
  const income = incRow?.total ?? 0;
  const txCount = (expRow?.count ?? 0) + (incRow?.count ?? 0);

  const prevRow = (prevExpRes.results as { total: number | null; count: number }[])[0];
  const prevExpense = prevRow && prevRow.count > 0 ? (prevRow.total ?? 0) : null;

  const litSet = new Set<string>([
    ...(litTxDaysRes.results as { d: string }[]).map((r) => r.d),
    ...(checkinDaysRes.results as { d: string }[]).map((r) => r.d),
  ]);
  const litDays = [...litSet].filter((d) => d <= todayStr).length;

  const dailyExpRows = dailyExpRes.results as { date: string; total: number; count: number }[];
  const expDayCount = dailyExpRows.filter((r) => r.date <= todayStr && r.total > 0).length;
  const noSpendDays = txCount > 0 || litDays > 0 ? Math.max(0, elapsedDays - expDayCount) : 0;

  const catRows = byCatRes.results as { id: number; name: string; icon: string; color: string; total: number; count: number }[];
  const topCategories = catRows.slice(0, 3).map((c) => ({
    ...c,
    share: expense > 0 ? Math.round((c.total / expense) * 1000) / 10 : 0,
  }));

  const biggestTx =
    ((biggestRes.results as MonthlyWrappedData['biggestTx'][])[0]) ?? null;

  // 计算消费波峰日
  let peakDay: MonthlyWrappedData['peakDay'] = null;
  for (const r of dailyExpRows) {
    if (!peakDay || r.total > peakDay.total) {
      peakDay = { date: r.date, total: r.total, count: r.count };
    }
  }

  // 计算最活跃的星期几
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  for (const r of txDatesAllRes.results as { date: string; count: number }[]) {
    const [y, m, d] = r.date.split('-').map(Number);
    const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    weekdayCounts[wd] += r.count;
  }
  let bestWd = -1;
  let bestWdCount = 0;
  for (let i = 0; i < 7; i++) {
    if (weekdayCounts[i] > bestWdCount) {
      bestWdCount = weekdayCounts[i];
      bestWd = i;
    }
  }
  const peakWeekday = bestWd >= 0 ? { weekday: bestWd, label: WEEKDAY_NAMES[bestWd], count: bestWdCount } : null;

  // 生成整月每日星点状态（复用内存中 litSet / elapsedDays / txCount，零额外 SQL）
  const dayStates: ('lit' | 'breeze' | 'none' | 'future')[] = [];
  const hasAnyMonthActivity = txCount > 0 || litDays > 0;
  for (let day = 1; day <= totalDaysInMonth; day++) {
    if (month >= curMonth && day > elapsedDays) {
      dayStates.push('future');
      continue;
    }
    const d = `${month}-${String(day).padStart(2, '0')}`;
    if (litSet.has(d)) dayStates.push('lit');
    else if (hasAnyMonthActivity) dayStates.push('breeze');
    else dayStates.push('none');
  }

  // 家庭默契度（仅多成员家庭返回）
  let familySynergy: MonthlyWrappedData['familySynergy'] = null;
  if (members.length >= 2) {
    const coRows = (familyCoLitRes.results as { d: string; activeMembers: number }[]).filter((r) => r.d <= todayStr);
    familySynergy = {
      memberCount: members.length,
      familyLitDays: coRows.length,
      coLitDays: coRows.filter((r) => r.activeMembers >= 2).length,
    };
  }

  const persona = derivePersona({
    expense,
    income,
    txCount,
    noSpendDays,
    elapsedDays,
    prevExpense,
    byCat: catRows,
  });

  return {
    month,
    isLivePreview,
    scopeLabel,
    expense,
    income,
    txCount,
    litDays,
    noSpendDays,
    prevExpense,
    topCategories,
    biggestTx,
    peakWeekday,
    peakDay,
    weekdayCounts,
    dayStates,
    familySynergy,
    persona,
  };
}
