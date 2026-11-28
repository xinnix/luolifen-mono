-- =============================================================================
-- 退货统计 — admin 菜单与按钮权限(幂等:已存在则跳过)
-- 页面挂在「产品流转」目录下(按名称定位,不依赖具体 id),
-- 排在「出货统计」(orderNum=8)之后。
-- 统计口径:inventory_transfer 中 type=1(退货) 且 toDealerId=1(总部),
-- 默认只计已完成(status=1,货已确认入总部库)。
-- 控制器 controller/admin/returnStats.ts → perms 前缀 inventory:returnStats:*
-- 明细弹窗复用流转单 info 接口,故按钮权限一并携带 inventory:transfer:info
-- 角色授权:正式入口是 admin「权限管理」界面;文末附 SQL 直授脚本(对齐
-- 「销售统计」的授权口径:总部管理员/总部客服/品牌管理员),SQL 直授不会刷
-- 权限缓存,相关用户需重新登录或界面重新保存一次角色后生效。
-- =============================================================================

-- 定位「产品流转」目录
SET @flowDirId = (
  SELECT id FROM base_sys_menu WHERE name = '产品流转' AND type = 0 ORDER BY id LIMIT 1
);

-- 1. 页面菜单:退货统计
INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @flowDirId, '退货统计', '/inventory/returnStats', NULL, 1, 'icon-sold-out', 9,
  'modules/inventory/views/returnStats.vue', 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @flowDirId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE router = '/inventory/returnStats' AND type = 1) t
  );

-- 2. 按钮权限:统计查询 + 明细弹窗依赖的流转单 info
SET @statsMenuId = (
  SELECT id FROM base_sys_menu WHERE router = '/inventory/returnStats' AND type = 1 ORDER BY id LIMIT 1
);

INSERT INTO base_sys_menu
  (`parentId`, `name`, `router`, `perms`, `type`, `icon`, `orderNum`, `viewPath`, `keepAlive`, `isShow`, `createTime`, `updateTime`)
SELECT
  @statsMenuId, '退货统计权限', NULL,
  'inventory:returnStats:page,inventory:transfer:info',
  2, NULL, 0, NULL, 1, 1,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM DUAL
WHERE @statsMenuId IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM (SELECT id FROM base_sys_menu WHERE perms LIKE '%inventory:returnStats:page%') t
  );

-- 3. (可选)SQL 直授角色:总部管理员(5)/总部客服(8)/品牌管理员(11),
--    与「销售统计」菜单的持有角色一致;超管走框架旁路无需授权。
--    直接执行本段后需相关用户重新登录(或界面重存角色)刷新权限缓存。
INSERT INTO base_sys_role_menu (`roleId`, `menuId`, `createTime`, `updateTime`)
SELECT r.id, m.id,
  DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')
FROM base_sys_role r
JOIN base_sys_menu m
  ON m.router = '/inventory/returnStats'
  OR m.perms LIKE '%inventory:returnStats%'
WHERE r.id IN (5, 8, 11)
  AND NOT EXISTS (
    SELECT 1 FROM base_sys_role_menu x WHERE x.roleId = r.id AND x.menuId = m.id
  );
