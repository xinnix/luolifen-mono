-- =============================================================================
-- 企微通讯录同步（管理端）— 表 + 菜单/权限（自动迁移，幂等可重复执行）
--
-- 表：
--   wecom_org_sync_config — 单行配置（corpid / 通讯录同步 Secret / 根部门 id）
--   wecom_org_sync_log    — 同步(SYNC)/清理(CLEANUP)/回写(BACKFILL) 记录，含统计摘要与错误明细
--
-- 菜单（顶级目录「企业微信」下）：
--   /wecom/org-sync  通讯录同步（modules/wecomorg/views/orgSync.vue）
--
-- 权限点（与 controller/admin/orgSync.ts 路由一一对应，权限校验按
-- wecomorg:orgSync:<method> 映射到 /admin/wecomorg/orgSync/<method>）：
--   查看/配置：wecomorg:orgSync:config / test-connection / overview / logs
--   预览差异：wecomorg:orgSync:preview
--   同步到企微：wecomorg:orgSync:sync
--   清理扁平数据：wecomorg:orgSync:cleanup
--   回写 userid：wecomorg:orgSync:backfill / backfill:preview
--
-- 角色授权：按角色 label（admin / luolifen_op）授权，不硬编码角色 id；
-- 全部菜单种子按 router/type 查找父目录，父目录缺失时动态报错终止迁移。
-- SQL 直授不会刷新权限缓存，相关用户需重新登录后生效。
-- =============================================================================

-- ---------- 段 1：配置表 wecom_org_sync_config ----------
CREATE TABLE IF NOT EXISTS `wecom_org_sync_config` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `corpId` varchar(64) NOT NULL DEFAULT '' COMMENT '企业微信 corpid',
  `secret` varchar(255) NOT NULL DEFAULT '' COMMENT '通讯录同步 Secret（仅服务端使用）',
  `rootParentId` int NOT NULL DEFAULT 1 COMMENT '罗丽芬集团挂载的企业根部门 id',
  `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
  `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='企微通讯录同步配置（单行）';

-- ---------- 段 2：同步记录表 wecom_org_sync_log ----------
CREATE TABLE IF NOT EXISTS `wecom_org_sync_log` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `type` varchar(16) NOT NULL COMMENT '类型 SYNC|CLEANUP|BACKFILL',
  `status` varchar(16) NOT NULL COMMENT '状态 RUNNING|SUCCESS|PARTIAL|FAILED',
  `operatorId` int DEFAULT NULL COMMENT '操作人ID(base_sys_user.id)',
  `operatorName` varchar(100) DEFAULT NULL COMMENT '操作人姓名/账号',
  `summary` json DEFAULT NULL COMMENT '统计摘要(JSON)',
  `errors` json DEFAULT NULL COMMENT '错误明细(JSON)',
  `startedAt` varchar(32) DEFAULT NULL COMMENT '开始时间',
  `finishedAt` varchar(32) DEFAULT NULL COMMENT '结束时间',
  `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
  `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  KEY `idx_wecom_org_sync_log_type` (`type`),
  KEY `idx_wecom_org_sync_log_status` (`status`),
  KEY `idx_wecom_org_sync_log_started_at` (`startedAt`),
  KEY `idx_wecom_org_sync_log_create_time` (`createTime`),
  KEY `idx_wecom_org_sync_log_update_time` (`updateTime`),
  KEY `idx_wecom_org_sync_log_tenant_id` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='企微通讯录同步/清理记录';

-- ---------- 段 3：菜单目录「企业微信」 ----------
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  NULL, '企业微信', '/wecom', NULL, 0, 'icon-dept', 21,
  NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE router = '/wecom' AND type = 0) t
);

SET @wecomDirId = (
  SELECT id FROM base_sys_menu WHERE router = '/wecom' AND type = 0 ORDER BY id LIMIT 1
);
-- 父目录查不到时直接报错终止迁移（不静默跳过）
SET @wecomDirGuard = IF(
  @wecomDirId IS NULL,
  'SELECT 1 FROM `__missing_wecom_menu_dir__`',
  'DO 0'
);
PREPARE wecom_guard_stmt FROM @wecomDirGuard;
EXECUTE wecom_guard_stmt;
DEALLOCATE PREPARE wecom_guard_stmt;

-- ---------- 段 4：页面菜单「通讯录同步」 ----------
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @wecomDirId, '通讯录同步', '/wecom/org-sync', NULL, 1, 'icon-match', 1,
  'modules/wecomorg/views/orgSync.vue', 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE router = '/wecom/org-sync' AND type = 1) t
);

SET @orgSyncMenuId = (
  SELECT id FROM base_sys_menu WHERE router = '/wecom/org-sync' AND type = 1 ORDER BY id LIMIT 1
);
-- 页面菜单查不到时直接报错终止迁移（不静默跳过）
SET @orgSyncMenuGuard = IF(
  @orgSyncMenuId IS NULL,
  'SELECT 1 FROM `__missing_wecom_org_sync_menu__`',
  'DO 0'
);
PREPARE wecom_guard_stmt FROM @orgSyncMenuGuard;
EXECUTE wecom_guard_stmt;
DEALLOCATE PREPARE wecom_guard_stmt;

-- ---------- 段 5：页面按钮权限 ----------
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @orgSyncMenuId, '查看与配置', NULL,
  'wecomorg:orgSync:config,wecomorg:orgSync:test-connection,wecomorg:orgSync:overview,wecomorg:orgSync:logs',
  2, NULL, 1, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%wecomorg:orgSync:config%') t
);

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @orgSyncMenuId, '预览差异', NULL,
  'wecomorg:orgSync:preview',
  2, NULL, 2, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE parentId = @orgSyncMenuId AND perms = 'wecomorg:orgSync:preview') t
);

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @orgSyncMenuId, '同步到企微', NULL,
  'wecomorg:orgSync:sync',
  2, NULL, 3, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE parentId = @orgSyncMenuId AND perms = 'wecomorg:orgSync:sync') t
);

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @orgSyncMenuId, '清理扁平数据', NULL,
  'wecomorg:orgSync:cleanup',
  2, NULL, 4, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE parentId = @orgSyncMenuId AND perms = 'wecomorg:orgSync:cleanup') t
);

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @orgSyncMenuId, '回写企微 userid', NULL,
  'wecomorg:orgSync:backfill',
  2, NULL, 5, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE parentId = @orgSyncMenuId AND perms = 'wecomorg:orgSync:backfill') t
);

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @orgSyncMenuId, '预览回写', NULL,
  'wecomorg:orgSync:backfill:preview',
  2, NULL, 6, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE parentId = @orgSyncMenuId AND perms = 'wecomorg:orgSync:backfill:preview') t
);

-- ---------- 段 6：SQL 直授角色：admin(label=admin) + 总部管理员(label=luolifen_op) ----------
INSERT INTO base_sys_role_menu (`roleId`, `menuId`, `createTime`, `updateTime`)
SELECT r.id, m.id,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM base_sys_role r
JOIN base_sys_menu m
  ON m.router IN ('/wecom', '/wecom/org-sync')
  OR m.perms LIKE '%wecomorg:orgSync%'
WHERE r.label IN ('admin', 'luolifen_op')
  AND NOT EXISTS (
    SELECT 1 FROM base_sys_role_menu x WHERE x.roleId = r.id AND x.menuId = m.id
  );

-- ---------- 段 7：核对 ----------
SELECT
  id, parentId, name, router, type, perms, viewPath
FROM base_sys_menu
WHERE router IN ('/wecom', '/wecom/org-sync')
   OR perms LIKE '%wecomorg:orgSync%'
ORDER BY id;
