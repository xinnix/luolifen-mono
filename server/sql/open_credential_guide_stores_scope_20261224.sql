-- 开放通道凭据：给备注含「美丽俱乐部」的凭据补 query:guide_stores 作用域（2026-12-24）
-- 背景：20261222 的 open_credential_default_readonly_scopes_20261222.sql 只补了当时已注册的
--       8 个 query:*；12-20 新增的 query:guide_stores（美导服务门店只读查询）未覆盖，
--       已执行过旧脚本的环境需再执行本脚本。旧脚本保持不动，本脚本可重复执行无副作用。
-- 表：open_app_credential；列：scopes（simple-array，逗号分隔字符串存储，可能为 NULL/空串）
-- 只追加 query:guide_stores，不删除任何既有 scope、不自动追加 write:guide_stores / staff:ticket
-- （写入与员工票作用域需管理员按需评估手动勾选）。
-- 上线待办：staging / prod 发布时手工执行本文件（lily-dev 可按需执行）。
UPDATE open_app_credential
SET scopes = CONCAT_WS(',', NULLIF(scopes, ''), 'query:guide_stores')
WHERE remark LIKE '%美丽俱乐部%'
  AND COALESCE(FIND_IN_SET('query:guide_stores', scopes), 0) = 0;
