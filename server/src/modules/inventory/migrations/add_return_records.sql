-- 用户退货功能：退货记录表 + 产品码质量问题字段
-- 执行时间: 2026-08-15
-- 说明: 消费者退货功能。dev 环境由 synchronize 自动建表，本文件供生产库手动执行。

-- 1. 退货记录表
CREATE TABLE `inventory_return_records` (
  `id` BIGINT NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `codeValue` VARCHAR(255) NOT NULL COMMENT '码值',
  `returnOrderNumber` VARCHAR(64) NULL COMMENT '退货单号',
  `productId` BIGINT NULL COMMENT '关联产品ID',
  `productName` VARCHAR(255) NULL COMMENT '关联产品名称',
  `catNumber` VARCHAR(255) NULL COMMENT '关联产品货号',
  `brandId` BIGINT NULL COMMENT '关联品牌ID',
  `brandName` VARCHAR(255) NULL COMMENT '关联品牌名称',
  `soldDealerId` BIGINT NULL COMMENT '原售出门店ID',
  `soldDealerName` VARCHAR(255) NULL COMMENT '原售出门店名称',
  `dealerId` BIGINT NULL COMMENT '退货处理门店ID',
  `dealerName` VARCHAR(255) NULL COMMENT '退货处理门店名称',
  `buyerId` BIGINT NULL COMMENT '购买人ID',
  `buyerName` VARCHAR(255) NULL COMMENT '购买人名称',
  `recommenderId` BIGINT NULL COMMENT '推荐人ID',
  `recommenderName` VARCHAR(255) NULL COMMENT '推荐人名称',
  `isPointsReclaimed` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否回收积分 0-否 1-是',
  `reclaimedUserCount` INT NOT NULL DEFAULT 0 COMMENT '回收积分用户数',
  `reclaimedPointsTotal` INT NOT NULL DEFAULT 0 COMMENT '回收积分总数',
  `isQualityIssue` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否质量问题退货 0-否 1-是',
  `qualityIssueTime` DATETIME NULL COMMENT '质量问题时间',
  `soldTime` DATETIME NULL COMMENT '原售出时间',
  `remark` VARCHAR(255) NULL COMMENT '备注',
  `operatorId` BIGINT NULL COMMENT '操作人ID',
  `operatorName` VARCHAR(255) NULL COMMENT '操作人名称',
  `status` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '状态 0-正常 1-已撤销',
  `createTime` VARCHAR(255) NOT NULL COMMENT '创建时间',
  `updateTime` VARCHAR(255) NOT NULL COMMENT '更新时间',
  `tenantId` BIGINT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  KEY `idx_codeValue` (`codeValue`),
  KEY `idx_brandId` (`brandId`),
  KEY `idx_dealerId` (`dealerId`),
  KEY `idx_createTime` (`createTime`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='退货记录';

-- 2. 产品码表添加质量问题字段
ALTER TABLE `item_code_code`
ADD COLUMN `isQualityIssue` TINYINT(1) NOT NULL DEFAULT 0 COMMENT '是否质量问题退货 0-否 1-是' AFTER `destroyerId`,
ADD COLUMN `qualityIssueTime` DATETIME NULL COMMENT '质量问题时间' AFTER `isQualityIssue`;
