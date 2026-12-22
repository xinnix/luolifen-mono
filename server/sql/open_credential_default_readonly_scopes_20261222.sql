-- 开放通道凭据：给备注含「美丽俱乐部」的内置凭据默认追加全部已注册的只读查询 scope（2026-12-22）
-- 表：open_app_credential；列：scopes（simple-array，逗号分隔字符串存储，可能为 NULL/空串）
-- 只追加已注册的 query:* scope（共 8 项），不删除任何既有 scope、不追加 write:* / staff:*；
-- 每条语句都带 FIND_IN_SET 守卫，可重复执行无副作用（已存在则不更新）。
-- 上线待办：staging / prod 发布时手工执行本文件（lily-dev 可按需执行）。
UPDATE open_app_credential
SET scopes = CONCAT_WS(',', NULLIF(scopes, ''), 'query:inventory')
WHERE remark LIKE '%美丽俱乐部%'
  AND COALESCE(FIND_IN_SET('query:inventory', scopes), 0) = 0;

UPDATE open_app_credential
SET scopes = CONCAT_WS(',', NULLIF(scopes, ''), 'query:transfers')
WHERE remark LIKE '%美丽俱乐部%'
  AND COALESCE(FIND_IN_SET('query:transfers', scopes), 0) = 0;

UPDATE open_app_credential
SET scopes = CONCAT_WS(',', NULLIF(scopes, ''), 'query:performance')
WHERE remark LIKE '%美丽俱乐部%'
  AND COALESCE(FIND_IN_SET('query:performance', scopes), 0) = 0;

UPDATE open_app_credential
SET scopes = CONCAT_WS(',', NULLIF(scopes, ''), 'query:overview')
WHERE remark LIKE '%美丽俱乐部%'
  AND COALESCE(FIND_IN_SET('query:overview', scopes), 0) = 0;

UPDATE open_app_credential
SET scopes = CONCAT_WS(',', NULLIF(scopes, ''), 'query:products')
WHERE remark LIKE '%美丽俱乐部%'
  AND COALESCE(FIND_IN_SET('query:products', scopes), 0) = 0;

UPDATE open_app_credential
SET scopes = CONCAT_WS(',', NULLIF(scopes, ''), 'query:customer_activity')
WHERE remark LIKE '%美丽俱乐部%'
  AND COALESCE(FIND_IN_SET('query:customer_activity', scopes), 0) = 0;

UPDATE open_app_credential
SET scopes = CONCAT_WS(',', NULLIF(scopes, ''), 'query:store_metrics')
WHERE remark LIKE '%美丽俱乐部%'
  AND COALESCE(FIND_IN_SET('query:store_metrics', scopes), 0) = 0;

UPDATE open_app_credential
SET scopes = CONCAT_WS(',', NULLIF(scopes, ''), 'query:guide_overview')
WHERE remark LIKE '%美丽俱乐部%'
  AND COALESCE(FIND_IN_SET('query:guide_overview', scopes), 0) = 0;
