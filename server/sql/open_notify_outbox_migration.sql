-- ============================================================
-- D3 事件发件箱：open_notify_outbox 建表 / 从 mall_event_outbox 迁移
-- 适用：生产 RDS / staging（人工审核 + 备份后执行）
-- 本地 lily-dev 的 synchronize:true 会自动建表，可跳过。
-- 约定：BaseEntity 列（createTime/updateTime/tenantId）为框架维护的
--       varchar 时间 + int 租户；事件端点完整 URL 存在 target 列。
-- 旧表 mall_event_outbox 保留为回滚备份，确认无误后由运维人工 DROP。
-- ============================================================

DROP PROCEDURE IF EXISTS `migrate_open_notify_outbox`;

DELIMITER $$
CREATE PROCEDURE `migrate_open_notify_outbox`()
BEGIN
  DECLARE has_old INT DEFAULT 0;
  DECLARE has_new INT DEFAULT 0;

  SELECT COUNT(*) INTO has_old
    FROM information_schema.tables
   WHERE table_schema = DATABASE() AND table_name = 'mall_event_outbox';
  SELECT COUNT(*) INTO has_new
    FROM information_schema.tables
   WHERE table_schema = DATABASE() AND table_name = 'open_notify_outbox';

  IF has_new = 0 THEN
    CREATE TABLE `open_notify_outbox` (
      `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
      `eventId` varchar(64) NOT NULL COMMENT '全局唯一事件ID',
      `type` varchar(64) NOT NULL COMMENT '事件类型（OUTBOX_EVENT_TYPES）',
      `payload` json NOT NULL COMMENT '事件载荷(JSON)',
      `target` varchar(512) DEFAULT NULL COMMENT '目标商城事件接口',
      `targetAppId` varchar(64) DEFAULT NULL COMMENT '目标商城凭据AppId（HMAC 签名用）',
      `status` int NOT NULL DEFAULT '0' COMMENT '状态 0-待投递 1-已投递 2-死信',
      `retryCount` int NOT NULL DEFAULT '0' COMMENT '已重试次数',
      `nextRetryTime` datetime DEFAULT NULL COMMENT '下次投递时间',
      `deadLetterTime` datetime DEFAULT NULL COMMENT '进入死信时间',
      `lastError` json DEFAULT NULL COMMENT '最近一次投递错误',
      `relatedType` varchar(32) DEFAULT NULL COMMENT '关联业务类型(transfer/return/warning 等)',
      `relatedId` int DEFAULT NULL COMMENT '关联业务ID',
      `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
      `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
      `tenantId` int DEFAULT NULL COMMENT '租户ID',
      PRIMARY KEY (`id`),
      UNIQUE KEY `idx_open_notify_outbox_event_id` (`eventId`),
      KEY `idx_open_notify_outbox_status` (`status`, `nextRetryTime`),
      KEY `idx_open_notify_outbox_type` (`type`),
      KEY `idx_open_notify_outbox_dead_letter_time` (`deadLetterTime`),
      KEY `idx_open_notify_outbox_create_time` (`createTime`),
      KEY `idx_open_notify_outbox_update_time` (`updateTime`),
      KEY `idx_open_notify_outbox_tenant_id` (`tenantId`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='一物一码 → 美丽俱乐部事件发件箱';
  END IF;

  -- 兼容「已有旧结构手动改名」或早期建过新表但缺列的情况
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'open_notify_outbox'
       AND column_name = 'target'
  ) THEN
    SET @sql = 'ALTER TABLE `open_notify_outbox` ADD COLUMN `target` varchar(512) NULL COMMENT ''目标商城事件接口'' AFTER `payload`';
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = DATABASE()
       AND table_name = 'open_notify_outbox'
       AND column_name = 'deadLetterTime'
  ) THEN
    SET @sql = 'ALTER TABLE `open_notify_outbox` ADD COLUMN `deadLetterTime` datetime NULL COMMENT ''进入死信时间'' AFTER `nextRetryTime`';
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.statistics
     WHERE table_schema = DATABASE()
       AND table_name = 'open_notify_outbox'
       AND index_name = 'idx_open_notify_outbox_event_id'
  ) THEN
    SET @sql = 'ALTER TABLE `open_notify_outbox` ADD UNIQUE KEY `idx_open_notify_outbox_event_id` (`eventId`)';
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.statistics
     WHERE table_schema = DATABASE()
       AND table_name = 'open_notify_outbox'
       AND index_name = 'idx_open_notify_outbox_status'
  ) THEN
    SET @sql = 'ALTER TABLE `open_notify_outbox` ADD KEY `idx_open_notify_outbox_status` (`status`, `nextRetryTime`)';
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.statistics
     WHERE table_schema = DATABASE()
       AND table_name = 'open_notify_outbox'
       AND index_name = 'idx_open_notify_outbox_type'
  ) THEN
    SET @sql = 'ALTER TABLE `open_notify_outbox` ADD KEY `idx_open_notify_outbox_type` (`type`)';
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.statistics
     WHERE table_schema = DATABASE()
       AND table_name = 'open_notify_outbox'
       AND index_name = 'idx_open_notify_outbox_dead_letter_time'
  ) THEN
    SET @sql = 'ALTER TABLE `open_notify_outbox` ADD KEY `idx_open_notify_outbox_dead_letter_time` (`deadLetterTime`)';
    PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;

  -- 旧表数据按 eventId 幂等复制；target/deadLetterTime 由派发器/后台补齐
  IF has_old = 1 THEN
    INSERT IGNORE INTO `open_notify_outbox` (
      `id`, `eventId`, `type`, `payload`, `target`, `targetAppId`,
      `status`, `retryCount`, `nextRetryTime`, `deadLetterTime`,
      `lastError`, `relatedType`, `relatedId`,
      `createTime`, `updateTime`, `tenantId`
    )
    SELECT
      `id`, `eventId`, `type`, `payload`, NULL, `targetAppId`,
      `status`, `retryCount`, `nextRetryTime`, NULL,
      `lastError`, `relatedType`, `relatedId`,
      `createTime`, `updateTime`, `tenantId`
      FROM `mall_event_outbox`;
  END IF;
END$$
DELIMITER ;

CALL `migrate_open_notify_outbox`();
DROP PROCEDURE IF EXISTS `migrate_open_notify_outbox`;
