import { Hono, type Context } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { sign, verify } from 'hono/jwt';
import { HTTPException } from 'hono/http-exception';
import { bodyLimit } from 'hono/body-limit';
import { hashPassword, verifyPassword, randomCode, randomId, safeEqual, burnPasswordCheck } from './crypto';
import { passwordProblem, csvCell, crossSiteWrite } from './security';
import { DEFAULT_CATEGORIES, MEMBER_COLORS } from './defaults';
import { resolveToday, shiftMonthStr } from './gamification';
import { buildMonthlyWrapped } from './wrapped';
import { syncStarmap, validBreezeDate, validEvent } from './starmap';
import { FORTUNES, LUCKY_METEOR_RATE } from '../src/lib/fortunes';
import { CONSTELLATIONS, DAILY_MOTE_CAP, starsOf } from '../src/lib/stars';
import type { AlbumItem } from '../src/types';

type Env = {
  Bindings: {
    DB: D1Database;
    JWT_SECRET: string;
    ALLOWED_HOST?: string;
    CREATE_FAMILY_PASSCODE?: string;
    /** 仅本地测试用：覆盖幸运流星概率（0–1），生产环境不设置 */
    FORTUNE_RATE?: string;
  };
  Variables: { uid: number; fid: number; sid: string };
};
type C = Context<Env>;

const COOKIE = 'zb_token';
/** 会话闲置超过 30 天过期；使用中每天最多顺延一次（一次数据库写入） */
const SESSION_TTL = 60 * 60 * 24 * 30;
const SESSION_RENEW_AFTER = 60 * 60 * 24;
/** 升级前签发的旧令牌（不带会话 id）有效期，用来反推签发时间 */
const LEGACY_TOKEN_AGE = 60 * 60 * 24 * 30;
/** 同一用户名 15 分钟内连续输错 10 次，暂停登录到窗口结束 */
const LOGIN_FAIL_LIMIT = 10;
const LOGIN_FAIL_WINDOW = 15 * 60;
const MAX_MEMBERS = 20;
/** 邀请码生成 / 重置后 7 天有效 */
const INVITE_TTL = 7 * 24 * 60 * 60;
/** 同一家庭同时等待户主确认的申请上限（防刷） */
const MAX_PENDING_REQUESTS = 5;
const USERNAME_RE = /^[\u4e00-\u9fffa-zA-Z0-9_]{1,20}$/;
const HAS_CJK_RE = /[\u4e00-\u9fff]/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const VISIBILITIES = new Set(['details', 'total', 'private']);

const app = new Hono<Env>().basePath('/api');

/* ---------------- 工具函数 ---------------- */

type ErrStatus = 400 | 401 | 403 | 404 | 409 | 413 | 429 | 500;
const fail = (message: string, status: ErrStatus = 400) => new HTTPException(status, { message });

app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message }, err.status);
  if (String(err).includes('UNIQUE constraint failed')) return c.json({ error: '数据已存在' }, 409);
  console.error(err);
  return c.json({ error: '服务器开小差了，请稍后再试' }, 500);
});

async function readJson(c: C): Promise<Record<string, unknown>> {
  try {
    const b = await c.req.json();
    if (b && typeof b === 'object') return b as Record<string, unknown>;
  } catch {
    /* ignore */
  }
  throw fail('请求格式错误');
}

function str(v: unknown, label: string, min: number, max: number): string {
  if (typeof v !== 'string') throw fail(`请填写${label}`);
  const s = v.trim();
  const len = [...s].length;
  if (len < min || len > max) throw fail(`${label}长度需在 ${min}-${max} 个字符之间`);
  return s;
}

function secret(c: C) {
  if (!c.env.JWT_SECRET) throw fail('服务端未配置 JWT_SECRET', 500);
  return c.env.JWT_SECRET;
}

function monthRange(m: string | undefined) {
  const now = new Date();
  const month = m && MONTH_RE.test(m) ? m : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return { start: `${month}-01`, end: shiftMonth(month, 1) + '-01', month };
}

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

const nowSec = () => Math.floor(Date.now() / 1000);

async function setSessionCookie(c: C, uid: number, sid: string, exp: number) {
  const token = await sign({ uid, sid, exp }, secret(c), 'HS256');
  setCookie(c, COOKIE, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    path: '/',
    maxAge: exp - nowSec(),
  });
}

/** 新建一条会话并写入 Cookie；顺带偶尔清理过期会话 */
async function startSession(c: C, uid: number) {
  const sid = randomId();
  const now = nowSec();
  await c.env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .bind(sid, uid, now + SESSION_TTL, now)
    .run();
  await setSessionCookie(c, uid, sid, now + SESSION_TTL);
  if (Math.random() < 0.05) {
    try {
      c.executionCtx.waitUntil(c.env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now).run().catch(() => {}));
    } catch {
      /* ignore when executionCtx unavailable */
    }
  }
  return sid;
}

function clearSessionCookie(c: C) {
  deleteCookie(c, COOKIE, { path: '/' });
}

/** pending = 已用邀请码注册、还在等户主同意 */
type Auth = { uid: number; fid: number; sid: string; pending: boolean };

/** 加入申请 7 天没被处理即作废（SQL 片段，作用于 users 表别名 u） */
const STALE_REQUEST_SQL = "(u.status = 'pending' AND u.created_at < datetime('now', '-7 days'))";

/** 删掉过期作废的加入申请（连同它们的会话），用户名随之释放 */
async function purgeStaleRequests(db: D1Database) {
  const stale = `SELECT u.id FROM users u WHERE ${STALE_REQUEST_SQL}`;
  await db.batch([db.prepare(`DELETE FROM sessions WHERE user_id IN (${stale})`), db.prepare(`DELETE FROM users WHERE id IN (${stale})`)]);
}

/** 删除一个还没被同意的申请账号（拒绝 / 撤回 / 作废）。只删 pending 账号，正式成员不受影响 */
async function deletePendingUser(db: D1Database, uid: number, fid: number) {
  const r = await db.batch([
    db.prepare("DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE id = ?1 AND family_id = ?2 AND status = 'pending')").bind(uid, fid),
    db.prepare("DELETE FROM users WHERE id = ? AND family_id = ? AND status = 'pending'").bind(uid, fid),
  ]);
  return (r[1].meta.changes ?? 0) > 0;
}

/**
 * 校验登录 Cookie：签名有效且会话仍在库里才算登录。家庭 id 取自数据库而非令牌，成员变动即时生效。
 * 升级前签发的旧令牌（不带会话 id）若签发时间晚于该账号最近一次改密码，就平滑换成新会话，
 * 避免一升级全家被迫重新登录（被踢回登录页时前端会清掉尚未同步的离线账目）。
 * 已作废的加入申请视为未登录。
 */
async function authenticate(c: C): Promise<Auth | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  let payload: Record<string, unknown>;
  try {
    payload = await verify(token, secret(c), 'HS256');
  } catch {
    return null;
  }
  const uid = Number(payload.uid);
  if (!Number.isInteger(uid)) return null;
  const db = c.env.DB;
  const now = nowSec();

  if (typeof payload.sid === 'string') {
    const sid = payload.sid;
    const row = await db
      .prepare(
        `SELECT s.expires_at AS exp, u.family_id AS fid, u.status, ${STALE_REQUEST_SQL} AS stale
         FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.user_id = ?`,
      )
      .bind(sid, uid)
      .first<{ exp: number; fid: number; status: string; stale: number }>();
    if (!row || row.exp <= now) return null;
    if (row.stale) {
      await deletePendingUser(db, uid, row.fid);
      return null;
    }
    if (row.exp - now < SESSION_TTL - SESSION_RENEW_AFTER) {
      await db.prepare('UPDATE sessions SET expires_at = ? WHERE id = ?').bind(now + SESSION_TTL, sid).run();
      await setSessionCookie(c, uid, sid, now + SESSION_TTL);
    }
    return { uid, fid: row.fid, sid, pending: row.status === 'pending' };
  }

  const issuedAt = Number(payload.exp) - LEGACY_TOKEN_AGE;
  const user = await db
    .prepare('SELECT family_id AS fid, tokens_valid_after AS validAfter, status FROM users WHERE id = ?')
    .bind(uid)
    .first<{ fid: number; validAfter: number; status: string }>();
  // 旧令牌签发时还没有加入申请，带着它的一定是正式成员
  if (!user || user.status !== 'active' || !(issuedAt >= user.validAfter)) return null;
  const sid = await startSession(c, uid);
  return { uid, fid: user.fid, sid, pending: false };
}

function parseTx(b: Record<string, unknown>) {
  const type = b.type === 'income' ? 'income' : b.type === 'expense' ? 'expense' : null;
  if (!type) throw fail('类型无效');
  const amount = Number(b.amount);
  if (!Number.isInteger(amount) || amount <= 0 || amount > 100_000_000_00) throw fail('金额无效');
  const categoryId = Number(b.categoryId);
  if (!Number.isInteger(categoryId)) throw fail('请选择分类');
  const date = String(b.date ?? '');
  if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) throw fail('日期无效');
  const note = typeof b.note === 'string' ? b.note.trim().slice(0, 60) : '';
  const rawClientId = typeof b.clientId === 'string' ? b.clientId.trim() : '';
  const clientId = rawClientId && rawClientId.length <= 64 ? rawClientId : null;
  const rawHour = b.localHour === undefined || b.localHour === null ? NaN : Number(b.localHour);
  const localHour = Number.isInteger(rawHour) && rawHour >= 0 && rawHour <= 23 ? rawHour : null;
  const today = typeof b.today === 'string' ? b.today : undefined;
  return { type, amount, categoryId, date, note, clientId, localHour, today };
}

