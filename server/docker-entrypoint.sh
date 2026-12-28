#!/bin/sh
# 容器启动入口：先执行数据库迁移，成功后才启动后端（默认 fail-fast）。
#
# - 迁移失败（SQL 报错、checksum 不一致、拿不到互斥锁、连不上库）时脚本非 0 退出，
#   容器不会启动后端，问题可以在 docker logs 里直接看到。
# - 跳过迁移的逃生开关：环境变量 RUN_MIGRATIONS=false（runner 自己会打印跳过日志并退出 0）。
# - 手动执行：docker compose run --rm server node scripts/migrate.js --dry-run
#             docker compose run --rm server node scripts/migrate.js --baseline all
set -e

node ./scripts/migrate.js
exec node ./bootstrap.js
