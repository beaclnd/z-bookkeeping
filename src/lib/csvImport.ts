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
}

/** 优先按 UTF-8 解码，若出现乱码替换符则回退 GB18030（兼容 Windows Excel 导出的中文 CSV） */
export async function decodeCsvFile(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buf);
  if (!utf8.includes('\uFFFD')) return utf8.replace(/^\uFEFF/, '');
  try {
    return new TextDecoder('gb18030').decode(buf).replace(/^\uFEFF/, '');
  } catch {
    return utf8.replace(/^\uFEFF/, '');
  }
}

function detectDelimiter(headerLine: string): '\t' | ',' {
  const tabs = (headerLine.match(/\t/g) ?? []).length;
  const commas = (headerLine.match(/,/g) ?? []).length;
  return tabs >= commas && tabs > 0 ? '\t' : ',';
}

/** 支持 RFC-4180 引号转义的 CSV / TSV 解析 */
function parseTable(text: string, sep: '\t' | ','): string[][] {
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
  const m = s.match(/^(\d{4})\s*[年\-/.]\s*(\d{1,2})\s*[月\-/.]\s*(\d{1,2})日?/);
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
const NOTE_HEADERS = ['备注', '说明', '商品', '商品说明', 'note'];

function findCol(headers: string[], candidates: string[]): number {
  const normalized = headers.map((h) => h.trim().toLowerCase());
  for (const c of candidates) {
    const idx = normalized.indexOf(c.toLowerCase());
    if (idx !== -1) return idx;
  }
  return -1;
}

export function parseCsvText(text: string): CsvParseResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { rows: [], skipped: 0, errors: ['文件内容为空'], expenseCount: 0, expenseTotal: 0, incomeCount: 0, incomeTotal: 0 };
  }

  const firstLine = trimmed.split(/\r?\n/, 1)[0] ?? '';
  const sep = detectDelimiter(firstLine);
  const table = parseTable(trimmed, sep);
  if (table.length < 2) {
    return { rows: [], skipped: 0, errors: ['未找到可导入的数据行（需要包含表头与数据）'], expenseCount: 0, expenseTotal: 0, incomeCount: 0, incomeTotal: 0 };
  }

  const header = table[0];
  const dateIdx = findCol(header, DATE_HEADERS);
  const typeIdx = findCol(header, TYPE_HEADERS);
  const catIdx = findCol(header, CAT_HEADERS);
  const amountIdx = findCol(header, AMOUNT_HEADERS);
  const noteIdx = findCol(header, NOTE_HEADERS);

  if (dateIdx === -1 || typeIdx === -1 || catIdx === -1 || amountIdx === -1) {
    return {
      rows: [],
      skipped: 0,
      errors: ['表头缺少必要列，需包含：日期、收支类型（或类型）、类别（或分类）、金额'],
      expenseCount: 0,
      expenseTotal: 0,
      incomeCount: 0,
      incomeTotal: 0,
    };
  }

  const rows: ParsedImportRow[] = [];
  const errors: string[] = [];
  const seenCount = new Map<string, number>();
  let skipped = 0;
  let expenseCount = 0;
  let expenseTotal = 0;
  let incomeCount = 0;
  let incomeTotal = 0;

  for (let i = 1; i < table.length; i++) {
    const r = table[i];
    const lineNo = i + 1;
    const date = normalizeDate(r[dateIdx] ?? '');
    const type = normalizeType(r[typeIdx] ?? '');
    const amount = normalizeAmount(r[amountIdx] ?? '');
    const rawCat = (r[catIdx] ?? '').trim();
    const categoryName = [...(rawCat || '其他')].slice(0, 6).join('');
    const note = (noteIdx >= 0 ? r[noteIdx] ?? '' : '').trim().slice(0, 60);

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

  return { rows, skipped, errors, expenseCount, expenseTotal, incomeCount, incomeTotal };
}