async function assertCategory(c: C, id: number, type: string) {
  const row = await c.env.DB.prepare('SELECT type FROM categories WHERE id = ? AND family_id = ?')
    .bind(id, c.get('fid'))
    .first<{ type: string }>();
  if (!row) throw fail('分类不存在', 404);
  if (row.type !== type) throw fail('分类与收支类型不匹配');
}

async function assertOwnTx(c: C, id: number) {
  const row = await c.env.DB.prepare('SELECT user_id FROM transactions WHERE id = ? AND family_id = ?')
    .bind(id, c.get('fid'))
    .first<{ user_id: number }>();
  if (!row) throw fail('账目不存在', 404);
  if (row.user_id !== c.get('uid')) throw fail('只能修改自己记的账', 403);
}

/** 计数 +1（窗口过期则从 1 重新计），返回当前计数 */
async function bumpCounter(c: C, key: string, windowSec: number) {
  const now = nowSec();
  const row = await c.env.DB.prepare(
    `INSERT INTO rate_limits (key, count, window_start) VALUES (?1, 1, ?2)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN ?2 - window_start >= ?3 THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN ?2 - window_start >= ?3 THEN ?2 ELSE window_start END
     RETURNING count, window_start`,
  )
    .bind(key, now, windowSec)
    .first<{ count: number; window_start: number }>();

  if (Math.random() < 0.05) {
    try {
      c.executionCtx.waitUntil(
        c.env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(now - 3600).run().catch(() => {}),
      );
    } catch {
      /* ignore when executionCtx unavailable */
    }
  }

  return row;
}

function tooMany(c: C, windowSec: number, windowStart: number): never {
  const retryAfter = Math.max(1, windowSec - (nowSec() - windowStart));
  c.header('Retry-After', String(retryAfter));
  throw fail(`请求过于频繁，请 ${retryAfter} 秒后再试`, 429);
}

/** 基于 D1 的全局限流（跨所有边缘节点生效） */
async function rateLimit(c: C, bucket: string, limit: number, windowSec: number, subject?: string) {
  const ip =
    subject ??
    c.req.header('cf-connecting-ip') ??
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
    'local';
  const row = await bumpCounter(c, `${bucket}:${ip}`, windowSec);
  if (row && row.count > limit) tooMany(c, windowSec, row.window_start);
}

/** 按用户名累计登录失败次数：只在输错时计数，防止换 IP 轮番猜同一个账号 */
const loginFailKey = (username: string) => `login-fail:${username.toLowerCase()}`;

async function assertLoginAllowed(c: C, username: string) {
  const row = await c.env.DB.prepare('SELECT count, window_start FROM rate_limits WHERE key = ?')
    .bind(loginFailKey(username))
    .first<{ count: number; window_start: number }>();
  if (row && nowSec() - row.window_start < LOGIN_FAIL_WINDOW && row.count >= LOGIN_FAIL_LIMIT) {
    tooMany(c, LOGIN_FAIL_WINDOW, row.window_start);
  }
  return Boolean(row);
}

async function assertOwner(c: C, message = '只有户主可以这样做') {
  const me = await c.env.DB.prepare('SELECT role FROM users WHERE id = ?').bind(c.get('uid')).first<{ role: string }>();
  if (me?.role !== 'owner') throw fail(message, 403);
}

function checkPassword(password: string, username = '', label = '密码') {
  const problem = passwordProblem(password, username, label);
  if (problem) throw fail(problem);
}

/* ---------------- 域名白名单 & 安全响应头 ---------------- */

app.use('*', async (c, next) => {
  const allowed = c.env.ALLOWED_HOST?.trim();
  if (allowed) {
    const hosts = allowed.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
    const reqHost = new URL(c.req.url).hostname.toLowerCase();
    if (!hosts.includes(reqHost)) throw fail('请通过指定域名访问', 403);
  }
  if (crossSiteWrite(c.req.method, c.req.url, c.req.header('sec-fetch-site'), c.req.header('origin'))) {
    throw fail('请求来源无效', 403);
  }
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Cache-Control', 'no-store');
  if (new URL(c.req.url).protocol === 'https:') c.header('Strict-Transport-Security', 'max-age=31536000');
});

/* 请求体上限：批量导入单批 300 条约 60KB，给 1MB；其余接口 32KB 足够 */
const tooLarge = (c: C) => c.json({ error: '请求内容过大' }, 413);
const importBodyLimit = bodyLimit({ maxSize: 1024 * 1024, onError: tooLarge });
const defaultBodyLimit = bodyLimit({ maxSize: 32 * 1024, onError: tooLarge });
app.use('*', (c, next) => (c.req.path === '/api/transactions/import' ? importBodyLimit(c, next) : defaultBodyLimit(c, next)));

/* ---------------- 认证 ---------------- */

app.get('/auth/config', (c) => {
  return c.json({ requireCreatePasscode: Boolean(c.env.CREATE_FAMILY_PASSCODE?.trim()) });
});

type SessionUser = {
  id: number;
  username: string;
  nickname: string;
  color: string;
  role: string;
  visibility: string;
  calmMode: number | boolean;
  aurora: string;
  leftFamily?: unknown;
  note?: string;
};

/** 登录后的会话数据：本人、家庭（户主额外带待确认申请数）、正式成员列表 */
async function loadSession(db: D1Database, uid: number, fid: number) {
  const [user, family, members] = await Promise.all([
    db
      .prepare('SELECT id, username, nickname, color, role, visibility, calm_mode AS calmMode, aurora, left_family_note AS note FROM users WHERE id = ?')
      .bind(uid)
      .first<SessionUser>(),
    db
      .prepare(
        `SELECT f.id, f.name, f.invite_code AS inviteCode, f.invite_expires_at AS inviteExpiresAt, f.monthly_budget AS monthlyBudget,
                (SELECT COUNT(*) FROM users u WHERE u.family_id = f.id AND u.status = 'pending' AND NOT ${STALE_REQUEST_SQL}) AS pendingRequests
         FROM families f WHERE f.id = ?`,
      )
      .bind(fid)
      .first<{ pendingRequests: number }>(),
    db
      .prepare("SELECT id, nickname, color, role, visibility FROM users WHERE family_id = ? AND status = 'active' ORDER BY id")
      .bind(fid)
      .all<{ id: number; nickname: string; color: string; role: string; visibility: string }>(),
  ]);
  if (!user || !family) return null;
  user.calmMode = user.calmMode === 1;
  let leftFamily: unknown = null;
  try {
    leftFamily = user.note ? JSON.parse(user.note) : null;
  } catch {
    /* ignore */
  }
  delete user.note;
  user.leftFamily = leftFamily;
  // 申请数只给户主看
  if (user.role !== 'owner') family.pendingRequests = 0;
  return { user, family, members: members.results };
}

/** 等待户主确认的申请人能看到的全部信息：申请了哪个家庭、户主是谁、何时作废 */
async function loadJoinRequest(db: D1Database, uid: number) {
  return db
    .prepare(
      `SELECT u.username, u.nickname, f.name AS familyName,
              (SELECT o.nickname FROM users o WHERE o.family_id = f.id AND o.role = 'owner' AND o.status = 'active' ORDER BY o.id LIMIT 1) AS ownerNickname,
              CAST(strftime('%s', u.created_at) AS INTEGER) + ${7 * 24 * 60 * 60} AS expiresAt
       FROM users u JOIN families f ON f.id = u.family_id
       WHERE u.id = ? AND u.status = 'pending'`,
    )
    .bind(uid)
    .first();
}

/** 会话探测：未登录返回 200 { session: null }，避免首次访问在浏览器控制台产生 401 红错；等待确认的申请人另带 request */
app.get('/auth/session', async (c) => {
  const auth = await authenticate(c);
  if (!auth) {
    if (getCookie(c, COOKIE)) clearSessionCookie(c);
    return c.json({ session: null });
  }
  if (auth.pending) {
    const request = await loadJoinRequest(c.env.DB, auth.uid);
    if (!request) clearSessionCookie(c);
    return c.json({ session: null, request });
  }
  const session = await loadSession(c.env.DB, auth.uid, auth.fid);
  if (!session) {
    clearSessionCookie(c);
    return c.json({ session: null });
  }
  return c.json({ session });
});

/** 申请人撤回加入申请：删掉这个还没被同意的账号 */
app.delete('/auth/request', async (c) => {
  const auth = await authenticate(c);
  if (!auth) throw fail('登录已过期，请重新登录', 401);
  if (!auth.pending) throw fail('你已经是家庭成员了');
  await deletePendingUser(c.env.DB, auth.uid, auth.fid);
  clearSessionCookie(c);
  return c.json({ ok: true });
});

