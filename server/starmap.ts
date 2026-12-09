/**
 * 「拾光星图」服务端判定（光周 · 星 · 清风日 · 周复盘）
 *
 * - 一切由账本数据推导，客户端只负责展示；星一旦点亮就不会熄灭
 * - 首次同步（无 init 事件）时从历史记录推算全部已满足的星，点亮日期取当初真正达成的那天，source = backfill，
 *   不触发庆祝；之后新满足的星以 source = live 点亮，并在响应中返回供客户端庆祝
 * - 涉及家人的金额只统计自己与非「完全私密」成员（与统计 / 画报一致）
 */
import { BREEZE_CAP_PER_WEEK, FULL_MOON_BUDGET_DAYS, FULL_MOON_RATIO, LIGHT_WEEK_THRESHOLD, STARS } from '../src/lib/stars';
import type { BreezeState, FamilyLight, LightDayState, LightInfo, LightWeek, MoonInfo, StarmapData, StarmapResult, StarUnlock, WeekReview } from '../src/types';
import { shiftDate } from './gamification';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 某日所在周的周一 */
export function weekStartOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = 周日
  return shiftDate(date, -((wd + 6) % 7));
}

const monthOf = (date: string) => date.slice(0, 7);
function lastDayOfMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return `${month}-${String(d).padStart(2, '0')}`;
}
function prevMonthOf(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 2, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}
function daysInMonthOf(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
const weekLabel = (start: string) => `${Number(start.slice(5, 7))}月${Number(start.slice(8, 10))}日这一周`;

type Satisfied = Map<string, string>; // starId → 达成日期

interface WeekCalc {
  start: string;
  days: { date: string; state: LightDayState }[];
  litCount: number;
  achieved: boolean;
}

/** 计算某周的光谱（清风日每周最多计 3 天） */
function calcWeek(start: string, txDays: Set<string>, breezeDays: Set<string>, todayStr: string): WeekCalc {
  const days: WeekCalc['days'] = [];
  let tx = 0;
  let breeze = 0;
  for (let i = 0; i < 7; i++) {
    const date = shiftDate(start, i);
    let state: LightDayState = 'none';
    if (date > todayStr) state = 'future';
    else if (txDays.has(date)) {
      state = 'tx';
      tx += 1;
    } else if (breezeDays.has(date)) {
      state = 'breeze';
      if (breeze < BREEZE_CAP_PER_WEEK) breeze += 1;
    }
    days.push({ date, state });
  }
  const litCount = tx + breeze;
  return { start, days, litCount, achieved: litCount >= LIGHT_WEEK_THRESHOLD };
}

/**
 * 家庭月相（前后端口径一致，画报也复用）：按「离满月的进度」盈满。
 * 满月：全家点亮 ≥ 当月 80% 的天数；或月份已结束、支出不超预算且点亮 ≥ 15 天
 */
export function moonFrom(month: string, litDays: number, completed: boolean, budget: number, monthExpense: number): MoonInfo {
  const days = daysInMonthOf(month);
  const target = Math.ceil(days * FULL_MOON_RATIO);
  const byDays = litDays >= target;
  const byBudget = completed && budget > 0 && monthExpense <= budget && litDays >= FULL_MOON_BUDGET_DAYS;
  const full = byDays || byBudget;
  return { month, litDays, days, illumination: full ? 1 : Math.min(1, litDays / target), full };
}

export async function syncStarmap(db: D1Database, uid: number, fid: number, todayStr: string): Promise<StarmapResult> {
  const yesterday = shiftDate(todayStr, -1);
  const curMonth = monthOf(todayStr);

  const visibleFamily = '(t.user_id = ?2 OR u.visibility != \'private\')';
  const [
    ownDaysRes,
    breezeRes,
    unlockRes,
    eventRes,
    budgetRes,
    famDailyExpRes,
    famRecordDaysRes,
    tx100Res,
    tx500Res,
    catFirstRes,
    notesRes,
    secretRes,
    membersRes,
    famLitTxRes,
    famLitBreezeRes,
    famMonthExpRes,
    fortuneRes,
  ] = await db.batch([
    db
      .prepare(
        `SELECT occurred_on AS d, COUNT(*) AS n, SUM(CASE WHEN type = 'expense' THEN 1 ELSE 0 END) AS exp
         FROM transactions WHERE user_id = ? AND occurred_on <= ? GROUP BY occurred_on`,
      )
      .bind(uid, todayStr),
    db.prepare('SELECT occurred_on AS d FROM daily_checkins WHERE user_id = ? AND occurred_on <= ? ORDER BY occurred_on').bind(uid, todayStr),
    db.prepare('SELECT star_id AS id, unlocked_on AS date, source FROM star_unlocks WHERE user_id = ?').bind(uid),
    db.prepare('SELECT kind, ref, occurred_on AS d FROM starlight_events WHERE user_id = ? ORDER BY occurred_on').bind(uid),
    db.prepare('SELECT monthly_budget AS budget FROM families WHERE id = ?').bind(fid),
    db
      .prepare(
        `SELECT t.occurred_on AS d, SUM(t.amount) AS total
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE t.family_id = ?1 AND t.type = 'expense' AND ${visibleFamily} AND t.occurred_on <= ?3
         GROUP BY t.occurred_on`,
      )
      .bind(fid, uid, todayStr),
    db
      .prepare(
        `SELECT DISTINCT t.occurred_on AS d
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE t.family_id = ?1 AND ${visibleFamily} AND t.occurred_on <= ?3`,
      )
      .bind(fid, uid, todayStr),
    db.prepare('SELECT occurred_on AS d FROM transactions WHERE user_id = ? ORDER BY occurred_on, id LIMIT 1 OFFSET 99').bind(uid),
    db.prepare('SELECT occurred_on AS d FROM transactions WHERE user_id = ? ORDER BY occurred_on, id LIMIT 1 OFFSET 499').bind(uid),
    db
      .prepare(
        "SELECT category_id AS c, MIN(occurred_on) AS d FROM transactions WHERE user_id = ? AND type = 'expense' GROUP BY category_id ORDER BY d",
      )
      .bind(uid),
    db
      .prepare(
        `SELECT substr(occurred_on, 1, 7) AS m, COUNT(*) AS n, SUM(CASE WHEN trim(note) != '' THEN 1 ELSE 0 END) AS noted
         FROM transactions WHERE user_id = ? GROUP BY m`,
      )
      .bind(uid),
    // 烟火座：每颗隐藏星只需偶遇一次，取最早的日期；与金额、次数无关
    db
      .prepare(
        `SELECT
           MIN(CASE WHEN t.type = 'expense' AND t.local_hour IN (22, 23, 0, 1, 2, 3)
                     AND (c.name LIKE '%餐%' OR c.name LIKE '%饮%' OR c.name LIKE '%食%' OR c.name LIKE '%外卖%'
                          OR t.note LIKE '%夜宵%' OR t.note LIKE '%宵夜%') THEN t.occurred_on END) AS night,
           MIN(CASE WHEN t.local_hour IN (5, 6) THEN t.occurred_on END) AS dawn,
           MIN(CASE WHEN t.type = 'expense' AND (c.name LIKE '%旅%' OR c.name LIKE '%机票%' OR c.name LIKE '%酒店%' OR c.name LIKE '%住宿%')
                    THEN t.occurred_on END) AS trip,
           MIN(CASE WHEN substr(t.occurred_on, 6, 5) IN ('12-31', '01-01') THEN t.occurred_on END) AS newyear,
           MIN(CASE WHEN t.type = 'expense' AND (c.name LIKE '%礼%' OR c.name LIKE '%红包%' OR t.note LIKE '%礼物%')
                    THEN t.occurred_on END) AS gift,
           MIN(CASE WHEN t.type = 'income' THEN t.occurred_on END) AS harvest
         FROM transactions t JOIN categories c ON c.id = t.category_id
         WHERE t.user_id = ? AND t.occurred_on <= ?`,
      )
      .bind(uid, todayStr),
    // ---- 家庭（同心座 · 月相 · 同心在场）：只取「哪天谁记过」与月度总支出，不返回任何明细 ----
    db.prepare("SELECT id, visibility, created_at AS joined FROM users WHERE family_id = ? AND status = 'active' ORDER BY created_at, id").bind(fid),
    db
      .prepare('SELECT user_id AS u, occurred_on AS d FROM transactions WHERE family_id = ? AND occurred_on <= ? GROUP BY user_id, occurred_on')
      .bind(fid, todayStr),
    db.prepare('SELECT user_id AS u, occurred_on AS d FROM daily_checkins WHERE family_id = ? AND occurred_on <= ?').bind(fid, todayStr),
    db
      .prepare("SELECT substr(occurred_on, 1, 7) AS m, SUM(amount) AS total FROM transactions WHERE family_id = ? AND type = 'expense' GROUP BY m")
      .bind(fid),
    // ---- 拾光签收藏 ----
    db.prepare('SELECT card_id AS id, got_on AS date FROM fortune_cards WHERE user_id = ? ORDER BY got_on, card_id').bind(uid),
  ]);

  // ---------- 基础数据 ----------
  const ownDays = ownDaysRes.results as { d: string; n: number; exp: number }[];
  const txDays = new Set(ownDays.map((r) => r.d));
  const ownExpDays = new Set(ownDays.filter((r) => r.exp > 0).map((r) => r.d));
  const breezeList = (breezeRes.results as { d: string }[]).map((r) => r.d);
  const breezeDays = new Set(breezeList);
  const unlocks = unlockRes.results as StarUnlock[];
  const unlocked = new Map(unlocks.map((u) => [u.id, u]));
  const events = eventRes.results as { kind: string; ref: string; d: string }[];
  // 已回溯过的星版本：init 事件 ref 为 '' 表示第 1 版，'v2' 表示第 2 版……
  const backfilledVersions = new Set(events.filter((e) => e.kind === 'init').map((e) => (e.ref === '' ? 1 : Number(e.ref.slice(1)))));
  const budget = (budgetRes.results as { budget: number }[])[0]?.budget ?? 0;
  const famDailyExp = new Map((famDailyExpRes.results as { d: string; total: number }[]).map((r) => [r.d, r.total]));
  const famRecordDays = (famRecordDaysRes.results as { d: string }[]).map((r) => r.d);
  const todayRecords = ownDays.find((r) => r.d === todayStr)?.n ?? 0;

  const sat: Satisfied = new Map();
  const mark = (id: string, date: string | null | undefined) => {
    if (date && !sat.has(id)) sat.set(id, date);
  };

  // ---------- 光周 ----------
  const firstActivity = [...txDays, ...breezeDays].sort()[0];
  const thisWeekStart = weekStartOf(todayStr);
  const thisWeek = calcWeek(thisWeekStart, txDays, breezeDays, todayStr);
  let run = 0;
  let longestRun = 0;
  let totalWeeks = 0;
  let misses = 0;
  const completedWeeks: WeekCalc[] = [];
  if (firstActivity) {
    for (let start = weekStartOf(firstActivity); start < thisWeekStart; start = shiftDate(start, 7)) {
      const w = calcWeek(start, txDays, breezeDays, todayStr);
      completedWeeks.push(w);
      const weekEnd = shiftDate(start, 6);
      if (w.achieved) {
        run += 1;
        misses = 0;
        totalWeeks += 1;
        if (totalWeeks === 3) mark('h_week3', weekEnd);
        if (totalWeeks === 10) mark('h_week10', weekEnd);
        if (run === 8) mark('h_run8', weekEnd);
        if (run === 26) mark('h_run26', weekEnd);
      } else {
        misses += 1;
        if (misses >= 2) run = 0;
      }
      longestRun = Math.max(longestRun, run);
    }
  }
  const resting = misses === 1 && !thisWeek.achieved;
  if (thisWeek.achieved) {
    run += 1;
    totalWeeks += 1;
    if (totalWeeks === 3) mark('h_week3', todayStr);
    if (totalWeeks === 10) mark('h_week10', todayStr);
    if (run === 8) mark('h_run8', todayStr);
    if (run === 26) mark('h_run26', todayStr);
    longestRun = Math.max(longestRun, run);
  }
  const light: LightInfo = { run, resting, longestRun, totalWeeks, thisWeek };

  // ---------- 恒心座 ----------
  mark('h_first', [...txDays].sort()[0]);
  mark('h_tx100', (tx100Res.results as { d: string }[])[0]?.d);
  mark('h_tx500', (tx500Res.results as { d: string }[])[0]?.d);

  // ---------- 知止座 ----------
  mark('z_breeze', breezeList[0]);
  mark('z_breeze10', breezeList[9]);
  if (budget > 0) {
    // 从容一周：完整周的家庭支出 > 0 且不超过预算周均额度，且自己当周点亮过
    for (const w of completedWeeks) {
      if (w.litCount === 0) continue;
      let exp = 0;
      for (const day of w.days) exp += famDailyExp.get(day.date) ?? 0;
      const pace = (budget * 7) / daysInMonthOf(monthOf(w.start));
      if (exp > 0 && exp <= pace) {
        mark('z_calmweek', shiftDate(w.start, 6));
        break;
      }
    }
  }
  // 按完整月份统计家庭支出与记账天数
  const monthExp = new Map<string, number>();
  for (const [d, total] of famDailyExp) monthExp.set(monthOf(d), (monthExp.get(monthOf(d)) ?? 0) + total);
  const monthRecordDays = new Map<string, number>();
  for (const d of famRecordDays) monthRecordDays.set(monthOf(d), (monthRecordDays.get(monthOf(d)) ?? 0) + 1);
  const completedMonths = [...monthRecordDays.keys()].filter((m) => m < curMonth).sort();
  let budgetMonths = 0;
  let budgetStreak = 0;
  let lastBudgetMonth = '';
  for (const m of completedMonths) {
    const exp = monthExp.get(m) ?? 0;
    const days = monthRecordDays.get(m) ?? 0;
    const isBudgetMonth = budget > 0 && days >= 10 && exp >= budget * 0.6 && exp <= budget;
    if (isBudgetMonth) {
      budgetMonths += 1;
      budgetStreak = lastBudgetMonth === prevMonthOf(m) ? budgetStreak + 1 : 1;
      lastBudgetMonth = m;
      if (budgetMonths === 1) mark('z_budget', lastDayOfMonth(m));
      if (budgetMonths === 6) mark('z_budget6', lastDayOfMonth(m));
      if (budgetStreak === 3) mark('z_budget3', lastDayOfMonth(m));
    }
    const prev = prevMonthOf(m);
    const prevExp = monthExp.get(prev) ?? 0;
    if ((monthRecordDays.get(prev) ?? 0) >= 10 && days >= 10 && prevExp > 0 && exp <= prevExp * 0.9) {
      mark('z_less', lastDayOfMonth(m));
    }
  }

  // ---------- 明察座 ----------
  if (budget > 0) mark('c_budgetset', unlocked.get('c_budgetset')?.date ?? todayStr);
  const reviews = events.filter((e) => e.kind === 'review');
  mark('c_review', reviews[0]?.d);
  mark('c_review4', reviews[3]?.d);
  mark('c_wrapped', events.find((e) => e.kind === 'wrapped')?.d);
  mark('c_cats', (catFirstRes.results as { c: number; d: string }[])[7]?.d);
  for (const r of (notesRes.results as { m: string; n: number; noted: number }[]).sort((a, b) => a.m.localeCompare(b.m))) {
    if (r.m < curMonth && r.n >= 20 && r.noted / r.n >= 0.7) {
      mark('c_notes', lastDayOfMonth(r.m));
      break;
    }
  }

  // ---------- 烟火座 ----------
  const secret = (secretRes.results as Record<string, string | null>[])[0] ?? {};
  mark('y_night', secret.night);
  mark('y_dawn', secret.dawn);
  mark('y_trip', secret.trip);
  mark('y_newyear', secret.newyear);
  mark('y_gift', secret.gift);
  mark('y_harvest', secret.harvest);

  // ---------- 同心座 · 家庭月相 · 同心在场 ----------
  const members = membersRes.results as { id: number; visibility: string; joined: string }[];
  const memberTx = new Map<number, Set<string>>();
  const memberBreeze = new Map<number, Set<string>>();
  const famLit = new Set<string>();
  for (const r of famLitTxRes.results as { u: number; d: string }[]) {
    if (!memberTx.has(r.u)) memberTx.set(r.u, new Set());
    memberTx.get(r.u)!.add(r.d);
    famLit.add(r.d);
  }
  for (const r of famLitBreezeRes.results as { u: number; d: string }[]) {
    if (!memberBreeze.has(r.u)) memberBreeze.set(r.u, new Set());
    memberBreeze.get(r.u)!.add(r.d);
    famLit.add(r.d);
  }
  const famMonthExp = new Map((famMonthExpRes.results as { m: string; total: number }[]).map((r) => [r.m, r.total]));

  if (members.length >= 2) mark('t_invite', members[1].joined.slice(0, 10));
  // 同日同光：自己记账的日子里，也有其他成员记账
  const coDays = [...txDays].filter((d) => members.some((m) => m.id !== uid && memberTx.get(m.id)?.has(d))).sort();
  mark('t_sameday', coDays[0]);
  mark('t_cobuddy', coDays[9]);
  // 全家同心周：最后一位成员加入后的完整周里，每位成员都点亮了光周
  if (members.length >= 2) {
    const allJoined = weekStartOf(members[members.length - 1].joined.slice(0, 10));
    for (const w of completedWeeks) {
      if (w.start < allJoined) continue;
      const everyone = members.every(
        (m) => calcWeek(w.start, memberTx.get(m.id) ?? new Set(), memberBreeze.get(m.id) ?? new Set(), todayStr).achieved,
      );
      if (everyone) {
        mark('t_allweek', shiftDate(w.start, 6));
        break;
      }
    }
  }
  // 月相：按全家点亮天数盈满；完整月份在月末判定是否成为满月
  const moonOf = (month: string, completed: boolean): MoonInfo => {
    let litDays = 0;
    for (const d of famLit) if (monthOf(d) === month) litDays += 1;
    return moonFrom(month, litDays, completed, budget, famMonthExp.get(month) ?? 0);
  };
  const famFirst = [...famLit].sort()[0];
  const pastMoons: MoonInfo[] = [];
  if (famFirst) {
    for (let m = prevMonthOf(curMonth); m >= monthOf(famFirst); m = prevMonthOf(m)) pastMoons.unshift(moonOf(m, true));
  }
  // 年轮只展示最近 12 个完整月份；满月成就按全部历史计算，回溯日期才准确
  const ring = pastMoons.slice(-12);
  let fullMoons = 0;
  for (const moon of pastMoons) {
    if (!moon.full) continue;
    fullMoons += 1;
    if (fullMoons === 1) mark('t_fullmoon', lastDayOfMonth(moon.month));
    if (fullMoons === 3) mark('t_season', lastDayOfMonth(moon.month));
  }
  const family: FamilyLight = {
    memberCount: members.length,
    moon: moonOf(curMonth, false),
    ring,
    // 同心在场：今天记过账或确认了清风日的成员；其他「完全私密」成员不显示
    presentToday: members
      .filter((m) => (m.id === uid || m.visibility !== 'private') && (memberTx.get(m.id)?.has(todayStr) || memberBreeze.get(m.id)?.has(todayStr)))
      .map((m) => m.id),
  };

  // ---------- 点亮：首次从历史推算（静默），之后实时点亮（庆祝） ----------
  const writes: D1PreparedStatement[] = [];
  const newlyStars: string[] = [];
  let backfilled = 0;
  const versions = new Set(STARS.map((s) => s.since ?? 1));
  for (const spec of STARS) {
    const date = sat.get(spec.id);
    if (!date || unlocked.has(spec.id)) continue;
    // 该星所属版本尚未回溯：按历史达成日静默点亮；否则为实时点亮（庆祝）
    const live = backfilledVersions.has(spec.since ?? 1);
    const source: StarUnlock['source'] = live ? 'live' : 'backfill';
    const on = live ? todayStr : date;
    unlocked.set(spec.id, { id: spec.id, date: on, source });
    writes.push(
      db
        .prepare('INSERT OR IGNORE INTO star_unlocks (user_id, star_id, unlocked_on, source) VALUES (?, ?, ?, ?)')
        .bind(uid, spec.id, on, source),
    );
    if (live) newlyStars.push(spec.id);
    else backfilled += 1;
  }
  for (const v of versions) {
    if (backfilledVersions.has(v)) continue;
    writes.push(
      db
        .prepare("INSERT OR IGNORE INTO starlight_events (user_id, kind, ref, occurred_on) VALUES (?, 'init', ?, ?)")
        .bind(uid, v === 1 ? '' : `v${v}`, todayStr),
    );
  }

  // ---------- 清风日 ----------
  const breeze: BreezeState = {
    today: todayStr,
    yesterday,
    todayConfirmed: breezeDays.has(todayStr),
    yesterdayConfirmed: breezeDays.has(yesterday),
    todayEligible: !ownExpDays.has(todayStr),
    yesterdayEligible: !ownExpDays.has(yesterday) && Boolean(firstActivity && firstActivity <= yesterday),
  };

  // ---------- 周复盘：周一到周三回看上周；周日回看本周（客户端只在晚间展示） ----------
  const reviewed = new Set(reviews.map((e) => e.ref));
  const lastWeekStart = shiftDate(thisWeekStart, -7);
  let dayIdx = 0; // 0 = 周一 … 6 = 周日
  while (dayIdx < 6 && shiftDate(thisWeekStart, dayIdx) !== todayStr) dayIdx += 1;
  let targetWeek: WeekCalc | null = null;
  const lastWeek = completedWeeks.find((w) => w.start === lastWeekStart);
  if (dayIdx <= 2 && lastWeek && lastWeek.litCount > 0 && !reviewed.has(lastWeekStart)) targetWeek = lastWeek;
  else if (dayIdx === 6 && thisWeek.litCount > 0 && !reviewed.has(thisWeekStart)) targetWeek = thisWeek;

  let reviewPending: WeekReview | null = null;
  const reviewBatch: D1PreparedStatement[] = [];
  if (targetWeek) {
    const end = shiftDate(targetWeek.start, 7);
    reviewBatch.push(
      db
        .prepare(
          `SELECT c.name, c.icon, c.color, SUM(t.amount) AS total
           FROM transactions t JOIN categories c ON c.id = t.category_id JOIN users u ON u.id = t.user_id
           WHERE t.family_id = ?1 AND t.type = 'expense' AND (t.user_id = ?2 OR u.visibility = 'details')
             AND t.occurred_on >= ?3 AND t.occurred_on < ?4
           GROUP BY c.id ORDER BY total DESC LIMIT 1`,
        )
        .bind(fid, uid, targetWeek.start, end),
    );
  }

  const results = await db.batch([...writes, ...reviewBatch]).catch(() => [] as D1Result[]);
  if (targetWeek) {
    const topRes = results[results.length - 1];
    const top = (topRes?.results as WeekReview['topCategory'][] | undefined)?.[0] ?? null;
    let exp = 0;
    for (const day of targetWeek.days) exp += famDailyExp.get(day.date) ?? 0;
    reviewPending = {
      start: targetWeek.start,
      label: weekLabel(targetWeek.start),
      days: targetWeek.days,
      litCount: targetWeek.litCount,
      achieved: targetWeek.achieved,
      expense: exp,
      budgetPace: budget > 0 ? Math.round((budget * 7) / daysInMonthOf(monthOf(targetWeek.start))) : null,
      topCategory: top,
      reviewed: false,
    };
  }

  const starmap: StarmapData = {
    light,
    stars: [...unlocked.values()].sort((a, b) => a.date.localeCompare(b.date)),
    breeze,
    todayRecords,
    reviewPending,
    backfilled,
    family,
    fortunes: fortuneRes.results as { id: string; date: string }[],
  };
  return { starmap, newlyStars };
}

/** 校验清风日日期：只能确认今天或昨天 */
export function validBreezeDate(date: unknown, todayStr: string): string | null {
  if (typeof date !== 'string' || !DATE_RE.test(date)) return null;
  return date === todayStr || date === shiftDate(todayStr, -1) ? date : null;
}

/** 校验星图事件 */
export function validEvent(kind: unknown, ref: unknown, todayStr: string): { kind: 'review' | 'wrapped'; ref: string } | null {
  if (kind === 'review' && typeof ref === 'string' && DATE_RE.test(ref) && ref <= todayStr && weekStartOf(ref) === ref) {
    return { kind, ref };
  }
  if (kind === 'wrapped' && typeof ref === 'string' && /^\d{4}-\d{2}$/.test(ref) && ref <= todayStr.slice(0, 7)) {
    return { kind, ref };
  }
  return null;
}
