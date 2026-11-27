#!/usr/bin/env bash
# 在一次性容器（mysql 镜像）里执行：生产库（只读导出）→ 测试库 → 脱敏。由 sync-db.sh 调用，不要单独运行。
set -euo pipefail

fail() { echo "错误：$*" >&2; exit 1; }

# 目标只能是 compose 里的 db 服务，避免误写到别处
[ "${MYSQL_HOST:-}" = "db" ] || fail "目标库必须是 compose 里的 db 服务，当前是「${MYSQL_HOST:-空}」"
[ "${PROD_DB_NAME:-}" != "${MYSQL_DATABASE:-}" ] || fail "来源库和目标库不能同名"
for v in PROD_DB_HOST PROD_DB_USER PROD_DB_PASSWORD PROD_DB_NAME MYSQL_ROOT_PWD MYSQL_DATABASE \
  STAGING_ADMIN_PASSWORD STAGING_DOMAIN PROD_DOMAIN; do
  [ -n "${!v:-}" ] || fail "缺少变量 $v"
done

# 连接信息写进只有本进程可读的配置文件，密码不出现在命令行和日志里
umask 077
cnf() { # 文件 主机 端口 用户 密码
  local pw="${5//\\/\\\\}"
  pw="${pw//\"/\\\"}"
  {
    echo "[client]"
    echo "host=$2"
    echo "port=$3"
    echo "user=$4"
    echo "password=\"$pw\""
    echo "default-character-set=utf8mb4"
  } > "$1"
}
cnf /tmp/src.cnf "$PROD_DB_HOST" "${PROD_DB_PORT:-3306}" "$PROD_DB_USER" "$PROD_DB_PASSWORD"
cnf /tmp/dst.cnf "$MYSQL_HOST" 3306 root "$MYSQL_ROOT_PWD"
trap 'rm -f /tmp/src.cnf /tmp/dst.cnf' EXIT

src() { mysql --defaults-extra-file=/tmp/src.cnf "$@"; }
dst() { mysql --defaults-extra-file=/tmp/dst.cnf "$@"; }
sql_quote() { local s="$1"; s="${s//\\/\\\\}"; s="${s//\'/\'\'}"; printf "'%s'" "$s"; }

echo "==> 1/5 检查来源账号的权限（应当只有 SELECT）"
GRANTS=$(src -N -B -e "SHOW GRANTS FOR CURRENT_USER()")
echo "$GRANTS" | sed -E "s/IDENTIFIED BY (PASSWORD )?'[^']*'/IDENTIFIED BY ***/" | sed 's/^/   /'
if echo "$GRANTS" | grep -qiE "ALL PRIVILEGES|INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|GRANT OPTION"; then
  [ "${PROD_DB_ALLOW_WRITABLE:-0}" = "1" ] || fail "来源账号有写权限。请换成只读账号；确实要继续（例如本机演练）请设置 PROD_DB_ALLOW_WRITABLE=1"
  echo "   警告：来源账号有写权限，已按 PROD_DB_ALLOW_WRITABLE=1 继续。脚本对来源库只执行 mysqldump。"
fi

echo "==> 2/5 版本"
SRC_VER=$(src -N -B -e "SELECT VERSION()")
# mysqldump --version 的输出形如：mysqldump  Ver 8.0.36 for Linux on x86_64 (...)
DUMP_VER=$(mysqldump --version | sed -E 's/.*Ver[[:space:]]+([0-9]+)\.([0-9]+).*/\1.\2/')
echo "   生产库 $SRC_VER ；导出客户端 $DUMP_VER"
if [ "${SRC_VER%%.*}" != "${DUMP_VER%%.*}" ]; then
  echo "   生产库和测试库的大版本不一致。请把 .env 里的 MYSQL_IMAGE 改成与生产库同一个大版本，重新初始化 db 后再同步。"
  [ "${ALLOW_VERSION_MISMATCH:-0}" = "1" ] || fail "已停止（确实要继续，在 .env.prod-read 里加 ALLOW_VERSION_MISMATCH=1）"
  echo "   警告：已按 ALLOW_VERSION_MISMATCH=1 继续。"
fi

DUMP_OPTS=(--single-transaction --quick --skip-lock-tables --set-gtid-purged=OFF --no-tablespaces)
case "$DUMP_VER" in 8.*) DUMP_OPTS+=(--column-statistics=0) ;; esac

echo "==> 3/5 导出并灌入测试库（流式，不落盘；库大时需要几分钟到几十分钟）"
echo "   --single-transaction：一致性快照，不锁表，对生产无影响"
# 触发器里的 DEFINER 指向生产账号，改成目标库的 root。存储过程和事件不复制（需要更高权限，本系统默认没有）。
mysqldump --defaults-extra-file=/tmp/src.cnf "${DUMP_OPTS[@]}" "$PROD_DB_NAME" \
  | sed -E 's/DEFINER=`[^`]*`@`[^`]*`/DEFINER=`root`@`localhost`/g' \
  | mysql --defaults-extra-file=/tmp/dst.cnf --init-command="SET SESSION sql_mode='NO_AUTO_VALUE_ON_ZERO'" "$MYSQL_DATABASE"
echo "   已导入：$(dst -N -B -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '$MYSQL_DATABASE' AND table_type = 'BASE TABLE'") 张表"

echo "==> 4/5 脱敏"
dst --init-command="SET @staging_admin_pwd = $(sql_quote "$STAGING_ADMIN_PASSWORD")" \
  "$MYSQL_DATABASE" < /work/sanitize.sql
if [ "${REWRITE_UPLOAD_DOMAIN:-0}" = "1" ]; then
  echo "   把库里的上传地址从 $PROD_DOMAIN 改到 $STAGING_DOMAIN"
  dst --init-command="SET @prod_domain = $(sql_quote "$PROD_DOMAIN"), @staging_domain = $(sql_quote "$STAGING_DOMAIN")" \
    "$MYSQL_DATABASE" < /work/rewrite-domain.sql
fi
echo "   完成"

echo "==> 5/5 核对"
dst --table "$MYSQL_DATABASE" -e "
SELECT '企微凭证（应为 0）' AS 检查项, COUNT(*) AS 值 FROM conf_conf WHERE corpSecret IS NOT NULL AND corpSecret <> ''
UNION ALL SELECT '企微收件人（应为 0）', COUNT(*) FROM base_sys_user WHERE qywxUserId IS NOT NULL AND qywxUserId <> ''
UNION ALL SELECT '操作日志（应为 0）', COUNT(*) FROM base_sys_log
UNION ALL SELECT '回收站（应为 0）', COUNT(*) FROM recycle_data
UNION ALL SELECT '带详细地址的收货地址（应为 0）', COUNT(*) FROM user_address WHERE address <> ''
UNION ALL SELECT '后台账号数', COUNT(*) FROM base_sys_user
UNION ALL SELECT '顾客账号数', COUNT(*) FROM user_info;"
echo "   库里启用的定时任务，请确认它们在测试环境里也适用："
dst --table "$MYSQL_DATABASE" -e "SELECT id, name, service, cron, every, status FROM task_info WHERE status = 1"
echo "   库里启用的插件："
dst --table "$MYSQL_DATABASE" -e "SELECT id, keyName, name, hook, status FROM plugin_info WHERE status = 1 ORDER BY id"
echo "   启用的上传插件（应为空，表示测试环境用本地存储）：$(dst -N -B -e "SELECT COALESCE(GROUP_CONCAT(keyName), '（无）') FROM plugin_info WHERE hook = 'upload' AND status = 1" "$MYSQL_DATABASE")"
echo "完成。"
