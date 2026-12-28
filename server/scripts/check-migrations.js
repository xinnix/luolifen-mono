#!/usr/bin/env node
'use strict';

/**
 * CI 护栏：校验 server/migrations 目录。
 * - 文件名必须是 <14位时间戳>_<snake_case 描述>.sql，版本不重复，不允许子目录
 * - SQL 里禁止 DELIMITER / 存储过程 / 无守卫 DROP/TRUNCATE / 缺 WHERE 的 DELETE、UPDATE
 * - 自动迁移目录禁止数据回填与破坏性脚本（在 README 约定；这里做语法层兜底）
 *
 * 用法：node scripts/check-migrations.js [目录]（默认 ../migrations）
 * 通过退出 0，失败打印全部问题并退出 1。
 */

const path = require('node:path');
const lib = require('./migrate-lib');

const dir = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(__dirname, '..', 'migrations');

let migrations;
try {
  migrations = lib.loadMigrations(dir);
} catch (err) {
  console.error(`[check-migrations] 失败：${err.message}`);
  process.exit(1);
}

const errors = lib.validateMigrationFiles(migrations);
if (errors.length > 0) {
  console.error(`[check-migrations] 失败，发现 ${errors.length} 个问题：`);
  for (const line of errors) console.error(`  - ${line}`);
  process.exit(1);
}

console.log(
  `[check-migrations] 通过：${dir} 下 ${migrations.length} 个迁移文件`
);
