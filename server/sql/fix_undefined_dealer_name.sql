-- 修复历史脏数据:user_expert.dealerName 拼接上级门店时未判空,
-- 上级门店不存在时写入字面量 "undefined-undefined",并经员工账号供给
-- (staff/service/provision.ts)同步到 base_sys_user.dealerName。
-- 代码侧修复:user/service/expert.ts 拼接前判空(2026-12-08)。
-- 上级门店缺失时置空字符串,员工端显示「未关联门店」。

UPDATE user_expert SET dealerName = '' WHERE dealerName LIKE '%undefined%';

UPDATE base_sys_user SET dealerName = '' WHERE dealerName LIKE '%undefined%';
