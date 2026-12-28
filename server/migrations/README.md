# server/migrations —— 自动数据库迁移目录

本目录的 `.sql` 文件会在**生产/测试环境**容器启动时，由 `scripts/migrate.js` 按版本顺序自动执行，并记入 `schema_migrations` 表。本地开发（`NODE_ENV!=production`）默认**不执行**，避免与 TypeORM `synchronize: true` 冲突；确需本地验证用 `--force`。

历史脚本在 `server/sql/`，已冻结，**不参与自动迁移**（见 `server/sql/README.md`）。

## 怎么加一个新变更

1. 在 `server/migrations/` 新建一个文件，文件名固定格式：

   ```
   <14位时间戳>_<snake_case 描述>.sql
   例：20261228120000_add_dealer_remark_column.sql
   ```

   - 14 位时间戳用北京时间 `YYYYMMDDHHmmss`（如 `date +%Y%m%d%H%M%S`），一文件一变更。
   - 版本号不能重复（CI 会校验）；文件按版本号升序执行。
2. 只写**新变更**，已经人工执行过的历史 `server/sql/` 文件不要搬进来。
3. 编写前先看下面「编写约定」，本地检查：`node server/scripts/check-migrations.js`。
4. 与代码改动同一个 PR 提交；合并 `next` 后 CI 出 `staging` 镜像，测试机 `docker compose pull server && docker compose up -d server` 时自动执行。

## 编写约定（强制）

- **幂等 / 可重复设计**：同一个文件在两次不同部署之间可能因数据库现状不同而需要能承受重跑；至少做到“首次执行成功，失败后修正再执行不因已存在的列/表/索引炸掉”。
  - 建表用 `CREATE TABLE IF NOT EXISTS`。
  - 加列/加索引/改列在 MySQL 8 没有原生 `ADD COLUMN IF NOT EXISTS`（8.0/8.4 均不支持），请用 `information_schema` 查询 + `PREPARE/EXECUTE` 守卫（参考历史脚本 `server/sql/batch_code_generation_20260920.sql` 的写法）。
  - 菜单/字典类种子用 `INSERT ... ON DUPLICATE KEY UPDATE` 或 `WHERE NOT EXISTS`。
  - 不要依赖库内的自增 id / 当前角色 id；菜单种子尽量靠 `router`/`name` 查父目录，查不到时应报错而不是静默跳过。
- **禁止 `DELIMITER`**：runner 用 `mysql2` 整文件执行（`multipleStatements: true`），不支持 mysql 客户端的 `DELIMITER` 指令。
- **禁止存储过程 / 函数 / 触发器 / 事件**（`CREATE PROCEDURE/FUNCTION/TRIGGER/EVENT`）。
- **数据回填、修复、清理、破坏性脚本不得进入本目录**：这类脚本依赖业务判断、可能清表（如历史 `user_account_brand_migration.sql` 的 `DELETE FROM user_account`）、需要人工分段核对（如 `stock_ledger_repair_20260909.sql`），一律放 `server/sql/` 按人工流程执行。
- **禁止无条件破坏性语句**：`DROP TABLE`、`DROP DATABASE`、`DROP SCHEMA`、`TRUNCATE`、缺少 `WHERE` 的 `DELETE`/`UPDATE` 会被 CI 护栏直接拒绝。确实需要删表/删列的，先和 owner 确认人工变更流程，不要放在自动目录。
- **不要修改已发布（已合并到 `next` 且可能已在 staging 执行过）的迁移文件**：runner 会比对 `schema_migrations.checksum`，不一致直接拒绝执行、阻止启动。需要修订就新增一个版本文件（forward-fix）。
- **MySQL 8.0 与 8.4 兼容**：staging 是 8.4，生产 RDS 是 8.0。避免只在某一个版本可用的语法。
- 大表变更（百万级加索引/改列）会拖慢容器就绪，尽量用 online DDL（`ALGORITHM=INPLACE, LOCK=NONE` 如可行）并提前评估耗时。

## Runner 行为

入口：`server/scripts/migrate.js`，纯逻辑在 `server/scripts/migrate-lib.js`（单测 `server/test/migrate.spec.ts`）。

1. 复用 `MYSQL_*` 环境变量连接（`MYSQL_HOST`、`MYSQL_PORT`、`MYSQL_USERNAME`、`MYSQL_PASSWORD`、`MYSQL_DATABASE`）。
2. `SELECT GET_LOCK('luolifen:db_migrations', 60)` 拿互斥锁（可用 `MIGRATION_LOCK_TIMEOUT` 调等待秒数），拿不到非 0 退出；结束时 `RELEASE_LOCK`。
3. `CREATE TABLE IF NOT EXISTS schema_migrations (version, name, checksum, appliedAt, executionMs)`。
4. 按版本升序跳过已应用；已应用文件的 checksum 与库内记录不一致时**拒绝执行**并列出差异。
5. 逐文件整文件执行，成功即写记录；任一文件失败立即停止、非 0 退出、不写该次记录（日志带文件名、错误码与提示）。MySQL DDL 会隐式提交，失败后请先核对库内实际状态，再修正后 forward-fix。
6. 版本升序执行，不包事务。

## 常用命令

```bash
# 本地检查文件名与危险 SQL（CI 同款）
node server/scripts/check-migrations.js

# 本地对开发库演练（先确认目标库，本地默认 NODE_ENV 非 production，需要 --force）
node server/scripts/migrate.js --dry-run --force          # 只列出待执行
node server/scripts/migrate.js --force                    # 执行
node server/scripts/migrate.js --baseline 20261228120000 --force   # 只标记不执行
node server/scripts/migrate.js --baseline all --force     # 全部标记（数据重同步后使用）

# 容器内（staging/生产）
docker compose run --rm server node scripts/migrate.js --dry-run
docker compose run --rm server node scripts/migrate.js --baseline all
RUN_MIGRATIONS=false docker compose up -d server         # 跳过迁移直接启动（逃生开关）
```

## 开关

| 方式 | 作用 |
| --- | --- |
| `RUN_MIGRATIONS=false`（或 `--skip`） | 跳过迁移直接退出 0（逃生开关） |
| `RUN_MIGRATIONS=true` 或 `--force` | 非 production 环境（本地）也执行 |
| `--dry-run` | 列出待执行迁移，不建表、不写库 |
| `--baseline <版本\|all>` | 只写入 `schema_migrations` 标记，不执行 SQL |
| `MIGRATION_LOCK_TIMEOUT` | 互斥锁等待秒数，默认 60 |

`NODE_ENV=production`（staging/生产镜像默认值）时自动执行，不需要额外开关。

## 首次上线 / 数据重同步后的 baseline

- **现有 staging 库（首次启用自动迁移）**：旧 `server/sql/` 历史脚本不会进入本目录，首次启动直接建空的 `schema_migrations` 表即可，**不需要**补任何记录。
- **重新同步生产 dump 后**：`mysqldump | mysql` 会整库覆盖，`schema_migrations` 表会被冲掉。灌入并脱敏完成后、启动新容器前，在部署目录执行：

  ```bash
  docker compose run --rm server node scripts/migrate.js --baseline all
  ```

  把当前镜像里已有的全部迁移版本标记为已应用（不执行 SQL）。之后 `up -d` 只会跑新增的版本。
- 回滚策略：**forward-fix**。迁移文件不可修改，需要回退就加一个新版本迁移。回滚旧镜像前先确认旧代码与新 schema 兼容（新增列/表通常兼容）。
