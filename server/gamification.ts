import { BADGES } from '../src/lib/badges';
import type { GamificationData, MonthlyWrappedData, StreakDayCell, StreakInfo, WrappedPersona } from '../src/types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const MONTHLY_SHIELD_QUOTA = 2;

/** 默认按东八区计算今日日期（客户端传入合法 today 时优先使用客户端本地日期） */
export function resolveToday(rawToday?: string): string {
  if (rawToday && DATE_RE.test(rawToday) && !Number.isNaN(Date.parse(rawToday))) {
    return rawToday;
  }
  const cn = new Date(Date.now() + 8 * 3600_000);
  return `${cn.getUTCFullYear()}-${String(cn.getUTCMonth() + 1).padStart(2, '0')}-${String(cn.getUTCDate()).padStart(2, '0')}`;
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

/** 计算连签、最长连签、当月琥珀护盾抵扣以及近 14 天星火轨迹 */
export function computeStreak(
  txDates: Set<string>,
  checkinDates: Set<string>,
  todayExpenseCount: number,
  todayStr: string,
): StreakInfo {
  const litSet = new Set<string>();
  for (const d of txDates) if (d <= todayStr) litSet.add(d);
  for (const d of checkinDates) if (d <= todayStr) litSet.add(d);

  // 1. 计算历史最长连续天数（纯自然连续）
  const sortedAsc = [...litSet].sort();
  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sortedAsc) {
    if (prev && shiftDate(prev, 1) === d) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    prev = d;
  }

  // 2. 计算当前连签（今日未点亮时不消耗护盾、不断签；当月过往单日断档最多自动用 2 枚琥珀护盾衔接）
  const currentMonth = todayStr.slice(0, 7);
  const todayLit = litSet.has(todayStr);
  const todayNoSpend = !txDates.has(todayStr) && checkinDates.has(todayStr);
  const shieldSet = new Set<string>();
  let shieldsUsed = 0;
  let current = 0;

  let cursor = todayLit ? todayStr : shiftDate(todayStr, -1);
  // 最多回溯 4000 天防死循环
  for (let guard = 0; guard < 4000; guard++) {
    if (litSet.has(cursor)) {
      current += 1;
      cursor = shiftDate(cursor, -1);
      continue;
    }
    // 单日断档且处于当月，且前一天确实有真实点亮记录时，使用 1 枚琥珀护盾桥接
    const dayBefore = shiftDate(cursor, -1);
    if (
      cursor.startsWith(currentMonth) &&
      shieldsUsed < MONTHLY_SHIELD_QUOTA &&
      litSet.has(dayBefore)
    ) {
      shieldsUsed += 1;
      shieldSet.add(cursor);
      cursor = dayBefore;
      continue;
    }
    break;
  }

  if (current > longest) longest = current;

  // 3. 最近 14 天星火轨迹
  const recentDays: StreakDayCell[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = shiftDate(todayStr, -i);
    const status: StreakDayCell['status'] = txDates.has(d)
      ? 'tx'
      : checkinDates.has(d)
        ? 'no_spend'
        : shieldSet.has(d)
          ? 'shield'
          : 'none';
    recentDays.push({ date: d, status });
  }

  return {
    current,
    longest,
    todayLit,
    todayNoSpend,
    todayHasExpense: todayExpenseCount > 0,
    shieldsLeft: Math.max(0, MONTHLY_SHIELD_QUOTA - shieldsUsed),
    shieldsUsed,
    recentDays,
  };
}

