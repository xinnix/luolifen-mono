-- =============================================================================
-- 积分账户拆分：用户品牌账户(accountType=0) / 美容师品牌账户(accountType=1)
-- 适用 MySQL。开发环境 TypeORM synchronize=true 会自动加列并切换唯一索引，
-- 但**不会执行数据拆分**，因此本脚本的「加列/拆索引」两段对开发库可跳过，
-- 「数据精确拆分」三段（备份 + 拆分 + 清零）开发库也需要执行一次以模拟生产拆分。
-- 生产环境（synchronize=false）请全程显式执行。执行前务必备份 user_account。
--
-- 业务背景：
--   拆分前 user_account 以 (userId, brandId) 唯一，同一行同时装购买池（currentPoints）
--   与销售池（salePoints），导致"只有美容师账户的人被顺便建立用户账户"、两类身份
--   同一行混池。拆分后增加 accountType 维度（0=用户账户只用购买池，1=美容师账户只用
--   销售池），唯一索引改为 (userId, brandId, accountType)，两类账户独立核算。
--   存量数据按积分池精确拆分，历史混入 currentPoints 的老销售积分（source=SALE_RECOMMEND）
--   不做追溯修正（保持与 sale_points 迁移"只分未来"一致的口径）。
-- 对应实体改动：
--   - UserAccountEntity 新增 accountType；唯一索引改为 uk_user_brand_type(userId,brandId,accountType)
-- =============================================================================

-- ============================================================
-- 0. 备份（先备份再改 schema；LIKE 保留原主键/索引/约束，供 RENAME 快速回滚）
-- ============================================================
CREATE TABLE `user_account_bak_20260903` LIKE `user_account`;
INSERT INTO `user_account_bak_20260903` SELECT * FROM `user_account`;

-- ============================================================
-- 1. 识别旧唯一索引名（执行后人工核对输出，替换下方 DROP 段中的占位名）
--    TypeORM 自动生成名通常为 IDX_<hash>
-- ============================================================
SHOW INDEX FROM `user_account` WHERE Non_unique = 0;

-- ============================================================
-- 2. 加列（默认 0=用户账户：存量语义不变，随后按池精确拆分）
--    开发库：若已由 synchronize 自动加列，本段可跳过
-- ============================================================
ALTER TABLE `user_account`
  ADD COLUMN `accountType` tinyint NOT NULL DEFAULT 0 COMMENT '账户类型 0用户账户 1美容师账户' AFTER `brandId`;

-- ============================================================
-- 3. 数据精确拆分（判定用"任一字段非零"而非 >0，避免销售积分花光的纯美容师被错留用户账户）
-- ============================================================
-- 3.1 拆分点一：购买池与销售池都有值的混合行（同人既消费又当美容师）→ 复制一条
--     accountType=1（仅带销售池 + 门店归属），购买池归零、boundExpert 置空（绑定属于用户账户）；
--     原行保留 accountType=0 + 购买池 + boundExpert。
INSERT INTO `user_account`
  (`userId`, `brandId`, `accountType`, `name`, `phone`, `isBound`,
   `currentPoints`, `totalPoints`, `salePoints`, `totalSalePoints`,
   `dealerId`, `dealerName`, `boundExpertId`, `boundExpertName`,
   `createTime`, `updateTime`, `tenantId`)
SELECT `userId`, `brandId`, 1, `name`, `phone`, `isBound`,
       0, 0, `salePoints`, `totalSalePoints`,
       `dealerId`, `dealerName`, NULL, NULL,
       `createTime`, `updateTime`, `tenantId`
FROM `user_account`
WHERE (`salePoints` <> 0 OR `totalSalePoints` <> 0)
  AND (`currentPoints` <> 0 OR `totalPoints` <> 0);

-- 3.2 拆分点二：销售池非零且购买池全零（纯美容师身份）→ 原行直接转为 accountType=1
UPDATE `user_account`
   SET `accountType` = 1
 WHERE `accountType` = 0
   AND (`salePoints` <> 0 OR `totalSalePoints` <> 0)
   AND (`currentPoints` = 0 AND `totalPoints` = 0);

