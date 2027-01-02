-- =============================================================================
-- 统一人员账号与多身份 P0（自动迁移，幂等可重复执行）
--
-- 背景：原账号模型下同一自然人可能因品牌/门店不同建出多条 base_sys_user，
--       且缺少「一个人兼任多个身份」的数据结构。本迁移只做表结构变更：
--       1) 新建 base_user_identity：登录账号的业务身份（选身份/选店的数据层），
--          按 (userId, identityType, sourceTable, sourceId, dealerId) 唯一；
--          dealerId/brandId 统一用 0 表示「无/HQ」，避免 MySQL 唯一索引对 NULL 不生效。
--       2) base_sys_user 增加 mustChangePassword（初始密码=手机号后六位，登录后强制改密）。
-- 本文件不包含任何数据回填 / 旧账号清理（回填走 scripts/identity-backfill.mjs 人工执行）。
-- =============================================================================

CREATE TABLE IF NOT EXISTS `base_user_identity` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `userId` int NOT NULL COMMENT '登录账号ID（base_sys_user.id）',
  `identityType` varchar(16) NOT NULL COMMENT '身份类型 HQ/DEALER/STORE/GUIDE/EXPERT',
  `roleId` int DEFAULT NULL COMMENT '角色ID（base_sys_role.id，可空）',
  `dealerId` int NOT NULL DEFAULT 0 COMMENT '经销商/门店ID（dealer_dealer.id；0=无/HQ）',
  `brandId` int NOT NULL DEFAULT 0 COMMENT '品牌ID（brand_brand.id；0=无）',
  `sourceTable` varchar(64) NOT NULL DEFAULT '' COMMENT '来源表名（dealer_dealer/user_expert/user_guide/base_sys_user 等）',
  `sourceId` int NOT NULL DEFAULT 0 COMMENT '来源表主键ID',
  `label` varchar(255) NOT NULL DEFAULT '' COMMENT '展示名（如 桥水陕西总代·经销商管理员 / 厦门XX店·店长 / 美容师）',
  `status` tinyint NOT NULL DEFAULT 1 COMMENT '状态 1启用 0停用',
  `sort` int NOT NULL DEFAULT 0 COMMENT '排序（升序）',
  `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
  `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_base_user_identity_key` (`userId`, `identityType`, `sourceTable`, `sourceId`, `dealerId`),
  KEY `idx_base_user_identity_user` (`userId`),
  KEY `idx_base_user_identity_type_source` (`identityType`, `sourceTable`, `sourceId`),
  KEY `idx_base_user_identity_create_time` (`createTime`),
  KEY `idx_base_user_identity_update_time` (`updateTime`),
  KEY `idx_base_user_identity_tenant_id` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户业务身份（登录后选身份/选店）';

-- ---------- base_sys_user 增加 mustChangePassword（MySQL 8 无 ADD COLUMN IF NOT EXISTS，用 information_schema 守卫） ----------
SET @ddl = IF(
  (SELECT COUNT(*) FROM information_schema.columns
   WHERE table_schema = DATABASE()
     AND table_name = 'base_sys_user'
     AND column_name = 'mustChangePassword') = 0,
  'ALTER TABLE `base_sys_user` ADD COLUMN `mustChangePassword` tinyint NOT NULL DEFAULT 0 COMMENT ''是否需强制改密 0否 1是''',
  'SELECT ''base_sys_user.mustChangePassword 已存在,跳过添加'' AS note'
);
PREPARE stmt FROM @ddl;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
