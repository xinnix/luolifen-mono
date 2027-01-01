-- 组织/人员投影（item 232 P1）管理端菜单权限点补丁（2026-12-31）
-- 背景：wecomorg 新增两个管理端接口，权限中间件按 URL 精确匹配
--   （base_sys_menu.perms 的 ':' 映射成 '/'，与 /admin/<route> 对齐）：
--   POST /admin/wecomorg/orgSync/projection/full   -> wecomorg:orgSync:projection:full
--   GET  /admin/wecomorg/orgSync/projection/status -> wecomorg:orgSync:projection:status
-- 挂载位置：既有页面菜单「通讯录同步」(/wecom/org-sync) 下的按钮权限（type=2）。
-- 角色授权策略同 wecom_org_sync 迁移：按角色 label 直授 admin + luolifen_op
--   （superadmin 用户在权限中间件按 username=admin 直接放行，无需额外行）。
-- 幂等：按钮按 (parentId, perms) 判重、角色授权按 (roleId, menuId) 判重，可重复执行。
-- 上线待办：staging / prod 发布时手工执行本文件（lily-dev 可按需执行）。

-- ---------- 定位页面菜单「通讯录同步」 ----------
SET @orgSyncMenuId = (
  SELECT id FROM base_sys_menu
  WHERE router = '/wecom/org-sync' AND type = 1
  ORDER BY id LIMIT 1
);

-- ---------- 按钮权限：投影状态查询 ----------
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @orgSyncMenuId, '组织投影状态', NULL,
  'wecomorg:orgSync:projection:status',
  2, NULL, 7, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @orgSyncMenuId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (
      SELECT id FROM base_sys_menu
      WHERE parentId = @orgSyncMenuId
        AND perms = 'wecomorg:orgSync:projection:status'
    ) t
  );

-- ---------- 按钮权限：手动触发全量投影 ----------
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @orgSyncMenuId, '手动全量投影', NULL,
  'wecomorg:orgSync:projection:full',
  2, NULL, 8, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @orgSyncMenuId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (
      SELECT id FROM base_sys_menu
      WHERE parentId = @orgSyncMenuId
        AND perms = 'wecomorg:orgSync:projection:full'
    ) t
  );

-- ---------- 角色直授：admin(label=admin) + 总部管理员(label=luolifen_op) ----------
INSERT INTO base_sys_role_menu (`roleId`, `menuId`, `createTime`, `updateTime`)
SELECT r.id, m.id,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM base_sys_role r
JOIN base_sys_menu m
  ON m.perms IN (
    'wecomorg:orgSync:projection:status',
    'wecomorg:orgSync:projection:full'
  )
WHERE r.label IN ('admin', 'luolifen_op')
  AND NOT EXISTS (
    SELECT 1 FROM base_sys_role_menu x
    WHERE x.roleId = r.id AND x.menuId = m.id
  );

-- ---------- 核对 ----------
SELECT
  id, parentId, name, perms, type, orderNum
FROM base_sys_menu
WHERE perms LIKE '%wecomorg:orgSync:projection:%'
ORDER BY id;
