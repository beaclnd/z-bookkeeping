const pad = (n: number) => String(n).padStart(2, '0');

export const toDateStr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toDateStr(new Date());
export const thisMonth = () => today().slice(0, 7);

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number);
  return `${y}年${m}月`;
}

export function daysInMonth(month: string) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function dayLabel(date: string) {
  const t = today();
  const y = toDateStr(new Date(Date.now() - 86400000));
  const [, m, d] = date.split('-').map(Number);
  const w = WEEK[new Date(date + 'T00:00:00').getDay()];
  if (date === t) return `今天 · ${w}`;
  if (date === y) return `昨天 · ${w}`;
  return `${m}月${d}日 · ${w}`;
}

export function shortDay(date: string) {
  if (date === today()) return '今天';
  if (date === toDateStr(new Date(Date.now() - 86400000))) return '昨天';
  const [, m, d] = date.split('-').map(Number);
  return `${m}月${d}日`;
}

/** 分 -> "1,234.50" */
export function money(cents: number, opts: { decimals?: boolean } = {}) {
  const { decimals = true } = opts;
  return (cents / 100).toLocaleString('zh-CN', {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  });
}

/** 紧凑金额：12.3万 */
export function compactMoney(cents: number) {
  const y = cents / 100;
  if (Math.abs(y) >= 10000) return (y / 10000).toFixed(y >= 100000 ? 0 : 1) + '万';
  return Math.round(y).toLocaleString('zh-CN');
}

/** 按时段问候（index.html 静态壳内联脚本有同一份逻辑，二者须保持一致：开场问候会飞落到首页标题位置） */
export function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 6) return '夜深了';
  if (h < 11) return '早上好';
  if (h < 14) return '中午好';
  if (h < 18) return '下午好';
  return '晚上好';
}
