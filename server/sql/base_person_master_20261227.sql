-- =============================================================================
-- 人员主档（批 1）建表 + 源表挂接 personId（2026-12-27，幂等可重复执行）
--
-- 背景：人员主档放中台 mono，人员跨 base_sys_user / staff_staff / user_guide /
--       user_expert / user_info 多行，仅叠加 personId 映射，不重建、不改写旧主键，
--       不删旧字段。
-- 表：
--   1) base_person（人员主档）：phone 为规范化手机号，可空、暂不加唯一约束；
--      phoneKind：personal 个人号 / shared 公用号（命中 dealer_dealer.phone 或同号异名）
--      status：1 在职 / 0 离职 / 2 已合并（mergedIntoId 指向保留 person）。
--   2) base_person_identity（来源行身份键绑定/审计表）：
--      同一来源行可能有多个外部标识（phone / wecom_userid / unionid / openid 等），
--      按 (sourceTable, sourceId, identityType, identityValue) 唯一防重；
--      INDEX(identityType, identityValue) 供按身份键查 person；
--      同一 identityValue 跨来源允许重复，以便把冲突显性化；
--      (identityType, identityValue) 唯一约束迁移期先不加，冲突显性化后人工清理。
--   3) 源表加可空 personId + 普通索引：base_sys_user / staff_staff /
--      user_guide / user_expert / user_info（user_info 仅员工/导购身份时写）。
--
-- 适用：MySQL 8+；本地开发 synchronize:true 会自动建表/加列，可跳过；
--       staging / 生产（synchronize:false）需手工执行本脚本（可重复执行）。
-- 说明：createTime/updateTime 沿用 BaseEntity 的 varchar 字符串列；
--       tenantId 与 BaseEntity 对齐（关闭多租户，恒为 NULL）。
-- =============================================================================

-- ---------- 段 1：人员主档 base_person ----------
CREATE TABLE IF NOT EXISTS `base_person` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID（人员主档ID）',
  `name` varchar(100) DEFAULT NULL COMMENT '姓名',
  `phone` varchar(20) DEFAULT NULL COMMENT '主手机号（规范化11位，可空，暂不加唯一）',
  `phoneKind` varchar(20) NOT NULL DEFAULT 'unknown' COMMENT '手机号类型 personal个人号/shared公用号/unknown未知',
  `status` int NOT NULL DEFAULT 1 COMMENT '状态 1在职 0离职 2已合并',
  `mergedIntoId` int DEFAULT NULL COMMENT '已合并时指向保留的base_person.id',
  `remark` text COMMENT '备注',
  `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
  `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  KEY `idx_base_person_phone` (`phone`),
  KEY `idx_base_person_merged_into_id` (`mergedIntoId`),
  KEY `idx_base_person_create_time` (`createTime`),
  KEY `idx_base_person_update_time` (`updateTime`),
  KEY `idx_base_person_tenant_id` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='人员主档';

