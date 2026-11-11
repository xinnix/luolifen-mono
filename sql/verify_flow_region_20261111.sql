-- =============================================================================
-- 扫码记录:流水表补「扫码地区」三列 + 查询索引(生产手工执行)
-- 本地开发 synchronize:true 自动建列建索引,本脚本仅供生产库执行。
-- MySQL 8 不支持 ADD COLUMN IF NOT EXISTS:执行前先确认列/索引不存在:
--   SELECT COLUMN_NAME FROM information_schema.COLUMNS
--    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'item_code_verify_flow'
--      AND COLUMN_NAME IN ('province','city','district');
--   SHOW INDEX FROM item_code_verify_flow WHERE Key_name = 'idx_item_code_verify_flow_verify_time';
--   SHOW INDEX FROM item_code_verify_log  WHERE Key_name = 'idx_item_code_verify_log_code';
-- =============================================================================

ALTER TABLE item_code_verify_flow
  ADD COLUMN province varchar(64) DEFAULT NULL COMMENT '扫码省(高德逆地理编码,坐标为空或解析失败时为空)',
  ADD COLUMN city varchar(64) DEFAULT NULL COMMENT '扫码市(直辖市时高德city为空,回落取省)',
  ADD COLUMN district varchar(64) DEFAULT NULL COMMENT '扫码区',
  ADD INDEX idx_item_code_verify_flow_verify_time (verifyTime);

-- 扫码记录页按 code LEFT JOIN 本表判定首次/重复扫码,无索引会逐行全表扫
ALTER TABLE item_code_verify_log
  ADD INDEX idx_item_code_verify_log_code (code);
