-- 退货记录按积分池回收分项（购买/销售）
-- 说明: dev 环境由 synchronize 自动建表/同步；本文件供生产库手动执行。
-- 前置: add_sold_records_ledger.sql 已执行、inventory_return_records 已存在。

-- 1. 加两列
ALTER TABLE `inventory_return_records`
  ADD COLUMN `reclaimedPurchasePoints` INT NOT NULL DEFAULT 0 COMMENT '回收购买积分' AFTER `reclaimedPointsTotal`,
  ADD COLUMN `reclaimedSalePoints` INT NOT NULL DEFAULT 0 COMMENT '回收销售积分' AFTER `reclaimedPurchasePoints`;

-- 2. 回填存量退货记录：RETURN 负流水的 orderNum 与退货单号一致，按池拆回收量
UPDATE inventory_return_records r
LEFT JOIN (
  SELECT orderNum,
    SUM(CASE WHEN pool = 0 THEN -points ELSE 0 END) AS p0,
    SUM(CASE WHEN pool = 1 THEN -points ELSE 0 END) AS p1
  FROM user_account_record
  WHERE source = 'RETURN' AND points < 0
  GROUP BY orderNum
) rec ON rec.orderNum = r.returnOrderNumber
SET r.reclaimedPurchasePoints = COALESCE(rec.p0, 0),
    r.reclaimedSalePoints = COALESCE(rec.p1, 0);