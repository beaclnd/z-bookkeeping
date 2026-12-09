import type { MonthlyWrappedData, WrappedPersona } from '../src/types';
import { BREEZE_CAP_PER_WEEK, LIGHT_WEEK_THRESHOLD } from '../src/lib/stars';
import { daysInMonthOf, shiftDate, shiftMonthStr } from './gamification';
import { moonFrom } from './starmap';

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

/**
 * 月度「拾光称号」：只看节奏与习惯（点亮天数、光周、清风日、预算节奏、复盘与备注、家人同频），
 * 不再按「哪类花得多」判定；消费结构只作为画报里的数据展示
 */
export function derivePersona(p: {
  txCount: number;
  litDays: number;
  elapsedDays: number;
  lightWeeks: { achieved: number; total: number };
  breezeDays: number;
  expense: number;
  prevExpense: number | null;
  budget: number;
  familyScope: boolean;
  memberCount: number;
  coLitDays: number;
  reviews: number;
  noteRatio: number;
}): WrappedPersona {
  const { txCount, litDays, elapsedDays, lightWeeks, breezeDays, expense, prevExpense, budget, familyScope, memberCount, coLitDays, reviews, noteRatio } = p;
  if (txCount === 0 && litDays === 0) {
    return {
      id: 'quiet',
      title: '静夜留白',
      glyph: 'moon',
      tagline: '这一页还空着。光只是暂歇，下个月再一起点亮。',
      basis: '本月还没有记录',
      accentA: '#8b80c9',
      accentB: '#c3b8f0',
    };
  }
  if (familyScope && memberCount >= 2 && coLitDays >= Math.max(6, Math.round(elapsedDays * 0.4))) {
    return {
      id: 'lighthouse',
      title: '同心灯塔',
      glyph: 'tong',
      tagline: '家里的每一盏灯都亮着，日子被一起认真地过。',
      basis: `全家有 ${coLitDays} 天一起拾光`,
      accentA: '#ff8a5c',
      accentB: '#e8608f',
    };
  }
  if (litDays >= Math.round(elapsedDays * 0.8) || (lightWeeks.total >= 3 && lightWeeks.achieved === lightWeeks.total)) {
    return {
      id: 'keeper',
      title: '恒光守夜人',
      glyph: 'heng',
      tagline: '一天一天点亮的光，连成了不会熄灭的长河。',
      basis: lightWeeks.total > 0 ? `点亮 ${litDays} / ${elapsedDays} 天 · 光周 ${lightWeeks.achieved} / ${lightWeeks.total}` : `点亮 ${litDays} / ${elapsedDays} 天`,
      accentA: '#f5a32c',
      accentB: '#e8608f',
    };
  }
  if (familyScope && budget > 0 && expense > 0 && expense <= budget && expense >= budget * 0.6 && litDays >= 10) {
    return {
      id: 'helmsman',
      title: '从容掌舵者',
      glyph: 'zhi',
      tagline: '花得尽兴，又恰好守住了预算，节奏握在自己手里。',
      basis: `支出在预算的 ${Math.round((expense / budget) * 100)}% · 点亮 ${litDays} 天`,
      accentA: '#14b8a6',
      accentB: '#3b82f6',
    };
  }
  if (breezeDays >= 3 && prevExpense !== null && prevExpense > 0 && expense < prevExpense) {
    return {
      id: 'breeze',
      title: '清风知止者',
      glyph: 'zhi',
      tagline: '懂得留白的日子，清风自来，心里也更宽了。',
      basis: `${breezeDays} 个清风日 · 比上月更从容`,
      accentA: '#10b981',
      accentB: '#14b8a6',
    };
  }
  if (reviews >= 2 || (txCount >= 15 && noteRatio >= 0.7)) {
    return {
      id: 'observer',
      title: '澄明观星人',
      glyph: 'cha',
      tagline: '停下来看一看，心里的账就越来越清楚。',
      basis: reviews >= 2 ? `复盘了 ${reviews} 次` : `${Math.round(noteRatio * 100)}% 的账目写了备注`,
      accentA: '#8b6cff',
      accentB: '#5a3fd0',
    };
  }
  if (litDays < 6) {
    return {
      id: 'wanderer',
      title: '微光旅人',
      glyph: 'heng',
      tagline: '光亮得少一些也没关系，它只会暂歇，不会熄灭。',
      basis: `点亮 ${litDays} 天`,
      accentA: '#c79a52',
      accentB: '#8b6cff',
    };
  }
  return {
    id: 'chronicler',
    title: '拾光记录官',
    glyph: 'heng',
    tagline: '认真记下的每一笔，都是你热爱生活的温柔凭证。',
    basis: `点亮 ${litDays} 天 · 记下 ${txCount} 笔`,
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
    budgetRes,
    wkTxRes,
    wkBreezeRes,
    famLitAllRes,
    famExpAllRes,
    monthStarsRes,
    reviewsRes,
    notesRes,
  ] = await db.batch([
    db.prepare("SELECT id, nickname, visibility FROM users WHERE family_id = ? AND status = 'active' ORDER BY id").bind(fid),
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
    // ---- 节奏与习惯（称号依据） ----
    db.prepare('SELECT monthly_budget AS budget FROM families WHERE id = ?').bind(fid),
    // 光周按周日落在本月的完整周计算：往前多取 6 天
    db
      .prepare(
        `SELECT DISTINCT t.occurred_on AS d FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE t.family_id = ?1 AND t.occurred_on >= ?2 AND t.occurred_on < ?3 AND ${byUser} AND (t.user_id = ?5 OR u.visibility != 'private')`,
      )
      .bind(fid, shiftDate(start, -6), end, userId, uid),
    db
      .prepare(
        `SELECT DISTINCT dc.occurred_on AS d FROM daily_checkins dc JOIN users u ON u.id = dc.user_id
         WHERE dc.family_id = ?1 AND dc.occurred_on >= ?2 AND dc.occurred_on < ?3
           AND (?4 = 0 OR dc.user_id = ?4) AND (dc.user_id = ?5 OR u.visibility != 'private')`,
      )
      .bind(fid, shiftDate(start, -6), end, userId, uid),
    // 家庭月相：所有成员只计「哪天有人记过」（不涉及金额，私密成员也贡献天数）
    db
      .prepare(
        `SELECT occurred_on AS d FROM transactions WHERE family_id = ?1 AND occurred_on >= ?2 AND occurred_on < ?3 AND occurred_on <= ?4
         UNION
         SELECT occurred_on AS d FROM daily_checkins WHERE family_id = ?1 AND occurred_on >= ?2 AND occurred_on < ?3 AND occurred_on <= ?4`,
      )
      .bind(fid, start, end, todayStr),
    db
      .prepare("SELECT SUM(amount) AS total FROM transactions WHERE family_id = ? AND type = 'expense' AND occurred_on >= ? AND occurred_on < ?")
      .bind(fid, start, end),
    db
      .prepare('SELECT star_id AS id, unlocked_on AS date FROM star_unlocks WHERE user_id = ? AND unlocked_on >= ? AND unlocked_on < ? ORDER BY unlocked_on')
      .bind(uid, start, end),
    db
      .prepare("SELECT COUNT(*) AS n FROM starlight_events WHERE user_id = ? AND kind = 'review' AND occurred_on >= ? AND occurred_on < ?")
      .bind(uid, start, end),
    db
      .prepare(
        `SELECT COUNT(*) AS total, SUM(CASE WHEN t.note != '' THEN 1 ELSE 0 END) AS noted
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND (t.user_id = ?5 OR u.visibility = 'details')`,
      )
      .bind(fid, start, end, userId, uid),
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

  // 本月每日刻记（拾光长卷的星盘 / 画报册年轮）：只表达「哪天记了几笔」，不涉及金额
  const countByDay = new Map((txDatesAllRes.results as { date: string; count: number }[]).map((r) => [r.date, r.count]));
  const txDaySet = new Set((litTxDaysRes.results as { d: string }[]).map((r) => r.d));
  const checkinSet = new Set((checkinDaysRes.results as { d: string }[]).map((r) => r.d));
  let dayMarks = '';
  for (let day = 1; day <= totalDaysInMonth; day++) {
    const d = `${month}-${String(day).padStart(2, '0')}`;
    if (d > todayStr) dayMarks += '-';
    // 仅开放汇总的成员，笔数不可见：记过账的那天按 1 笔计
    else if (txDaySet.has(d)) dayMarks += String(Math.min(9, Math.max(1, countByDay.get(d) ?? 1)));
    else if (checkinSet.has(d)) dayMarks += 'b';
    else dayMarks += '.';
  }

  // 光谱棱镜：前五个分类 + 其他；占比按可见分类合计，保证光带合起来正好是一整束光
  const catTotal = catRows.reduce((s, c) => s + c.total, 0);
  const shareOf = (v: number) => (catTotal > 0 ? Math.round((v / catTotal) * 1000) / 10 : 0);
  const spectrum = catRows.slice(0, 5).map((c) => ({ name: c.name, color: c.color, total: c.total, count: c.count, share: shareOf(c.total) }));
  const rest = catRows.slice(5);
  if (rest.length > 0) {
    const total = rest.reduce((s, c) => s + c.total, 0);
    spectrum.push({ name: '其他', color: '#94a3b8', total, count: rest.reduce((s, c) => s + c.count, 0), share: shareOf(total) });
  }

  // 家庭默契度（仅多成员家庭返回）
  let familySynergy: MonthlyWrappedData['familySynergy'] = null;
  let coLitWeekdays: number[] | undefined;
  if (members.length >= 2) {
    const coRows = (familyCoLitRes.results as { d: string; activeMembers: number }[]).filter((r) => r.d <= todayStr);
    familySynergy = {
      memberCount: members.length,
      familyLitDays: coRows.length,
      coLitDays: coRows.filter((r) => r.activeMembers >= 2).length,
    };
    coLitWeekdays = [0, 0, 0, 0, 0, 0, 0];
    for (const r of coRows) {
      if (r.activeMembers < 2) continue;
      const [y, m, d] = r.d.split('-').map(Number);
      coLitWeekdays[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] += 1;
    }
  }

  // 光周：周日落在本月、且已经过完的周；一周 4 天记账或清风日（清风日每周最多计 3 天）
  const wkTx = new Set((wkTxRes.results as { d: string }[]).map((r) => r.d));
  const wkBreeze = new Set((wkBreezeRes.results as { d: string }[]).map((r) => r.d));
  const lightWeeks = { achieved: 0, total: 0 };
  for (let day = 1; day <= totalDaysInMonth; day++) {
    const sunday = `${month}-${String(day).padStart(2, '0')}`;
    const [y, m, d] = sunday.split('-').map(Number);
    if (new Date(Date.UTC(y, m - 1, d)).getUTCDay() !== 0 || sunday > todayStr) continue;
    let tx = 0;
    let breeze = 0;
    for (let i = 6; i >= 0; i--) {
      const dd = shiftDate(sunday, -i);
      if (wkTx.has(dd)) tx += 1;
      else if (wkBreeze.has(dd) && breeze < BREEZE_CAP_PER_WEEK) breeze += 1;
    }
    lightWeeks.total += 1;
    if (tx + breeze >= LIGHT_WEEK_THRESHOLD) lightWeeks.achieved += 1;
  }
  const breezeDays = (checkinDaysRes.results as { d: string }[]).filter((r) => r.d <= todayStr).length;
  const budget = (budgetRes.results as { budget: number }[])[0]?.budget ?? 0;
  const includesMe = userId === 0 || userId === uid;
  const reviews = includesMe ? ((reviewsRes.results as { n: number }[])[0]?.n ?? 0) : 0;
  const notesRow = (notesRes.results as { total: number; noted: number | null }[])[0];
  const noteRatio = notesRow && notesRow.total > 0 ? (notesRow.noted ?? 0) / notesRow.total : 0;

  const persona = derivePersona({
    txCount,
    litDays,
    elapsedDays,
    lightWeeks,
    breezeDays,
    expense,
    prevExpense,
    budget,
    familyScope: userId === 0,
    memberCount: members.length,
    coLitDays: familySynergy?.coLitDays ?? 0,
    reviews,
    noteRatio,
  });

  // 画报底部：本月点亮的星（范围包含自己时）与家庭月相
  const famLitDays = new Set((famLitAllRes.results as { d: string }[]).map((r) => r.d));
  const famLitAll = famLitDays.size;
  // 月相逐日刻记（1 = 全家有人点亮，. = 没有，- = 还没到），画报里拖动时间轴时月亮随之变圆
  let moonMarks = '';
  for (let day = 1; day <= totalDaysInMonth; day++) {
    const d = `${month}-${String(day).padStart(2, '0')}`;
    moonMarks += d > todayStr ? '-' : famLitDays.has(d) ? '1' : '.';
  }
  const famExpAll = (famExpAllRes.results as { total: number | null }[])[0]?.total ?? 0;
  const moon = moonFrom(month, famLitAll, month < curMonth, budget, famExpAll);
  const stars = includesMe ? (monthStarsRes.results as { id: string; date: string }[]) : [];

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
    lightWeeks,
    breezeDays,
    stars,
    moon,
    moonMarks,
    dayMarks,
    spectrum,
    coLitWeekdays,
  };
}
