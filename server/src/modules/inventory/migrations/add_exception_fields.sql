-- 流转单表添加异常相关字段
-- 执行时间: 2026-03-13
-- 说明: 为流转单异常处理功能添加必要字段

ALTER TABLE `inventory_transfer`
ADD COLUMN `hasException` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否有异常 0-正常 1-有异常' AFTER `isQuickReturn`,
ADD COLUMN `exceptionStatus` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '异常状态 0-无异常 1-待处理 2-已解决' AFTER `hasException`,
ADD COLUMN `exceptionResolvedTime` DATETIME NULL COMMENT '异常解决时间' AFTER `exceptionStatus`,
ADD COLUMN `exceptionMeta` JSON NULL COMMENT '异常元数据(记录异常详情)' AFTER `exceptionResolvedTime`;

-- 添加索引以优化查询性能
ALTER TABLE `inventory_transfer`
ADD INDEX `idx_hasException` (`hasException`),
ADD INDEX `idx_exceptionStatus` (`exceptionStatus`);
