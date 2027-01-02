-- =============================================================================
-- 美容师门店归属变更历史表（自动迁移，幂等可重复执行）
--
-- 在职美容师禁止调整门店，唯一变更路径：离职 → 再入职（同一 user_expert 行再激活）。
-- 本表记录每次归属门店变更（INIT / OFFBOARD_MIGRATE / REHIRE），供管理端追溯。
-- =============================================================================

CREATE TABLE IF NOT EXISTS `user_expert_store_history` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `expertId` int NOT NULL COMMENT '美容师ID',
  `fromDealerId` int DEFAULT NULL COMMENT '变更前所属经销商ID',
  `fromStoreId` int DEFAULT NULL COMMENT '变更前归属门店ID',
  `fromStoreName` varchar(255) DEFAULT NULL COMMENT '变更前门店名称',
  `toDealerId` int DEFAULT NULL COMMENT '变更后所属经销商ID',
  `toStoreId` int DEFAULT NULL COMMENT '变更后归属门店ID',
  `toStoreName` varchar(255) DEFAULT NULL COMMENT '变更后门店名称',
  `action` varchar(32) DEFAULT NULL COMMENT '变更类型 INIT|OFFBOARD_MIGRATE|REHIRE',
  `operatorId` varchar(64) DEFAULT NULL COMMENT '操作人ID',
  `operatorName` varchar(128) DEFAULT NULL COMMENT '操作人姓名',
  `createdAt` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  PRIMARY KEY (`id`),
  KEY `idx_expert_store_history_expert` (`expertId`, `createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='美容师门店归属变更历史';
