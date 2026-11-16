-- 修复导入经销商 province 字段的前导制表符
--
-- 背景：经销商/门店 Excel 导入的「省份」列源数据带前导制表符（如 "\t宁夏回族自治区"），
-- 落库后编辑页 cl-distpicker（el-cascader 按名称精确匹配）匹配失败，省市区回显为空。
-- 注意：MySQL 的 TRIM() 只剥离空格、不剥离 \t/\n/\r，必须用 REGEXP_REPLACE 清洗所有空白字符。
-- 后端已在 dealer.import() 入口统一 trim（dealer.ts），此脚本仅清洗存量数据。
--
-- 执行范围：生产库 lily（本地 lily-dev 已于 2026-09-21 执行）
-- 幂等：可重复执行，干净数据不受影响（WHERE 条件限定仅有变化的行）

UPDATE dealer_dealer
SET province = REGEXP_REPLACE(province, '^[[:space:]]+|[[:space:]]+$', '')
WHERE province IS NOT NULL
  AND province != REGEXP_REPLACE(province, '^[[:space:]]+|[[:space:]]+$', '');

UPDATE dealer_dealer
SET city = REGEXP_REPLACE(city, '^[[:space:]]+|[[:space:]]+$', '')
WHERE city IS NOT NULL
  AND city != REGEXP_REPLACE(city, '^[[:space:]]+|[[:space:]]+$', '');

UPDATE dealer_dealer
SET district = REGEXP_REPLACE(district, '^[[:space:]]+|[[:space:]]+$', '')
WHERE district IS NOT NULL
  AND district != REGEXP_REPLACE(district, '^[[:space:]]+|[[:space:]]+$', '');

-- 验证：预期返回 0
SELECT COUNT(*) AS remaining_dirty
FROM dealer_dealer
WHERE province REGEXP '^[[:space:]]|[[:space:]]$'
   OR city REGEXP '^[[:space:]]|[[:space:]]$'
   OR district REGEXP '^[[:space:]]|[[:space:]]$';
