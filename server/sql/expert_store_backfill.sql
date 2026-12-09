-- =====================================================================
-- user_expert.storeId 存量回填(add-role-aware-staff-today §2.2)
--
-- 用途:为存量美容师档案回填「所属门店ID」(dealer_dealer.id,isStore=1)。
-- 规则(design §6):
--   1. 幂等加列:列不存在才 ALTER,可重复执行;
--   2. 按 storeName 精确匹配 isStore=1 的门店,兼容两种存量格式:
--      纯门店名(name)与「门店名-门店编号」(CONCAT(name,'-',dealerCode),导入/同步写入的规范格式);
--   3. 同名多匹配不自动猜:storeName 命中多行门店的保持 NULL,
--      由末尾核对查询列出,走管理端人工指认;
--   4. 只补空不覆盖:storeId 已有值的行不动。
--
-- 执行方式:在目标库逐段执行(MySQL 8);演练记录见交付报告。
-- =====================================================================

-- ---------- 段 1:幂等加列 ----------
SET @ddl = IF(
  (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'user_expert'
      AND column_name = 'storeId'
  ) = 0,
  'ALTER TABLE `user_expert` ADD COLUMN `storeId` int NULL COMMENT ''所属门店ID(dealer_dealer.id,isStore=1)'', ADD INDEX `idx_user_expert_store_id` (`storeId`)',
  'SELECT ''storeId 列已存在,跳过加列'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------- 段 2:回填(唯一匹配才写,多匹配不猜) ----------
-- 派生表按 expert 分组计数,HAVING COUNT(*)=1 只保留唯一命中行
-- (兼容 ONLY_FULL_GROUP_BY;MIN(d.id) 在唯一命中时即该行门店 id)
UPDATE user_expert e
JOIN (
  SELECT
    e2.id AS expertId,
    MIN(d.id) AS storeId
  FROM user_expert e2
  JOIN dealer_dealer d
    ON d.isStore = 1
   AND d.isDeleted = 0
   AND (e2.storeName = d.name OR e2.storeName = CONCAT(d.name, '-', d.dealerCode))
  WHERE (e2.storeId IS NULL OR e2.storeId = 0)
    AND e2.storeName IS NOT NULL
    AND e2.storeName != ''
  GROUP BY e2.id
  HAVING COUNT(*) = 1
) m ON m.expertId = e.id
SET e.storeId = m.storeId;

-- ---------- 段 3:回填统计 ----------
SELECT
  COUNT(*) AS 总行数,
  SUM(storeId IS NOT NULL AND storeId <> 0) AS 已归属行数,
  SUM(storeName IS NOT NULL AND storeName != '' AND (storeId IS NULL OR storeId = 0)) AS 待指认行数,
  SUM(storeName IS NULL OR storeName = '') AS 无门店名行数
FROM user_expert;

-- ---------- 段 4:核对清单(storeName 非空但归属仍为空,人工指认) ----------
-- 门店命中数 = 0:名称对不上(格式/改名);命中数 > 1:同名多门店,须人工指认
SELECT
  e.id,
  e.name,
  e.phone,
  e.storeName,
  e.dealerId AS 历史dealerId,
  (
    SELECT COUNT(*)
    FROM dealer_dealer d
    WHERE d.isStore = 1
      AND d.isDeleted = 0
      AND (e.storeName = d.name OR e.storeName = CONCAT(d.name, '-', d.dealerCode))
  ) AS 门店命中数
FROM user_expert e
WHERE (e.storeId IS NULL OR e.storeId = 0)
  AND e.storeName IS NOT NULL
  AND e.storeName != ''
ORDER BY e.id;
