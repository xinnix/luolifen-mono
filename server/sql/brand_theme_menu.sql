-- =============================================================================
-- 品牌主题 — admin 菜单与按钮权限（幂等：已存在则跳过）
-- 执行前先确认「品牌与产品」目录的 router（本库为 '/brand'）：
--   SELECT id, name, router FROM base_sys_menu WHERE type = 0 AND router LIKE '%brand%';
-- 角色授权（哪些角色可见该菜单）请在 admin「权限管理」界面操作。
-- =============================================================================

-- 定位「品牌与产品」目录
SET @brandDirId = (
  SELECT id FROM base_sys_menu WHERE router = '/brand' AND type = 0 ORDER BY id LIMIT 1
);

-- 1. 页面菜单：主题管理
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @brandDirId, '主题管理', '/brand/theme', NULL, 1, 'icon-tag', 2,
  'modules/brand/views/theme.vue', 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @brandDirId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE router = '/brand/theme' AND type = 1) t
  );

-- 2. 按钮权限：主题管理下的 CRUD 权限标识
SET @themeMenuId = (
  SELECT id FROM base_sys_menu WHERE router = '/brand/theme' AND type = 1 ORDER BY id LIMIT 1
);

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @themeMenuId, '主题权限', NULL,
  'brand:theme:add,brand:theme:update,brand:theme:delete,brand:theme:info,brand:theme:list,brand:theme:page',
  2, NULL, 0, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @themeMenuId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%brand:theme:page%') t
  );
