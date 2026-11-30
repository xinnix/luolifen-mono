-- 测试库脱敏。手动同步数据时，在灌入生产库副本之后执行（步骤见 README 第 7 步），可以重复执行。
--
-- 原则：会触达真人、动钱、把数据带出系统的东西全部清掉。
-- 员工、后台账号、美导、美容师、经销商联系人的手机号保留，否则登录和归属关系会断。
-- 依赖一个会话变量（执行前在同一个 mysql 会话里 SET）：@staging_admin_pwd

SET NAMES utf8mb4;

-- 变量自检：@staging_admin_pwd 为空时让语句报错（子查询返回多行），避免把所有后台密码设成空串的 md5
SET @guard := IF(
  @staging_admin_pwd IS NULL OR @staging_admin_pwd = '',
  (SELECT table_name FROM information_schema.tables),
  0
);

-- ---------------------------------------------------------------------------
-- 1. 第三方凭证与收件人
-- ---------------------------------------------------------------------------
-- 企业微信：凭证在 conf_conf，收件人在 base_sys_user.qywxUserId
UPDATE conf_conf SET corpId = NULL, corpSecret = NULL, agentId = NULL;
UPDATE base_sys_user SET qywxUserId = NULL;
-- 品牌：小程序密钥、公众号密钥、支付商户字段、企微客服
UPDATE brand_conf
SET secret = NULL,
    mpSecret = NULL,
    corpId = NULL,
    mchid = NULL,
    publicKey = NULL,
    privateKey = NULL,
    apiV3Key = NULL;
-- 短信插件停用（后端在测试环境本身也会拦截短信）
UPDATE plugin_info SET status = 0 WHERE keyName IN ('sms-tx', 'sms-ali');
-- 库里的上传插件（如 upload-oss）会覆盖内置的本地上传，并带着生产存储的凭证和域名。
-- 测试环境一律停用并清空配置，回落到本地存储（域名由环境变量 UPLOAD_DOMAIN 指定）。
UPDATE plugin_info SET status = 0, config = NULL WHERE hook = 'upload';

-- ---------------------------------------------------------------------------
-- 2. 账号与日志
-- ---------------------------------------------------------------------------
-- 后台账号统一用测试密码；passwordV 加 1，让旧的登录凭证全部失效
UPDATE base_sys_user
SET password = MD5(@staging_admin_pwd),
    passwordV = COALESCE(passwordV, 0) + 1;
UPDATE user_info SET password = MD5(CONCAT(UUID(), id));
-- base_sys_log 的请求参数里有明文登录密码；recycle_data 是被删数据的 JSON 副本
TRUNCATE TABLE base_sys_log;
TRUNCATE TABLE recycle_data;

-- ---------------------------------------------------------------------------
-- 3. 顾客手机号换成假号
--    同一个真实号码对应同一个假号（000 + 8 位序号，不可能是真实号码），表之间的关联不断。
--    内部人员（员工、后台账号、美导、美容师）的号码不参与映射，保持原样。
--    手机号列统一转成 utf8mb4_bin 再比较，各表排序规则不一致时也不会报错。
-- ---------------------------------------------------------------------------
DROP TEMPORARY TABLE IF EXISTS tmp_keep_phone;
CREATE TEMPORARY TABLE tmp_keep_phone (
  phone VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL PRIMARY KEY
) DEFAULT CHARSET = utf8mb4;

DROP TEMPORARY TABLE IF EXISTS tmp_phone_map;
CREATE TEMPORARY TABLE tmp_phone_map (
  phone VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL PRIMARY KEY,
  fake VARCHAR(32) NOT NULL
) DEFAULT CHARSET = utf8mb4;

INSERT IGNORE INTO tmp_keep_phone (phone)
SELECT DISTINCT CONVERT(phone USING utf8mb4) COLLATE utf8mb4_bin FROM (
  SELECT phone FROM staff_staff    WHERE phone IS NOT NULL AND phone <> ''
  UNION ALL SELECT phone FROM base_sys_user WHERE phone IS NOT NULL AND phone <> ''
  UNION ALL SELECT phone FROM user_guide    WHERE phone IS NOT NULL AND phone <> ''
  UNION ALL SELECT phone FROM user_expert   WHERE phone IS NOT NULL AND phone <> ''
) k;