/** 新建家庭（邀请码从现在起 7 天有效），返回家庭 id */
async function createFamily(db: D1Database, name: string) {
  const fam = await db
    .prepare('INSERT INTO families (name, invite_code, invite_expires_at) VALUES (?, ?, ?) RETURNING id')
    .bind(name, randomCode(6), nowSec() + INVITE_TTL)
    .first<{ id: number }>();
  return fam!.id;
}

app.post('/auth/register', async (c) => {
  await rateLimit(c, 'register', 5, 600);
  const b = await readJson(c);
  const db = c.env.DB;
  const username = str(b.username, '用户名', 1, 20);
  if (!USERNAME_RE.test(username)) throw fail('用户名只能包含中文、字母、数字和下划线');
  if (!HAS_CJK_RE.test(username) && username.length < 3) {
    throw fail('纯英文/数字用户名至少 3 位（中文至少 1 个字）');
  }
  const password = typeof b.password === 'string' ? b.password : '';
  checkPassword(password, username);
  const nickname = str(b.nickname, '昵称', 1, 12);

  // 先清掉作废的申请，释放它们占着的用户名
  await purgeStaleRequests(db);
  if (await db.prepare('SELECT 1 FROM users WHERE username = ?').bind(username).first()) {
    throw fail('用户名已被占用', 409);
  }
  const hashed = await hashPassword(password);

  let familyId: number;
  let role: 'owner' | 'member' = 'member';
  let status: 'active' | 'pending' = 'active';
  let color = MEMBER_COLORS[0];
  const invite = typeof b.inviteCode === 'string' ? b.inviteCode.trim().toUpperCase() : '';

  if (invite) {
    // 用邀请码注册：先成为待确认的申请人，户主同意后才加入家庭
    const fam = await db
      .prepare('SELECT id, invite_expires_at AS expiresAt FROM families WHERE invite_code = ?')
      .bind(invite)
      .first<{ id: number; expiresAt: number }>();
    if (!fam) throw fail('邀请码无效', 404);
    if (fam.expiresAt <= nowSec()) throw fail('邀请码已过期，请让户主在家庭页重新生成');
    familyId = fam.id;
    const counts = await db
      .prepare("SELECT COALESCE(SUM(status = 'active'), 0) AS active, COALESCE(SUM(status = 'pending'), 0) AS pending FROM users WHERE family_id = ?")
      .bind(familyId)
      .first<{ active: number; pending: number }>();
    if ((counts?.active ?? 0) >= MAX_MEMBERS) throw fail('该家庭成员已满');
    if ((counts?.pending ?? 0) >= MAX_PENDING_REQUESTS) throw fail('这个家庭待确认的申请太多了，请先联系户主处理');
    status = 'pending';
  } else {
    const requiredPasscode = c.env.CREATE_FAMILY_PASSCODE?.trim();
    if (requiredPasscode) {
      const provided = typeof b.createPasscode === 'string' ? b.createPasscode.trim() : '';
      if (!provided || !safeEqual(provided, requiredPasscode)) {
        throw fail('建家口令错误，请联系管理员获取', 403);
      }
    }
    const familyName = str(b.familyName, '家庭名称', 1, 20);
    familyId = await createFamily(db, familyName);
    role = 'owner';
    const stmt = db.prepare(
      'INSERT INTO categories (family_id, type, name, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
    );
    await db.batch(DEFAULT_CATEGORIES.map((cat, i) => stmt.bind(familyId, cat.type, cat.name, cat.icon, cat.color, i)));
    color = MEMBER_COLORS[0];
  }

  const user = await db
    .prepare('INSERT INTO users (family_id, username, nickname, password, color, role, status) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id')
    .bind(familyId, username, nickname, hashed, color, role, status)
    .first<{ id: number }>();

  await startSession(c, user!.id);
  return c.json({ ok: true, pending: status === 'pending' });
});

app.post('/auth/login', async (c) => {
  await rateLimit(c, 'login', 10, 300);
  const b = await readJson(c);
  const username = typeof b.username === 'string' ? b.username.trim().slice(0, 20) : '';
  const password = typeof b.password === 'string' ? b.password.slice(0, 128) : '';
  if (!username || !password) throw fail('请输入用户名和密码');
  const hadFailures = await assertLoginAllowed(c, username);
  const found = await c.env.DB.prepare(`SELECT u.id, u.family_id AS fid, u.password, ${STALE_REQUEST_SQL} AS stale FROM users u WHERE u.username = ?`)
    .bind(username)
    .first<{ id: number; fid: number; password: string; stale: number }>();
  // 作废的加入申请当作账号不存在（顺手删掉）
  if (found?.stale) await deletePendingUser(c.env.DB, found.id, found.fid);
  const user = found && !found.stale ? found : null;
  const ok = user ? await verifyPassword(password, user.password) : (await burnPasswordCheck(password), false);
  if (!user || !ok) {
    await bumpCounter(c, loginFailKey(username), LOGIN_FAIL_WINDOW);
    throw fail('用户名或密码错误', 401);
  }
  if (hadFailures) await c.env.DB.prepare('DELETE FROM rate_limits WHERE key = ?').bind(loginFailKey(username)).run();
  await startSession(c, user.id);
  return c.json({ ok: true });
});

app.post('/auth/logout', async (c) => {
  const token = getCookie(c, COOKIE);
  if (token) {
    try {
      const payload = await verify(token, secret(c), 'HS256');
      if (typeof payload.sid === 'string') await c.env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(payload.sid).run();
    } catch {
      /* 令牌已失效，清 Cookie 即可 */
    }
  }
  clearSessionCookie(c);
  return c.json({ ok: true });
});

/* ---------------- 登录校验 ---------------- */

app.use('*', async (c, next) => {
  if (c.req.path.startsWith('/api/auth/')) return next();
  if (!getCookie(c, COOKIE)) throw fail('请先登录', 401);
  const auth = await authenticate(c);
  if (!auth) {
    clearSessionCookie(c);
    throw fail('登录已过期，请重新登录', 401);
  }
  // 还在等户主同意的申请人：除 /auth/* 外一律拒绝，看不到任何家庭数据
  if (auth.pending) throw fail('还在等户主同意，暂时不能查看家庭账本', 403);
  c.set('uid', auth.uid);
  c.set('fid', auth.fid);
  c.set('sid', auth.sid);
  await next();
});

/* ---------------- 个人 & 家庭 ---------------- */

app.get('/me', async (c) => {
  const session = await loadSession(c.env.DB, c.get('uid'), c.get('fid'));
  if (!session) {
    clearSessionCookie(c);
    throw fail('账号不存在', 401);
  }
  return c.json(session);
});

/** 看过「你已离开某家庭」的说明后清掉 */
app.delete('/me/left-note', async (c) => {
  await c.env.DB.prepare("UPDATE users SET left_family_note = '' WHERE id = ?").bind(c.get('uid')).run();
  return c.json({ ok: true });
});

app.put('/me', async (c) => {
  const b = await readJson(c);
  const nickname = b.nickname === undefined ? null : str(b.nickname, '昵称', 1, 12);
  const color = typeof b.color === 'string' && COLOR_RE.test(b.color) ? b.color : null;
  let visibility: string | null = null;
  if (b.visibility !== undefined) {
    if (typeof b.visibility !== 'string' || !VISIBILITIES.has(b.visibility)) throw fail('隐私选项无效');
    visibility = b.visibility;
  } else if (typeof b.shareDetails === 'boolean') {
    visibility = b.shareDetails ? 'details' : 'total';
  }
  const calmMode = typeof b.calmMode === 'boolean' ? (b.calmMode ? 1 : 0) : null;
  let aurora: string | null = null;
  if (b.aurora !== undefined) {
    if (b.aurora === '') aurora = '';
    else {
      const spec = CONSTELLATIONS.find((x) => x.id === b.aurora);
      if (!spec) throw fail('极光主题无效');
      // 只有集齐对应星座才能使用它的极光主题
      const ids = starsOf(spec.id).map((x) => x.id);
      const row = await c.env.DB.prepare(
        `SELECT COUNT(*) AS n FROM star_unlocks WHERE user_id = ? AND star_id IN (${ids.map(() => '?').join(',')})`,
      )
        .bind(c.get('uid'), ...ids)
        .first<{ n: number }>();
      if ((row?.n ?? 0) < ids.length) throw fail(`集齐${spec.name}后才能使用这套极光`, 403);
      aurora = spec.id;
    }
  }
  if (nickname === null && color === null && visibility === null && calmMode === null && aurora === null) throw fail('没有需要修改的内容');
  const shareDetails = visibility === null ? null : visibility === 'details' ? 1 : 0;
  await c.env.DB.prepare(
    'UPDATE users SET nickname = COALESCE(?, nickname), color = COALESCE(?, color), visibility = COALESCE(?, visibility), share_details = COALESCE(?, share_details), calm_mode = COALESCE(?, calm_mode), aurora = COALESCE(?, aurora) WHERE id = ?',
  )
    .bind(nickname, color, visibility, shareDetails, calmMode, aurora, c.get('uid'))
    .run();
  return c.json({ ok: true });
});

