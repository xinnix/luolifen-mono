-- =============================================================================
-- 企微部门 id 持久化映射（自动迁移，幂等可重复执行）
--
-- 背景：企微通讯录同步（runOrgSync）建部门时此前不落库企微返回的部门 id，
--       每次同步靠 (parentid, name) 匹配，改名/移动会错配或重建。
-- 方案：wecom_org_dept_map 记录 dealer_dealer.id → 企微部门 id 的一对一映射：
--       - 主键 id；dealerId 唯一（一个 mono 经销商/门店只对应一个企微部门）；
--       - 同步建部门成功后写入；再次同步优先按 wecomDeptId 定位并更新（改名/移动
--         调 department/update，而非重建）；未命中再回落 (parentid,name) 匹配并补写；
--       - 清理（cleanup）删除部门后按 wecomDeptId 清理对应映射。
-- 仅 CREATE TABLE IF NOT EXISTS，不包含任何数据回填或破坏性语句。
-- =============================================================================

CREATE TABLE IF NOT EXISTS `wecom_org_dept_map` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `dealerId` int NOT NULL COMMENT '经销商/门店ID（dealer_dealer.id）',
  `wecomDeptId` int NOT NULL COMMENT '企业微信部门ID',
  `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
  `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_wecom_org_dept_map_dealer` (`dealerId`),
  KEY `idx_wecom_org_dept_map_wecom_dept` (`wecomDeptId`),
  KEY `idx_wecom_org_dept_map_create_time` (`createTime`),
  KEY `idx_wecom_org_dept_map_update_time` (`updateTime`),
  KEY `idx_wecom_org_dept_map_tenant_id` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='企微部门ID映射（dealer_dealer.id → 企微部门id）';
