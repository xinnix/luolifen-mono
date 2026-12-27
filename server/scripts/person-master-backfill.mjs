/**
 * 人员主档（批 1）回填脚本：base_sys_user → user_guide/user_expert →
 * staff_staff → user_info，只填 personId IS NULL，可重复执行幂等。
 *
 * 前置：先执行 server/sql/base_person_master_20261227.sql 建表/加列，
 *       并确认已 pnpm build（纯匹配逻辑在 dist/modules/base/person_backfill.js）。
 *
 * 用法（默认 dry-run，只统计与输出人工清单，不写库）：
 *   node scripts/person-master-backfill.mjs \
 *     --host 127.0.0.1 --port 3306 --user root --password *** --database lily-dev
 *
 *   # 写库（单事务：建 person → 回填 personId → 写 identity）
 *   node scripts/person-master-backfill.mjs --apply ...同上连接参数
 *
 *   # 同时导出人员映射文件（供 meiliclub 侧批 2 回填消费；dry-run 也可导出，
 *   # 格式为 UTF-8 JSON，含 format/version/encoding/fields 元数据；dry-run 中
 *   # 计划新建人员 personId 为 null，仅作预览，正式消费请用 --apply 导出的文件）
 *   node scripts/person-master-backfill.mjs --apply --export ./person-map.json ...同上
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
const EXPORT_PATH = argOf('--export');
if (args.includes('--export') && (!EXPORT_PATH || EXPORT_PATH.startsWith('--'))) {
  console.error('--export 需要提供输出文件路径，例如 --export ./person-map.json');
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
  core = require(path.join(__dirname, '..', 'dist', 'modules', 'base', 'person_backfill.js'));
} catch (e) {
  console.error('无法加载 dist/modules/base/person_backfill.js，请先在 server/ 执行 pnpm build');
  console.error(String(e && e.message ? e.message : e));
  process.exit(1);
}

function now() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

async function assertSchema(conn) {
  const [tables] = await conn.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN ('base_person','base_person_identity')"
  );
  const names = new Set(tables.map(t => t.table_name || t.TABLE_NAME));
  if (!names.has('base_person') || !names.has('base_person_identity')) {
    throw new Error(
      '缺少 base_person / base_person_identity 表，请先执行 sql/base_person_master_20261227.sql'
    );
  }
  const sourceTables = [
    'base_sys_user',
    'staff_staff',
    'user_guide',
    'user_expert',
    'user_info',
  ];
  const [cols] = await conn.query(
    "SELECT table_name FROM information_schema.columns WHERE table_schema = DATABASE() AND column_name = 'personId' AND table_name IN (?)",
    [sourceTables]
  );
  const hasCol = new Set(cols.map(c => c.table_name || c.TABLE_NAME));
  const missing = sourceTables.filter(t => !hasCol.has(t));
  if (missing.length) {
    throw new Error(
      `以下源表缺少 personId 列：${missing.join(', ')}，请先执行 sql/base_person_master_20261227.sql`
    );
  }
}

async function loadSnapshot(conn) {
  const [baseUsers] = await conn.query(
    'SELECT id, username, name, phone, qywxUserId, remark, status, isDeleted, personId FROM base_sys_user ORDER BY id'
  );
  const [roleRows] = await conn.query(
    'SELECT ur.userId, r.name, r.label FROM base_sys_user_role ur JOIN base_sys_role r ON r.id = ur.roleId'
  );
  const roleMap = new Map();
  for (const r of roleRows) {
    const arr = roleMap.get(Number(r.userId)) || [];
    if (r.name) arr.push(r.name);
    if (r.label) arr.push(r.label);
    roleMap.set(Number(r.userId), arr);
  }
  for (const u of baseUsers) {
    u.roleNames = roleMap.get(Number(u.id)) || [];
  }

  const [guides] = await conn.query(
    'SELECT id, name, phone, adminUserId, isDeleted, personId FROM user_guide ORDER BY id'
  );
  const [experts] = await conn.query(
    'SELECT id, name, phone, openid, adminUserId, isDeleted, personId FROM user_expert ORDER BY id'
  );
  const [staffs] = await conn.query(
    'SELECT id, phone, adminId, qywxUserId, unionid, openid, nickname, isDeleted, personId FROM staff_staff ORDER BY id'
  );
  const [userInfos] = await conn.query(
    'SELECT id, phone, unionid, identity, identityId, realName, nickName, personId FROM user_info ORDER BY id'
  );
  const [dealerRows] = await conn.query(
    "SELECT phone FROM dealer_dealer WHERE phone IS NOT NULL AND phone <> '' AND (isDeleted = 0 OR isDeleted IS NULL)"
  );
  const [persons] = await conn.query(
    'SELECT id, name, phone, phoneKind, status, mergedIntoId FROM base_person ORDER BY id'
  );
  const [identities] = await conn.query(
    'SELECT id, personId, identityType, identityValue, sourceTable, sourceId, isShared FROM base_person_identity ORDER BY id'
  );

  return {
    baseUsers,
    guides,
    experts,
    staffs,
    userInfos,
    dealerPhones: dealerRows.map(r => r.phone),
    persons,
    identities,
  };
}

function printSummary(plan, mode, resolved) {
  const s = plan.stats;
  console.log('');
  console.log(`=== 人员主档回填 ${mode} 汇总 ===`);
  console.log(`来源总行数: ${s.sourceTotal}`);
  console.log(
    `新建 person: ${s.personsCreated}（personal=${s.personsCreatedByPhoneKind.personal}, shared=${s.personsCreatedByPhoneKind.shared}, unknown=${s.personsCreatedByPhoneKind.unknown}）`
  );
  console.log(`回填绑定: ${s.bound}`);
  console.log(`跳过（已绑定 personId）: ${s.skippedAlreadyBound}`);
  console.log(`系统账号打标排除: ${s.excludedSystem}`);
  console.log(`其他跳过（普通 C 端顾客）: ${s.skippedOther}`);
  console.log(`人工清单: ${s.manualCount}`);
  console.log(
    `计划写入 identity 行: ${s.identityRowsPlanned}（${Object.entries(s.identityByType)
      .sort()
      .map(([k, v]) => `${k}=${v}`)
      .join(', ') || '-'}）`
  );
  console.log('按匹配规则:');
  for (const [k, v] of Object.entries(s.byRule).sort()) console.log(`  ${k}: ${v}`);
  console.log('按人工原因:');
  for (const [k, v] of Object.entries(s.byReason).sort()) console.log(`  ${k}: ${v}`);
  console.log('人工清单来源分布:');
  for (const [k, v] of Object.entries(s.manualBySource).sort()) console.log(`  ${k}: ${v}`);

  console.log('');
  console.log(
    `=== 人工清单（${plan.manual.length} 条：sourceTable / sourceId / name / phone / reason / 候选personId / 建议）===`
  );
  for (const m of plan.manual) {
    const refs = m.candidatePersonRefs || [];
    const ids = resolved
      ? refs.map(r => (resolved.has(r) ? resolved.get(r) : r))
      : refs;
    console.log(
      [
        m.sourceTable,
        m.sourceId,
        m.name || '-',
        m.phone || '-',
        m.reasonCode,
        ids.length ? ids.join(',') : '-',
        m.suggestedAction,
      ].join('\t')
    );
  }
}

async function applyPlan(conn, plan) {
  const ts = now();
  const refMap = new Map();
  for (const p of plan.newPersons) refMap.set(p.key, null);
  for (const b of plan.bindings) {
    if (b.personRef.startsWith('p:')) refMap.set(b.personRef, Number(b.personRef.slice(2)));
  }
  for (const idn of plan.identities) {
    if (idn.personRef.startsWith('p:')) refMap.set(idn.personRef, Number(idn.personRef.slice(2)));
  }

  await conn.beginTransaction();
  try {
    let personsInserted = 0;
    for (const p of plan.newPersons) {
      const [res] = await conn.query(
        'INSERT INTO base_person (name, phone, phoneKind, status, mergedIntoId, remark, createTime, updateTime) VALUES (?,?,?,?,?,?,?,?)',
        [p.name, p.phone, p.phoneKind, p.status, p.mergedIntoId, p.remark, ts, ts]
      );
      refMap.set(p.key, res.insertId);
      personsInserted++;
    }

    const tableWhitelist = {
      base_sys_user: 'base_sys_user',
      user_guide: 'user_guide',
      user_expert: 'user_expert',
      staff_staff: 'staff_staff',
      user_info: 'user_info',
    };
    let boundUpdated = 0;
    let boundSkipped = 0;
    for (const b of plan.bindings) {
      const table = tableWhitelist[b.sourceTable];
      if (!table) throw new Error(`未知来源表 ${b.sourceTable}`);
      const personId = refMap.get(b.personRef);
      if (!personId) throw new Error(`person 引用无法解析: ${b.personRef}`);
      const [res] = await conn.query(
        `UPDATE \`${table}\` SET personId = ?, updateTime = ? WHERE id = ? AND personId IS NULL`,
        [personId, ts, b.sourceId]
      );
      if (res.affectedRows > 0) boundUpdated++;
      else boundSkipped++;
    }

    let identitiesInserted = 0;
    let identitiesSkipped = 0;
    for (const it of plan.identities) {
      const personId = refMap.get(it.personRef);
      if (!personId) throw new Error(`person 引用无法解析: ${it.personRef}`);
      const [res] = await conn.query(
        `INSERT IGNORE INTO base_person_identity
          (personId, identityType, identityValue, sourceTable, sourceId, isPrimary, isShared, verified, createTime, updateTime)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [
          personId,
          it.identityType,
          it.identityValue,
          it.sourceTable,
          it.sourceId,
          it.isPrimary,
          it.isShared,
          it.verified,
          ts,
          ts,
        ]
      );
      if (res.affectedRows > 0) identitiesInserted++;
      else identitiesSkipped++;
    }

    await conn.commit();
    return {
      personsInserted,
      boundUpdated,
      boundSkipped,
      identitiesInserted,
      identitiesSkipped,
      refMap,
    };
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
  const plan = core.planPersonBackfill(snapshot);

  if (!APPLY) {
    printSummary(plan, 'DRY-RUN', null);
    if (EXPORT_PATH) {
      const doc = core.buildPersonExport(snapshot, plan, {
        mode: 'dry-run',
        generatedAt: now(),
      });
      const target = path.resolve(EXPORT_PATH);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, JSON.stringify(doc, null, 2) + '\n', 'utf8');
      console.log('');
      console.log(
        `已导出人员映射（dry-run 预览，计划新建人员 personId=null）: ${target}（${doc.persons.length} 人）`
      );
    }
    console.log('');
    console.log('提示：dry-run 未写库；确认后加 --apply 执行。');
  } else {
    const res = await applyPlan(conn, plan);
    console.log('');
    console.log('=== APPLY 写库结果 ===');
    console.log(
      `新建 person: ${res.personsInserted}，回填 personId: ${res.boundUpdated}（并发跳过 ${res.boundSkipped}），写入 identity: ${res.identitiesInserted}（已存在跳过 ${res.identitiesSkipped}）`
    );
    printSummary(plan, 'APPLY', res.refMap);
    if (EXPORT_PATH) {
      const doc = core.buildPersonExport(snapshot, plan, {
        mode: 'apply',
        refToId: res.refMap,
        generatedAt: now(),
      });
      const target = path.resolve(EXPORT_PATH);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, JSON.stringify(doc, null, 2) + '\n', 'utf8');
      console.log('');
      console.log(
        `已导出人员映射（apply）: ${target}（${doc.persons.length} 人）`
      );
    }
  }
} finally {
  await conn.end();
}
