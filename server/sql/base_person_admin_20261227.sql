-- =============================================================================
-- 人员主档（批 4）管理端：人工操作审计表 + 菜单/权限点（幂等，可重复执行）
--
-- 表：
--   base_person_op_log — 管理端「人员主档 / 身份对账」人工操作审计日志
--   （合并主档 / 解绑标识 / 手工绑定 / 标记公用号 / 改挂源表行 / 状态变更）。
--
-- 菜单（挂在顶级目录「人员主档」下）：
--   /person/master    人员主档（modules/base/views/person.vue）
--   /person/conflict  身份对账（modules/base/views/personConflict.vue）
--
-- 权限点（与 controller/admin/person.ts 路由一一对应，权限校验按
-- base:person:<method> 映射到 /admin/base/person/<method>）：
--   查询：base:person:personPage / personDetail / conflictList / opLogs
--   操作：base:person:mergePersons / unbindIdentity / bindIdentityManual /
--         setPhoneShared / moveSourceRow / changeStatus
-- 角色授权请在 admin「权限管理」界面操作（superadmin/roleId=1 自动拥有全部）。
-- =============================================================================

-- ---------- 段 1：审计表 base_person_op_log ----------
CREATE TABLE IF NOT EXISTS `base_person_op_log` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `operatorId` int DEFAULT NULL COMMENT '操作人ID(base_sys_user.id)',
  `operatorName` varchar(100) DEFAULT NULL COMMENT '操作人姓名/账号',
  `action` varchar(64) NOT NULL COMMENT '动作 mergePersons/unbindIdentity/bindIdentity/setPhoneShared/moveSourceRow/changeStatus',
  `targetType` varchar(32) DEFAULT NULL COMMENT '操作对象类型 person/identity/source_row',
  `personId` int DEFAULT NULL COMMENT '目标人员主档ID(base_person.id)',
  `sourceTable` varchar(64) DEFAULT NULL COMMENT '来源表名',
  `sourceId` int DEFAULT NULL COMMENT '来源表主键ID',
  `beforeJson` text COMMENT '操作前摘要(JSON)',
  `afterJson` text COMMENT '操作后摘要(JSON)',
  `remark` text COMMENT '备注/原因',
  `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
  `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  KEY `idx_base_person_op_log_person` (`personId`),
  KEY `idx_base_person_op_log_action` (`action`),
  KEY `idx_base_person_op_log_create_time` (`createTime`),
  KEY `idx_base_person_op_log_update_time` (`updateTime`),
  KEY `idx_base_person_op_log_tenant_id` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='人员主档人工操作审计日志';

-- ---------- 段 2：菜单目录「人员主档」 ----------
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  NULL, '人员主档', '/person', NULL, 0, 'icon-user', 19,
  NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE router = '/person' AND type = 0) t
);

SET @personDirId = (
  SELECT id FROM base_sys_menu WHERE router = '/person' AND type = 0 ORDER BY id LIMIT 1
);

-- ---------- 段 3：页面菜单「人员主档」 ----------
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personDirId, '人员主档', '/person/master', NULL, 1, 'icon-user', 1,
  'modules/base/views/person.vue', 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personDirId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE router = '/person/master' AND type = 1) t
  );

-- ---------- 段 4：页面菜单「身份对账」 ----------
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personDirId, '身份对账', '/person/conflict', NULL, 1, 'icon-match', 2,
  'modules/base/views/personConflict.vue', 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personDirId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE router = '/person/conflict' AND type = 1) t
  );

-- ---------- 段 5：人员主档页面按钮权限 ----------
SET @personMasterId = (
  SELECT id FROM base_sys_menu WHERE router = '/person/master' AND type = 1 ORDER BY id LIMIT 1
);
SET @personConflictId = (
  SELECT id FROM base_sys_menu WHERE router = '/person/conflict' AND type = 1 ORDER BY id LIMIT 1
);

-- 查询
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personMasterId, '查询', NULL, 'base:person:personPage,base:person:personDetail,base:person:opLogs', 2, NULL, 1, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personMasterId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%base:person:personPage%') t
  );

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personConflictId, '查询', NULL, 'base:person:conflictList,base:person:personDetail,base:person:opLogs', 2, NULL, 1, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personConflictId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%base:person:conflictList%') t
  );

-- 合并主档
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personMasterId, '合并主档', NULL, 'base:person:mergePersons', 2, NULL, 2, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personMasterId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%base:person:mergePersons%') t
  );

-- 解绑标识
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personMasterId, '解绑标识', NULL, 'base:person:unbindIdentity', 2, NULL, 3, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personMasterId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%base:person:unbindIdentity%') t
  );

-- 绑定标识
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personMasterId, '绑定标识', NULL, 'base:person:bindIdentityManual', 2, NULL, 4, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personMasterId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%base:person:bindIdentityManual%') t
  );

-- 标记公用号
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personMasterId, '标记公用号', NULL, 'base:person:setPhoneShared', 2, NULL, 5, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personMasterId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%base:person:setPhoneShared%') t
  );

-- 改挂源表行
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personMasterId, '改挂源表行', NULL, 'base:person:moveSourceRow', 2, NULL, 6, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personMasterId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%base:person:moveSourceRow%') t
  );

-- 状态变更
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personMasterId, '状态变更', NULL, 'base:person:changeStatus', 2, NULL, 7, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personMasterId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%base:person:changeStatus%') t
  );

-- ---------- 段 6：身份对账页面按钮权限（复用同一组操作权限点） ----------
-- 合并主档
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personConflictId, '合并主档', NULL, 'base:person:mergePersons', 2, NULL, 2, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personConflictId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE parentId = @personConflictId AND perms = 'base:person:mergePersons') t
  );

-- 身份对账页与人员主档页复用同一组 perms（不同 parentId 各挂一份供菜单树展示），按 parentId + perms 精确判重。
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personConflictId, '解绑标识', NULL, 'base:person:unbindIdentity', 2, NULL, 3, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personConflictId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE parentId = @personConflictId AND perms = 'base:person:unbindIdentity') t
  );

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personConflictId, '绑定标识', NULL, 'base:person:bindIdentityManual', 2, NULL, 4, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personConflictId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE parentId = @personConflictId AND perms = 'base:person:bindIdentityManual') t
  );

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personConflictId, '标记公用号', NULL, 'base:person:setPhoneShared', 2, NULL, 5, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personConflictId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE parentId = @personConflictId AND perms = 'base:person:setPhoneShared') t
  );

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personConflictId, '改挂源表行', NULL, 'base:person:moveSourceRow', 2, NULL, 6, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personConflictId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE parentId = @personConflictId AND perms = 'base:person:moveSourceRow') t
  );

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @personConflictId, '状态变更', NULL, 'base:person:changeStatus', 2, NULL, 7, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @personConflictId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE parentId = @personConflictId AND perms = 'base:person:changeStatus') t
  );

-- ---------- 段 7：核对 ----------
SELECT
  id, parentId, name, router, type, perms, viewPath
FROM base_sys_menu
WHERE router IN ('/person', '/person/master', '/person/conflict')
   OR perms LIKE '%base:person:%'
ORDER BY id;
