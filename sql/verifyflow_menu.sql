-- =============================================================================
-- 扫码记录 — admin 菜单与按钮权限（幂等：已存在则跳过）
-- 页面挂在「溯源管理」目录下（按名称定位）。
-- 角色授权请在 admin「权限管理」界面操作。
-- 控制器 controller/admin/verifyflow.ts → perms 前缀 itemcode:verifyflow:*
-- =============================================================================

-- 定位「溯源管理」目录
SET @traceDirId = (
  SELECT id FROM base_sys_menu WHERE name = '溯源管理' AND type = 0 ORDER BY id LIMIT 1
);

-- 1. 页面菜单：扫码记录
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @traceDirId, '扫码记录', '/itemcode/verifyflow', NULL, 1, 'icon-sold-out', 21,
  'modules/itemcode/views/verifyflow.vue', 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @traceDirId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE router = '/itemcode/verifyflow' AND type = 1) t
  );

-- 2. 按钮权限：扫码记录 page/list/info + 补全历史地区
SET @flowMenuId = (
  SELECT id FROM base_sys_menu WHERE router = '/itemcode/verifyflow' AND type = 1 ORDER BY id LIMIT 1
);

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @flowMenuId, '扫码记录权限', NULL,
  'itemcode:verifyflow:page,itemcode:verifyflow:list,itemcode:verifyflow:info,itemcode:verifyflow:fillMissingRegions',
  2, NULL, 0, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @flowMenuId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%itemcode:verifyflow:page%') t
  );
