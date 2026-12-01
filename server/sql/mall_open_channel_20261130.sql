-- ============================================================
-- 商城开放通道（/open/mall/*）建表 SQL  2026-11-30
-- 适用：生产 RDS / staging（人工审核 + 备份后执行）
-- 本地 lily-dev 等 synchronize:true 环境由 TypeORM 自动建表，可跳过 1-3 节
-- 约定：BaseEntity 列（createTime/updateTime/tenantId）由框架维护，
--       createTime/updateTime 为 'YYYY-MM-DD HH:mm:ss' varchar（字典序=时间序）
-- ============================================================

-- 1. 开放通道凭据：多品牌 + 接口作用域授权（2026-11-30 二次调整，fail-closed）
--    brandIds：simple-array（逗号分隔），'*' = 全部品牌，空 = 无授权
--    scopes：simple-array，取值 dict:read/code:inspect/code:verify/code:claim，空 = 无授权
CREATE TABLE IF NOT EXISTS `open_app_credential` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `brandIds` text COMMENT '授权品牌ID集合（* = 全部品牌，空 = 无授权）',
  `scopes` text COMMENT '授权接口集合（dict:read/code:inspect/code:verify/code:claim，空 = 无授权）',
  `appId` varchar(64) NOT NULL COMMENT '开放通道 AppId',
  `appSecret` varchar(128) NOT NULL COMMENT '开放通道 AppSecret（HMAC 需原始值，明文存储；加密挂账随密钥治理）',
  `status` int NOT NULL DEFAULT '1' COMMENT '状态',
  `remark` varchar(255) DEFAULT NULL COMMENT '备注（签发给哪个系统）',
  `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
  `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_open_app_credential_app_id` (`appId`),
  KEY `idx_open_app_credential_create_time` (`createTime`),
  KEY `idx_open_app_credential_update_time` (`updateTime`),
  KEY `idx_open_app_credential_tenant_id` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='开放通道凭据（多品牌 + 接口作用域）';

-- 1b. 旧结构（单品牌）升级：已按旧版建过表的执行本节
-- ALTER TABLE `open_app_credential`
--   DROP INDEX `idx_open_app_credential_brand_id`,
--   CHANGE COLUMN `brandId` `brandIds` text COMMENT '授权品牌ID集合（* = 全部品牌，空 = 无授权）',
--   ADD COLUMN `scopes` text COMMENT '授权接口集合（dict:read/code:inspect/code:verify/code:claim，空 = 无授权）' AFTER `brandIds`;
-- UPDATE `open_app_credential` SET `scopes` = 'dict:read,code:inspect,code:verify,code:claim' WHERE `scopes` IS NULL OR `scopes` = '';

-- 2. 签名防重放 nonce：(appId, nonce) 唯一索引，10 分钟窗口外由定时任务清理
CREATE TABLE IF NOT EXISTS `open_app_nonce` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `appId` varchar(64) NOT NULL COMMENT '开放通道 AppId',
  `nonce` varchar(64) NOT NULL COMMENT '请求随机串',
  `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
  `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_open_app_nonce_app_nonce` (`appId`, `nonce`),
  KEY `idx_open_app_nonce_create_time` (`createTime`),
  KEY `idx_open_app_nonce_update_time` (`updateTime`),
  KEY `idx_open_app_nonce_tenant_id` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='签名防重放 nonce';

-- 3. 码核销流水：每次核销一行（渠道 mall-商城 / member-会员端），复售后重领会新增一行；
--    claimRequestId 唯一索引实现商城幂等（会员端路径为 NULL，不占唯一约束）
CREATE TABLE IF NOT EXISTS `item_code_claim` (
  `id` int NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `claimId` varchar(64) NOT NULL COMMENT '核销单号（对外返回的 claimId）',
  `codeValue` varchar(255) NOT NULL COMMENT '码值（解密后的产品码）',
  `channel` varchar(255) NOT NULL DEFAULT 'mall' COMMENT '核销渠道 mall-商城 member-会员端',
  `claimRequestId` varchar(64) DEFAULT NULL COMMENT '幂等键（商城 claimRequestId，重试复用）',
  `memberRef` varchar(64) DEFAULT NULL COMMENT '会员标识（商城用户不透明 id；会员端渠道存本地 userId 字符串）',
  `phone` varchar(20) DEFAULT NULL COMMENT '手机号',
  `points` int NOT NULL COMMENT '当时入账积分（购买积分）',
  `status` varchar(255) NOT NULL DEFAULT 'CLAIMED' COMMENT '状态 CLAIMED-已核销 REVOKED-已撤销（退货回收）',
  `brandId` int NOT NULL COMMENT '品牌ID',
  `expertBonus` text COMMENT '应发美容师销售积分凭证（可空）JSON：{expertExternalId, phone, amount, voucherId}',
  `revokedAt` datetime DEFAULT NULL COMMENT '撤销时间（退货回收时写入）',
  `revokeReason` varchar(255) DEFAULT NULL COMMENT '撤销原因',
  `createTime` varchar(255) DEFAULT NULL COMMENT '创建时间',
  `updateTime` varchar(255) DEFAULT NULL COMMENT '更新时间',
  `tenantId` int DEFAULT NULL COMMENT '租户ID',
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_item_code_claim_claim_id` (`claimId`),
  UNIQUE KEY `idx_item_code_claim_claim_request_id` (`claimRequestId`),
  KEY `idx_item_code_claim_code_status` (`codeValue`, `status`),
  KEY `idx_item_code_claim_brand_id` (`brandId`),
  KEY `idx_item_code_claim_create_time` (`createTime`),
  KEY `idx_item_code_claim_update_time` (`updateTime`),
  KEY `idx_item_code_claim_tenant_id` (`tenantId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='码核销流水（每次核销一行）';

-- 3b. 核销流水补 productId 列（2026-12-01 契约补字段：claim / claim.get 响应带给商城，
--     商城按它算积分；本地 lily-dev synchronize 自动建列，生产/staging 执行本节）
ALTER TABLE `item_code_claim`
  ADD COLUMN `productId` int DEFAULT NULL COMMENT '码关联产品ID（可空：会员端老路径未回填）' AFTER `brandId`;

-- 4. 字典端点游标复合索引（(updateTime, id) 排序；本地 synchronize 不建，生产/staging 执行）
ALTER TABLE `dealer_dealer`
  ADD INDEX `idx_dealer_update_cursor` (`updateTime`, `id`);
ALTER TABLE `user_expert`
  ADD INDEX `idx_user_expert_update_cursor` (`updateTime`, `id`);
ALTER TABLE `product_product`
  ADD INDEX `idx_product_update_cursor` (`updateTime`, `id`);
