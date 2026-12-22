-- ============================================================
-- 美导下辖门店 / 美导巡店签到 建表 + 开放通道凭据作用域（2026-12-20）
-- 适用：MySQL 8；本地开发 synchronize:true 由 TypeORM 自动建表，可跳过建表段；
--       staging / 生产（synchronize:false）需手工执行本脚本（可重复执行风格）。
--
-- 说明：
--   - BaseEntity 的 createTime/updateTime 在实体里是 varchar 转换器列；
--     本脚本按需求写为 datetime 默认 CURRENT_TIMESTAMP，写入值仍是
--     'YYYY-MM-DD HH:mm:ss' 字符串，MySQL 可直接写入 datetime 列；
--     另补 tenantId 列与 BaseEntity 对齐（关闭多租户，恒为 NULL）。
--   - user_guide_store：美导 ↔ 门店 多对多，(guideId, storeId) 唯一。
--   - guide_store_visit：美导巡店签到，(guideId, storeId, visitDate) 唯一
--     （同店同天只记一次，visitDate 为 UTC+8 日桶 YYYY-MM-DD）。
--   - open_app_credential：给已有 query:overview 作用域的凭据追加
--     query:guide_overview（NOT LIKE 守卫，可重复执行；不写死 appId）。
-- ============================================================

CREATE TABLE IF NOT EXISTS `user_guide_store` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `guideId` int NOT NULL COMMENT '美导id(user_guide.id)',
  `storeId` int NOT NULL COMMENT '门店id(dealer_dealer.id,isStore=1)',
  `createBy` varchar(64) DEFAULT NULL COMMENT '创建人（管理员账号id或姓名）',
  `createTime` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updateTime` datetime DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_guide_store_guide_store` (`guideId`, `storeId`),
  KEY `idx_user_guide_store_guide` (`guideId`),
  KEY `idx_user_guide_store_store` (`storeId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='美导下辖门店';

CREATE TABLE IF NOT EXISTS `guide_store_visit` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `guideId` int NOT NULL COMMENT '美导id(user_guide.id)',
  `storeId` int NOT NULL COMMENT '门店id(dealer_dealer.id,isStore=1)',
  `visitDate` varchar(10) NOT NULL COMMENT '巡店日期 YYYY-MM-DD（UTC+8 日桶）',
  `visitedAt` datetime NOT NULL COMMENT '精确签到时刻',
  `latitude` decimal(10,7) DEFAULT NULL COMMENT '上报纬度',
  `longitude` decimal(10,7) DEFAULT NULL COMMENT '上报经度',
  `distanceMeters` int DEFAULT NULL COMMENT '距门店距离（米，门店无坐标时为空）',
  `source` varchar(20) NOT NULL DEFAULT 'CHECKIN' COMMENT '签到来源',
  `createTime` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  `updateTime` datetime DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_guide_store_visit_guide_store_date` (`guideId`, `storeId`, `visitDate`),
  KEY `idx_guide_store_visit_guide` (`guideId`),
  KEY `idx_guide_store_visit_store` (`storeId`),
  KEY `idx_guide_store_visit_date` (`visitDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='美导巡店签到';

-- 已有 query:overview 作用域的凭据（meiliclub 等）追加 query:guide_overview
UPDATE `open_app_credential`
SET `scopes` = CONCAT(`scopes`, ',query:guide_overview')
WHERE `scopes` LIKE '%query:overview%'
  AND `scopes` NOT LIKE '%query:guide_overview%';
