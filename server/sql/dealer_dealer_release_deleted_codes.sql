-- =============================================================================
-- 软删除经销商释放编号 — 数据迁移
-- 背景：dealer_dealer.dealerCode 有唯一索引，软删除(isDeleted=1)的记录仍占用编号，
--       导致新导入同一编号的经销商时唯一索引冲突。
-- 修复：软删除时已改为同时清空 dealerCode（见 service/dealer.ts delete 方法）。
--       本脚本用于处理「已存在的存量软删除记录」，释放它们占用的编号。
-- 适用 MySQL。执行前务必备份 dealer_dealer 表！
-- =============================================================================

-- 将所有软删除经销商的 dealerCode 置为 NULL，释放唯一索引。
-- dealerCode 列 nullable=true，MySQL 唯一索引允许多个 NULL，互不冲突，安全。
UPDATE `dealer_dealer`
SET `dealerCode` = NULL
WHERE `isDeleted` = 1
  AND `dealerCode` IS NOT NULL;

-- 校验：确认没有残留的"软删除记录仍占用非空编号"
SELECT COUNT(*) AS remaining_deleted_with_code
FROM `dealer_dealer`
WHERE `isDeleted` = 1 AND `dealerCode` IS NOT NULL;
-- 期望 remaining_deleted_with_code = 0

-- =============================================================================
-- 注意事项：
-- 1) 仅置空 dealerCode，不清除记录、不动任何关联数据（订单/库存/码/用户等安全）。
-- 2) 若某 dealerCode 同时存在于一条活跃记录和一条软删除记录，则唯一索引本就
--    不允许，属异常数据，需人工排查（正常不会发生）。
-- 3) 后续软删除新经销商会自动清空 dealerCode，无需再手动迁移。
-- =============================================================================
