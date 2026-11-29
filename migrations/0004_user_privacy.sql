-- 成员明细可见性：1 = 向家人公开明细（默认），0 = 仅公开收支总额
ALTER TABLE users ADD COLUMN share_details INTEGER NOT NULL DEFAULT 1;
