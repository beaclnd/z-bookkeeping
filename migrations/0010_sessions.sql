-- 登录会话：每次登录一行，令牌里只带会话 id。退出登录删掉本行即刻作废；改密码删掉该账号的其他会话。
-- 闲置超过 30 天自动过期，使用中每天顺延一次。
CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT    PRIMARY KEY, -- 128 位随机 id（hex）
  user_id    INTEGER NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL, -- unix 秒
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

-- 旧版令牌（不带会话 id）签发时间早于此值即拒绝：改密码时写入当前时间，让升级前签发的旧令牌一并失效
ALTER TABLE users ADD COLUMN tokens_valid_after INTEGER NOT NULL DEFAULT 0;