-- 3.3 收尾：accountType=0 行清零销售池，保证"用户账户行只用购买池"
--     （命中 3.1 的原行；3.2 的行已转 accountType=1 不命中）
UPDATE `user_account`
   SET `salePoints` = 0, `totalSalePoints` = 0
 WHERE `accountType` = 0
   AND (`salePoints` <> 0 OR `totalSalePoints` <> 0);

-- ============================================================
-- 4. 唯一索引：删旧建新（旧索引名以第 1 步输出为准 → 替换下方占位名）
--    开发库：若已由 synchronize 自动 DROP/CREATE，本段可跳过
-- ============================================================
ALTER TABLE `user_account` DROP INDEX `IDX_<旧索引名占位，见第1步输出>`;
ALTER TABLE `user_account`
  ADD UNIQUE INDEX `uk_user_brand_type` (`userId`, `brandId`, `accountType`);

-- ============================================================
-- 迁移校验（迁移完成后执行，全部守恒即通过）
-- ============================================================
-- a) 总额守恒：购买池总和应留在 accountType=0，销售池总和应全在 accountType=1
SELECT
  (SELECT COALESCE(SUM(currentPoints),0)   FROM user_account WHERE accountType=0) AS cur0_now,
  (SELECT COALESCE(SUM(currentPoints),0)   FROM user_account_bak_20260903)         AS cur0_bak,
  (SELECT COALESCE(SUM(totalPoints),0)     FROM user_account WHERE accountType=0) AS tot0_now,
  (SELECT COALESCE(SUM(totalPoints),0)     FROM user_account_bak_20260903)         AS tot0_bak,
  (SELECT COALESCE(SUM(salePoints),0)      FROM user_account WHERE accountType=1) AS sale1_now,
  (SELECT COALESCE(SUM(salePoints),0)      FROM user_account_bak_20260903)         AS sale1_bak,
  (SELECT COALESCE(SUM(totalSalePoints),0) FROM user_account WHERE accountType=1) AS tsale1_now,
  (SELECT COALESCE(SUM(totalSalePoints),0) FROM user_account_bak_20260903)         AS tsale1_bak;

-- b) 行数守恒：现表行数 = 备份行数 + 两池都有值被拆分的行数
SELECT
  (SELECT COUNT(*) FROM user_account)                                               AS rows_now,
  (SELECT COUNT(*) FROM user_account_bak_20260903)                                  AS rows_bak,
  (SELECT COUNT(*) FROM user_account_bak_20260903
    WHERE (salePoints<>0 OR totalSalePoints<>0)
      AND (currentPoints<>0 OR totalPoints<>0))                                     AS split_rows;
-- 期望 rows_now = rows_bak + split_rows

-- c) 逐行守恒抽检（NULL 安全等值 <=> 处理可空 userId）
SELECT b.id, b.userId, b.brandId, b.phone,
  a0.currentPoints        AS cur0,      b.currentPoints        AS cur0_bak,
  a0.totalPoints          AS tot0,      b.totalPoints          AS tot0_bak,
  a1.salePoints           AS sale1,     b.salePoints           AS sale1_bak,
  a1.totalSalePoints      AS tsale1,    b.totalSalePoints      AS tsale1_bak
FROM user_account_bak_20260903 b
LEFT JOIN user_account a0 ON a0.userId<=>b.userId AND a0.brandId=b.brandId AND a0.accountType=0
LEFT JOIN user_account a1 ON a1.userId<=>b.userId AND a1.brandId=b.brandId AND a1.accountType=1
LIMIT 100;
-- 期望：cur0=cur0_bak；有销售数据的行 sale1=sale1_bak、tsale1=tsale1_bak；无销售数据的行 a1 为 NULL

-- ============================================================
-- 回滚（发布后发现问题、代码回退前的数据恢复；服务停摆时执行）
--   RENAME 换表：备份表结构与加列前完全一致（含旧唯一索引），RENAME 即原子回滚
-- ============================================================
-- RENAME TABLE `user_account` TO `user_account_split_tmp`,
--              `user_account_bak_20260903` TO `user_account`;
-- DROP TABLE `user_account_split_tmp`;