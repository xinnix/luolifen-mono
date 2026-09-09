-- ============================================================
-- 库存账实对齐修复（配合 commit 0825ea6 库存事务化改造）
-- ============================================================
-- 背景：改造前库存增减在事务提交后经 cool-midway 事件异步执行，事件处理器
-- 抛错即静默丢失（撤销不回冲、收货不入账等），造成 inventory_stock 账面与
-- item_code_code 实存码不一致。代码已在 0825ea6 根治（库存增减移入业务事务），
-- 本脚本一次性对齐全库历史账面。
--
-- 口径：currentStockQuantity 的正确值 = 实存在库码数
--   item_code_code 满足：
--     type='product'（箱码/套装码不计产品库存）
--     AND currentDealerId = 库存行.dealerId
--     AND transferStatus = 0   -- 在库（在途码出库时已扣发货方账面）
--     AND isDestroyed = 0      -- 销毁已扣账
--     AND isSold = 0           -- 售出已扣账
--     AND exceptionPending = 0 -- 收货异常挂起的码归属方已扣账，不属双方在库
--
-- 说明：
--   1. 不区分差异成因（正负差异统一对齐），统一对齐对任何丢失场景均收敛到一致
--   2. totalProductionQuantity（累计存量）不修改：回冲丢失本就不影响该字段
--   3. 每处修正写入 inventory_adjust 流水（operatorName='数据修复'），可追溯
--   4. 幂等：无差异时零行变更，可安全重复执行
--   5. productId 为 NULL 的在库脏码无法归属产品，不在修复范围（文末列出）
--
-- 执行方式：逐段执行。第 1 步人工核对差异清单 → 第 2 步事务内核对临时表
-- 内容无误后执行 COMMIT → 第 3 步验证归零。

-- ===== 第 1 步：执行前审计（只读，人工核对差异清单）=====
SELECT
  s.id            AS stock_id,
  s.dealerId      AS dealer_id,
  s.dealerName    AS dealer_name,
  s.productId     AS product_id,
  s.productName   AS product_name,
  s.currentStockQuantity                    AS ledger_qty,
  (SELECT COUNT(*) FROM item_code_code c
    WHERE c.currentDealerId = s.dealerId
      AND c.productId = s.productId
      AND c.type = 'product'
      AND c.transferStatus = 0
      AND c.isDestroyed = 0
      AND c.isSold = 0
      AND c.exceptionPending = 0)           AS actual_qty,
  s.currentStockQuantity -
  (SELECT COUNT(*) FROM item_code_code c
    WHERE c.currentDealerId = s.dealerId
      AND c.productId = s.productId
      AND c.type = 'product'
      AND c.transferStatus = 0
      AND c.isDestroyed = 0
      AND c.isSold = 0
      AND c.exceptionPending = 0)           AS diff
FROM inventory_stock s
HAVING diff <> 0
ORDER BY ABS(diff) DESC;

-- ===== 第 2 步：修复（事务内完成：快照 → 写流水 → 对齐账面）=====
START TRANSACTION;

-- 2.1 快照需要修正的行（修正前值 → 实存值）
CREATE TEMPORARY TABLE tmp_stock_repair AS
SELECT
  s.id            AS stock_id,
  s.dealerId      AS dealer_id,
  s.productId     AS product_id,
  s.productName   AS product_name,
  s.dealerName    AS dealer_name,
  s.currentStockQuantity                    AS before_qty,
  (SELECT COUNT(*) FROM item_code_code c
    WHERE c.currentDealerId = s.dealerId
      AND c.productId = s.productId
      AND c.type = 'product'
      AND c.transferStatus = 0
      AND c.isDestroyed = 0
      AND c.isSold = 0
      AND c.exceptionPending = 0)           AS after_qty
FROM inventory_stock s
WHERE s.currentStockQuantity <>
  (SELECT COUNT(*) FROM item_code_code c
    WHERE c.currentDealerId = s.dealerId
      AND c.productId = s.productId
      AND c.type = 'product'
      AND c.transferStatus = 0
      AND c.isDestroyed = 0
      AND c.isSold = 0
      AND c.exceptionPending = 0);

-- 2.2 写入库存变动流水（增加=入库 adjustType 1；减少=出库 adjustType 2）
INSERT INTO inventory_adjust (
  dealerId, productId, adjustType, adjustQuantity,
  beforeStockQuantity, afterStockQuantity,
  reason, operatorId, operatorName, createTime, updateTime
)
SELECT
  t.dealer_id,
  t.product_id,
  CASE WHEN t.after_qty > t.before_qty THEN 1 ELSE 2 END,
  ABS(t.after_qty - t.before_qty),
  t.before_qty,
  t.after_qty,
  '数据修复:库存账实对齐',
  0,
  '数据修复',
  NOW(),
  NOW()
FROM tmp_stock_repair t;

-- 2.3 对齐账面
UPDATE inventory_stock s
INNER JOIN tmp_stock_repair t ON t.stock_id = s.id
SET s.currentStockQuantity = t.after_qty;

-- 2.4 核对本次修正明细：确认行数与数值后再执行 COMMIT
SELECT * FROM tmp_stock_repair ORDER BY ABS(after_qty - before_qty) DESC;

-- 确认无误执行：
-- COMMIT;
-- 有异常执行：
-- ROLLBACK;

DROP TEMPORARY TABLE tmp_stock_repair;

-- ===== 第 3 步：执行后验证（COMMIT 后执行，应返回 0 行）=====
SELECT
  s.dealerId, s.dealerName, s.productId, s.productName,
  s.currentStockQuantity AS ledger_qty,
  (SELECT COUNT(*) FROM item_code_code c
    WHERE c.currentDealerId = s.dealerId
      AND c.productId = s.productId
      AND c.type = 'product'
      AND c.transferStatus = 0
      AND c.isDestroyed = 0
      AND c.isSold = 0
      AND c.exceptionPending = 0) AS actual_qty
FROM inventory_stock s
HAVING actual_qty <> ledger_qty;

-- ===== 附：productId 为 NULL 的在库脏码（无法归属产品，不进库存，需业务另行处理）=====
SELECT
  c.currentDealerId AS dealer_id,
  c.currentDealerName AS dealer_name,
  COUNT(*) AS code_count,
  GROUP_CONCAT(c.codeValue ORDER BY c.codeValue SEPARATOR ',') AS codes
FROM item_code_code c
WHERE c.type = 'product'
  AND c.productId IS NULL
  AND c.transferStatus = 0
  AND c.isDestroyed = 0
  AND c.isSold = 0
  AND c.exceptionPending = 0
  AND c.currentDealerId IS NOT NULL
GROUP BY c.currentDealerId, c.currentDealerName;
