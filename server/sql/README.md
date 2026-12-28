# server/sql —— 历史人工脚本（已冻结，不参与自动迁移）

本目录是历史遗留的一次性 SQL 脚本归档，**不会被任何自动流程执行**。新的 schema 变更请写到 `server/migrations/`（规范见 `server/migrations/README.md`，由容器启动时的 `scripts/migrate.js` 自动执行）。

历史脚本格式与命名不统一、部分不幂等、部分含人工占位符或破坏性操作，不适合自动重放，因此全部冻结在原位，不搬目录、不改内容，仅在此分类标注供查阅。

> 另有 `server/src/modules/inventory/migrations/` 下 6 个更早期脚本（无代码引用），同样属于历史遗留，不参与自动迁移。

## 分类说明

### A. 幂等 DDL（理论上可重跑，但不要复制进自动目录）

| 脚本 | 说明 |
| --- | --- |
| `batch_code_generation_20260920.sql` | `CREATE TABLE IF NOT EXISTS` + `information_schema` 守卫 ALTER（可作守卫写法参考） |
| `product_batch_init.sql` | 同上 |
| `base_person_master_20261227.sql` | 建表 + 逐表守卫加列/索引 |
| `base_person_admin_20261227.sql` | 建表 + 菜单 `NOT EXISTS` |
| `expert_store_backfill.sql` | 守卫加列 + 只补空回填 |
| `guide_store_visit_20261220.sql` | 建表 + 条件 UPDATE |
| `open_mall_query_log_20261224.sql` | 建表 |
| `open_notify_outbox_migration.sql` | 含 `DELIMITER` 与存储过程，mysql2 无法直接执行 |
| `brand_theme_init.sql` | 建表/种子幂等，但有一条裸 `ALTER TABLE ... ADD COLUMN` 重跑报错 |

### B. 非幂等 DDL（重复执行报 Duplicate column/key/table）

`brand_brand_sort_order_20261109.sql`、`datapanel_daily_report_inventory_value_bigint_20261119.sql`、`guide_performance_record_days_20261103.sql`、`item_code_code_datapanel_index_migration.sql`、`itemcode_warning_dashboard_index_20261117.sql`、`mall_open_channel_20261130.sql`、`user_account_customer_add_migration.sql`、`user_account_phone_index_migration.sql`、`user_account_sale_points_migration.sql`、`user_guide_brand_20261116.sql`、`verify_flow_region_20261111.sql`、`staff_account_mapping.sql`、`staff_qywx_userid_20261221.sql`（后两者使用 MySQL 8 不支持的 `ADD COLUMN/INDEX IF NOT EXISTS`）

### C. 菜单/权限种子（幂等但依赖库内现状）

`brand_theme_menu.sql`、`outbound_stats_menu.sql`、`product_batch_menu.sql`、`return_stats_menu.sql`、`verifyflow_menu.sql`、`verifylog_menu_offline_20261116.sql`。依赖库内已有父目录与角色 id，空库或母菜单改名时会“执行成功但静默跳过”。

### D. 一次性数据回填/修复（可重跑但不应自动化）

`dealer_address_merge_20260920.sql`、`dealer_dealer_release_deleted_codes.sql`、`dealer_region_trim_20260921.sql`、`fix_undefined_dealer_name.sql`、`packlog_failed_rows_cleanup_20261119.sql`、`open_credential_default_readonly_scopes_20261222.sql`、`open_credential_guide_stores_scope_20261224.sql`、`open_credential_store_metrics_scope_20261210.sql`

### E. 破坏性 / 必须人工分段执行（绝不可自动执行）

| 脚本 | 风险 |
| --- | --- |
| `user_account_brand_migration.sql` | 先 `DELETE FROM user_account` 清空全部积分账户再裸 ALTER，自动重放会清库 |
| `user_account_type_split_migration.sql` | 含未替换占位符 `IDX_<...>`（直接语法错）、建备份表、多段人工核对 |
| `stock_ledger_repair_20260909.sql` | 审计 SELECT → 人工核对 → 临时表 → 显式 `START TRANSACTION`/`COMMIT` 的人工流程 |
| `dealer_coordinates_normalize_20260920.sql` | 全为注释，无可执行 SQL（实际由 JS 手工处理） |
