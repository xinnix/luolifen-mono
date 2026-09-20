-- =============================================================================
-- 产品批次（检测报告）— admin 菜单与按钮权限（幂等：已存在则跳过）
-- 页面挂在「溯源管理」目录（id=241，type=0，router 为空，故按名称定位）下。
-- 角色授权请在 admin「权限管理」界面操作。
-- 控制器 controller/admin/productbatch.ts → perms 前缀 itemcode:productbatch:*
-- =============================================================================

-- 定位「溯源管理」目录
SET @traceDirId = (
  SELECT id FROM base_sys_menu WHERE name = '溯源管理' AND type = 0 ORDER BY id LIMIT 1
);

-- 1. 页面菜单：产品批次
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @traceDirId, '产品批次', '/itemcode/productbatch', NULL, 1, 'icon-sold-out', 20,
  'modules/itemcode/views/productbatch.vue', 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @traceDirId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE router = '/itemcode/productbatch' AND type = 1) t
  );

-- 2. 按钮权限：产品批次 CRUD + 逐箱指派
SET @batchMenuId = (
  SELECT id FROM base_sys_menu WHERE router = '/itemcode/productbatch' AND type = 1 ORDER BY id LIMIT 1
);

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @batchMenuId, '产品批次权限', NULL,
  'itemcode:productbatch:add,itemcode:productbatch:update,itemcode:productbatch:delete,itemcode:productbatch:info,itemcode:productbatch:list,itemcode:productbatch:page,itemcode:productbatch:assignBatch,itemcode:productbatch:unassignBatch',
  2, NULL, 0, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @batchMenuId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%itemcode:productbatch:page%') t
  );
