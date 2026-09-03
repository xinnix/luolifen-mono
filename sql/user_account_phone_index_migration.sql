-- =============================================================================
-- user_account 手机号关联查询索引
-- 业务背景：扫码领积分强制授权手机号后，领分事务内需按
--   (phone, brandId, accountType) 反查「后台导入、userId 为空」的挂起账户并回填 userId。
-- 若无索引，SERIALIZABLE 隔离级别下该条件查询会退化全表/next-key 锁，
-- 并发扫码互相阻塞甚至死锁；加该索引后为行级锁，与 item_code 行锁语义一致。
-- 适用 MySQL。
--   开发环境 TypeORM synchronize=true 会自动建索引，本脚本可跳过；
--   生产环境（synchronize=false）需显式执行。
-- 对应实体改动：UserAccountEntity 新增
--   @Index('idx_user_account_phone_brand_type', ['phone','brandId','accountType'])
-- =============================================================================
ALTER TABLE `user_account`
  ADD INDEX `idx_user_account_phone_brand_type` (`phone`, `brandId`, `accountType`);

-- =============================================================================
-- （可选，需评估线上重复数据后再执行）user_info 手机号唯一索引
-- 目的：从 DB 层固化「同一手机号只允许一个微信账号绑定」，阻止并发下的同号双绑。
-- MySQL 唯一索引允许多个 NULL，不影响未绑定手机号的用户。
-- 执行前先排查重复，确保无两行以上共用非空 phone：
--   SELECT phone, COUNT(*) FROM user_info WHERE phone IS NOT NULL GROUP BY phone HAVING COUNT(*) > 1;
-- 有重复需先人工清理/整合（保留代表账号，其余 phone 置空或合并），否则 ALTER 会失败。
-- 对应实体改动（当前仅应用层校验，未同步实体索引；如需 DB 层强制则在
--   UserInfoEntity 上加 @Index('uk_user_phone', ['phone'], { unique: true })）
-- =============================================================================
-- ALTER TABLE `user_info` ADD UNIQUE INDEX `uk_user_phone` (`phone`);