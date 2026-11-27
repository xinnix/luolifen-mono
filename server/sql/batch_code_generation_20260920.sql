-- =============================================================================
-- 码包生成改造：品牌序列号水位表 + 批次表进度字段
-- 背景：生码序列号原在异步事件中无锁读「品牌最后一条产品码+1」推算区间，
--       同品牌并发创建批次会分配到相同区间（撞 codeValue 唯一索引后批次永久卡
--       「生成中」）。改造为批次创建阶段通过水位表原子预分配区间。
-- 内容：
--   1. 建水位表 item_code_brand_sequence（与 entity/sequence.ts 列集严格一致）
--   2. item_code_batch 加列 sequenceStart / progress / progressText
--   3. 存量品牌水位初始化（真 MAX，幂等）
--   4.（可选）遗留「生成中」批次置为失败——旧代码事件丢失后无人处理
-- 说明：dev 库由 synchronize 自动建表/加列，本文件供生产库手动执行；
--       先跑迁移再发代码，或先发代码（懒初始化自建水位）均正确、可并存。
-- 日期：2026-09-20
-- =============================================================================

-- 1. 品牌序列号水位表
CREATE TABLE IF NOT EXISTS `item_code_brand_sequence` (
  `id` INT NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `brandId` INT NOT NULL COMMENT '品牌ID',
  `nextSequence` BIGINT NOT NULL DEFAULT 0 COMMENT '最近一次分配的区间终点（下次分配从 自身+1 开始）',
  `createTime` VARCHAR(255) NOT NULL COMMENT '创建时间',
  `updateTime` VARCHAR(255) NOT NULL COMMENT '更新时间',
  `tenantId` INT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_brandId` (`brandId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='品牌序列号水位（码包序列号原子预分配）';

-- 2. 批次表加列（幂等：列已存在则跳过）
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'item_code_batch'
    AND COLUMN_NAME = 'sequenceStart'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE `item_code_batch`
     ADD COLUMN `sequenceStart` BIGINT NULL COMMENT ''起始序列号（创建批次时原子预分配区间的起点，含）'' AFTER `generateQuantity`,
     ADD COLUMN `progress` SMALLINT NOT NULL DEFAULT 0 COMMENT ''生成进度0-100'' AFTER `status`,
     ADD COLUMN `progressText` VARCHAR(100) NULL COMMENT ''进度说明/失败原因摘要'' AFTER `progress`',
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. 存量品牌水位初始化（幂等：已有水位行的品牌被 INSERT IGNORE 跳过）
--    真 MAX = 该品牌产品码第2-7位（6位36进制序列号）的数值最大值；
--    注意 CONV() 返回字符串，必须 CAST 成 UNSIGNED 再 MAX——否则字典序比较下
--    '9999' > '10000'，水位算小会导致新区间与存量码重叠；
--    历史/异常格式码只会抬高水位（烧号），绝不会导致新码重复
INSERT IGNORE INTO `item_code_brand_sequence` (`brandId`, `nextSequence`, `createTime`, `updateTime`)
SELECT b.`id`,
       COALESCE(MAX(CAST(CONV(SUBSTRING(c.`codeValue`, 2, 6), 36, 10) AS UNSIGNED)), 0),
       DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'),
       DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM `brand_brand` b
LEFT JOIN `item_code_code` c ON c.`brandId` = b.`id` AND c.`type` = 'product'
GROUP BY b.`id`;

-- 4.（可选，必须在部署完成且确认无正在生成的批次后手动执行）
--    旧代码为 fire-and-forget 事件，升级瞬间在生成中的批次事件会丢失、永远卡 status=0
-- UPDATE `item_code_batch`
-- SET `status` = 2, `progressText` = '系统升级中断，请重新生成'
-- WHERE `status` = 0;
