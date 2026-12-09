/** 与框架无关的安全小工具：密码强度、CSV 单元格转义、请求来源判断（便于单元测试） */

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 64;

/** 常见弱密码（小写比较）。只收 8 位及以上的，更短的已被长度规则挡住 */
const WEAK_PASSWORDS = new Set([
  'password', 'password1', 'password123', 'passw0rd', 'p@ssw0rd', 'iloveyou', 'sunshine', 'princess',
  'football', 'baseball', 'superman', 'whatever', 'trustno1', 'welcome1', 'admin123', 'administrator',
  'qwertyui', 'qwertyuiop', 'asdfghjk', 'asdfghjkl', 'zxcvbnm1', '1qaz2wsx', 'qazwsxedc', '1q2w3e4r',
  '1q2w3e4r5t', 'q1w2e3r4', 'a1b2c3d4', 'abcd1234', 'abc12345', 'abcdefgh', 'aa123456', 'a12345678',
  'woaini1314', 'woaini520', 'iloveyou1', '5201314520', '52013145', '13145200', 'woainima',
  'qq123456', 'qq111111', 'zz123456', 'wang1234', 'zhang123', 'li123456', 'baobao123',
  '11223344', '12341234', '12344321', '123123123', '147258369', '159357456', '123qweasd', 'qweasdzxc',
  '1234qwer', 'qwer1234', 'asdf1234', 'zxcv1234', '88888888', '66666666', '1234567890', '0987654321',
]);

/** 整串都是递增 / 递减的连续数字或字母，如 12345678、87654321、abcdefgh */
function isSequential(s: string) {
  if (s.length < 4) return false;
  const codes = [...s.toLowerCase()].map((ch) => ch.charCodeAt(0));
  const step = codes[1] - codes[0];
  if (step !== 1 && step !== -1) return false;
  return codes.every((c, i) => i === 0 || c - codes[i - 1] === step);
}

/** 返回错误提示；通过返回 null */
export function passwordProblem(password: string, username = '', label = '密码'): string | null {
  if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
    return `${label}长度需在 ${PASSWORD_MIN}-${PASSWORD_MAX} 位之间`;
  }
  const lower = password.toLowerCase();
  if (
    WEAK_PASSWORDS.has(lower) ||
    /^(.)\1+$/.test(password) || // 全是同一个字符
    /^(..?.?)\1+$/.test(password) || // 两三个字符反复，如 abababab、123123123
    isSequential(password) ||
    (username && lower === username.toLowerCase())
  ) {
    return `${label}太常见，容易被猜到，请换一个`;
  }
  return null;
}

/**
 * CSV 单元格：以 = + - @ 制表符 回车 开头的内容在 Excel / WPS 里会被当成公式执行（可构造钓鱼链接），
 * 前面加一个单引号让它按文本显示；含逗号、引号、换行的再整体加引号。
 */
export function csvCell(s: string) {
  const v = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * 写操作的来源校验。SameSite=Lax 挡不住同一主域下其他子域（浏览器视为「同站」）发起的请求，
 * 所以只放行同源：优先看 Sec-Fetch-Site，老浏览器没有时退回比对 Origin；两者都没有（非浏览器客户端）放行。
 */
export function crossSiteWrite(method: string, url: string, secFetchSite?: string, origin?: string) {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return false;
  if (secFetchSite) return secFetchSite !== 'same-origin' && secFetchSite !== 'none';
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(url).host;
  } catch {
    return true;
  }
}

/** 升级前签发的旧令牌（不带会话 id）有效期 30 天，签发时间 = exp - 30 天 */
export const LEGACY_TOKEN_AGE = 60 * 60 * 24 * 30;
/**
 * 会话版于 2026-12-09 00:30 UTC 上线，之后不再签发旧令牌（留半小时余量）。
 * 声称在此之后签发的旧令牌一定是伪造的；真实的旧令牌最晚 2027-01-08 01:00 UTC 过期，过后这条兼容通道自动关闭。
 */
export const LEGACY_ISSUED_BEFORE = Date.UTC(2026, 11, 9, 1, 0, 0) / 1000;

/** 旧令牌是否还能换成新会话：签发于上线之前，且晚于该账号最近一次改密码 / 统一作废的时间 */
export function legacyTokenAcceptable(exp: unknown, validAfter: number) {
  const e = Number(exp);
  if (!Number.isFinite(e)) return false;
  const issuedAt = e - LEGACY_TOKEN_AGE;
  return issuedAt <= LEGACY_ISSUED_BEFORE && issuedAt >= validAfter;
}
