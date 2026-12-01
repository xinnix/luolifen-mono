-- 员工端 M1:账号映射与商城地址配置(幂等,可重复执行)
-- 拆分方案 §5.2:user_guide / user_expert 加 adminUserId,按手机号回填,后台可指认;
-- §5.6:brand_conf 加美丽俱乐部地址字段(签票接口返回给员工端)。

-- 1. 账号映射列
ALTER TABLE `user_guide`
  ADD COLUMN IF NOT EXISTS `adminUserId` int NULL COMMENT '关联管理员ID(base_sys_user.id,任务派发与范围解析用)';
ALTER TABLE `user_guide`
  ADD INDEX IF NOT EXISTS `idx_user_guide_admin_user_id` (`adminUserId`);

ALTER TABLE `user_expert`
  ADD COLUMN IF NOT EXISTS `adminUserId` int NULL COMMENT '关联管理员ID(base_sys_user.id,任务派发与范围解析用)';
ALTER TABLE `user_expert`
  ADD INDEX IF NOT EXISTS `idx_user_expert_admin_user_id` (`adminUserId`);

-- 2. 按手机号回填(幂等:只填空值,不覆盖人工指认)
-- 同一手机号存在多个管理员账号时,取经销商归属一致者优先;仍多条时取 id 最小者。
UPDATE `user_guide` g
JOIN (
  SELECT u.phone, u.id AS admin_id, u.dealerId
  FROM base_sys_user u
  JOIN (
    SELECT phone, MIN(id) AS id
    FROM base_sys_user
    WHERE phone IS NOT NULL AND phone <> ''
    GROUP BY phone
  ) m ON m.id = u.id
) a ON a.phone = g.phone
SET g.`adminUserId` = a.admin_id
WHERE (g.`adminUserId` IS NULL OR g.`adminUserId` = 0)
  AND g.phone IS NOT NULL AND g.phone <> '';

UPDATE `user_expert` e
JOIN (
  SELECT u.phone, u.id AS admin_id, u.dealerId
  FROM base_sys_user u
  JOIN (
    SELECT phone, MIN(id) AS id
    FROM base_sys_user
    WHERE phone IS NOT NULL AND phone <> ''
    GROUP BY phone
  ) m ON m.id = u.id
) a ON a.phone = e.phone
SET e.`adminUserId` = a.admin_id
WHERE (e.`adminUserId` IS NULL OR e.`adminUserId` = 0)
  AND e.phone IS NOT NULL AND e.phone <> '';

-- 3. 美丽俱乐部地址(签票接口返回;未配置时签票报业务错误)
ALTER TABLE `brand_conf`
  ADD COLUMN IF NOT EXISTS `mallBaseUrl` varchar(255) NULL COMMENT '美丽俱乐部地址(员工票换取商城会话的基底地址)';

-- 4. 提示:开放凭据需含 staff:ticket 与 query:* 作用域(见 mall 模块凭据管理页)
