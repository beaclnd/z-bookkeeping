import type {
  AnnualStats,
  Category,
  AlbumItem,
  MonthlyWrappedData,
  Session,
  StarmapData,
  Stats,
  TransactionsResponse,
  TxType,
} from '../types';

export interface PendingTx {
  clientId: string;
  familyId: number;
  userId: number;
  type: TxType;
  amount: number;
  categoryId: number;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  note: string;
  date: string;
  localHour?: number;
  createdAt: number;
}

const PREFIX = 'zb:v1:';
const SESSION_KEY = `${PREFIX}session`;
const CATS_KEY = `${PREFIX}categories`;
const QUEUE_KEY = `${PREFIX}pending_txs`;
const NOTES_KEY = `${PREFIX}note_history`;
const STARMAP_KEY = `${PREFIX}starmap1`;
const STAR_FLAG_PREFIX = `${PREFIX}starflag:`;
// wrapped3：拾光长卷新增每日刻记 / 光谱 / 同频星期，旧缓存不再沿用
const WRAPPED_PREFIX = `${PREFIX}wrapped3:`;
const ALBUM_PREFIX = `${PREFIX}album:`;
const WRAPPED_SEEN_PREFIX = `${PREFIX}wrapped_seen:`;
const TX_PREFIX = `${PREFIX}tx2:`;
const STATS_PREFIX = `${PREFIX}stats2:`;
const ANNUAL_PREFIX = `${PREFIX}annual1:`;

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore storage quota or private mode errors */
  }
}

export function genClientId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const readCachedSession = () => readJson<Session>(SESSION_KEY);
export const cacheSession = (s: Session) => writeJson(SESSION_KEY, s);

export const readCachedCategories = () => readJson<Category[]>(CATS_KEY) ?? [];
export const cacheCategories = (c: Category[]) => writeJson(CATS_KEY, c);

export const readCachedTransactions = (month: string, userId: number) =>
  readJson<TransactionsResponse>(`${TX_PREFIX}${month}:${userId}`);
export const cacheTransactions = (month: string, userId: number, data: TransactionsResponse) =>
  writeJson(`${TX_PREFIX}${month}:${userId}`, data);

export const readCachedStats = (month: string, type: TxType, userId: number) =>
  readJson<Stats>(`${STATS_PREFIX}${month}:${type}:${userId}`);
export const cacheStats = (month: string, type: TxType, userId: number, data: Stats) =>
  writeJson(`${STATS_PREFIX}${month}:${type}:${userId}`, data);

export const readCachedAnnualStats = (year: number, type: TxType, userId: number) =>
  readJson<AnnualStats>(`${ANNUAL_PREFIX}${year}:${type}:${userId}`);
export const cacheAnnualStats = (year: number, type: TxType, userId: number, data: AnnualStats) =>
  writeJson(`${ANNUAL_PREFIX}${year}:${type}:${userId}`, data);

export const readPendingTxs = () => readJson<PendingTx[]>(QUEUE_KEY) ?? [];
export const writePendingTxs = (list: PendingTx[]) => writeJson(QUEUE_KEY, list);

export type NoteHistoryMap = Record<number, string[]>;
export const readCachedNoteHistory = () => readJson<NoteHistoryMap>(NOTES_KEY) ?? {};
export const cacheNoteHistory = (m: NoteHistoryMap) => writeJson(NOTES_KEY, m);

export const readCachedStarmap = () => readJson<StarmapData>(STARMAP_KEY);
export const cacheStarmap = (s: StarmapData) => writeJson(STARMAP_KEY, s);
/** 星图一次性提示的已读标记（清风日询问 / 首次推算通知等），随退出登录一并清除 */
export const hasStarFlag = (key: string) => Boolean(readJson<number>(`${STAR_FLAG_PREFIX}${key}`));
export const setStarFlag = (key: string) => writeJson(`${STAR_FLAG_PREFIX}${key}`, 1);
/** 从过往记录中回溯点亮、尚未告知的星数（跨刷新保留，首页通知关闭后清零） */
export const readBackfillPending = () => readJson<number>(`${STAR_FLAG_PREFIX}backfill-pending`) ?? 0;
export const writeBackfillPending = (n: number) => writeJson(`${STAR_FLAG_PREFIX}backfill-pending`, n);

export const readCachedWrapped = (month: string, userId: number) =>
  readJson<MonthlyWrappedData>(`${WRAPPED_PREFIX}${month}:${userId}`);
export const cacheWrapped = (month: string, userId: number, data: MonthlyWrappedData) =>
  writeJson(`${WRAPPED_PREFIX}${month}:${userId}`, data);

/** 画报册（按账号缓存，「我的」页入口秒出数量） */
export const readCachedAlbum = (userId: number) => readJson<AlbumItem[]>(`${ALBUM_PREFIX}${userId}`);
export const cacheAlbum = (userId: number, items: AlbumItem[]) => writeJson(`${ALBUM_PREFIX}${userId}`, items);

export const isWrappedDismissed = (month: string) => Boolean(readJson<number>(`${WRAPPED_SEEN_PREFIX}${month}`));
export const markWrappedDismissed = (month: string) => writeJson(`${WRAPPED_SEEN_PREFIX}${month}`, 1);

export function clearUserCaches() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX)) keys.push(k);
    }
    for (const k of keys) localStorage.removeItem(k);
  } catch {
    /* ignore */
  }
}
