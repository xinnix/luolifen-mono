-- =============================================================================
-- conf_conf 新增「美导登记业绩天数限制」配置
-- 业务规则：顾客扫码领取积分（item_code_code.isSold=1 且写入 soldTime）后，
--   美导从第 N 个自然日起不可再对该码登记业绩；当天为第1天，
--   即可登记窗口为售出当天至第 N-1 天全天，第 N 天 0 点起拦截。
-- 默认 N=3（顾客周一扫码，周一、周二可登记，周三 0 点起禁止）；0 表示不限制。
-- 管理入口：admin 后台「全局参数设定」→「美导业绩配置」。
-- 对应实体改动：ConfConfEntity 新增 guidePerformanceRecordDays。
-- 适用 MySQL。
--   开发环境 TypeORM synchronize=true 会自动加列，本脚本可跳过；
--   生产环境（synchronize=false）需显式执行。
-- =============================================================================
ALTER TABLE `conf_conf`
  ADD COLUMN `guidePerformanceRecordDays` int NOT NULL DEFAULT 3
    COMMENT '美导登记业绩天数限制（顾客扫码领取积分后第N天起不可登记，当天为第1天，0表示不限制）';
