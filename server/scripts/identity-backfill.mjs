/**
 * 统一人员账号与多身份 P0 存量回填脚本：生成 base_user_identity 身份行 + 重复账号清单
 *
 * 口径（详见 src/modules/base/identity_backfill.ts）：
 * - 对每个有效 base_person（status=1 且未合并）：
 *   主账号 = 该 person 关联 base_sys_user（isDeleted!=1）中 id 最小；
 *           没有关联账号时按规范化手机号唯一命中账号。
 * - 为主账号生成 base_user_identity 行：
 *   1) 该 person 名下全部 base_sys_user（含旧多账号）的 role × dealerId/brandIds 展开；
 *   2) user_expert（EXPERT，归属 storeId 优先，其次 dealerId）；
 *   3) user_guide（GUIDE，dealerId/brandId）。
 * - 幂等：按唯一键 (userId, identityType, sourceTable, sourceId, dealerId) upsert，
 *   可重复执行；不改动/不停用旧重复账号（legacy 行为保持可用）。
 * - 输出同一 person 多条 base_sys_user 的重复账号清单（JSON 报表 + 终端摘要）。
 *
 * 前置：先执行 server/migrations/20270102120000_base_user_identity.sql 建表/加列，
 *       并已 `pnpm build`（纯匹配逻辑在 dist/modules/base/identity_backfill.js）。
 *
 * 用法（默认 DRY_RUN，只统计与输出清单，不写库）：
 *   node scripts/identity-backfill.mjs \
 *     --host 127.0.0.1 --port 3306 --user root --password *** --database lily-dev
 *
 *   # 写库（单事务；只写 base_user_identity，不动旧账号/人员主档）
 *   node scripts/identity-backfill.mjs --apply ...同上连接参数
 *
 *   # 报表路径（默认 ./identity-backfill-report.json）
 *   node scripts/identity-backfill.mjs --report ./reports/identity.json ...
 *
 * 连接参数也支持环境变量 MYSQL_HOST / MYSQL_PORT / MYSQL_USERNAME /
 * MYSQL_PASSWORD / MYSQL_DATABASE（未传时尝试加载 server/.env）。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

try {
  process.loadEnvFile(path.join(__dirname, '..', '.env'));
} catch {
  // .env 不存在时用外部环境变量/参数
}

const args = process.argv.slice(2);
const argOf = name => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const APPLY = args.includes('--apply') || args.includes('--execute');
const REPORT_PATH =
  argOf('--report') && !argOf('--report').startsWith('--')
    ? argOf('--report')
    : 'identity-backfill-report.json';
if (args.includes('--report') && REPORT_PATH === 'identity-backfill-report.json' && !argOf('--report')) {
  console.error('--report 需要提供输出文件路径，例如 --report ./identity-report.json');
  process.exit(1);
}

const dbConf = {
  host: argOf('--host') || process.env.MYSQL_HOST || process.env.DB_HOST || '127.0.0.1',
  port: Number(argOf('--port') || process.env.MYSQL_PORT || process.env.DB_PORT || 3306),
  user: argOf('--user') || process.env.MYSQL_USERNAME || process.env.DB_USER || 'root',
  password:
    argOf('--password') ||
    process.env.MYSQL_PASSWORD ||
    process.env.DB_PASSWORD ||
    '',
  database:
    argOf('--database') ||
    process.env.MYSQL_DATABASE ||
    process.env.DB_NAME ||
    'lily-dev',
};

let core;
try {
  core = require(
    path.join(__dirname, '..', 'dist', 'modules', 'base', 'identity_backfill.js')
  );
} catch (e) {
  console.error('无法加载 dist/modules/base/identity_backfill.js，请先在 server/ 执行 pnpm build');
  console.error(String(e && e.message ? e.message : e));
  process.exit(1);
}

function now() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function maskPhone(raw) {
  const s = String(raw || '').replace(/\s/g, '');
  if (!s) return '-';
  if (s.length >= 7) return `${s.slice(0, 3)}****${s.slice(-4)}`;
  if (s.length >= 3) return `${s.slice(0, 1)}****${s.slice(-1)}`;
  return '****';
}

async function assertSchema(conn) {
  const [tables] = await conn.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('base_person','base_person_identity','base_user_identity','base_sys_user')"
  );
  const names = new Set(tables.map(t => t.table_name || t.TABLE_NAME));
  if (!names.has('base_person') || !names.has('base_person_identity')) {
    throw new Error(
      '缺少 base_person / base_person_identity 表，请先执行 sql/base_person_master_20261227.sql'
    );
  }
  if (!names.has('base_user_identity')) {
    throw new Error(
      '缺少 base_user_identity 表，请先执行 migrations/20270102120000_base_user_identity.sql'
    );
  }
  const [cols] = await conn.query(
    "SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'base_sys_user' AND column_name = 'mustChangePassword'"
  );
  if (!cols.length) {
    throw new Error(
      'base_sys_user 缺少 mustChangePassword 列，请先执行 migrations/20270102120000_base_user_identity.sql'
    );
  }
}

async function loadSnapshot(conn) {
  const [persons] = await conn.query(
    'SELECT id, name, phone, phoneKind, status, mergedIntoId FROM base_person ORDER BY id'
  );
  const [users] = await conn.query(
    'SELECT id, username, name, phone, status, isDeleted, dealerId, dealerName, brandIds, personId FROM base_sys_user ORDER BY id'
  );
  const [userRoles] = await conn.query(
    `SELECT ur.id, ur.userId, ur.roleId, r.name AS roleName, r.label AS roleLabel
       FROM base_sys_user_role ur
       LEFT JOIN base_sys_role r ON r.id = ur.roleId
      ORDER BY ur.id`
  );
  const [experts] = await conn.query(
    'SELECT id, name, phone, dealerId, storeId, status, adminUserId, isDeleted, personId FROM user_expert ORDER BY id'
  );
  const [guides] = await conn.query(
    'SELECT id, name, phone, dealerId, brandId, status, adminUserId, isDeleted, personId FROM user_guide ORDER BY id'
  );
  const [dealers] = await conn.query(
    'SELECT id, name, level, isStore, parentId, brandIds, isDeleted FROM dealer_dealer ORDER BY id'
  );
  const [existingIdentities] = await conn.query(
    'SELECT id, userId, identityType, roleId, dealerId, brandId, sourceTable, sourceId, label, status, sort FROM base_user_identity ORDER BY id'
  );
  return {
    persons,
    users,
    userRoles,
    experts,
    guides,
    dealers,
    existingIdentities,
  };
}

function printSummary(plan, mode) {
  const s = plan.stats;
  console.log('');
  console.log(`=== 统一身份回填 ${mode} 汇总 ===`);
  console.log(`有效人员主档: ${s.validPersons}`);
  console.log(`有主账号人员: ${s.personsWithAccount}（按 personId ${s.primaryByPersonId}，按唯一手机号 ${s.primaryByPhone}）`);
  console.log(`无主账号人员: ${s.personsWithoutAccount}（待人工处理 ${plan.skipped.length}）`);
  console.log(
    `身份行计划: ${s.identitiesPlanned}（insert=${s.identitiesInsert}, update=${s.identitiesUpdate}, unchanged=${s.identitiesUnchanged}）`
  );
  console.log(
    `按身份类型: ${
      Object.entries(s.identitiesByType)
        .sort()
        .map(([k, v]) => `${k}=${v}`)
        .join(', ') || '-'
    }`
  );
  console.log(
    `重复账号: ${s.duplicatePersons} 个人员 / ${s.duplicateAccounts} 条 base_sys_user（P0 原样保留，不停用不删除）`
  );
  if (plan.duplicates.length) {
    console.log('');
    console.log('=== 重复账号清单（同一 person 多条 base_sys_user）===');
    for (const d of plan.duplicates) {
      console.log(
        `person#${d.personId} ${d.name || '-'} ${maskPhone(d.phone)}: ${d.accounts
          .map(
            a =>
              `#${a.id} ${a.username}(roles=${a.roleLabels.join('/') || '-'}, dealerId=${a.dealerId}, status=${a.status})`
          )
          .join(' | ')}`
      );
    }
  }
  if (plan.skipped.length) {
    console.log('');
    console.log('=== 跳过（无主账号 / 手机号多命中，待人工处理）===');
    for (const k of plan.skipped) {
      console.log(
        `person#${k.personId} ${k.name || '-'} ${maskPhone(k.phone)}: ${k.reason}`
      );
    }
  }
}

function buildReport(plan, mode, applied) {
  return {
    format: 'luolifen.identity-backfill',
    version: 1,
    mode,
    generatedAt: now(),
    stats: plan.stats,
    applied: applied || null,
    duplicates: plan.duplicates,
    skipped: plan.skipped,
    identities: plan.identities,
  };
}

function writeReport(report) {
  const target = path.resolve(REPORT_PATH);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, JSON.stringify(report, null, 2) + '\n', 'utf8');
  return target;
}

async function applyPlan(conn, plan) {
  const ts = now();
  const pending = plan.identities.filter(it => it.action !== 'unchanged');
  let inserted = 0;
  let updated = 0;
  await conn.beginTransaction();
  try {
    for (const it of pending) {
      const [res] = await conn.query(
        `INSERT INTO base_user_identity
           (userId, identityType, roleId, dealerId, brandId, sourceTable, sourceId, label, status, sort, createTime, updateTime)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           roleId = VALUES(roleId),
           brandId = VALUES(brandId),
           label = VALUES(label),
           status = VALUES(status),
           sort = VALUES(sort),
           updateTime = VALUES(updateTime)`,
        [
          it.primaryUserId,
          it.identityType,
          it.roleId,
          it.dealerId,
          it.brandId,
          it.sourceTable,
          it.sourceId,
          it.label,
          it.status,
          it.sort,
          ts,
          ts,
        ]
      );
      if (res.affectedRows === 1) inserted++;
      else if (res.affectedRows >= 2) updated++;
    }
    await conn.commit();
    return { inserted, updated, unchanged: plan.stats.identitiesUnchanged };
  } catch (e) {
    await conn.rollback();
    throw e;
  }
}

const conn = await mysql.createConnection(dbConf);
console.log(
  `已连接 ${dbConf.host}:${dbConf.port}/${dbConf.database}  模式: ${
    APPLY ? 'APPLY(写库)' : 'DRY-RUN(只统计不写库)'
  }`
);

try {
  await assertSchema(conn);
  const snapshot = await loadSnapshot(conn);
  const plan = core.planIdentityBackfill(snapshot);

  if (!APPLY) {
    printSummary(plan, 'DRY-RUN');
    const target = writeReport(buildReport(plan, 'dry-run', null));
    console.log('');
    console.log(`已写出报表（dry-run）: ${target}`);
    console.log('提示：dry-run 未写库；确认后加 --apply 执行。');
  } else {
    const applied = await applyPlan(conn, plan);
    console.log('');
    console.log('=== APPLY 写库结果 ===');
    console.log(
      `写入 base_user_identity: insert=${applied.inserted}, update=${applied.updated}, unchanged=${applied.unchanged}（未改动/未停用任何旧账号）`
    );
    printSummary(plan, 'APPLY');
    const target = writeReport(buildReport(plan, 'apply', applied));
    console.log('');
    console.log(`已写出报表（apply）: ${target}`);
  }
} finally {
  await conn.end();
}
