-- 拾光星图第三期：静心模式、极光主题、拾光签
-- 静心模式与当前极光主题跟随账号（多设备同步）
ALTER TABLE users ADD COLUMN calm_mode INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN aurora TEXT NOT NULL DEFAULT '';

-- 拾光签：幸运流星赠送的生活短句卡片（每张只收藏一次，不影响任何进度）
CREATE TABLE IF NOT EXISTS fortune_cards (
  user_id INTEGER NOT NULL REFERENCES users(id),
  card_id TEXT    NOT NULL,
  got_on  TEXT    NOT NULL, -- YYYY-MM-DD
  PRIMARY KEY (user_id, card_id)
);
CREATE INDEX IF NOT EXISTS idx_fortune_cards_user_day ON fortune_cards (user_id, got_on);
