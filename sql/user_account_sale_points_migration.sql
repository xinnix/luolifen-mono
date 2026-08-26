-- =============================================================================
-- 产品专家商城 — 积分池拆分 & 专家礼品 schema 迁移
-- 适用 MySQL。开发环境 TypeORM synchronize=true 会自动加列，无需执行；
-- 此脚本主要用于生产环境（synchronize=false）显式执行。执行前请备份相关表。
--
-- 业务背景：积分账户拆分「购买积分(currentPoints)」与「销售积分(salePoints)」。
-- 历史已混入 currentPoints 的销售积分（source=SALE_RECOMMEND）不迁移（只分未来），
-- 因此所有新列默认 0，存量数据语义 = 购买池。
-- 对应实体改动：
--   - UserAccountEntity   新增 salePoints / totalSalePoints
--   - UserAccountRecordEntity 新增 pool
--   - OrderOrderEntity    新增 pointsPool
--   - GoodsGoodsEntity    新增 targetType
-- =============================================================================

-- 1. user_account 销售积分两列（默认 0：存量历史混合积分不拆分，继续留在 currentPoints）
ALTER TABLE `user_account`
  ADD COLUMN `salePoints` int NOT NULL DEFAULT 0 COMMENT '销售积分' AFTER `totalPoints`;
ALTER TABLE `user_account`
  ADD COLUMN `totalSalePoints` int NOT NULL DEFAULT 0 COMMENT '累计销售积分' AFTER `salePoints`;

-- 2. user_account_record 积分池列（默认 0=购买池：历史 SALE_RECOMMEND 已混入 currentPoints，标为购买池）
ALTER TABLE `user_account_record`
  ADD COLUMN `pool` tinyint NOT NULL DEFAULT 0 COMMENT '积分池 0购买 1销售' AFTER `source`;

-- 3. order_order 积分池列（默认 0=购买池）
ALTER TABLE `order_order`
  ADD COLUMN `pointsPool` tinyint NOT NULL DEFAULT 0 COMMENT '积分池 0购买 1销售' AFTER `payType`;

-- 4. goods_goods 礼品类型列（默认 0=普通：存量礼品均为普通商城礼品）
ALTER TABLE `goods_goods`
  ADD COLUMN `targetType` tinyint NOT NULL DEFAULT 0 COMMENT '礼品类型 0普通 1产品专家' AFTER `payType`;

-- =============================================================================
-- 说明：
-- 1) 代码侧 awardUserPointsInTx / claimSalePointsInTx 挂起记录 / deductUserPointsInTransaction
--    会显式写 record.pool（SALE_RECOMMEND=1、购买=0、退货=0），以便审计与冲销。
-- 2) 若后续需要把"历史销售积分也从 currentPoints 划出到 salePoints"（口径上购买池变纯），
--    可另行执行（本迭代不做）：
--    UPDATE user_account a
--      JOIN (
--        SELECT accountId, SUM(points) sale FROM user_account_record
--        WHERE source='SALE_RECOMMEND' AND status=1 GROUP BY accountId
--      ) r ON r.accountId = a.id
--      SET a.salePoints = r.sale, a.totalSalePoints = r.sale,
--          a.currentPoints = GREATEST(a.currentPoints - r.sale, 0),
--          a.totalPoints = GREATEST(a.totalPoints - r.sale, 0);
--    该语句会改变存量用户余额，需产品确认后单独执行。
-- =============================================================================