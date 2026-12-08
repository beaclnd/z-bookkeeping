import type { TxType } from '../types';

export interface ParsedImportRow {
  date: string; // YYYY-MM-DD
  type: TxType;
  categoryName: string;
  amount: number; // 分
  note: string;
  clientId: string;
}

export interface CsvParseResult {
  rows: ParsedImportRow[];
  skipped: number;
  errors: string[];
  expenseCount: number;
  expenseTotal: number;
  incomeCount: number;
  incomeTotal: number;
  mergedAliases: Record<string, string>;
}

/** 常见外部记账软件分类 → 本应用预设分类的同义映射（避免生成含义重复的分类） */
export const CATEGORY_SYNONYMS: Record<string, string> = {
  蔬菜: '买菜',
  买菜食材: '买菜',
  食材: '买菜',
  亲友: '人情',
  礼物: '人情',
  礼金: '人情',
  红包支出: '人情',
  外卖: '餐饮',
  早餐: '餐饮',
  午餐: '餐饮',
  晚餐: '餐饮',
  奶茶: '饮品',
  咖啡: '饮品',
  饮料: '饮品',
  房租: '住房',
  物业: '住房',
  电费: '水电',
  水费: '水电',
  燃气: '水电',
  水电煤: '水电',
  话费: '通讯',
  网费: '通讯',
  书籍: '教育',
  学习: '教育',
  孩子: '育儿',
  母婴: '育儿',
  加油: '汽车',
  停车: '汽车',
};

/**
 * 强兼容中文 CSV / TSV 解码：
 * 1. 检测 UTF-16LE / UTF-16BE / UTF-8 BOM
 * 2. 兼容无 BOM 的 UTF-16LE（检测高比例 0x00 字节）
 * 3. 严格 UTF-8 失败时自动回退 GB18030 / GBK（兼容 Windows Excel / 鲨鱼记账等导出）
 */
export async function decodeCsvFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.length === 0) return '';

  const clean = (s: string) => s.replace(/^\uFEFF/, '').replace(/[\u200B-\u200D\uFEFF]/g, '');

  // BOM 检测
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return clean(new TextDecoder('utf-16le').decode(bytes));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return clean(new TextDecoder('utf-16be').decode(bytes));
  }
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return clean(new TextDecoder('utf-8').decode(bytes));
  }

  // 无 BOM 的 UTF-16LE 检测（前 100 字节中大量 0x00）
  const sampleLen = Math.min(bytes.length, 100);
  let zeroCount = 0;
  for (let i = 0; i < sampleLen; i++) if (bytes[i] === 0) zeroCount++;
  if (sampleLen >= 8 && zeroCount / sampleLen > 0.25) {
    try {
      return clean(new TextDecoder('utf-16le').decode(bytes));
    } catch {
      /* fallback below */
    }
  }

  // 严格 UTF-8
  try {
    return clean(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    // 非 UTF-8，回退 GB18030 / GBK
    for (const enc of ['gb18030', 'gbk']) {
      try {
        return clean(new TextDecoder(enc).decode(bytes));
      } catch {
        /* try next */
      }
    }
    return clean(new TextDecoder('utf-8', { fatal: false }).decode(bytes));
  }
}

type Sep = '\t' | ',' | ';' | '，';

/** 支持 RFC-4180 引号转义的分隔表解析 */
function parseTable(text: string, sep: Sep): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field === '') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field.trim());
  if (row.some((cell) => cell !== '')) rows.push(row);
  return rows;
}

/** 支持：2026年02月01日、2026年2月1日、2026-02-01、2026/2/1、2026.02.01（可带时间后缀） */
function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  const m = s.match(/(\d{4})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})日?/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (y < 1970 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function normalizeType(raw: string): TxType | null {
  const s = raw.trim().toLowerCase();
  if (s === '支出' || s === 'expense' || s === '支') return 'expense';
  if (s === '收入' || s === 'income' || s === '收') return 'income';
  return null;
}

function normalizeAmount(raw: string): number | null {
  const cleaned = raw.replace(/[¥￥,\s]/g, '').replace(/元$/, '');
  if (!cleaned) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n === 0) return null;
  const cents = Math.round(Math.abs(n) * 100);
  if (cents <= 0 || cents > 100_000_000_00) return null;
  return cents;
}

/** 轻量稳定 64-bit 哈希（同步生成幂等 clientId，防止同一文件重复导入） */
function fnv64Hex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

