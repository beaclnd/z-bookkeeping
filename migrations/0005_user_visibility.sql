-- 成员隐私级别：details = 公开明细，total = 仅公开总额，private = 完全私密（明细与总额均不公开）
ALTER TABLE users ADD COLUMN visibility TEXT NOT NULL DEFAULT 'details'
  CHECK (visibility IN ('details', 'total', 'private'));
UPDATE users SET visibility = CASE WHEN share_details = 0 THEN 'total' ELSE 'details' END;
