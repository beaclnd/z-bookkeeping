const enc = new TextEncoder();
// Cloudflare Workers 的 PBKDF2 上限为 100000 次迭代
const ITERATIONS = 100_000;

const toHex = (buf: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

const fromHex = (hex: string) =>
  new Uint8Array(hex.match(/.{2}/g)!.map((h) => parseInt(h, 16)));

async function derive(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256);
  return toHex(bits);
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${toHex(salt)}$${hash}`;
}

export function safeEqual(a: string, b: string) {
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  let diff = ba.length ^ bb.length;
  const len = Math.max(ba.length, bb.length);
  for (let i = 0; i < len; i++) diff |= (ba[i] ?? 0) ^ (bb[i] ?? 0);
  return diff === 0;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, iter, salt, hash] = stored.split('$');
  if (scheme !== 'pbkdf2' || !salt || !hash) return false;
  const actual = await derive(password, fromHex(salt), Number(iter));
  return safeEqual(actual, hash);
}

/** 128 位随机 id（hex），用作会话 id */
export function randomId() {
  return toHex(crypto.getRandomValues(new Uint8Array(16)));
}

/** 用户不存在时也跑一遍同样代价的哈希，避免靠响应快慢探测用户名是否存在 */
const DUMMY_HASH = `pbkdf2$${ITERATIONS}$${'0'.repeat(32)}$${'0'.repeat(64)}`;
export async function burnPasswordCheck(password: string) {
  await verifyPassword(password, DUMMY_HASH);
}

const CODE_ALPHABET ='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function randomCode(len = 6) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}
