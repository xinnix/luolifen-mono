-- 销售记录流水账：退货不再删除销售记录，标记已退，允许复售后同一码值多条历史
-- 说明: dev 环境由 synchronize 自动建表/同步；本文件供生产库手动执行。
-- 前置: inventory_return_records 已存在(add_return_records.sql)。

-- 1. 动态删除 codeValue 上由 TypeORM 自动生成的唯一索引
SET @idx = (SELECT INDEX_NAME FROM information_schema.STATISTICS
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'inventory_sold_records'
              AND COLUMN_NAME = 'codeValue' AND NON_UNIQUE = 0 LIMIT 1);
SET @s = IF(@idx IS NOT NULL,
            CONCAT('ALTER TABLE `inventory_sold_records` DROP INDEX `', @idx, '`'),
            'SELECT 1');
PREPARE stmt FROM @s; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. 加普通索引 + 流水字段
ALTER TABLE `inventory_sold_records`
  ADD KEY `idx_codeValue` (`codeValue`),
  ADD COLUMN `returnStatus` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '退货状态 0-未退 1-已退' AFTER `buyerId`,
  ADD COLUMN `returnedAt` DATETIME NULL COMMENT '退货时间' AFTER `returnStatus`,
  ADD COLUMN `returnId` BIGINT NULL COMMENT '关联退货记录ID' AFTER `returnedAt`;