-- 品牌排序字段：小程序品牌墙/联系客服品牌选择的展示顺序（数值越小越靠前）
-- 配合 brand_brand 表 2026-11 新增的客服品牌选择/按码推断特性使用
ALTER TABLE brand_brand
	ADD COLUMN sortOrder int NOT NULL DEFAULT 0 COMMENT '排序（数值越小越靠前，小程序品牌墙/客服品牌选择按此排序）';