app.put('/me/password', async (c) => {
  await rateLimit(c, 'password', 5, 600, String(c.get('uid')));
  const b = await readJson(c);
  const oldPw = typeof b.oldPassword === 'string' ? b.oldPassword : '';
  const newPw = typeof b.newPassword === 'string' ? b.newPassword : '';
  const db = c.env.DB;
  const row = await db.prepare('SELECT username, password FROM users WHERE id = ?').bind(c.get('uid')).first<{ username: string; password: string }>();
  checkPassword(newPw, row?.username, '新密码');
  if (!row || !(await verifyPassword(oldPw, row.password))) throw fail('原密码错误');
  // 改密码 = 其他设备全部下线：删掉本账号的其他会话，并让升级前签发的旧令牌失效；当前设备保持登录
  await db.batch([
    db.prepare('UPDATE users SET password = ?, tokens_valid_after = ? WHERE id = ?').bind(await hashPassword(newPw), nowSec(), c.get('uid')),
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').bind(c.get('uid'), c.get('sid')),
  ]);
  return c.json({ ok: true });
});

app.put('/family', async (c) => {
  await assertOwner(c, '只有家庭创建者可以修改家庭名称和预算');
  const b = await readJson(c);
  const name = b.name === undefined ? null : str(b.name, '家庭名称', 1, 20);
  let budget: number | null = null;
  if (b.monthlyBudget !== undefined) {
    budget = Number(b.monthlyBudget);
    if (!Number.isInteger(budget) || budget < 0 || budget > 100_000_000_00) throw fail('预算金额无效');
  }
  await c.env.DB.prepare('UPDATE families SET name = COALESCE(?, name), monthly_budget = COALESCE(?, monthly_budget) WHERE id = ?')
    .bind(name, budget, c.get('fid'))
    .run();
  return c.json({ ok: true });
});

app.post('/family/invite-code', async (c) => {
  await assertOwner(c, '只有家庭创建者可以重置邀请码');
  const code = randomCode(6);
  const expiresAt = nowSec() + INVITE_TTL;
  await c.env.DB.prepare('UPDATE families SET invite_code = ?, invite_expires_at = ? WHERE id = ?').bind(code, expiresAt, c.get('fid')).run();
  return c.json({ inviteCode: code, inviteExpiresAt: expiresAt });
});

/* ---------------- 成员管理：加入申请 / 移出 / 退出 ---------------- */

/** 户主查看待确认的加入申请（作废的不再列出） */
app.get('/family/requests', async (c) => {
  await assertOwner(c, '只有户主可以处理加入申请');
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.username, u.nickname, u.created_at AS createdAt
     FROM users u WHERE u.family_id = ? AND u.status = 'pending' AND NOT ${STALE_REQUEST_SQL} ORDER BY u.id`,
  )
    .bind(c.get('fid'))
    .all();
  return c.json(results);
});

/** 户主同意 / 拒绝加入申请。拒绝即删除这个申请账号 */
app.post('/family/requests/:id', async (c) => {
  await assertOwner(c, '只有户主可以处理加入申请');
  const id = Number(c.req.param('id'));
  const b = await readJson(c);
  const action = b.action === 'approve' ? 'approve' : b.action === 'reject' ? 'reject' : null;
  if (!Number.isInteger(id) || !action) throw fail('请求格式错误');
  const db = c.env.DB;
  const fid = c.get('fid');
  const target = await db
    .prepare(`SELECT u.id, ${STALE_REQUEST_SQL} AS stale FROM users u WHERE u.id = ? AND u.family_id = ? AND u.status = 'pending'`)
    .bind(id, fid)
    .first<{ id: number; stale: number }>();
  if (!target || target.stale) {
    if (target) await deletePendingUser(db, id, fid);
    throw fail('这条申请已撤回或已过期', 404);
  }
  if (action === 'reject') {
    await deletePendingUser(db, id, fid);
    return c.json({ ok: true });
  }
  const { n } = (await db.prepare("SELECT COUNT(*) AS n FROM users WHERE family_id = ? AND status = 'active'").bind(fid).first<{ n: number }>())!;
  if (n >= MAX_MEMBERS) throw fail('家庭成员已满');
  await db
    .prepare("UPDATE users SET status = 'active', color = ? WHERE id = ? AND family_id = ? AND status = 'pending'")
    .bind(MEMBER_COLORS[n % MEMBER_COLORS.length], id, fid)
    .run();
  return c.json({ ok: true });
});

/** 确认弹层用：要搬走的账目笔数。本人可看；户主看成员时，对完全私密的成员只返回 null */
app.get('/family/members/:id/tx-count', async (c) => {
  const id = Number(c.req.param('id'));
  const uid = c.get('uid');
  const db = c.env.DB;
  const fid = c.get('fid');
  if (id !== uid) {
    await assertOwner(c);
    const m = await db
      .prepare("SELECT visibility FROM users WHERE id = ? AND family_id = ? AND status = 'active'")
      .bind(id, fid)
      .first<{ visibility: string }>();
    if (!m) throw fail('成员不存在', 404);
    if (m.visibility === 'private') return c.json({ count: null });
  }
  const row = await db.prepare('SELECT COUNT(*) AS n FROM transactions WHERE family_id = ? AND user_id = ?').bind(fid, id).first<{ n: number }>();
  return c.json({ count: row?.n ?? 0 });
});

/**
 * 把一位成员连同 TA 的账带出家庭：给 TA 建一个只有自己的新账本（TA 是户主），
 * 复制家里的分类（未归档的 + TA 账目用到的），TA 的账目与清风日打卡搬过去并换成新分类 id。
 * 登录校验每次都从数据库读家庭 id，TA 的下一个请求就切到新账本，不用强制下线。
 */
async function moveMemberOut(c: C, targetId: number, kind: 'removed' | 'left') {
  const db = c.env.DB;
  const fid = c.get('fid');
  const target = await db
    .prepare("SELECT id, nickname, role FROM users WHERE id = ? AND family_id = ? AND status = 'active'")
    .bind(targetId, fid)
    .first<{ id: number; nickname: string; role: string }>();
  if (!target) throw fail('成员不存在', 404);
  if (target.role === 'owner') throw fail(kind === 'left' ? '户主不能退出家庭' : '户主不能被移出家庭', 403);

  const [famRes, catsRes, countRes] = await db.batch([
    db.prepare('SELECT name FROM families WHERE id = ?').bind(fid),
    db
      .prepare(
        `SELECT id, type, name, icon, color, sort_order AS sortOrder, archived FROM categories
         WHERE family_id = ?1 AND (archived = 0 OR id IN (SELECT DISTINCT category_id FROM transactions WHERE family_id = ?1 AND user_id = ?2))
         ORDER BY id`,
      )
      .bind(fid, targetId),
    db.prepare('SELECT COUNT(*) AS n FROM transactions WHERE family_id = ? AND user_id = ?').bind(fid, targetId),
  ]);
  const familyName = (famRes.results[0] as { name: string } | undefined)?.name ?? '';
  const cats = catsRes.results as { id: number; type: string; name: string; icon: string; color: string; sortOrder: number; archived: number }[];
  const count = (countRes.results[0] as { n: number } | undefined)?.n ?? 0;

  // 第一步：建新账本与分类（失败时清理掉，不影响原家庭）
  const newFid = await createFamily(db, `${target.nickname}的账本`.slice(0, 20));
  const cleanup = () =>
    db.batch([db.prepare('DELETE FROM categories WHERE family_id = ?').bind(newFid), db.prepare('DELETE FROM families WHERE id = ?').bind(newFid)]).catch(() => {});
  try {
    const pairs: [number, number][] = [];
    if (cats.length) {
      const insert = db.prepare(
        'INSERT INTO categories (family_id, type, name, icon, color, sort_order, archived) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id',
      );
      const inserted = await db.batch(cats.map((k) => insert.bind(newFid, k.type, k.name, k.icon, k.color, k.sortOrder, k.archived)));
      cats.forEach((k, i) => pairs.push([k.id, (inserted[i].results[0] as { id: number }).id]));
    }
    // 分类 id 都是库里读出的整数，直接拼进 CASE（D1 单条语句的绑定参数有上限）。
    // 没有 ELSE：万一有账目用了未复制的分类，category_id 变 NULL 触发非空约束，整批回滚
    if (!pairs.every(([a, b2]) => Number.isInteger(a) && Number.isInteger(b2))) throw new Error('bad category id');
    const remap = pairs.length ? `CASE category_id ${pairs.map(([a, b2]) => `WHEN ${a} THEN ${b2}`).join(' ')} END` : 'NULL';
    const note = JSON.stringify({ kind, family: familyName, count });
    // 第二步（一个事务）：先改 TA 的家庭，后面两句只在第一句真的生效时才搬数据（防止重复点击）
    const moved = `EXISTS (SELECT 1 FROM users WHERE id = ?2 AND family_id = ?3)`;
    const r = await db.batch([
      db
        .prepare("UPDATE users SET family_id = ?1, role = 'owner', left_family_note = ?2 WHERE id = ?3 AND family_id = ?4 AND status = 'active' AND role = 'member'")
        .bind(newFid, note, targetId, fid),
      db
        .prepare(`UPDATE transactions SET family_id = ?3, category_id = ${remap} WHERE family_id = ?1 AND user_id = ?2 AND ${moved}`)
        .bind(fid, targetId, newFid),
      db.prepare(`UPDATE daily_checkins SET family_id = ?3 WHERE family_id = ?1 AND user_id = ?2 AND ${moved}`).bind(fid, targetId, newFid),
    ]);
    if (!r[0].meta.changes) throw fail('成员状态已变化，请刷新后再试', 409);
  } catch (e) {
    await cleanup();
    throw e;
  }
  return count;
}

/** 户主移出成员 */
app.delete('/family/members/:id', async (c) => {
  await assertOwner(c, '只有户主可以移出成员');
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id)) throw fail('请求格式错误');
  if (id === c.get('uid')) throw fail('户主不能被移出家庭', 403);
  const moved = await moveMemberOut(c, id, 'removed');
  return c.json({ ok: true, moved });
});

/** 成员自己退出家庭（户主不能退出） */
app.post('/family/leave', async (c) => {
  const moved = await moveMemberOut(c, c.get('uid'), 'left');
  return c.json({ ok: true, moved });
});


/* ---------------- 分类 ---------------- */

app.get('/categories', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, type, name, icon, color FROM categories WHERE family_id = ? AND archived = 0 ORDER BY type, sort_order, id',
  )
    .bind(c.get('fid'))
    .all();
  return c.json(results);
});

app.post('/categories', async (c) => {
  const b = await readJson(c);
  const type = b.type === 'income' ? 'income' : 'expense';
  const name = str(b.name, '分类名称', 1, 6);
  const icon = str(b.icon, '图标', 1, 4);
  const color = typeof b.color === 'string' && COLOR_RE.test(b.color) ? b.color : '#8b5cf6';
  const row = await c.env.DB.prepare(
    `INSERT INTO categories (family_id, type, name, icon, color, sort_order)
     VALUES (?1, ?2, ?3, ?4, ?5, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM categories WHERE family_id = ?1))
     RETURNING id, type, name, icon, color`,
  )
    .bind(c.get('fid'), type, name, icon, color)
    .first();
  return c.json(row);
});

app.post('/categories/sync-defaults', async (c) => {
  const db = c.env.DB;
  const fid = c.get('fid');
  const { results } = await db
    .prepare('SELECT id, type, name, archived FROM categories WHERE family_id = ?')
    .bind(fid)
    .all<{ id: number; type: string; name: string; archived: number }>();

  const existing = new Map(results.map((r) => [`${r.type}:${r.name}`, r]));
  const stmts: D1PreparedStatement[] = [];
  let added = 0;

  DEFAULT_CATEGORIES.forEach((cat, i) => {
    const found = existing.get(`${cat.type}:${cat.name}`);
    if (!found) {
      stmts.push(
        db
          .prepare('INSERT INTO categories (family_id, type, name, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(fid, cat.type, cat.name, cat.icon, cat.color, i),
      );
      added++;
    } else if (found.archived === 1) {
      stmts.push(db.prepare('UPDATE categories SET archived = 0, sort_order = ? WHERE id = ?').bind(i, found.id));
      added++;
    } else {
      stmts.push(db.prepare('UPDATE categories SET sort_order = ? WHERE id = ?').bind(i, found.id));
    }
  });

  if (stmts.length) await db.batch(stmts);
  return c.json({ added });
});

app.delete('/categories/:id', async (c) => {
  await c.env.DB.prepare('UPDATE categories SET archived = 1 WHERE id = ? AND family_id = ?')
    .bind(Number(c.req.param('id')), c.get('fid'))
    .run();
  return c.json({ ok: true });
});

/* ---------------- 账目 ---------------- */

app.get('/notes/history', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT category_id AS categoryId, note, MAX(id) AS lastId
     FROM transactions
     WHERE family_id = ? AND user_id = ? AND note != ''
     GROUP BY category_id, note
     ORDER BY category_id, lastId DESC`,
  )
    .bind(c.get('fid'), c.get('uid'))
    .all<{ categoryId: number; note: string }>();

  const map: Record<number, string[]> = {};
  for (const r of results) {
    const arr = (map[r.categoryId] ??= []);
    if (arr.length < 8) arr.push(r.note);
  }
  return c.json(map);
});

