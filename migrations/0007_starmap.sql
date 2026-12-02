-- 「拾光星图」：取代旧的连签徽章。星的点亮状态由账本数据推导，首次同步时从历史记录推算并写入。

-- 已点亮的星（date 为达成日；source = live 实时点亮 / backfill 首次同步时从历史推算）
CREATE TABLE IF NOT EXISTS star_unlocks (
  user_id    INTEGER NOT NULL REFERENCES users(id),
  star_id    TEXT    NOT NULL,
  unlocked_on TEXT   NOT NULL, -- YYYY-MM-DD
  source     TEXT    NOT NULL DEFAULT 'live' CHECK (source IN ('live', 'backfill')),
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, star_id)
);

-- 星图相关的行为事件：周复盘（ref = 周一日期）、拆阅画报（ref = 月份）、首次推算完成（ref = ''）
CREATE TABLE IF NOT EXISTS starlight_events (
  user_id    INTEGER NOT NULL REFERENCES users(id),
  kind       TEXT    NOT NULL CHECK (kind IN ('review', 'wrapped', 'init')),
  ref        TEXT    NOT NULL DEFAULT '',
  occurred_on TEXT   NOT NULL, -- YYYY-MM-DD
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, kind, ref)
);

-- 旧版 12 枚徽章不再使用（新机制会从账本数据重新推算）
DROP TABLE IF EXISTS user_badges;
