'use strict';

/**
 * 数据库迁移 runner 的纯逻辑（不连数据库、不碰进程环境）。
 *
 * 生产/测试环境由 scripts/migrate.js 调用；单测在 test/migrate.spec.ts 里直接引入本文件，
 * 用假连接验证 dry-run、baseline、checksum 校验与失败中断。
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/** 迁移互斥锁名（GET_LOCK 作用在 MySQL 实例全局，不区分库） */
const LOCK_NAME = 'luolifen:db_migrations';

/** 迁移文件名：<14位时间戳>_<snake_case 描述>.sql */
const MIGRATION_FILE_RE = /^(\d{14})_([a-z0-9]+(?:_[a-z0-9]+)*)\.sql$/;

/** 迁移记录表结构（version 主键，记录文件校验和与耗时） */
const SCHEMA_MIGRATIONS_DDL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
  version varchar(32) NOT NULL COMMENT '版本号（文件名前 14 位时间戳）',
  name varchar(255) NOT NULL COMMENT '迁移描述（文件名版本号之后的部分）',
  checksum char(64) NOT NULL COMMENT 'SQL 文件内容的 sha256',
  appliedAt datetime NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '应用时间',
  executionMs int unsigned NOT NULL DEFAULT 0 COMMENT '执行耗时（毫秒）；baseline 记为 0',
  PRIMARY KEY (version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='数据库迁移记录（server/scripts/migrate.js 维护）'
`;

/** 帮助文案 */
const USAGE = `用法: node scripts/migrate.js [选项]

选项:
  --dry-run               只列出待执行迁移，不执行、不建表
  --skip                  跳过迁移（等同 RUN_MIGRATIONS=false）
  --baseline <版本|all>   只把指定版本（或全部）标记为已应用，不执行 SQL
  --dir <目录>            指定迁移目录（默认 server/migrations）
  --force                 非生产环境（NODE_ENV!=production）也执行
  --help                  显示本帮助

环境变量:
  MYSQL_HOST / MYSQL_PORT / MYSQL_USERNAME / MYSQL_PASSWORD / MYSQL_DATABASE
  RUN_MIGRATIONS=false    跳过迁移（逃生开关）；=true 等同 --force
  MIGRATION_LOCK_TIMEOUT  获取互斥锁的等待秒数，默认 60
`;

/**
 * 解析单个迁移文件名
 * @returns {{version: string, name: string} | null} 不合规返回 null
 */
function parseMigrationFilename(filename) {
  const match = MIGRATION_FILE_RE.exec(filename);
  if (!match) return null;
  return { version: match[1], name: match[2] };
}

/** 计算 SQL 文件内容（原始字节）的 sha256 */
function checksum(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

/**
 * 读取迁移目录下的全部 .sql 文件并校验命名
 * 非 .sql 文件（README.md、.gitkeep）忽略；子目录直接报错，避免遗漏。
 * @returns {Array<{version: string, name: string, filename: string, sql: string, checksum: string}>}
 */
function loadMigrations(dir) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    throw new Error(`读取迁移目录失败「${dir}」：${err.message}`);
  }

  const migrations = [];
  const seen = new Map();
  for (const entry of entries) {
    if (entry.isDirectory()) {
      throw new Error(`迁移目录不允许子目录：${entry.name}`);
    }
    if (!entry.isFile() || !entry.name.endsWith('.sql')) continue;
    const parsed = parseMigrationFilename(entry.name);
    if (!parsed) {
      throw new Error(
        `迁移文件名不合规「${entry.name}」：需为 <14位时间戳>_<snake_case 描述>.sql，例如 20261228120000_add_foo_column.sql`
      );
    }
    if (seen.has(parsed.version)) {
      throw new Error(
        `迁移版本号重复「${parsed.version}」：${seen.get(parsed.version)} 与 ${
          entry.name
        }`
      );
    }
    seen.set(parsed.version, entry.name);
    const sql = fs.readFileSync(path.join(dir, entry.name), 'utf8');
    migrations.push({
      ...parsed,
      filename: entry.name,
      sql,
      checksum: checksum(sql),
    });
  }

  migrations.sort((a, b) => (a.version < b.version ? -1 : 1));
  return migrations;
}

/**
 * 对比磁盘迁移文件与数据库记录，找出待执行项与 checksum 不一致项
 * @param {Array} migrations loadMigrations 的结果
 * @param {Array<{version: string, name: string, checksum: string}>} appliedRows
 * @returns {{pending: Array, mismatched: Array, unknownApplied: Array}}
 */
function analyzeMigrations(migrations, appliedRows) {
  const applied = new Map(appliedRows.map(row => [row.version, row]));
  const fileVersions = new Set(migrations.map(m => m.version));
  const pending = [];
  const mismatched = [];
  for (const m of migrations) {
    const row = applied.get(m.version);
    if (!row) {
      pending.push(m);
      continue;
    }
    if (row.checksum !== m.checksum) {
      mismatched.push({
        version: m.version,
        name: m.name,
        filename: m.filename,
        dbChecksum: row.checksum,
        fileChecksum: m.checksum,
      });
    }
  }
  const unknownApplied = appliedRows.filter(
    row => !fileVersions.has(row.version)
  );
  return { pending, mismatched, unknownApplied };
}

/**
 * 规划 baseline（只标记不执行）
 * @param {Array} migrations
 * @param {Array} appliedRows
 * @param {string} target 'all' 或 14 位版本号
 * @returns {{toInsert: Array, alreadyApplied: Array}}
 */
function planBaseline(migrations, appliedRows, target) {
  const applied = new Map(appliedRows.map(row => [row.version, row]));
  let targets;
  if (target === 'all') {
    targets = migrations;
  } else {
    const hit = migrations.find(m => m.version === target);
    if (!hit) {
      throw new Error(`--baseline 指定的版本不存在于迁移目录：${target}`);
    }
    targets = [hit];
  }
  const toInsert = [];
  const alreadyApplied = [];
  for (const m of targets) {
    const row = applied.get(m.version);
    if (row) {
      alreadyApplied.push({ ...m, dbChecksum: row.checksum });
    } else {
      toInsert.push(m);
    }
  }
  return { toInsert, alreadyApplied };
}

/** 解析命令行参数；未知参数直接报错，避免拼错参数被静默忽略 */
function parseArgs(argv) {
  const args = {
    dryRun: false,
    skip: false,
    force: false,
    baseline: null,
    dir: null,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') args.dryRun = true;
    else if (arg === '--skip') args.skip = true;
    else if (arg === '--force') args.force = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--baseline' || arg.startsWith('--baseline=')) {
      let value;
      if (arg === '--baseline') {
        value = argv[++i];
        if (value == null || value.startsWith('--')) {
          throw new Error('--baseline 需要一个参数：14 位版本号或 all');
        }
      } else {
        value = arg.slice('--baseline='.length);
      }
      if (!/^(all|\d{14})$/.test(value)) {
        throw new Error(
          `--baseline 参数不合法「${value}」：需为 14 位版本号或 all`
        );
      }
      args.baseline = value;
    } else if (arg === '--dir' || arg.startsWith('--dir=')) {
      let value;
      if (arg === '--dir') {
        value = argv[++i];
        if (value == null || value.startsWith('--')) {
          throw new Error('--dir 需要一个目录参数');
        }
      } else {
        value = arg.slice('--dir='.length);
      }
      args.dir = value;
    } else {
      throw new Error(`未知参数「${arg}」，--help 查看用法`);
    }
  }
  if (args.baseline && args.dryRun) {
    throw new Error('--baseline 与 --dry-run 不能同时使用');
  }
  return args;
}

/** RUN_MIGRATIONS 环境变量是否显式关闭 */
function isExplicitlyDisabled(env) {
  const raw = String(env.RUN_MIGRATIONS ?? '')
    .trim()
    .toLowerCase();
  return ['false', '0', 'no', 'off'].includes(raw);
}

/** RUN_MIGRATIONS 环境变量是否显式开启 */
function isExplicitlyEnabled(env) {
  const raw = String(env.RUN_MIGRATIONS ?? '')
    .trim()
    .toLowerCase();
  return ['true', '1', 'yes', 'on'].includes(raw);
}

/**
 * 根据参数与环境变量决定是否执行迁移
 * - 本地开发（NODE_ENV!=production）默认跳过，避免与 TypeORM synchronize: true 冲突
 * - 仅 NODE_ENV=production、--force 或 RUN_MIGRATIONS=true 时执行
 * - RUN_MIGRATIONS=false 或 --skip 为逃生开关，优先于一切
 * @returns {{action: 'help'|'skip'|'run', reason?: string, args: object}}
 */
function resolveRunMode({ argv, env }) {
  const args = parseArgs(argv);
  if (args.help) return { action: 'help', args };
  if (args.skip) return { action: 'skip', reason: '指定了 --skip', args };
  if (isExplicitlyDisabled(env)) {
    return { action: 'skip', reason: 'RUN_MIGRATIONS=false', args };
  }
  const enabled =
    args.force || isExplicitlyEnabled(env) || env.NODE_ENV === 'production';
  if (!enabled) {
    return {
      action: 'skip',
      reason: `非生产环境（NODE_ENV=${
        env.NODE_ENV || '未设置'
      }），本地开发默认不跑迁移；确需执行请加 --force 或 RUN_MIGRATIONS=true`,
      args,
    };
  }
  return { action: 'run', args };
}

/** 去掉 SQL 字符串字面量，避免误报（如字符串里出现 "drop table"） */
function stripSqlStrings(sql) {
  return sql
    .replace(/'(?:[^'\\]|\\.|'')*'/g, "''")
    .replace(/"(?:[^"\\]|\\.|"")*"/g, '""');
}

/** 去掉 SQL 注释（保留 /*! ... *\/ 条件注释里的内容，它会被 MySQL 执行） */
function stripSqlComments(sql) {
  let out = '';
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    const next = sql[i + 1];
    if (ch === '/' && next === '*') {
      const isConditional = sql[i + 2] === '!';
      const end = sql.indexOf('*/', i + 2);
      if (end === -1) break;
      out += isConditional ? ' ' + sql.slice(i + 3, end) + ' ' : ' ';
      i = end + 2;
    } else if (
      (ch === '-' &&
        next === '-' &&
        (sql[i + 2] === undefined || /\s/.test(sql[i + 2]))) ||
      ch === '#'
    ) {
      const end = sql.indexOf('\n', i);
      if (end === -1) break;
      out += '\n';
      i = end + 1;
    } else {
      out += ch;
      i++;
    }
  }
  return out;
}

/**
 * 自动迁移目录的 SQL 危险模式检查（CI 护栏与本地检查共用）
 * 规则：
 *  - 禁止 DELIMITER（mysql2 不支持 mysql 客户端指令）
 *  - 禁止存储过程/函数/触发器/事件
 *  - 禁止无条件的破坏性语句：DROP TABLE / DROP DATABASE / DROP SCHEMA / TRUNCATE
 *  - 禁止缺少 WHERE 的 DELETE / UPDATE
 * @returns {Array<{rule: string, message: string}>} 命中项，空数组表示通过
 */
function findDangerousSql(sql) {
  const cleaned = stripSqlComments(stripSqlStrings(sql));
  const hits = [];
  const add = (rule, message) => hits.push({ rule, message });

  if (/\bDELIMITER\b/i.test(cleaned)) {
    add(
      'delimiter',
      '禁止使用 DELIMITER（mysql2 不支持，迁移文件不能用 mysql 客户端指令）'
    );
  }
  if (
    /\bCREATE\s+(?:DEFINER\s*=\s*[^\s]+\s+)?(PROCEDURE|FUNCTION|TRIGGER|EVENT)\b/i.test(
      cleaned
    )
  ) {
    add('routine', '禁止在自动迁移里创建存储过程/函数/触发器/事件');
  }
  const dropMatch = /\bDROP\s+(TABLE|DATABASE|SCHEMA)\b/i.exec(cleaned);
  if (dropMatch) {
    add(
      'drop',
      `禁止在自动迁移里使用 DROP ${dropMatch[1].toUpperCase()}（破坏性操作请走人工流程）`
    );
  }
  if (/\bTRUNCATE\b/i.test(cleaned)) {
    add('truncate', '禁止在自动迁移里使用 TRUNCATE（破坏性操作请走人工流程）');
  }

  const statements = cleaned.split(';');
  for (const raw of statements) {
    const stmt = raw.trim();
    if (!stmt) continue;
    if (/^DELETE\s+FROM\b/i.test(stmt) && !/\bWHERE\b/i.test(stmt)) {
      add('delete_without_where', 'DELETE 缺少 WHERE 条件，可能清空整表');
    }
    if (/^UPDATE\b/i.test(stmt) && !/\bWHERE\b/i.test(stmt)) {
      add('update_without_where', 'UPDATE 缺少 WHERE 条件，可能改写整表');
    }
  }
  return hits;
}

/**
 * 校验全部迁移文件（供 scripts/check-migrations.js 与单测调用）
 * @returns {string[]} 错误列表，空数组表示通过
 */
function validateMigrationFiles(migrations) {
  const errors = [];
  for (const m of migrations) {
    for (const hit of findDangerousSql(m.sql)) {
      errors.push(`${m.filename}: [${hit.rule}] ${hit.message}`);
    }
  }
  return errors;
}

/** 查询 schema_migrations 是否已存在（dry-run 不建表，用只读探测） */
async function tableExists(conn) {
  const [rows] = await conn.query(
    `SELECT 1 AS ok FROM information_schema.tables
      WHERE table_schema = DATABASE() AND table_name = 'schema_migrations'`
  );
  return rows.length > 0;
}

/** 读取已应用的迁移记录 */
async function readApplied(conn) {
  const [rows] = await conn.query(
    'SELECT version, name, checksum, appliedAt, executionMs FROM schema_migrations ORDER BY version'
  );
  return rows;
}

/** 获取迁移互斥锁；拿不到直接报错（由调用方非 0 退出） */
async function acquireLock(conn, timeoutSec = 60) {
  const [rows] = await conn.query('SELECT GET_LOCK(?, ?) AS ok', [
    LOCK_NAME,
    timeoutSec,
  ]);
  const ok = rows && rows[0] ? Number(rows[0].ok) : 0;
  if (ok !== 1) {
    throw new Error(
      `获取迁移互斥锁失败（${LOCK_NAME}，等待 ${timeoutSec}s）：可能有其它实例正在执行迁移`
    );
  }
}

/** 释放迁移互斥锁（尽力而为，不掩盖主流程错误） */
async function releaseLock(conn) {
  try {
    await conn.query('SELECT RELEASE_LOCK(?)', [LOCK_NAME]);
  } catch (err) {
    if (typeof console !== 'undefined') {
      console.error(`[migrate] 释放互斥锁失败（可忽略）：${err.message}`);
    }
  }
}

/**
 * 执行迁移主流程（连接由调用方创建并持锁）
 * @param {object} opts
 * @param {{query: Function}} opts.conn mysql2 连接（或单测假实现）
 * @param {Array} opts.migrations loadMigrations 的结果
 * @param {object} opts.args parseArgs 的结果
 * @param {(msg: string) => void} [opts.log]
 * @returns {Promise<{pending?: Array, applied?: Array, baseline?: Array}>}
 */
async function execute({ conn, migrations, args, log = console.log }) {
  const dryRun = !!args.dryRun;

  // dry-run 不建表、不写任何东西；表不存在时按“全部未应用”处理
  if (!dryRun) {
    await conn.query(SCHEMA_MIGRATIONS_DDL);
  }
  const exists = dryRun ? await tableExists(conn) : true;
  const appliedRows = exists ? await readApplied(conn) : [];
  const { pending, mismatched, unknownApplied } = analyzeMigrations(
    migrations,
    appliedRows
  );

  // 已应用的迁移文件被修改过：拒绝执行任何操作，先人工核对
  if (mismatched.length > 0) {
    const detail = mismatched
      .map(
        m =>
          `  ${m.filename}：库内 checksum=${m.dbChecksum}，当前文件 checksum=${m.fileChecksum}`
      )
      .join('\n');
    throw new Error(
      `已应用的迁移文件被修改（checksum 不一致），拒绝执行：\n${detail}\n` +
        '已发布迁移不可再改，需要修订请新增一个版本文件。'
    );
  }
  for (const row of unknownApplied) {
    log(
      `[migrate] 提示：库内记录了版本 ${row.version}（${row.name}），但迁移目录中已无对应文件`
    );
  }

  if (dryRun) {
    if (pending.length === 0) {
      log('[migrate] 无待执行迁移（dry-run）');
    } else {
      log(`[migrate] 待执行迁移 ${pending.length} 个（dry-run，未执行）：`);
      for (const m of pending) log(`  - ${m.filename}`);
    }
    return { pending };
  }

  if (args.baseline) {
    const { toInsert, alreadyApplied } = planBaseline(
      migrations,
      appliedRows,
      args.baseline
    );
    for (const m of alreadyApplied) {
      if (m.dbChecksum !== m.checksum) {
        log(
          `[migrate] 提示：${m.filename} 已存在记录但 checksum 不一致，baseline 不覆盖已有记录`
        );
      }
    }
    for (const m of toInsert) {
      await conn.query(
        'INSERT INTO schema_migrations (version, name, checksum, appliedAt, executionMs) VALUES (?, ?, ?, NOW(), 0)',
        [m.version, m.name, m.checksum]
      );
      log(`[migrate] baseline 标记：${m.filename}`);
    }
    if (toInsert.length === 0) {
      log(`[migrate] baseline 无需补记（目标：${args.baseline}）`);
    } else {
      log(
        `[migrate] baseline 完成，共标记 ${toInsert.length} 个版本（未执行 SQL）`
      );
    }
    return { baseline: toInsert };
  }

  if (pending.length === 0) {
    log('[migrate] 无待执行迁移');
    return { applied: [] };
  }

  log(`[migrate] 开始执行迁移，待执行 ${pending.length} 个：`);
  const applied = [];
  for (const m of pending) {
    const start = Date.now();
    log(`[migrate] 执行 ${m.filename} ...`);
    try {
      // multipleStatements 连接下整文件一次执行；MySQL DDL 隐式提交，失败不回滚
      await conn.query(m.sql);
    } catch (err) {
      const detail = [
        `执行失败 ${m.filename}: ${err.message}`,
        err.code ? `  code=${err.code}` : '',
        err.errno ? `  errno=${err.errno}` : '',
        err.sqlMessage && err.sqlMessage !== err.message
          ? `  sqlMessage=${err.sqlMessage}`
          : '',
        '已终止后续迁移；MySQL DDL 会隐式提交，请先核对库内实际状态再 forward-fix。',
      ]
        .filter(Boolean)
        .join('\n');
      throw new Error(detail);
    }
    const executionMs = Date.now() - start;
    await conn.query(
      'INSERT INTO schema_migrations (version, name, checksum, appliedAt, executionMs) VALUES (?, ?, ?, NOW(), ?)',
      [m.version, m.name, m.checksum, executionMs]
    );
    applied.push(m);
    log(`[migrate] 已应用 ${m.filename}（${executionMs}ms）`);
  }
  log(`[migrate] 迁移完成，本次应用 ${applied.length} 个`);
  return { applied };
}

module.exports = {
  LOCK_NAME,
  MIGRATION_FILE_RE,
  SCHEMA_MIGRATIONS_DDL,
  USAGE,
  parseMigrationFilename,
  checksum,
  loadMigrations,
  analyzeMigrations,
  planBaseline,
  parseArgs,
  resolveRunMode,
  findDangerousSql,
  validateMigrationFiles,
  acquireLock,
  releaseLock,
  execute,
};
