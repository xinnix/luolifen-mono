-- 扫码核验收货：按实际扫码入库 + 异常挂起
-- 执行时间: 2026-08-17
-- 说明: 收货时只按实际扫到的产品码入库；缺失/多出的码进入"异常待处理"挂起态，
--      解决异常时逐码恢复。本文件供生产库手动执行；dev 由 synchronize 自动改表。
--
-- 方案A（2026-08-24 定稿）：receiptMeta 与 exceptionMeta 职责分化——
--   * receiptMeta(新增) = 不可变收货清单快照，清单事实的唯一来源：
--     receivedCodes/missingCodes/extraCodes/extraBoxes/extraBoxMap/receivedStats/boxResults
--   * exceptionMeta(既有列) 只存"报告元数据 + 逐码解决记录"：
--     transferId/单号/reporter/receivedCount/reportTime/resolutions/resolveRecord
--   * exceptionMeta 里旧写入的清单副本字段(missingCodes/extraCodes/extraBoxes/
--     extraBoxMap/missingCount/extraCount/underScannedCodes)已废弃，新数据不再写；
--     读取方(status 解决/探针/详情)一律以 receiptMeta.清单 − resolutions 现算剩余，
--     exceptionMeta 旧字段仅作老数据(旧 reportException 无 receiptMeta)兼容回退。
--     存量数据无需清理，可保留。

ALTER TABLE `inventory_transfer`
ADD COLUMN `receiptMode` VARCHAR(20) NULL COMMENT '收货方式 scan-扫码核验 manual-confirm-整单人工确认 auto-系统自动确认' AFTER `isQuickReturn`,
ADD COLUMN `receiptMeta` JSON NULL COMMENT '收货结果元数据(实际收货码/箱结果/收货统计,异常清单唯一事实源)' AFTER `exceptionMeta`;

ALTER TABLE `item_code_code`
ADD COLUMN `exceptionPending` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '收货异常挂起 0-否 1-是' AFTER `isQualityIssue`,
ADD COLUMN `exceptionTransferId` BIGINT NULL COMMENT '收货异常挂起所属转运单ID' AFTER `exceptionPending`,
ADD COLUMN `exceptionType` VARCHAR(20) NULL COMMENT '挂起类型 missing-缺货 extra-多货' AFTER `exceptionTransferId`;

-- 挂起码查询索引
ALTER TABLE `item_code_code`
ADD INDEX `idx_exceptionTransferId` (`exceptionTransferId`);

-- 箱码挂起：未拆箱的整箱是原子单位，多收时连箱挂起
-- 判定"有效箱"：同一 boxCode 多行时取 id 最新且 status=1(已确认) 且 packStatus=1(已打包)
ALTER TABLE `item_code_pack_log`
ADD COLUMN `exceptionPending` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '收货异常挂起 0-否 1-是' AFTER `reconcileType`,
ADD COLUMN `exceptionTransferId` BIGINT NULL COMMENT '收货异常挂起所属转运单ID' AFTER `exceptionPending`,
ADD COLUMN `exceptionType` VARCHAR(20) NULL COMMENT '挂起类型 extra-多货' AFTER `exceptionTransferId`;

ALTER TABLE `item_code_pack_log`
ADD INDEX `idx_exceptionTransferId` (`exceptionTransferId`);

-- 回填历史已完成单据为整单人工确认
-- 注：历史异常码位置不回填——旧逻辑下缺失码已入收货方、可能已售/已发，仅标注收货方式
UPDATE `inventory_transfer` SET `receiptMode` = 'manual-confirm' WHERE `status` = 1 AND `receiptMode` IS NULL;