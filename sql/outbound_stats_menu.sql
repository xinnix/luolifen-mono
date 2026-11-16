-- =============================================================================
-- 出货统计 — admin 菜单与按钮权限(幂等:已存在则跳过)
-- 页面挂在「产品流转」目录下(按名称定位,不依赖具体 id),
-- 排在「销售统计」(orderNum=7)之后。
-- 控制器 controller/admin/outboundStats.ts → perms 前缀 inventory:outboundStats:*
-- 明细弹窗复用流转单 info 接口,故按钮权限一并携带 inventory:transfer:info
-- 角色授权请在 admin「权限管理」界面操作。
-- =============================================================================

-- 定位「产品流转」目录
SET @flowDirId = (
  SELECT id FROM base_sys_menu WHERE name = '产品流转' AND type = 0 ORDER BY id LIMIT 1
);

-- 1. 页面菜单:出货统计
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @flowDirId, '出货统计', '/inventory/outboundStats', NULL, 1, 'icon-sold-out', 8,
  'modules/inventory/views/outboundStats.vue', 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @flowDirId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE router = '/inventory/outboundStats' AND type = 1) t
  );

-- 2. 按钮权限:统计查询 + 明细弹窗依赖的流转单 info
SET @statsMenuId = (
  SELECT id FROM base_sys_menu WHERE router = '/inventory/outboundStats' AND type = 1 ORDER BY id LIMIT 1
);

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @statsMenuId, '出货统计权限', NULL,
  'inventory:outboundStats:page,inventory:transfer:info',
  2, NULL, 0, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @statsMenuId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%inventory:outboundStats:page%') t
  );
