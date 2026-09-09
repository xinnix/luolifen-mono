-- =============================================================================
-- 品牌主题 — 建表与种子数据
-- 适用 MySQL（生产环境）。本地 lily-dev 的建表/加列由 TypeORM synchronize=true
-- 自动完成，但种子数据仍需手动执行本脚本（生产 initDB=false，db.json 不生效）。
-- 幂等：可重复执行（种子走 ON DUPLICATE KEY UPDATE）。
-- =============================================================================

-- 1. 主题表（列型对齐 BaseEntity：id 自增 / createTime updateTime varchar / tenantId）
CREATE TABLE IF NOT EXISTS `brand_theme` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `createTime` varchar(255) NOT NULL COMMENT '创建时间',
  `updateTime` varchar(255) NOT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  `name` varchar(50) NOT NULL COMMENT '主题名称',
  `code` varchar(50) NOT NULL COMMENT '主题唯一编码',
  `primaryColor` varchar(20) NOT NULL DEFAULT '#C67C5C' COMMENT '主色',
  `primaryColorDark` varchar(20) NOT NULL DEFAULT '#B5695D' COMMENT '主色深端（按压态/渐变深端/积分数字深色）',
  `primaryColorLight` varchar(20) NOT NULL DEFAULT '#E89B7A' COMMENT '主色浅端（装饰渐变用）',
  `primaryBg` varchar(20) NOT NULL DEFAULT '#F9F4F2' COMMENT '主色浅底',
  `primaryBorder` varchar(20) NOT NULL DEFAULT '#E8D8D0' COMMENT '主色浅底描边',
  `points` varchar(20) NOT NULL DEFAULT '#C67C5C' COMMENT '积分数字色',
  `sortOrder` int NOT NULL DEFAULT '0' COMMENT '排序',
  `status` int NOT NULL DEFAULT '1' COMMENT '状态',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci COMMENT='品牌主题';

-- 2. 品牌表加主题编码列（本地已由 synchronize 自动加；此语句供生产执行，
--    重复执行报 Duplicate column 可忽略）
ALTER TABLE `brand_brand`
  ADD COLUMN `themeCode` varchar(50) NULL COMMENT '主题编码（关联 brand_theme.code，空 = 默认主题）';

-- 3. 四套主题种子（default = 现有玫瑰金；色板值与 userapp styles/theme.ts 的
--    THEME_PRESETS 保持一致，改色板两边同步）
INSERT INTO `brand_theme`
  (`name`, `code`, `primaryColor`, `primaryColorDark`, `primaryColorLight`,
   `primaryBg`, `primaryBorder`, `points`, `sortOrder`, `status`, `createTime`, `updateTime`)
VALUES
  ('默认主题',   'default',     '#C67C5C', '#B5695D', '#E89B7A', '#F9F4F2', '#E8D8D0', '#C67C5C', 0, 1, DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')),
  ('葛林若',     'gelinruo',    '#FF977D', '#ED5B39', '#FFB49E', '#FFF3EE', '#FFD9CC', '#ED5B39', 1, 1, DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')),
  ('圣迪妮尔',   'shengdinier', '#7605A5', '#5C0383', '#9B3FD1', '#F7EBFD', '#E1C8F2', '#7605A5', 2, 1, DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s')),
  ('黛昂丝',     'daiangsi',    '#0B9BD3', '#087BAA', '#55BBE4', '#EAF7FD', '#C4E6F7', '#0B9BD3', 3, 1, DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'), DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s'))
ON DUPLICATE KEY UPDATE
  `name` = VALUES(`name`),
  `primaryColor` = VALUES(`primaryColor`),
  `primaryColorDark` = VALUES(`primaryColorDark`),
  `primaryColorLight` = VALUES(`primaryColorLight`),
  `primaryBg` = VALUES(`primaryBg`),
  `primaryBorder` = VALUES(`primaryBorder`),
  `points` = VALUES(`points`),
  `updateTime` = DATE_FORMAT(NOW(), '%Y-%m-%d %H:%i:%s');

-- 4. 存量品牌映射（品牌名以各环境实际数据为准，执行前先 SELECT 确认；
--    也可以在 admin「品牌管理」界面上逐个选择主题，效果相同）
-- UPDATE `brand_brand` SET `themeCode` = 'gelinruo'    WHERE `name` = '葛林若';
-- UPDATE `brand_brand` SET `themeCode` = 'shengdinier' WHERE `name` = '圣迪妮尔';
-- UPDATE `brand_brand` SET `themeCode` = 'daiangsi'    WHERE `name` = '黛昂丝';
