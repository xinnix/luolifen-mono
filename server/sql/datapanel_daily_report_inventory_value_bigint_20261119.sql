-- 经销商日报表 totalInventoryValue 溢出修复
-- 背景：库存总值（分）已达约 76 亿，超出 int 上限（2147483647），
--       导致 DealerDataSchedule 每天 02:00 生成日报失败
--       （生产日志 2026-11-17 ~ 2026-11-19 连续三天 "Out of range value for column 'totalInventoryValue'"）
-- 修复：字段类型 int -> bigint，与实体 dealerDailyReport.ts 同步
-- 影响：表数据量极小（每日每经销商 1 行），ALTER 瞬间完成
-- 注意：生产 synchronize=false，需手动执行本文件；
--       执行后调用 POST /admin/datapanel/dealerDashboard/generateDailyReport
--       按 2026-11-16 -> 11-17 -> 11-18 升序逐天回补日报

ALTER TABLE `datapanel_dealer_daily_report`
  MODIFY COLUMN `totalInventoryValue` BIGINT NOT NULL DEFAULT 0 COMMENT '库存总值（分）';
