export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE';

const TIMEOUT_MS = 10_000;

/** index.html 在解析阶段提前发起的会话校验（与 JS 下载并行），首次 GET /auth/session 直接复用，且仅用一次 */
function takeBootRequest(path: string, method: Method): Promise<Response> | undefined {
  if (method !== 'GET' || path !== '/auth/session') return undefined;
  const boot = (window as Window & { __zbBoot?: { session?: Promise<Response> } }).__zbBoot;
  const pending = boot?.session;
  if (boot) boot.session = undefined;
  return pending;
}

export async function api<T = unknown>(path: string, method: Method = 'GET', body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    const prefetched = takeBootRequest(path, method);
    res = await (prefetched ??
      fetch('/api' + path, {
        method,
        credentials: 'same-origin',
        signal: controller.signal,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      }));
  } catch {
    throw new ApiError('网络不太好，请稍后重试', 0);
  } finally {
    window.clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('zb:unauthorized'));
    throw new ApiError((data as { error?: string }).error || '请求失败', res.status);
  }
  return data as T;
}
