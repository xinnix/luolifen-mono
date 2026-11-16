-- 平台面板性能优化：码表补充索引（生产环境 synchronize:false，需手工执行）
-- 本地环境 synchronize:true 会自动创建，此文件仅供生产部署使用
-- 配套改动：datapanel 模块 platformDashboard 查询下沉 service + 5 分钟缓存

-- 生产趋势/月度统计（productionTrand 品牌分支、productionStats 本月上月指标）
ALTER TABLE `item_code_code` ADD INDEX `IDX_code_bind_time` (`bindTime`);

-- 门店售卖排行（storeSaleRank：isSold = 1，售出码占比极低，选择性好）
ALTER TABLE `item_code_code` ADD INDEX `IDX_code_is_sold` (`isSold`);
