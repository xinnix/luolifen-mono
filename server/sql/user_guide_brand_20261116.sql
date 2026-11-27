-- 美导归属品牌：导入时在弹窗选择品牌，落到 user_guide 自身（brandId/brandName）。
-- 管理端品牌筛选优先按 brandId，未归属品牌的历史数据回退「所属经销商代理品牌」口径。
-- 本地开发 synchronize:true 自动建列，无需执行本文件；生产环境手动执行一次。
ALTER TABLE `user_guide`
  ADD COLUMN `brandId` int NULL COMMENT '归属品牌Id（导入时指定，管理端品牌筛选优先按此字段）' AFTER `dealerId`,
  ADD COLUMN `brandName` varchar(255) NULL COMMENT '归属品牌名称' AFTER `brandId`;
