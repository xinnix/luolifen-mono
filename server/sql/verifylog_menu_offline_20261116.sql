-- 下线「正品验证日志」菜单(按码汇总验真列表,router=/itemcode/verifylog)
-- 背景:2026-11 item_code_verify_log 停写归档(扫码流水表 item_code_verify_flow 已覆盖全部增量信息,
-- 每次验真的汇总双写已移除,verifylog 页面/控制器已删除),页面数据停更故菜单一并下线。
-- 含其子按钮(如「新增」);配套代码改动见 itemcode 模块 veritylog.ts / verifyflow.ts / app/verify.ts。
DELETE FROM base_sys_role_menu
WHERE menuId IN (
  SELECT id FROM (SELECT id FROM base_sys_menu WHERE router = '/itemcode/verifylog') t
);
DELETE FROM base_sys_menu
WHERE parentId = (SELECT id FROM (SELECT id FROM base_sys_menu WHERE router = '/itemcode/verifylog') t);
DELETE FROM base_sys_menu WHERE router = '/itemcode/verifylog';
