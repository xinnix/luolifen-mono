-- =============================================================================
-- 品牌客户管理（user/listAccount）后台新增客户 — schema 迁移
-- 适用 MySQL。开发环境 TypeORM synchronize=true 会自动加列，无需执行；
-- 此脚本主要用于生产环境（synchronize=false）显式执行。执行前请备份 user_account。
-- 对应实体改动：UserAccountEntity 新增 name、isBound 列，userId 改为可空。
-- =============================================================================

-- 1. 新增「姓名」列：后台新增客户时录入，未关联小程序用户时作为显示名
ALTER TABLE `user_account`
  ADD COLUMN `name` varchar(255) NULL COMMENT '姓名（后台新增录入，未关联时作为显示名）' AFTER `brandId`;

-- 2. 新增「是否关联小程序用户」列：0=未关联，1=已关联
ALTER TABLE `user_account`
  ADD COLUMN `isBound` tinyint NOT NULL DEFAULT 0 COMMENT '是否关联小程序用户' AFTER `phone`;

-- 3. userId 改为可空：支持「用户尚未注册小程序」时的情形（userId 为空，待注册授权后回填）
ALTER TABLE `user_account`
  MODIFY COLUMN `userId` int NULL COMMENT '用户ID（未注册时为空，注册授权手机号后回填）';

-- =============================================================================
-- 说明：
-- 1) (userId, brandId) 唯一索引在 MySQL 下允许多个 NULL userId，因此
--    「同一品牌下同一手机号唯一」由后端 addBrandCustomer 的重复校验保证，
--    不依赖该唯一索引。
-- 2) 存量数据：已有关联账户 isBound 默认置 0；如需对存量已关联账户批量
--    补标为已关联，可执行：
--    UPDATE `user_account` SET `isBound` = 1 WHERE `userId` IS NOT NULL;
-- =============================================================================