app.get('/transactions', async (c) => {
  const db = c.env.DB;
  const fid = c.get('fid');
  const uid = c.get('uid');
  const { start, end } = monthRange(c.req.query('month'));
  const userId = Number(c.req.query('userId')) || 0;
  const categoryId = Number(c.req.query('categoryId')) || 0;
  const rawType = c.req.query('type');
  const typeFilter = rawType === 'expense' || rawType === 'income' ? rawType : '';

  const [visibleRes, totalsRes, hiddenRes] = await db.batch([
    // 仅返回自己的明细 + 已公开明细(details)的成员明细
    db
      .prepare(
        `SELECT t.id, t.type, t.amount, t.note, t.occurred_on AS date, t.user_id AS userId, t.category_id AS categoryId,
                c.name AS categoryName, c.icon AS categoryIcon, c.color AS categoryColor, t.client_id AS clientId
         FROM transactions t
         JOIN categories c ON c.id = t.category_id
         JOIN users u ON u.id = t.user_id
         WHERE t.family_id = ?1 AND t.occurred_on >= ?2 AND t.occurred_on < ?3
           AND (?4 = 0 OR t.user_id = ?4)
           AND (t.user_id = ?5 OR u.visibility = 'details')
           AND (?6 = 0 OR t.category_id = ?6)
           AND (?7 = '' OR t.type = ?7)
         ORDER BY t.occurred_on DESC, t.id DESC`,
      )
      .bind(fid, start, end, userId, uid, categoryId, typeFilter),
    // 月度总额：包含自己 + details + total，严格排除其他人的 private 账目
    db
      .prepare(
        `SELECT t.type, SUM(t.amount) AS total
         FROM transactions t
         JOIN users u ON u.id = t.user_id
         WHERE t.family_id = ?1 AND t.occurred_on >= ?2 AND t.occurred_on < ?3
           AND (?4 = 0 OR t.user_id = ?4)
           AND (t.user_id = ?5 OR u.visibility != 'private')
         GROUP BY t.type`,
      )
      .bind(fid, start, end, userId, uid),
    // 仅公开总额(total)的其他成员汇总（不含 private 成员）
    db
      .prepare(
        `SELECT u.id AS userId,
                COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS expense,
                COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS income
         FROM users u
         LEFT JOIN transactions t
           ON t.user_id = u.id AND t.family_id = ?1 AND t.occurred_on >= ?2 AND t.occurred_on < ?3
         WHERE u.family_id = ?1 AND u.status = 'active' AND u.id != ?5 AND u.visibility = 'total' AND (?4 = 0 OR u.id = ?4)
         GROUP BY u.id
         ORDER BY u.id`,
      )
      .bind(fid, start, end, userId, uid),
  ]);

  const sum = (t: string) => (totalsRes.results as { type: string; total: number }[]).find((r) => r.type === t)?.total ?? 0;
  return c.json({
    items: visibleRes.results,
    totals: { expense: sum('expense'), income: sum('income') },
    hiddenMembers: hiddenRes.results,
  });
});

/**
 * 幸运流星：计入「今日之光」的记账（当天前 3 笔）约 6% 概率划过，每天最多一张、优先送还没收藏的签。
 * 静心模式下不抽取。与金额无关，也不影响任何进度
 */
async function drawFortune(c: C, uid: number, todayStr: string, todayRecords: number, owned: { id: string; date: string }[]) {
  if (todayRecords < 1 || todayRecords > DAILY_MOTE_CAP) return null;
  if (owned.some((f) => f.date === todayStr)) return null;
  const rate = Number(c.env.FORTUNE_RATE ?? '') || LUCKY_METEOR_RATE;
  if (Math.random() >= rate) return null;
  const me = await c.env.DB.prepare('SELECT calm_mode AS calm FROM users WHERE id = ?').bind(uid).first<{ calm: number }>();
  if (me?.calm === 1) return null;
  const ownedIds = new Set(owned.map((f) => f.id));
  const pool = FORTUNES.filter((f) => !ownedIds.has(f.id));
  if (pool.length === 0) return null;
  const card = pool[Math.floor(Math.random() * pool.length)];
  await c.env.DB.prepare('INSERT OR IGNORE INTO fortune_cards (user_id, card_id, got_on) VALUES (?, ?, ?)').bind(uid, card.id, todayStr).run();
  return card.id;
}

