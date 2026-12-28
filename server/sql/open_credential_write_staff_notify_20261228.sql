-- 开放通道凭据：给备注含「美丽俱乐部」且启用（status = 1）的凭据幂等追加 write:staff_notify 作用域（2026-12-28）
-- 背景：企微 1+N 分层架构下，各品牌商城经开放通道 POST /open/mall/notify/staff-wecom
--       由中台集团员工自建应用统一发送员工企微通知卡片，需凭据具备 write:staff_notify 权限。
-- 表：open_app_credential；列：scopes（simple-array，逗号分隔字符串存储，可能为 NULL/空串）
-- 只追加 write:staff_notify，不删除任何既有 scope；带 FIND_IN_SET 守卫，可重复执行无副作用。
-- 上线待办：staging / prod 发布时手工执行本文件（lily-dev 可按需执行）。
UPDATE open_app_credential
SET scopes = CONCAT_WS(',', NULLIF(scopes, ''), 'write:staff_notify')
WHERE remark LIKE '%美丽俱乐部%'
  AND status = 1
  AND COALESCE(FIND_IN_SET('write:staff_notify', scopes), 0) = 0;
