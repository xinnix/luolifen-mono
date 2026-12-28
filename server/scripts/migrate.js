#!/usr/bin/env node
'use strict';

/**
 * 数据库迁移入口（生产/测试环境容器启动时由 docker-entrypoint.sh 调用）。
 *
 * 流程：解析参数与环境 → 连接 MySQL → GET_LOCK 互斥 → 建 schema_migrations 表
 * → 按版本顺序执行未应用的 server/migrations/*.sql → 写记录 → 释放锁。
 * 任一迁移失败立即非 0 退出（不写记录），由启动脚本阻止后端启动。
 * 纯逻辑在 migrate-lib.js，单测见 test/migrate.spec.ts。
 */

const path = require('node:path');
const fs = require('node:fs');
const mysql = require('mysql2/promise');
const lib = require('./migrate-lib');

// 本地手动执行时加载 server/.env（容器里没有该文件）；已存在的环境变量优先
try {
  if (typeof process.loadEnvFile === 'function') {
    const envPath = path.join(__dirname, '..', '.env');
    if (fs.existsSync(envPath)) process.loadEnvFile(envPath);
  }
} catch {
  // .env 解析失败不阻断：继续用进程环境变量
}

function lockTimeoutSeconds(env) {
  const raw = env.MIGRATION_LOCK_TIMEOUT;
  if (raw == null || raw === '') return 60;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`[migrate] MIGRATION_LOCK_TIMEOUT=${raw} 不是合法数字`);
  }
  return Math.floor(n);
}

function buildConnectionOptions(env) {
  return {
    host: env.MYSQL_HOST || '127.0.0.1',
    port: env.MYSQL_PORT ? Number(env.MYSQL_PORT) : 3306,
    user: env.MYSQL_USERNAME || 'root',
    password: env.MYSQL_PASSWORD ?? '',
    database: env.MYSQL_DATABASE || 'lily-dev',
    // 一个迁移文件可含多条语句，整文件执行
    multipleStatements: true,
    charset: 'utf8mb4',
    // MySQL 8 默认 caching_sha2_password：非 TLS 连接 mysql2 会自动向服务端取 RSA 公钥
    // 完成握手，无需额外选项（config.prod.ts 里的 allowPublicKeyRetrieval 是 TypeORM 的参数）
  };
}

async function main() {
  const mode = lib.resolveRunMode({
    argv: process.argv.slice(2),
    env: process.env,
  });
  if (mode.action === 'help') {
    process.stdout.write(lib.USAGE);
    return 0;
  }
  if (mode.action === 'skip') {
    console.log(`[migrate] 跳过数据库迁移：${mode.reason}`);
    return 0;
  }

  const dir = mode.args.dir
    ? path.resolve(mode.args.dir)
    : path.join(__dirname, '..', 'migrations');
  // 先校验文件再连库：命名错误/版本冲突直接失败，不碰数据库
  const migrations = lib.loadMigrations(dir);
  console.log(`[migrate] 迁移目录 ${dir}，共 ${migrations.length} 个迁移文件`);

  if (migrations.length === 0 && !mode.args.baseline) {
    console.log('[migrate] 迁移目录为空，无需执行');
    return 0;
  }

  const lockTimeout = lockTimeoutSeconds(process.env);
  let conn;
  try {
    conn = await mysql.createConnection(buildConnectionOptions(process.env));
  } catch (err) {
    console.error(
      `[migrate] 连接数据库失败（${process.env.MYSQL_HOST || '127.0.0.1'}:${
        process.env.MYSQL_PORT || 3306
      }/${process.env.MYSQL_DATABASE || 'lily-dev'}）：${err.message}`
    );
    return 1;
  }

  try {
    await lib.acquireLock(conn, lockTimeout);
    await lib.execute({
      conn,
      migrations,
      args: mode.args,
      log: msg => console.log(msg),
    });
    return 0;
  } catch (err) {
    console.error(`[migrate] 错误：${err.message}`);
    return 1;
  } finally {
    await lib.releaseLock(conn);
    try {
      await conn.end();
    } catch {
      // 忽略关闭连接错误
    }
  }
}

main()
  .then(code => {
    process.exitCode = code;
  })
  .catch(err => {
    console.error(
      `[migrate] 未预期错误：${err && err.stack ? err.stack : err}`
    );
    process.exitCode = 1;
  });