INSERT IGNORE INTO tmp_phone_map (phone)
SELECT DISTINCT CONVERT(phone USING utf8mb4) COLLATE utf8mb4_bin FROM (
  SELECT phone FROM user_info            WHERE phone IS NOT NULL AND phone <> ''
  UNION ALL SELECT phone FROM user_account        WHERE phone IS NOT NULL AND phone <> ''
  UNION ALL SELECT phone FROM user_account_record WHERE phone IS NOT NULL AND phone <> ''
  UNION ALL SELECT phone FROM user_address        WHERE phone IS NOT NULL AND phone <> ''
  UNION ALL SELECT phone FROM order_order         WHERE phone IS NOT NULL AND phone <> ''
  UNION ALL SELECT phone FROM user_wx             WHERE phone IS NOT NULL AND phone <> ''
) p;

DELETE m FROM tmp_phone_map m
JOIN tmp_keep_phone k ON k.phone = m.phone;

SET @n := 0;
UPDATE tmp_phone_map SET fake = CONCAT('000', LPAD(@n := @n + 1, 8, '0')) ORDER BY phone;

UPDATE user_info t
JOIN tmp_phone_map m ON CONVERT(t.phone USING utf8mb4) COLLATE utf8mb4_bin = m.phone
SET t.phone = m.fake;

UPDATE user_account t
JOIN tmp_phone_map m ON CONVERT(t.phone USING utf8mb4) COLLATE utf8mb4_bin = m.phone
SET t.phone = m.fake;

UPDATE user_account_record t
JOIN tmp_phone_map m ON CONVERT(t.phone USING utf8mb4) COLLATE utf8mb4_bin = m.phone
SET t.phone = m.fake;

UPDATE user_address t
JOIN tmp_phone_map m ON CONVERT(t.phone USING utf8mb4) COLLATE utf8mb4_bin = m.phone
SET t.phone = m.fake;

UPDATE order_order t
JOIN tmp_phone_map m ON CONVERT(t.phone USING utf8mb4) COLLATE utf8mb4_bin = m.phone
SET t.phone = m.fake;

UPDATE user_wx t
JOIN tmp_phone_map m ON CONVERT(t.phone USING utf8mb4) COLLATE utf8mb4_bin = m.phone
SET t.phone = m.fake;

DROP TEMPORARY TABLE tmp_phone_map;

-- ---------------------------------------------------------------------------
-- 4. 顾客的其它个人信息
-- ---------------------------------------------------------------------------
-- 手机号不在内部名单里的 user_info 行视为顾客
UPDATE user_info t
LEFT JOIN tmp_keep_phone k ON CONVERT(t.phone USING utf8mb4) COLLATE utf8mb4_bin = k.phone
SET t.nickName = CONCAT('顾客', t.id),
    t.realName = NULL,
    t.avatarUrl = '',
    t.description = '',
    t.slogan = '',
    t.unionid = NULL,
    t.yz_open_id = NULL,
    t.yz_kdt_id = NULL
WHERE k.phone IS NULL;

DROP TEMPORARY TABLE tmp_keep_phone;

-- openid 列不能为空，换成按行唯一的占位值
UPDATE user_wx
SET openid = CONCAT('staging-', id),
    unionid = NULL,
    nickName = '',
    avatarUrl = '',
    city = NULL,
    province = NULL,
    country = NULL;

UPDATE user_account SET name = CONCAT('顾客', id);
-- 省、市、区保留（区域统计要用），只清详细地址
UPDATE user_address SET contact = '顾客', address = '';
UPDATE order_order SET contact = '顾客', address = '';
UPDATE item_code_verify_flow SET userNickName = '顾客';

-- ---------------------------------------------------------------------------
-- 5. 扫码和登记业绩时的精确位置
-- ---------------------------------------------------------------------------
UPDATE item_code_verify_flow SET longitude = NULL, latitude = NULL;
UPDATE item_code_verify_log SET longitude = NULL, latitude = NULL;
UPDATE user_guide_performance_record SET longitude = NULL, latitude = NULL;

-- ---------------------------------------------------------------------------
-- 6. 其它
-- ---------------------------------------------------------------------------
-- 助力记录里有参与人的昵称和头像
UPDATE wish_wish SET helpers = '[]';
