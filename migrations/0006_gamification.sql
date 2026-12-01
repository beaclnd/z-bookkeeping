-- 每日零支出「清风星」打卡记录（与 transactions 共同构成用户的点亮星火日历）
CREATE TABLE IF NOT EXISTS daily_checkins (
  user_id     INTEGER NOT NULL REFERENCES users(id),
  family_id   INTEGER NOT NULL REFERENCES families(id),
  occurred_on TEXT    NOT NULL, -- YYYY-MM-DD
  kind        TEXT    NOT NULL DEFAULT 'no_spend' CHECK (kind IN ('no_spend')),
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, occurred_on)
);
CREATE INDEX IF NOT EXISTS idx_checkins_family_date ON daily_checkins(family_id, occurred_on);

-- 已解锁「拾光图鉴」成就徽章（永久保留）
CREATE TABLE IF NOT EXISTS user_badges (
  user_id     INTEGER NOT NULL REFERENCES users(id),
  badge_id    TEXT    NOT NULL,
  unlocked_at TEXT    NOT NULL DEFAULT (datetime('now')),
  tx_id       INTEGER,
  PRIMARY KEY (user_id, badge_id)
);

-- 记录记账时的本地小时（0-23），用于准确判定「深夜食堂」「早八续命师」等时段彩蛋
ALTER TABLE transactions ADD COLUMN local_hour INTEGER;
