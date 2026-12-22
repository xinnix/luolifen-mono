-- =============================================================================
-- 员工端企业微信登录：staff_staff 增加企业微信成员 userid（2026-12-21，幂等可重复执行）
-- 用途：企微内 wx.qy.login -> /app/staff/login/qywx 命中员工账号；
--       以及员工票 payload.staff.qywxUserId 带出，供美丽俱乐部落库。
-- 开发环境 TypeORM synchronize=true 会自动建列/索引，本脚本可跳过；
-- 生产/测试环境（synchronize=false）需手工执行一次。
-- =============================================================================
ALTER TABLE `staff_staff`
  ADD COLUMN IF NOT EXISTS `qywxUserId` varchar(100) NULL COMMENT '企业微信成员userid';

ALTER TABLE `staff_staff`
  ADD INDEX IF NOT EXISTS `idx_staff_staff_qywx_user_id` (`qywxUserId`);
