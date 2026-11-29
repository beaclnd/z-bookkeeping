-- 离线同步幂等去重键（同一家庭内同一 client_id 只会入账一次）
ALTER TABLE transactions ADD COLUMN client_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_tx_family_client_id
  ON transactions(family_id, client_id)
  WHERE client_id IS NOT NULL;
