-- =============================================================================
-- 产品批次（检测报告）— 生产库建表/加列迁移
-- 执行时间: 2026-09-15
-- 说明: dev 由 synchronize 自动改表；本文件供生产库手动执行。
--       item_code_product_batch = 产品批次（≠ 码生成批次 item_code_batch）
--       item_code_code.productBatchId = 运营逐箱指派后扇出写入的批次ID（验真直读）
-- =============================================================================

-- 1. 产品批次表
CREATE TABLE IF NOT EXISTS `item_code_product_batch` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `batchNo` VARCHAR(100) NOT NULL COMMENT '批次号',
  `brandId` INT NULL COMMENT '品牌ID',
  `brandName` VARCHAR(255) NULL COMMENT '品牌名称',
  `productId` INT NULL COMMENT '产品ID',
  `productName` VARCHAR(255) NULL COMMENT '产品名称',
  `catNumber` VARCHAR(255) NULL COMMENT '产品货号',
  `reports` JSON NULL COMMENT '检测报告列表 [{name,url}]',
  `status` INT NOT NULL DEFAULT 1 COMMENT '状态 0-禁用 1-启用',
  `remark` VARCHAR(255) NULL COMMENT '备注',
  `isDeleted` INT NOT NULL DEFAULT 0 COMMENT '是否删除 0-否 1-是',
  `createTime` VARCHAR(255) NOT NULL COMMENT '创建时间',
  `updateTime` VARCHAR(255) NOT NULL COMMENT '更新时间',
  `tenantId` INT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  KEY `idx_batchNo` (`batchNo`),
  KEY `idx_brandId` (`brandId`),
  KEY `idx_productId` (`productId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='产品批次（检测报告）';

-- 2. 一物一码表增加产品批次ID（幂等：列/索引已存在则跳过）
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'item_code_code' AND COLUMN_NAME = 'productBatchId'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE `item_code_code` ADD COLUMN `productBatchId` INT NULL COMMENT ''产品批次ID'' AFTER `batchId`, ADD INDEX `idx_productBatchId` (`productBatchId`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
