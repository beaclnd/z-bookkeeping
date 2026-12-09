-- 成员管理：用邀请码注册后需户主同意才能加入；邀请码 7 天有效；户主可移出成员，成员可自己退出家庭。

-- active = 正式成员；pending = 已用邀请码注册、等待户主同意（看不到任何家庭数据，7 天未处理自动作废）
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending'));
-- 被移出 / 自己退出家庭后的一次性说明（JSON：kind、原家庭名、搬走的账目数），看过后清空
ALTER TABLE users ADD COLUMN left_family_note TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_users_family_status ON users(family_id, status);

-- 邀请码到期时间（unix 秒）。已有的邀请码从上线当天起算 7 天
ALTER TABLE families ADD COLUMN invite_expires_at INTEGER NOT NULL DEFAULT 0;
UPDATE families SET invite_expires_at = CAST(strftime('%s', 'now') AS INTEGER) + 7 * 24 * 60 * 60;
