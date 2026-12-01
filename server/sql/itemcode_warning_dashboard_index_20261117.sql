-- 平台看板聚合查询复合索引：datapanel/platformDashboardService 的统计查询在码表百万级时
-- 依赖这些复合索引避免全表扫描（生产端冷查询从数秒级降到毫秒级）。
-- 本地开发 synchronize:true 自动建索引，无需执行本文件；生产环境手动执行一次。
-- 注意：码表写入量大（批量生码），建议低峰期执行。
ALTER TABLE `item_code_code`
  ADD INDEX `idx_code_brand_status_product` (`brandId`, `status`, `productId`),
  ADD INDEX `idx_code_brand_bindtime` (`brandId`, `bindTime`),
  ADD INDEX `idx_code_issold_brand_currentdealer` (`isSold`, `brandId`, `currentDealerId`);

ALTER TABLE `warning_warning`
  ADD INDEX `idx_warning_status_type_dealer` (`status`, `warningType`, `dealerId`);
