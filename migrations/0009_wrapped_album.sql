-- 拾光长卷：画报册（每个账号每月收藏一张藏书票，记录当月称号与每日刻记，供「我的 · 画报册」年轮展示）
CREATE TABLE IF NOT EXISTS wrapped_album (
  user_id      INTEGER NOT NULL REFERENCES users(id),
  month        TEXT    NOT NULL, -- YYYY-MM
  scope_user   INTEGER NOT NULL DEFAULT 0, -- 收藏时画报的范围：0 = 全家，其余为成员 id
  scope_label  TEXT    NOT NULL DEFAULT '',
  persona_id   TEXT    NOT NULL,
  glyph        TEXT    NOT NULL DEFAULT '',
  title        TEXT    NOT NULL,
  basis        TEXT    NOT NULL DEFAULT '',
  day_marks    TEXT    NOT NULL DEFAULT '', -- 每天一个字符：1–9 = 记了几笔，b = 清风日，. = 未点亮
  lit_days     INTEGER NOT NULL DEFAULT 0,
  collected_on TEXT    NOT NULL, -- YYYY-MM-DD
  PRIMARY KEY (user_id, month)
);