app.post('/transactions', async (c) => {
  const tx = parseTx(await readJson(c));
  await assertCategory(c, tx.categoryId, tx.type);
  const fid = c.get('fid');
  const uid = c.get('uid');
  if (tx.clientId) {
    const existing = await c.env.DB.prepare('SELECT id FROM transactions WHERE family_id = ? AND client_id = ?')
      .bind(fid, tx.clientId)
      .first<{ id: number }>();
    if (existing) return c.json({ id: existing.id, deduplicated: true });
  }
  try {
    const row = await c.env.DB.prepare(
      `INSERT INTO transactions (family_id, user_id, category_id, type, amount, note, occurred_on, client_id, local_hour)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
      .bind(fid, uid, tx.categoryId, tx.type, tx.amount, tx.note, tx.date, tx.clientId, tx.localHour)
      .first<{ id: number }>();

    if (tx.type === 'expense') {
      await c.env.DB.prepare('DELETE FROM daily_checkins WHERE user_id = ? AND occurred_on = ?')
        .bind(uid, tx.date)
        .run()
        .catch(() => {});
    }

    try {
      const todayStr = resolveToday(tx.today);
      const result = await syncStarmap(c.env.DB, uid, fid, todayStr);
      const fortune = tx.date === todayStr ? await drawFortune(c, uid, todayStr, result.starmap.todayRecords, result.starmap.fortunes ?? []) : null;
      if (fortune) {
        result.starmap.fortunes = [...(result.starmap.fortunes ?? []), { id: fortune, date: todayStr }];
        return c.json({ id: row?.id, ...result, fortune });
      }
      return c.json({ id: row?.id, ...result });
    } catch {
      return c.json(row);
    }
  } catch (err) {
    if (tx.clientId && String(err).includes('UNIQUE constraint failed')) {
      const existing = await c.env.DB.prepare('SELECT id FROM transactions WHERE family_id = ? AND client_id = ?')
        .bind(fid, tx.clientId)
        .first<{ id: number }>();
      if (existing) return c.json({ id: existing.id, deduplicated: true });
    }
    throw err;
  }
});

app.post('/transactions/import', async (c) => {
  // 每批 300 条，每小时 100 批 ≈ 3 万条，足够一次导入多年账单
  await rateLimit(c, 'import', 100, 3600, `u${c.get('uid')}`);
  const b = await readJson(c);
  if (!Array.isArray(b.items)) throw fail('请提供导入数据');
  if (b.items.length === 0) return c.json({ imported: 0, duplicates: 0, createdCategories: [] });
  if (b.items.length > 500) throw fail('单批最多导入 500 条记录');

  const db = c.env.DB;
  const fid = c.get('fid');
  const uid = c.get('uid');

  type ImportItem = {
    type: 'expense' | 'income';
    amount: number;
    categoryName: string;
    date: string;
    note: string;
    clientId: string | null;
  };

  const parsed: ImportItem[] = [];
  for (const raw of b.items) {
    if (!raw || typeof raw !== 'object') throw fail('导入数据格式错误');
    const item = raw as Record<string, unknown>;
    const type = item.type === 'income' ? 'income' : item.type === 'expense' ? 'expense' : null;
    if (!type) throw fail('收支类型无效');
    const amount = Number(item.amount);
    if (!Number.isInteger(amount) || amount <= 0 || amount > 100_000_000_00) throw fail('金额无效');
    const date = String(item.date ?? '');
    if (!DATE_RE.test(date) || Number.isNaN(Date.parse(date))) throw fail('日期无效');
    const rawName = typeof item.categoryName === 'string' ? item.categoryName.trim() : '';
    const categoryName = [...(rawName || '其他')].slice(0, 6).join('');
    const note = typeof item.note === 'string' ? item.note.trim().slice(0, 60) : '';
    const rawCid = typeof item.clientId === 'string' ? item.clientId.trim() : '';
    const clientId = rawCid && rawCid.length <= 64 ? rawCid : null;
    parsed.push({ type, amount, categoryName, date, note, clientId });
  }

  // 加载家庭已有分类，缺失分类自动恢复或创建
  const existingCats = await db
    .prepare('SELECT id, type, name, archived, sort_order AS sortOrder FROM categories WHERE family_id = ?')
    .bind(fid)
    .all<{ id: number; type: string; name: string; archived: number; sortOrder: number }>();

  const catMap = new Map<string, { id: number; archived: number }>();
  let maxSort = 0;
  for (const row of existingCats.results) {
    catMap.set(`${row.type}:${row.name}`, { id: row.id, archived: row.archived });
    if (row.sortOrder > maxSort) maxSort = row.sortOrder;
  }

  const defaultCatLookup = new Map(DEFAULT_CATEGORIES.map((d) => [`${d.type}:${d.name}`, d]));
  const extraCatStyles: Record<string, { icon: string; color: string }> = {
    蔬菜: { icon: '🥬', color: '#22c55e' },
    零食: { icon: '🍿', color: '#fb923c' },
    亲友: { icon: '🧧', color: '#ec4899' },
    礼物: { icon: '🎁', color: '#d946ef' },
    礼金: { icon: '🧧', color: '#f43f5e' },
    书籍: { icon: '📖', color: '#6366f1' },
    学习: { icon: '✏️', color: '#6366f1' },
    烟酒: { icon: '🍷', color: '#b45309' },
    快递: { icon: '📦', color: '#0ea5e9' },
    房租: { icon: '🏠', color: '#8b5cf6' },
    孩子: { icon: '👶', color: '#f59e0b' },
    母婴: { icon: '🍼', color: '#f59e0b' },
    公益: { icon: '❤️', color: '#f43f5e' },
    彩票: { icon: '🎟️', color: '#eab308' },
  };
  const createdCategories: string[] = [];
  const toUnarchive: number[] = [];

  for (const item of parsed) {
    const key = `${item.type}:${item.categoryName}`;
    const found = catMap.get(key);
    if (found) {
      if (found.archived === 1) {
        found.archived = 0;
        toUnarchive.push(found.id);
      }
      continue;
    }
    const preset = defaultCatLookup.get(key) ?? extraCatStyles[item.categoryName];
    const icon = preset?.icon ?? (item.type === 'income' ? '💵' : '🏷️');
    const color = preset?.color ?? MEMBER_COLORS[(catMap.size + createdCategories.length) % MEMBER_COLORS.length];
    maxSort++;
    const inserted = await db
      .prepare('INSERT INTO categories (family_id, type, name, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?) RETURNING id')
      .bind(fid, item.type, item.categoryName, icon, color, maxSort)
      .first<{ id: number }>();
    catMap.set(key, { id: inserted!.id, archived: 0 });
    createdCategories.push(item.categoryName);
  }

  if (toUnarchive.length > 0) {
    await db.batch(toUnarchive.map((id) => db.prepare('UPDATE categories SET archived = 0 WHERE id = ?').bind(id)));
  }

  // 批量插入（利用 (family_id, client_id) 唯一索引自动忽略重复项）
  let imported = 0;
  let duplicates = 0;
  const CHUNK = 100;
  for (let i = 0; i < parsed.length; i += CHUNK) {
    const slice = parsed.slice(i, i + CHUNK);
    const stmts = slice.map((item) => {
      const catId = catMap.get(`${item.type}:${item.categoryName}`)!.id;
      return db
        .prepare(
          `INSERT OR IGNORE INTO transactions (family_id, user_id, category_id, type, amount, note, occurred_on, client_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(fid, uid, catId, item.type, item.amount, item.note, item.date, item.clientId);
    });
    const results = await db.batch(stmts);
    for (const r of results) {
      if ((r.meta?.changes ?? 0) > 0) imported++;
      else duplicates++;
    }
  }

  return c.json({ imported, duplicates, createdCategories });
});

app.put('/transactions/:id', async (c) => {
  const id = Number(c.req.param('id'));
  await assertOwnTx(c, id);
  const tx = parseTx(await readJson(c));
  await assertCategory(c, tx.categoryId, tx.type);
  const uid = c.get('uid');
  const fid = c.get('fid');
  await c.env.DB.prepare(
    `UPDATE transactions SET category_id = ?, type = ?, amount = ?, note = ?, occurred_on = ?, updated_at = datetime('now')
     WHERE id = ?`,
  )
    .bind(tx.categoryId, tx.type, tx.amount, tx.note, tx.date, id)
    .run();
  if (tx.type === 'expense') {
    await c.env.DB.prepare('DELETE FROM daily_checkins WHERE user_id = ? AND occurred_on = ?')
      .bind(uid, tx.date)
      .run()
      .catch(() => {});
  }
  try {
    const result = await syncStarmap(c.env.DB, uid, fid, resolveToday(tx.today));
    return c.json({ ok: true, ...result });
  } catch {
    return c.json({ ok: true });
  }
});

app.delete('/transactions/:id', async (c) => {
  const id = Number(c.req.param('id'));
  await assertOwnTx(c, id);
  await c.env.DB.prepare('DELETE FROM transactions WHERE id = ?').bind(id).run();
  return c.json({ ok: true });
});

/* ---------------- 统计 ---------------- */