/** 读取用户的星火数据并评估/解锁新达成的图鉴徽章 */
export async function syncUserGamification(
  db: D1Database,
  uid: number,
  fid: number,
  todayStr: string,
  triggerTxId?: number,
): Promise<{ data: GamificationData; newlyUnlocked: string[] }> {
  const [txDatesRes, checkinsRes, todayExpRes, unlockedRes] = await db.batch([
    db
      .prepare('SELECT DISTINCT occurred_on AS d FROM transactions WHERE user_id = ? AND occurred_on <= ?')
      .bind(uid, todayStr),
    db
      .prepare('SELECT occurred_on AS d FROM daily_checkins WHERE user_id = ? AND occurred_on <= ?')
      .bind(uid, todayStr),
    db
      .prepare("SELECT COUNT(*) AS n FROM transactions WHERE user_id = ? AND occurred_on = ? AND type = 'expense'")
      .bind(uid, todayStr),
    db
      .prepare('SELECT badge_id AS badgeId, unlocked_at AS unlockedAt FROM user_badges WHERE user_id = ? ORDER BY unlocked_at ASC')
      .bind(uid),
  ]);

  const txDates = new Set((txDatesRes.results as { d: string }[]).map((r) => r.d));
  const checkinDates = new Set((checkinsRes.results as { d: string }[]).map((r) => r.d));
  const todayExpCount = ((todayExpRes.results as { n: number }[])[0]?.n ?? 0);
  const existingBadges = unlockedRes.results as { badgeId: string; unlockedAt: string }[];
  const ownedSet = new Set(existingBadges.map((b) => b.badgeId));

  const streak = computeStreak(txDates, checkinDates, todayExpCount, todayStr);

  // 计算总点亮天数
  const allLit = new Set<string>([...txDates, ...checkinDates]);
  const totalLitDays = allLit.size;

  const newlyUnlocked: string[] = [];

  if (ownedSet.size < BADGES.length) {
    // 一次性批量查询其余徽章所需的聚合指标
    const [
      txCountRes,
      monthlyCheckinRes,
      lateDinerRes,
      earlyBirdRes,
      homeChefRes,
      luckyRes,
      distinctCatRes,
      budgetRes,
      familyMonthlyExpRes,
    ] = await db.batch([
      db.prepare('SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?').bind(uid),
      db
        .prepare('SELECT substr(occurred_on, 1, 7) AS m, COUNT(*) AS n FROM daily_checkins WHERE user_id = ? GROUP BY m')
        .bind(uid),
      db
        .prepare(
          `SELECT 1 AS ok FROM transactions t
           JOIN categories c ON c.id = t.category_id
           WHERE t.user_id = ? AND t.type = 'expense'
             AND t.local_hour IN (22, 23, 0, 1, 2, 3, 4)
             AND (
               c.name LIKE '%餐%' OR c.name LIKE '%饮%' OR c.name LIKE '%零食%' OR c.name LIKE '%水果%'
               OR t.note LIKE '%夜宵%' OR t.note LIKE '%烧烤%' OR t.note LIKE '%火锅%' OR t.note LIKE '%外卖%' OR t.note LIKE '%奶茶%'
             )
           LIMIT 1`,
        )
        .bind(uid),
      db
        .prepare(
          `SELECT COUNT(*) AS n FROM transactions t
           JOIN categories c ON c.id = t.category_id
           WHERE t.user_id = ? AND t.type = 'expense'
             AND t.local_hour IN (5, 6, 7, 8, 9)
             AND (
               c.name LIKE '%饮%' OR c.name LIKE '%餐%'
               OR t.note LIKE '%早%' OR t.note LIKE '%咖啡%' OR t.note LIKE '%豆浆%' OR t.note LIKE '%茶%' OR t.note LIKE '%奶%'
             )`,
        )
        .bind(uid),
      db
        .prepare(
          `SELECT MAX(cnt) AS maxCnt FROM (
             SELECT substr(t.occurred_on, 1, 7) AS m, COUNT(*) AS cnt
             FROM transactions t JOIN categories c ON c.id = t.category_id
             WHERE t.user_id = ? AND t.type = 'expense'
               AND (c.name LIKE '%菜%' OR c.name LIKE '%生鲜%' OR c.name LIKE '%食材%')
             GROUP BY m
           )`,
        )
        .bind(uid),
      db
        .prepare(
          `SELECT 1 AS ok FROM transactions
           WHERE user_id = ?
             AND (
               amount % 100 IN (66, 88)
               OR amount IN (6600, 8800, 52000, 66600, 88800, 131400)
             )
           LIMIT 1`,
        )
        .bind(uid),
      db
        .prepare("SELECT COUNT(DISTINCT category_id) AS n FROM transactions WHERE user_id = ? AND type = 'expense'")
        .bind(uid),
      db.prepare('SELECT monthly_budget AS budget FROM families WHERE id = ?').bind(fid),
      db
        .prepare(
          `SELECT substr(t.occurred_on, 1, 7) AS m, SUM(t.amount) AS total
           FROM transactions t JOIN users u ON u.id = t.user_id
           WHERE t.family_id = ?1 AND t.type = 'expense' AND (t.user_id = ?2 OR u.visibility != 'private')
           GROUP BY m`,
        )
        .bind(fid, uid),
    ]);

    const totalTxCount = (txCountRes.results as { n: number }[])[0]?.n ?? 0;
    const maxMonthlyCheckins = Math.max(0, ...(monthlyCheckinRes.results as { m: string; n: number }[]).map((r) => r.n));
    const hasLateDiner = (lateDinerRes.results as { ok: number }[]).length > 0;
    const earlyBirdCount = (earlyBirdRes.results as { n: number }[])[0]?.n ?? 0;
    const maxHomeChef = (homeChefRes.results as { maxCnt: number | null }[])[0]?.maxCnt ?? 0;
    const hasLucky = (luckyRes.results as { ok: number }[]).length > 0;
    const distinctExpenseCats = (distinctCatRes.results as { n: number }[])[0]?.n ?? 0;
    const budget = (budgetRes.results as { budget: number }[])[0]?.budget ?? 0;

    let hitBudgetSniper = false;
    if (budget > 0) {
      const curMonth = todayStr.slice(0, 7);
      const dayOfMonth = Number(todayStr.slice(8, 10));
      for (const row of familyMonthlyExpRes.results as { m: string; total: number }[]) {
        const eligibleMonth = row.m < curMonth || (row.m === curMonth && dayOfMonth >= 28);
        if (eligibleMonth && row.total >= budget * 0.8 && row.total <= budget * 0.9999) {
          hitBudgetSniper = true;
          break;
        }
      }
    }

    const checks: Record<string, boolean> = {
      first_light: totalTxCount >= 1,
      streak_3: streak.current >= 3 || streak.longest >= 3,
      streak_7: streak.current >= 7 || streak.longest >= 7,
      streak_30: streak.current >= 30 || streak.longest >= 30,
      breeze_1: checkinDates.size >= 1,
      breeze_5: maxMonthlyCheckins >= 5,
      late_diner: hasLateDiner,
      early_bird: earlyBirdCount >= 5,
      home_chef: maxHomeChef >= 8,
      lucky_num: hasLucky,
      budget_sniper: hitBudgetSniper,
      all_rounder: distinctExpenseCats >= 8,
    };

    const nowIso = new Date().toISOString().replace('T', ' ').slice(0, 19);
    const insertStmts: D1PreparedStatement[] = [];
    for (const b of BADGES) {
      if (!ownedSet.has(b.id) && checks[b.id]) {
        newlyUnlocked.push(b.id);
        ownedSet.add(b.id);
        existingBadges.push({ badgeId: b.id, unlockedAt: nowIso });
        insertStmts.push(
          db
            .prepare('INSERT OR IGNORE INTO user_badges (user_id, badge_id, tx_id) VALUES (?, ?, ?)')
            .bind(uid, b.id, triggerTxId ?? null),
        );
      }
    }
    if (insertStmts.length > 0) {
      await db.batch(insertStmts);
    }
  }

  return {
    data: {
      streak,
      badges: existingBadges,
      totalLitDays,
    },
    newlyUnlocked,
  };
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
