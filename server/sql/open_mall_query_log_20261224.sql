-- ============================================================
-- 开放通道只读查询审计日志 open_mall_query_log 建表（2026-12-24，幂等可重复执行）
-- 实体：server/src/modules/mall/entity/open_query_log.ts
-- 适用：MySQL 8；本地开发 synchronize:true 会自动建表，可跳过；
--       staging / 生产（synchronize:false）需手工执行本脚本。
-- 说明：query.ts / guide.ts 的审计写入在 finally 中吞掉异常，缺表时接口不报错，
--       但 open_mall_query_log 审计日志会静默全丢。
--       约定同 BaseEntity：createTime/updateTime 为 varchar 字符串，tenantId 恒为 NULL。
-- ============================================================

CREATE TABLE IF NOT EXISTS `open_mall_query_log` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `credentialId` int NOT NULL COMMENT '凭据ID(open_app_credential.id)',
  `appId` varchar(64) NOT NULL COMMENT '凭据AppId',
  `adminUserId` int DEFAULT NULL COMMENT '操作人管理员ID(base_sys_user.id)',
  `staffUserId` int DEFAULT NULL COMMENT '操作人小程序用户ID(staff_staff.id)',
  `queryType` varchar(32) NOT NULL COMMENT '查询类型(inventory/transfers/performance/overview/products)',
  `scopeType` varchar(32) DEFAULT NULL COMMENT '解析出的范围(HQ/DEALER/STORE/SELF_GUID/SELF_EXPERT)',
  `query` json COMMENT '入参摘要(JSON)',
  `rowCount` int NOT NULL DEFAULT '0' COMMENT '结果行数(聚合查询为1)',
  `costMs` int NOT NULL DEFAULT '0' COMMENT '耗时毫秒',
  `result` varchar(32) NOT NULL COMMENT '结果 OK/错误码(如 SCOPE_DENIED/INVALID_PARAM)',
  `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
  `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  KEY `idx_open_mall_query_log_credential` (`credentialId`),
  KEY `idx_open_mall_query_log_staff` (`staffUserId`),
  KEY `idx_open_mall_query_log_query_type` (`queryType`),
  KEY `idx_open_mall_query_log_create_time` (`createTime`),
  KEY `idx_open_mall_query_log_update_time` (`updateTime`),
  KEY `idx_open_mall_query_log_tenant_id` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='开放通道只读查询审计日志';
