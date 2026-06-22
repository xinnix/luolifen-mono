-- =============================================================================
-- 扫码积分按品牌拆分账户 — 数据迁移（策略：历史积分全部清零重计）
-- 适用 MySQL。执行前务必备份 user_account 表！
-- 开发环境若 TypeORM synchronize=true，加列/建索引会自动完成，
-- 此脚本主要用于生产环境显式执行；第 1 步 DELETE 仍需手动执行。
-- =============================================================================

-- 1. 清空历史积分余额（业务决策：清零重计，不拆分历史余额）
DELETE FROM `user_account`;

-- 2. 增加 brandId 列（实体 UserAccountEntity 已新增该字段）
ALTER TABLE `user_account`
  ADD COLUMN `brandId` int NOT NULL DEFAULT 0 COMMENT '品牌ID';

-- 3. 建立 (userId, brandId) 联合唯一索引（一个用户每个品牌一条账户）
ALTER TABLE `user_account`
  ADD UNIQUE INDEX `uk_user_brand` (`userId`, `brandId`);

-- 4. user_account_record（积分流水）保留作历史审计，不做改动。
--    新流水自动带 brandId（updateUserPointsLocal 已写入 detail.brandId）。

-- =============================================================================
-- 注意事项：
-- 1) 历史订单 order_order.brandId 为空：不影响（订单独立于积分余额），
--    新订单 submitOrder 已写入 brandId。
-- 2) 存量礼品 goods_goods.brandId 多为空：上线前需运营在后台逐个补录品牌，
--    否则小程序首页按品牌过滤会查不到这些礼品。
-- 3) brandId 列设了 DEFAULT 0 仅是为加列时不报错；清零重计后新记录都会带真实 brandId。
--    如需更严格，可后续将 DEFAULT 去掉。
-- =============================================================================
