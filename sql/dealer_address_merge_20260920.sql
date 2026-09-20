-- dealer 地址字段统一：address 为唯一权威地址，detailAddress 废弃（列保留）
-- 仅合并 address 为空且 detailAddress 有值的行，不覆盖已有 address
-- 本地 lily-dev 验证影响 0 行；生产执行前先跑校验 SELECT 核对影响范围，执行后校验期望 0
--
-- 校验 SELECT（执行前）：
-- SELECT id, name, address, detailAddress FROM dealer_dealer
--   WHERE (address IS NULL OR address = '') AND detailAddress IS NOT NULL AND detailAddress != '';
-- 校验 SELECT（执行后，期望 0 行）：
-- SELECT COUNT(*) FROM dealer_dealer
--   WHERE (address IS NULL OR address = '') AND detailAddress IS NOT NULL AND detailAddress != '';

UPDATE `dealer_dealer`
SET `address` = `detailAddress`
WHERE (`address` IS NULL OR `address` = '')
  AND `detailAddress` IS NOT NULL
  AND `detailAddress` != '';
-- 不加 isDeleted 过滤：已删除行也合并，保证未来恢复数据时口径一致