const DATE_HEADERS = ['日期', '时间', '交易时间', '记账日期', 'date'];
const TYPE_HEADERS = ['收支类型', '类型', '收/支', '收支', 'type'];
const CAT_HEADERS = ['类别', '分类', '交易分类', '类目', 'category'];
const AMOUNT_HEADERS = ['金额', '金额(元)', '金额（元）', 'amount'];
/** 本应用导出时会给 = + - @ 开头的单元格加一个单引号防公式注入，导回来时去掉 */
const unescapeCell = (s: string) => s.replace(/^'(?=[=+\-@])/, '');

const NOTE_HEADERS = ['备注', '说明', '商品', '商品说明', 'note'];

function cleanHeader(h: string): string {
  return h
    .replace(/^["'\uFEFF\s\u00A0]+|["'\s\u00A0]+$/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

function findCol(headers: string[], candidates: string[]): number {
  const normalized = headers.map(cleanHeader);
  for (const c of candidates) {
    const target = c.toLowerCase();
    const idx = normalized.indexOf(target);
    if (idx !== -1) return idx;
  }
  // 次级包含匹配（如 "交易日期"、"收支类型(必填)"、"金额(¥)"）
  for (const c of candidates) {
    const target = c.toLowerCase();
    const idx = normalized.findIndex((h) => h.includes(target));
    if (idx !== -1) return idx;
  }
  return -1;
}

interface MatchedHeader {
  table: string[][];
  headerRowIdx: number;
  dateIdx: number;
  typeIdx: number;
  catIdx: number;
  amountIdx: number;
  noteIdx: number;
}

function findHeader(text: string): MatchedHeader | null {
  const candidates: Sep[] = ['\t', ',', ';', '，'];
  for (const sep of candidates) {
    const table = parseTable(text, sep);
    const maxScan = Math.min(table.length, 25);
    for (let i = 0; i < maxScan; i++) {
      const header = table[i];
      if (header.length < 4) continue;
      const dateIdx = findCol(header, DATE_HEADERS);
      const typeIdx = findCol(header, TYPE_HEADERS);
      const catIdx = findCol(header, CAT_HEADERS);
      const amountIdx = findCol(header, AMOUNT_HEADERS);
      if (dateIdx !== -1 && typeIdx !== -1 && catIdx !== -1 && amountIdx !== -1) {
        const noteIdx = findCol(header, NOTE_HEADERS);
        return { table, headerRowIdx: i, dateIdx, typeIdx, catIdx, amountIdx, noteIdx };
      }
    }
  }
  return null;
}

export function parseCsvText(
  rawText: string,
  opts: { mergeSynonyms?: boolean; existingNames?: Set<string> } = {},
): CsvParseResult {
  const { mergeSynonyms = true, existingNames } = opts;
  const text = rawText.replace(/^\uFEFF/, '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!text) {
    return { rows: [], skipped: 0, errors: ['文件内容为空'], expenseCount: 0, expenseTotal: 0, incomeCount: 0, incomeTotal: 0, mergedAliases: {} };
  }

  const matched = findHeader(text);
  if (!matched) {
    const firstLine = (text.split(/\r?\n/, 1)[0] ?? '').slice(0, 60);
    return {
      rows: [],
      skipped: 0,
      errors: [
        `未识别到有效表头（需包含：日期、收支类型/类型、类别/分类、金额）。检测到首行：${firstLine || '空'}`,
      ],
      expenseCount: 0,
      expenseTotal: 0,
      incomeCount: 0,
      incomeTotal: 0,
      mergedAliases: {},
    };
  }

  const { table, headerRowIdx, dateIdx, typeIdx, catIdx, amountIdx, noteIdx } = matched;
  if (table.length <= headerRowIdx + 1) {
    return { rows: [], skipped: 0, errors: ['表头下方没有可导入的数据行'], expenseCount: 0, expenseTotal: 0, incomeCount: 0, incomeTotal: 0, mergedAliases: {} };
  }

  const rows: ParsedImportRow[] = [];
  const errors: string[] = [];
  const seenCount = new Map<string, number>();
  const mergedAliases: Record<string, string> = {};
  let skipped = 0;
  let expenseCount = 0;
  let expenseTotal = 0;
  let incomeCount = 0;
  let incomeTotal = 0;

  for (let i = headerRowIdx + 1; i < table.length; i++) {
    const r = table[i];
    const lineNo = i + 1;
    const date = normalizeDate(r[dateIdx] ?? '');
    const type = normalizeType(r[typeIdx] ?? '');
    const amount = normalizeAmount(r[amountIdx] ?? '');
    const rawCat = unescapeCell((r[catIdx] ?? '').trim());
    let categoryName = [...(rawCat || '其他')].slice(0, 6).join('');
    if (mergeSynonyms && type === 'expense') {
      const mapped = CATEGORY_SYNONYMS[categoryName];
      if (mapped && (!existingNames || existingNames.has(`expense:${mapped}`))) {
        mergedAliases[categoryName] = mapped;
        categoryName = mapped;
      }
    }
    const note = unescapeCell((noteIdx >= 0 ? r[noteIdx] ?? '' : '').trim()).slice(0, 60);

    if (!date || !type || !amount) {
      skipped++;
      if (errors.length < 5) {
        const reason = !date ? '日期格式不支持' : !type ? `非收支类型「${r[typeIdx] ?? ''}」` : '金额无效';
        errors.push(`第 ${lineNo} 行已跳过：${reason}`);
      }
      continue;
    }

    const sig = `${date}|${type}|${categoryName}|${amount}|${note}`;
    const occ = seenCount.get(sig) ?? 0;
    seenCount.set(sig, occ + 1);
    const clientId = `csv-${fnv64Hex(`${sig}|${occ}`)}`;

    rows.push({ date, type, categoryName, amount, note, clientId });
    if (type === 'expense') {
      expenseCount++;
      expenseTotal += amount;
    } else {
      incomeCount++;
      incomeTotal += amount;
    }
  }

  return { rows, skipped, errors, expenseCount, expenseTotal, incomeCount, incomeTotal, mergedAliases };
}
