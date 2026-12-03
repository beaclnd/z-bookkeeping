/** 日期工具（不引入任何模块，便于 node --test 直接加载）；月度画报见 wrapped.ts */
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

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

export function shiftMonthStr(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function daysInMonthOf(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

