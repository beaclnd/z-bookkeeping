-- 家庭
CREATE TABLE families (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  name           TEXT    NOT NULL,
  invite_code    TEXT    NOT NULL UNIQUE,
  monthly_budget INTEGER NOT NULL DEFAULT 0, -- 单位：分
  created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- 成员
CREATE TABLE users (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  family_id  INTEGER NOT NULL REFERENCES families(id),
  username   TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  nickname   TEXT    NOT NULL,
  password   TEXT    NOT NULL, -- pbkdf2$iterations$salt$hash
  color      TEXT    NOT NULL,
  role       TEXT    NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_users_family ON users(family_id);

-- 分类（家庭共享）
CREATE TABLE categories (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  family_id  INTEGER NOT NULL REFERENCES families(id),
  type       TEXT    NOT NULL CHECK (type IN ('expense', 'income')),
  name       TEXT    NOT NULL,
  icon       TEXT    NOT NULL,
  color      TEXT    NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  archived   INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_categories_family ON categories(family_id);

-- 账目
CREATE TABLE transactions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  family_id   INTEGER NOT NULL REFERENCES families(id),
  user_id     INTEGER NOT NULL REFERENCES users(id),
  category_id INTEGER NOT NULL REFERENCES categories(id),
  type        TEXT    NOT NULL CHECK (type IN ('expense', 'income')),
  amount      INTEGER NOT NULL CHECK (amount > 0), -- 单位：分
  note        TEXT    NOT NULL DEFAULT '',
  occurred_on TEXT    NOT NULL, -- YYYY-MM-DD
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_tx_family_date ON transactions(family_id, occurred_on);
CREATE INDEX idx_tx_user_date   ON transactions(user_id, occurred_on);
