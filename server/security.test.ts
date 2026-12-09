import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passwordProblem, csvCell, crossSiteWrite, legacyTokenAcceptable, LEGACY_ISSUED_BEFORE, LEGACY_TOKEN_AGE } from './security.ts';

test('密码：长度 8-64', () => {
  assert.match(passwordProblem('Ab3$xyz')!, /8-64/);
  assert.match(passwordProblem('a'.repeat(65))!, /8-64/);
  assert.equal(passwordProblem('晚风吹过2026年'), null);
  assert.equal(passwordProblem('k7#Lp2qZ'), null);
});

test('密码：拦截常见弱密码', () => {
  for (const pw of ['password', 'PASSWORD1', '12345678', '87654321', 'abcdefgh', '88888888', 'abababab', '123123123', 'woaini1314', 'qwertyuiop']) {
    assert.match(passwordProblem(pw)!, /太常见/, pw);
  }
});

test('密码：不能与用户名相同', () => {
  assert.match(passwordProblem('zhangsan99', 'ZhangSan99')!, /太常见/);
  assert.equal(passwordProblem('zhangsan99', 'lisi'), null);
});

test('CSV：公式开头加单引号，特殊字符加引号', () => {
  assert.equal(csvCell('午饭'), '午饭');
  assert.equal(csvCell('=1+1'), "'=1+1");
  assert.equal(csvCell('+86 电话'), "'+86 电话");
  assert.equal(csvCell('-5'), "'-5");
  assert.equal(csvCell('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(csvCell('=HYPERLINK("http://x","点我")'), `"'=HYPERLINK(""http://x"",""点我"")"`);
  assert.equal(csvCell('a,b'), '"a,b"');
});

test('来源校验：只放行同源写请求', () => {
  const url = 'https://bookkeeping.example.com/api/transactions';
  assert.equal(crossSiteWrite('GET', url, 'cross-site'), false);
  assert.equal(crossSiteWrite('POST', url, 'same-origin'), false);
  assert.equal(crossSiteWrite('POST', url, 'same-site'), true);
  assert.equal(crossSiteWrite('DELETE', url, 'cross-site'), true);
  assert.equal(crossSiteWrite('POST', url, undefined, 'https://bookkeeping.example.com'), false);
  assert.equal(crossSiteWrite('POST', url, undefined, 'https://evil.example.com'), true);
  assert.equal(crossSiteWrite('POST', url, undefined, 'null'), true);
  assert.equal(crossSiteWrite('POST', url), false);
});

test('旧令牌：只接受会话版上线前签发、且晚于作废时间的', () => {
  const expOf = (issuedAt: number) => issuedAt + LEGACY_TOKEN_AGE;
  const before = LEGACY_ISSUED_BEFORE - 3600;
  assert.equal(legacyTokenAcceptable(expOf(before), 0), true);
  assert.equal(legacyTokenAcceptable(expOf(LEGACY_ISSUED_BEFORE), 0), true);
  // 声称在上线后签发：伪造
  assert.equal(legacyTokenAcceptable(expOf(LEGACY_ISSUED_BEFORE + 1), 0), false);
  assert.equal(legacyTokenAcceptable(expOf(Math.floor(Date.now() / 1000)), 0), false);
  // 改过密码 / 统一作废之后签发之前的：拒绝
  assert.equal(legacyTokenAcceptable(expOf(before), before + 1), false);
  assert.equal(legacyTokenAcceptable('abc', 0), false);
  assert.equal(legacyTokenAcceptable(undefined, 0), false);
});