app.get('/stats', async (c) => {
  const db = c.env.DB;
  const fid = c.get('fid');
  const uid = c.get('uid');
  const { start, end, month } = monthRange(c.req.query('month'));
  const type = c.req.query('type') === 'income' ? 'income' : 'expense';
  const userId = Number(c.req.query('userId')) || 0;
  const trendStart = shiftMonth(month, -5) + '-01';
  const scope = 't.family_id = ?1 AND t.occurred_on >= ?2 AND t.occurred_on < ?3';
  const byUser = '(?4 = 0 OR t.user_id = ?4)';

  const [totals, byCategory, hiddenTotalRes, daily, byMember, trend, hiddenMemberCountRes, topTxRes] = await db.batch([
    // 总额：排除其他人的 private 账目
    db
      .prepare(
        `SELECT t.type, SUM(t.amount) AS total, COUNT(*) AS count
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND (t.user_id = ?5 OR u.visibility != 'private')
         GROUP BY t.type`,
      )
      .bind(fid, start, end, userId, uid),
    // 分类明细：仅自己 + details 成员
    db
      .prepare(
        `SELECT c.id, c.name, c.icon, c.color, SUM(t.amount) AS total, COUNT(*) AS count
         FROM transactions t
         JOIN categories c ON c.id = t.category_id
         JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND t.type = ?5 AND (t.user_id = ?6 OR u.visibility = 'details')
         GROUP BY c.id ORDER BY total DESC`,
      )
      .bind(fid, start, end, userId, type, uid),
    // 仅公开总额(total)的其他成员在当前筛选下的总额（排除 private）
    db
      .prepare(
        `SELECT COALESCE(SUM(t.amount), 0) AS total
         FROM transactions t
         JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND t.type = ?5 AND t.user_id != ?6 AND u.visibility = 'total'`,
      )
      .bind(fid, start, end, userId, type, uid),
    // 每日明细：仅自己 + details 成员
    db
      .prepare(
        `SELECT t.occurred_on AS date, SUM(t.amount) AS total
         FROM transactions t
         JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND t.type = ?5 AND (t.user_id = ?6 OR u.visibility = 'details')
         GROUP BY t.occurred_on ORDER BY date`,
      )
      .bind(fid, start, end, userId, type, uid),
    // 成员对比：排除其他人的 private 账目
    db
      .prepare(
        `SELECT t.user_id AS userId, SUM(t.amount) AS total
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND t.type = ?4 AND (t.user_id = ?5 OR u.visibility != 'private')
         GROUP BY t.user_id`,
      )
      .bind(fid, start, end, type, uid),
    // 近 6 个月趋势：排除其他人的 private 账目
    db
      .prepare(
        `SELECT substr(t.occurred_on, 1, 7) AS month, t.type, SUM(t.amount) AS total
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND (t.user_id = ?5 OR u.visibility != 'private')
         GROUP BY month, t.type ORDER BY month`,
      )
      .bind(fid, trendStart, end, userId, uid),
    // 当前筛选下是否存在“仅公开总额”的其他成员
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM users
         WHERE family_id = ?1 AND status = 'active' AND id != ?2 AND visibility = 'total' AND (?3 = 0 OR id = ?3)`,
      )
      .bind(fid, uid, userId),
    // 当月支出/收入单笔金额排行 Top 10（仅自己 + details 成员）
    db
      .prepare(
        `SELECT t.id, t.type, t.amount, t.note, t.occurred_on AS date, t.user_id AS userId, t.category_id AS categoryId,
                c.name AS categoryName, c.icon AS categoryIcon, c.color AS categoryColor
         FROM transactions t
         JOIN categories c ON c.id = t.category_id
         JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND t.type = ?5 AND (t.user_id = ?6 OR u.visibility = 'details')
         ORDER BY t.amount DESC, t.occurred_on DESC, t.id DESC
         LIMIT 10`,
      )
      .bind(fid, start, end, userId, type, uid),
  ]);

  const sum = (t: string) => (totals.results as { type: string; total: number }[]).find((r) => r.type === t)?.total ?? 0;
  const hiddenTotal = (hiddenTotalRes.results as { total: number }[])[0]?.total ?? 0;
  const hasHiddenDetails = ((hiddenMemberCountRes.results as { n: number }[])[0]?.n ?? 0) > 0;
  const categories = [...(byCategory.results as { id: number; name: string; icon: string; color: string; total: number; count: number; hidden?: boolean }[])];
  if (hiddenTotal > 0) {
    categories.push({ id: -1, name: '未公开明细', icon: '🔒', color: '#94a3b8', total: hiddenTotal, count: 0, hidden: true });
    categories.sort((a, b) => b.total - a.total);
  }

  return c.json({
    month,
    expense: sum('expense'),
    income: sum('income'),
    byCategory: categories,
    daily: daily.results,
    byMember: byMember.results,
    trend: trend.results,
    topTransactions: topTxRes.results,
    hasHiddenDetails,
    hiddenTotal,
  });
});

app.get('/stats/annual', async (c) => {
  const db = c.env.DB;
  const fid = c.get('fid');
  const uid = c.get('uid');
  const rawYear = Number(c.req.query('year'));
  const year = Number.isInteger(rawYear) && rawYear >= 2000 && rawYear <= 2100 ? rawYear : new Date().getFullYear();
  const type = c.req.query('type') === 'income' ? 'income' : 'expense';
  const userId = Number(c.req.query('userId')) || 0;
  const start = `${year}-01-01`;
  const end = `${year + 1}-01-01`;
  const scope = 't.family_id = ?1 AND t.occurred_on >= ?2 AND t.occurred_on < ?3';
  const byUser = '(?4 = 0 OR t.user_id = ?4)';

  const [totals, byMonthRes, topDaysRes, hiddenMemberCountRes] = await db.batch([
    // 全年总收支与笔数（排除其他人的 private 账目）
    db
      .prepare(
        `SELECT t.type, SUM(t.amount) AS total, COUNT(*) AS count
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND (t.user_id = ?5 OR u.visibility != 'private')
         GROUP BY t.type`,
      )
      .bind(fid, start, end, userId, uid),
    // 年内 12 个月收支与笔数汇总（排除其他人的 private 账目）
    db
      .prepare(
        `SELECT substr(t.occurred_on, 1, 7) AS month,
                COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount ELSE 0 END), 0) AS expense,
                COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount ELSE 0 END), 0) AS income,
                COUNT(*) AS count
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE ${scope} AND ${byUser} AND (t.user_id = ?5 OR u.visibility != 'private')
         GROUP BY month
         ORDER BY month`,
      )
      .bind(fid, start, end, userId, uid),
    // 年内支出或收入单日排行 Top 15（仅自己 + details 成员，附带当日最大一笔备注与分类）
    db
      .prepare(
        `WITH ranked AS (
           SELECT t.occurred_on AS date, t.amount, t.note, c.name AS categoryName, c.icon AS categoryIcon,
                  ROW_NUMBER() OVER (PARTITION BY t.occurred_on ORDER BY t.amount DESC, t.id DESC) AS rn
           FROM transactions t
           JOIN categories c ON c.id = t.category_id
           JOIN users u ON u.id = t.user_id
           WHERE ${scope} AND ${byUser} AND t.type = ?5 AND (t.user_id = ?6 OR u.visibility = 'details')
         )
         SELECT date,
                SUM(amount) AS total,
                COUNT(*) AS count,
                MAX(CASE WHEN rn = 1 THEN note ELSE '' END) AS topNote,
                MAX(CASE WHEN rn = 1 THEN categoryName ELSE '' END) AS topCategoryName,
                MAX(CASE WHEN rn = 1 THEN categoryIcon ELSE '' END) AS topCategoryIcon
         FROM ranked
         GROUP BY date
         ORDER BY total DESC, date DESC
         LIMIT 15`,
      )
      .bind(fid, start, end, userId, type, uid),
    // 当前筛选下是否存在“仅公开总额”的其他成员
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM users
         WHERE family_id = ?1 AND status = 'active' AND id != ?2 AND visibility = 'total' AND (?3 = 0 OR id = ?3)`,
      )
      .bind(fid, uid, userId),
  ]);

  const rows = totals.results as { type: string; total: number; count: number }[];
  const findTotal = (t: string) => rows.find((r) => r.type === t);
  const hasHiddenDetails = ((hiddenMemberCountRes.results as { n: number }[])[0]?.n ?? 0) > 0;

  return c.json({
    year,
    expense: findTotal('expense')?.total ?? 0,
    income: findTotal('income')?.total ?? 0,
    expenseCount: findTotal('expense')?.count ?? 0,
    incomeCount: findTotal('income')?.count ?? 0,
    byMonth: byMonthRes.results,
    topDays: topDaysRes.results,
    hasHiddenDetails,
  });
});

/* ---------------- 拾光星图（光周 · 星 · 清风日 · 周复盘）与月末画报 ---------------- */

app.get('/starmap', async (c) => {
  const todayStr = resolveToday(c.req.query('today'));
  return c.json(await syncStarmap(c.env.DB, c.get('uid'), c.get('fid'), todayStr));
});

// 确认清风日：只能确认今天或昨天，且当天没有自己的支出；之后补记了支出会自动撤销
app.post('/starmap/breeze', async (c) => {
  const b = await readJson(c);
  const todayStr = resolveToday(typeof b.today === 'string' ? b.today : undefined);
  const date = validBreezeDate(b.date, todayStr);
  if (!date) throw fail('只能确认今天或昨天为清风日');
  const uid = c.get('uid');
  const fid = c.get('fid');
  const db = c.env.DB;
  const hasExp = await db
    .prepare("SELECT 1 AS ok FROM transactions WHERE user_id = ? AND occurred_on = ? AND type = 'expense' LIMIT 1")
    .bind(uid, date)
    .first<{ ok: number }>();
  if (hasExp) throw fail('这一天已有支出记录，光谱已经点亮');
  await db
    .prepare("INSERT OR IGNORE INTO daily_checkins (user_id, family_id, occurred_on, kind) VALUES (?, ?, ?, 'no_spend')")
    .bind(uid, fid, date)
    .run();
  return c.json(await syncStarmap(db, uid, fid, todayStr));
});

app.delete('/starmap/breeze', async (c) => {
  const todayStr = resolveToday(c.req.query('today'));
  const date = validBreezeDate(c.req.query('date'), todayStr);
  if (!date) throw fail('只能撤销今天或昨天的清风日');
  const uid = c.get('uid');
  await c.env.DB.prepare('DELETE FROM daily_checkins WHERE user_id = ? AND occurred_on = ?').bind(uid, date).run();
  return c.json(await syncStarmap(c.env.DB, uid, c.get('fid'), todayStr));
});

