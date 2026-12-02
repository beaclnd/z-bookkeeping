import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveToday } from './gamification.ts';

/** 把服务器时钟固定在某个 UTC 时刻 */
function at(iso: string, t: { mock: { timers: { enable: (o: { apis: ['Date']; now: number }) => void } } }) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(iso) });
}

test('采用客户端日期：与服务器 UTC 同一天', (t) => {
  at('2026-12-02T12:00:00Z', t);
  assert.equal(resolveToday('2026-12-02'), '2026-12-02');
});

test('跨时区：PST 傍晚时客户端比 UTC 晚一天', (t) => {
  // UTC 12-03 02:00 = PST 12-02 18:00
  at('2026-12-03T02:00:00Z', t);
  assert.equal(resolveToday('2026-12-02'), '2026-12-02');
});

test('跨时区：东京上午时客户端比 UTC 早一天', (t) => {
  // UTC 12-02 23:00 = 东京 12-03 08:00
  at('2026-12-02T23:00:00Z', t);
  assert.equal(resolveToday('2026-12-03'), '2026-12-03');
});

test('跨年边界：服务器已是新年，客户端仍在旧年最后一天', (t) => {
  at('2027-01-01T03:00:00Z', t);
  assert.equal(resolveToday('2026-12-31'), '2026-12-31');
});

test('跨年边界：服务器仍在旧年，客户端已是新年第一天', (t) => {
  at('2026-12-31T22:00:00Z', t);
  assert.equal(resolveToday('2027-01-01'), '2027-01-01');
});

test('设备时间错误：超出 ±1 天时退回服务器 UTC 日期', (t) => {
  at('2026-12-02T12:00:00Z', t);
  assert.equal(resolveToday('2026-12-04'), '2026-12-02');
  assert.equal(resolveToday('2026-11-30'), '2026-12-02');
  assert.equal(resolveToday('2025-12-02'), '2026-12-02');
});

test('缺失或格式非法时退回服务器 UTC 日期（不再假设东八区）', (t) => {
  // UTC 12-02 18:00 时东八区已是 12-03，结果应为 UTC 的 12-02
  at('2026-12-02T18:00:00Z', t);
  assert.equal(resolveToday(undefined), '2026-12-02');
  assert.equal(resolveToday(''), '2026-12-02');
  assert.equal(resolveToday('2026/12/02'), '2026-12-02');
  assert.equal(resolveToday('2026-13-40'), '2026-12-02');
  assert.equal(resolveToday('2026-12-02T00:00'), '2026-12-02');
});
