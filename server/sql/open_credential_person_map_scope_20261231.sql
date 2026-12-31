-- 开放通道凭据：给备注含「美丽俱乐部」的凭据补 query:person_map 作用域（2026-12-31）
-- 背景：item 232 新增人员主档映射增量查询 GET /open/mall/query/person_map，
--       供 meiliclub 定时对账拉取（取代人工导出文件），需要凭据具备 query:person_map。
-- 表：open_app_credential；列：scopes（simple-array，逗号分隔字符串存储，可能为 NULL/空串）
-- 只追加 query:person_map，不删除任何既有 scope；带 FIND_IN_SET 守卫，可重复执行无副作用。
-- 上线待办：staging / prod 发布时手工执行本文件（lily-dev 可按需执行）。
UPDATE open_app_credential
SET scopes = CONCAT_WS(',', NULLIF(scopes, ''), 'query:person_map')
WHERE remark LIKE '%美丽俱乐部%'
  AND COALESCE(FIND_IN_SET('query:person_map', scopes), 0) = 0;