// 星图行为事件：周复盘（ref = 周一日期）、拆阅画报（ref = 月份）
app.post('/starmap/event', async (c) => {
  const b = await readJson(c);
  const todayStr = resolveToday(typeof b.today === 'string' ? b.today : undefined);
  const ev = validEvent(b.kind, b.ref, todayStr);
  if (!ev) throw fail('无效的事件');
  const uid = c.get('uid');
  await c.env.DB.prepare('INSERT OR IGNORE INTO starlight_events (user_id, kind, ref, occurred_on) VALUES (?, ?, ?, ?)')
    .bind(uid, ev.kind, ev.ref, todayStr)
    .run();
  return c.json(await syncStarmap(c.env.DB, uid, c.get('fid'), todayStr));
});

/** 查看他人账本的画报前，确认对方在本家庭且未开启完全私密 */
async function assertWrappedScope(db: D1Database, fid: number, uid: number, userId: number) {
  if (userId <= 0 || userId === uid) return;
  const member = await db
    .prepare("SELECT visibility FROM users WHERE id = ? AND family_id = ? AND status = 'active'")
    .bind(userId, fid)
    .first<{ visibility: string }>();
  if (!member) throw fail('成员不存在', 404);
  if (member.visibility === 'private') throw fail('该成员已开启完全私密', 403);
}

app.get('/wrapped', async (c) => {
  const db = c.env.DB;
  const fid = c.get('fid');
  const uid = c.get('uid');
  const { month } = monthRange(c.req.query('month'));
  const userId = Number(c.req.query('userId')) || 0;
  const todayStr = resolveToday(c.req.query('today'));
  await assertWrappedScope(db, fid, uid, userId);
  // 顺带带上「这一期是否已在我的画报册」：以服务端为准，换设备也不会显示错
  const [wrapped, album] = await Promise.all([
    buildMonthlyWrapped(db, { fid, uid, userId, month, todayStr }),
    db.prepare(`SELECT ${ALBUM_COLUMNS} FROM wrapped_album WHERE user_id = ? AND month = ?`).bind(uid, month).first<AlbumItem>(),
  ]);
  return c.json({ ...wrapped, album: album ?? null });
});

/* ---------------- 画报册 ---------------- */

const ALBUM_COLUMNS = `month, scope_user AS scopeUser, scope_label AS scopeLabel, persona_id AS personaId, glyph, title, basis,
  day_marks AS dayMarks, lit_days AS litDays, collected_on AS collectedOn`;

/** 每次请求最多补录几期：每期画报约 18 条查询，免费版 D1 单次请求上限 50 条，留出余量 */
const ALBUM_BACKFILL_PER_REQUEST = 2;

/**
 * 老用户的往期画报自动收进画报册（全家视角，与首页入口一致）。
 * 补录范围：已封存、且有可见记录（记账或清风打卡）的月份，从加入家庭的那个月起（自己补记的更早月份也算）。
 * 最近封存的那一期不自动补录，留给用户在画报终幕亲手盖章收藏；下个月封存后它也会被自动补进来。
 * 已收藏的月份不覆盖。返回本次之后还剩多少期待补录，客户端据此继续请求
 */
async function backfillAlbum(db: D1Database, fid: number, uid: number, todayStr: string) {
  const latestSealedStart = `${shiftMonthStr(todayStr.slice(0, 7), -1)}-01`;
  const { results } = await db
    .prepare(
      `WITH me AS (SELECT substr(created_at, 1, 7) AS joined FROM users WHERE id = ?2)
       SELECT m FROM (
         SELECT substr(t.occurred_on, 1, 7) AS m, t.user_id AS who
         FROM transactions t JOIN users u ON u.id = t.user_id
         WHERE t.family_id = ?1 AND t.occurred_on < ?3 AND (t.user_id = ?2 OR u.visibility != 'private')
         UNION
         SELECT substr(dc.occurred_on, 1, 7) AS m, dc.user_id AS who
         FROM daily_checkins dc JOIN users u ON u.id = dc.user_id
         WHERE dc.family_id = ?1 AND dc.occurred_on < ?3 AND (dc.user_id = ?2 OR u.visibility != 'private')
       )
       WHERE (m >= (SELECT joined FROM me) OR who = ?2)
         AND m NOT IN (SELECT month FROM wrapped_album WHERE user_id = ?2)
       GROUP BY m ORDER BY m DESC`,
    )
    .bind(fid, uid, latestSealedStart)
    .all<{ m: string }>();
  const todo = results.map((r) => r.m).filter((m) => MONTH_RE.test(m));
  const batch = todo.slice(0, ALBUM_BACKFILL_PER_REQUEST);
  for (const month of batch) {
    const w = await buildMonthlyWrapped(db, { fid, uid, userId: 0, month, todayStr });
    if (w.txCount === 0 && w.litDays === 0) continue;
    await db
      .prepare(
        `INSERT INTO wrapped_album (user_id, month, scope_user, scope_label, persona_id, glyph, title, basis, day_marks, lit_days, collected_on)
         VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, month) DO NOTHING`,
      )
      // 自动补录的藏书票记在它封存的那天（次月 1 日）
      .bind(uid, month, w.scopeLabel, w.persona.id, w.persona.glyph ?? '', w.persona.title, w.persona.basis ?? '', w.dayMarks ?? '', w.litDays, `${shiftMonthStr(month, 1)}-01`)
      .run();
  }
  return todo.length - batch.length;
}

app.get('/wrapped/album', async (c) => {
  const db = c.env.DB;
  const uid = c.get('uid');
  const pending = await backfillAlbum(db, c.get('fid'), uid, resolveToday(c.req.query('today')));
  const { results } = await db.prepare(`SELECT ${ALBUM_COLUMNS} FROM wrapped_album WHERE user_id = ? ORDER BY month`).bind(uid).all();
  return c.json({ items: results, pending });
});

// 收进画报册：只收已经封存的月份；称号与刻记由服务端按当时的画报重新计算，不信任客户端
app.post('/wrapped/album', async (c) => {
  const db = c.env.DB;
  const b = await readJson(c);
  const fid = c.get('fid');
  const uid = c.get('uid');
  const todayStr = resolveToday(typeof b.today === 'string' ? b.today : undefined);
  if (typeof b.month !== 'string' || !MONTH_RE.test(b.month)) throw fail('无效的月份');
  const month = b.month;
  if (month >= todayStr.slice(0, 7)) throw fail('这个月还没封存，月末之后再收进画报册');
  const userId = Number.isInteger(b.userId) && (b.userId as number) > 0 ? (b.userId as number) : 0;
  await assertWrappedScope(db, fid, uid, userId);
  const w = await buildMonthlyWrapped(db, { fid, uid, userId, month, todayStr });
  if (w.txCount === 0 && w.litDays === 0) throw fail('这个月还没有记录，画报是空白的');
  await db
    .prepare(
      `INSERT INTO wrapped_album (user_id, month, scope_user, scope_label, persona_id, glyph, title, basis, day_marks, lit_days, collected_on)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
       ON CONFLICT (user_id, month) DO UPDATE SET scope_user = ?3, scope_label = ?4, persona_id = ?5, glyph = ?6, title = ?7,
         basis = ?8, day_marks = ?9, lit_days = ?10, collected_on = ?11`,
    )
    .bind(uid, month, userId, w.scopeLabel, w.persona.id, w.persona.glyph ?? '', w.persona.title, w.persona.basis ?? '', w.dayMarks ?? '', w.litDays, todayStr)
    .run();
  const item = await db.prepare(`SELECT ${ALBUM_COLUMNS} FROM wrapped_album WHERE user_id = ? AND month = ?`).bind(uid, month).first();
  return c.json({ item });
});

/* ---------------- 导出 ---------------- */

app.get('/export', async (c) => {
  const year = /^\d{4}$/.test(c.req.query('year') ?? '') ? c.req.query('year')! : String(new Date().getFullYear());
  const { results } = await c.env.DB.prepare(
    `SELECT t.occurred_on AS date, t.type, c.name AS category, t.amount, t.note, u.nickname
     FROM transactions t JOIN categories c ON c.id = t.category_id JOIN users u ON u.id = t.user_id
     WHERE t.family_id = ?1 AND t.occurred_on >= ?2 AND t.occurred_on < ?3
       AND (t.user_id = ?4 OR u.visibility = 'details')
     ORDER BY t.occurred_on, t.id`,
  )
    .bind(c.get('fid'), `${year}-01-01`, `${Number(year) + 1}-01-01`, c.get('uid'))
    .all<{ date: string; type: string; category: string; amount: number; note: string; nickname: string }>();

  const lines = [
    '日期,类型,分类,金额,备注,记账人',
    ...results.map((r) =>
      [r.date, r.type === 'income' ? '收入' : '支出', csvCell(r.category), (r.amount / 100).toFixed(2), csvCell(r.note), csvCell(r.nickname)].join(','),
    ),
  ];
  return new Response('\uFEFF' + lines.join('\n'), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="bookkeeping-${year}.csv"`,
    },
  });
});

app.notFound((c) => c.json({ error: '接口不存在' }, 404));

export default app;
