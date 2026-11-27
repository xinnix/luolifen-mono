#!/usr/bin/env bash
# 把生产库复制到测试库并脱敏。对生产库只做导出（只读账号），不会写它。
#
# 用法：./sync-db.sh
# 前置：.env 和 .env.prod-read 已按同名的 .example 填好，并且 docker compose up -d 已经跑过一次（db 已初始化）。
# 流程：停掉测试环境的 server 和 admin → 导出生产库并灌入测试库 → 脱敏 → 重新启动。
# 注意：测试库里的现有数据（包括测试期间新增的）会被整个替换掉。
set -euo pipefail
cd "$(dirname "$0")"

for f in .env .env.prod-read; do
  [ -f "$f" ] || { echo "缺少 $f，请参照 $f.example 填写"; exit 1; }
done
if [ -n "$(git ls-files -- .env .env.prod-read 2>/dev/null)" ]; then
  echo "拒绝执行：.env 或 .env.prod-read 被 git 跟踪了，会把密钥提交上去"; exit 1
fi
command -v docker >/dev/null || { echo "需要 docker"; exit 1; }

DC=(docker compose --env-file .env --env-file .env.prod-read)

echo "来源库：$(sed -nE 's/^PROD_DB_NAME=//p' .env.prod-read) ；目标库：$(sed -nE 's/^MYSQL_DATABASE=//p' .env)"
read -r -p "测试库里的现有数据会被整个替换掉，继续？输入 yes 确认：" ans
[ "$ans" = "yes" ] || { echo "已取消"; exit 1; }

echo "==> 停掉 server 和 admin（脱敏完成之前不对外提供数据）"
"${DC[@]}" stop admin server

echo "==> 确保数据库已就绪"
"${DC[@]}" up -d --wait db

echo "==> 同步"
"${DC[@]}" run --rm --no-deps db-sync bash /work/sync-inner.sh

echo "==> 启动"
"${DC[@]}" up -d
echo "完成。看日志：docker compose logs -f server"