-- ---------- 段 2：身份键绑定/审计表 base_person_identity ----------
CREATE TABLE IF NOT EXISTS `base_person_identity` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `personId` int NOT NULL COMMENT '人员主档ID(base_person.id)',
  `identityType` varchar(32) NOT NULL COMMENT '身份键类型 phone/wecom_userid/unionid/staff_openid/user_openid',
  `identityValue` varchar(255) NOT NULL COMMENT '身份键值（phone 为规范化11位）',
  `sourceTable` varchar(64) NOT NULL COMMENT '来源表名 base_sys_user/user_guide/user_expert/staff_staff/user_info',
  `sourceId` int NOT NULL COMMENT '来源表主键ID',
  `isPrimary` int NOT NULL DEFAULT 0 COMMENT '是否主身份键 1是 0否',
  `isShared` int NOT NULL DEFAULT 0 COMMENT '是否公用号身份 1是 0否',
  `verified` int NOT NULL DEFAULT 0 COMMENT '是否已验证（自动唯一命中=1）',
  `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
  `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_base_person_identity_source_identity` (`sourceTable`, `sourceId`, `identityType`, `identityValue`),
  KEY `idx_base_person_identity_person` (`personId`),
  KEY `idx_base_person_identity_type_value` (`identityType`, `identityValue`),
  KEY `idx_base_person_identity_create_time` (`createTime`),
  KEY `idx_base_person_identity_update_time` (`updateTime`),
  KEY `idx_base_person_identity_tenant_id` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='人员主档身份键绑定表';

-- 兼容旧版 (sourceTable, sourceId) 唯一键：若历史上按旧口径建过表，先删旧唯一键，
-- 再补四列唯一键（可重复执行）。
SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'base_person_identity'
     AND index_name = 'uk_base_person_identity_source') > 0,
  'ALTER TABLE `base_person_identity` DROP INDEX `uk_base_person_identity_source`',
  'SELECT ''旧唯一键 uk_base_person_identity_source 不存在,跳过删除'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'base_person_identity'
     AND index_name = 'uk_base_person_identity_source_identity') = 0,
  'ALTER TABLE `base_person_identity` ADD UNIQUE KEY `uk_base_person_identity_source_identity` (`sourceTable`, `sourceId`, `identityType`, `identityValue`)',
  'SELECT ''唯一键 uk_base_person_identity_source_identity 已存在,跳过创建'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------- 段 3：源表幂等加 personId 列与普通索引 ----------
-- 逐表检查 information_schema：列不存在才 ALTER；索引按“该表是否已有 personId 列索引”
-- 判断（兼容本地 synchronize 生成的哈希索引名），可重复执行。

-- base_sys_user.personId
SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'base_sys_user' AND column_name = 'personId') = 0,
  'ALTER TABLE `base_sys_user` ADD COLUMN `personId` int NULL COMMENT ''人员主档ID(base_person.id)''',
  'SELECT ''base_sys_user.personId 列已存在,跳过加列'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'base_sys_user' AND column_name = 'personId') = 0,
  'ALTER TABLE `base_sys_user` ADD INDEX `idx_base_sys_user_person_id` (`personId`)',
  'SELECT ''base_sys_user.personId 索引已存在,跳过加索引'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- staff_staff.personId
SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'staff_staff' AND column_name = 'personId') = 0,
  'ALTER TABLE `staff_staff` ADD COLUMN `personId` int NULL COMMENT ''人员主档ID(base_person.id)''',
  'SELECT ''staff_staff.personId 列已存在,跳过加列'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'staff_staff' AND column_name = 'personId') = 0,
  'ALTER TABLE `staff_staff` ADD INDEX `idx_staff_staff_person_id` (`personId`)',
  'SELECT ''staff_staff.personId 索引已存在,跳过加索引'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- user_guide.personId
SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'user_guide' AND column_name = 'personId') = 0,
  'ALTER TABLE `user_guide` ADD COLUMN `personId` int NULL COMMENT ''人员主档ID(base_person.id)''',
  'SELECT ''user_guide.personId 列已存在,跳过加列'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'user_guide' AND column_name = 'personId') = 0,
  'ALTER TABLE `user_guide` ADD INDEX `idx_user_guide_person_id` (`personId`)',
  'SELECT ''user_guide.personId 索引已存在,跳过加索引'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- user_expert.personId
SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'user_expert' AND column_name = 'personId') = 0,
  'ALTER TABLE `user_expert` ADD COLUMN `personId` int NULL COMMENT ''人员主档ID(base_person.id)''',
  'SELECT ''user_expert.personId 列已存在,跳过加列'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'user_expert' AND column_name = 'personId') = 0,
  'ALTER TABLE `user_expert` ADD INDEX `idx_user_expert_person_id` (`personId`)',
  'SELECT ''user_expert.personId 索引已存在,跳过加索引'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- user_info.personId（可空，仅员工/导购身份或经 unionid 对上已有 person 时写）
SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE() AND table_name = 'user_info' AND column_name = 'personId') = 0,
  'ALTER TABLE `user_info` ADD COLUMN `personId` int NULL COMMENT ''人员主档ID(base_person.id,仅员工/导购身份时写)''',
  'SELECT ''user_info.personId 列已存在,跳过加列'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.statistics
   WHERE table_schema = DATABASE() AND table_name = 'user_info' AND column_name = 'personId') = 0,
  'ALTER TABLE `user_info` ADD INDEX `idx_user_info_person_id` (`personId`)',
  'SELECT ''user_info.personId 索引已存在,跳过加索引'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ---------- 段 4：核对统计 ----------
SELECT
  (SELECT COUNT(*) FROM base_person) AS 主档总数,
  (SELECT COUNT(*) FROM base_person WHERE phoneKind = 'shared') AS 公用号主档数,
  (SELECT COUNT(*) FROM base_person WHERE status = 2) AS 已合并主档数,
  (SELECT COUNT(*) FROM base_person_identity) AS 身份键总行数,
  (SELECT COUNT(*) FROM base_sys_user WHERE personId IS NOT NULL) AS base_sys_user已挂接,
  (SELECT COUNT(*) FROM staff_staff WHERE personId IS NOT NULL) AS staff_staff已挂接,
  (SELECT COUNT(*) FROM user_guide WHERE personId IS NOT NULL) AS user_guide已挂接,
  (SELECT COUNT(*) FROM user_expert WHERE personId IS NOT NULL) AS user_expert已挂接,
  (SELECT COUNT(*) FROM user_info WHERE personId IS NOT NULL) AS user_info已挂接;
