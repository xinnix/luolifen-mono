/**
 * 员工身份存量分叉只读审计脚本（绝不写库）
 *
 * 背景：员工端微信登录与企微登录统一身份后，新登录不再分叉；历史存量仍可能存在
 * 同一人在 staff_staff 有多条重复员工行（按 openid / 真实 unionid / 规范化手机号重复），
 * 并分别挂着多个 base_person（其中可能有自动创建的空主档）。
 * 本脚本只做 SELECT 查询并输出清单，供人工在后台使用 base:person:mergePersons /
 * base:person:moveSourceRow 合并，不执行任何 INSERT/UPDATE/DELETE。
 *
 * 用法：
 *   node scripts/audit-staff-identity-duplicates.mjs
 *   node scripts/audit-staff-identity-duplicates.mjs --json
 *   node scripts/audit-staff-identity-duplicates.mjs --host 127.0.0.1 --port 3306 \
 *     --user root --password *** --database lily-dev
 *
 * 连接参数也支持环境变量 MYSQL_HOST / MYSQL_PORT / MYSQL_USERNAME /
 * MYSQL_PASSWORD / MYSQL_DATABASE（未传时尝试加载 server/.env）。
 */
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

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
const JSON_OUTPUT = args.includes('--json');

const dbConf = {
  host:
    argOf('--host') || process.env.MYSQL_HOST || process.env.DB_HOST || '127.0.0.1',
  port: Number(
    argOf('--port') || process.env.MYSQL_PORT || process.env.DB_PORT || 3306
  ),
  user:
    argOf('--user') || process.env.MYSQL_USERNAME || process.env.DB_USER || 'root',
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

/** 手机号规范化（与 src/modules/base/person_backfill.ts 同口径） */
function normalizePhone(raw) {
  if (raw == null) return null;
  let s = String(raw)
    .trim()
    .replace(/[\s\u3000\-－]/g, '');
  if (s.startsWith('+86')) {
    s = s.slice(3);
  } else if (s.startsWith('0086')) {
    s = s.slice(4);
  }
  return /^1[3-9]\d{9}$/.test(s) ? s : null;
}

function clean(raw) {
  return String(raw ?? '').trim();
}

/** 真实 unionid：非空、非占位（admin-/demo-/qywx-）、非 openid 顶替值 */
function realUnionid(row) {
  const u = clean(row.unionid);
  if (!u) return '';
  if (/^(admin-|demo-|qywx-)/i.test(u)) return '';
  if (clean(row.openid) && u === clean(row.openid)) return '';
  return u;
}

function maskPhone(raw) {
  const s = normalizePhone(raw) || clean(raw);
  if (!s) return '';
  if (s.length >= 7) return `${s.slice(0, 3)}****${s.slice(-4)}`;
  return '****';
}

function now() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(
    d.getHours()
  )}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function serializeStaff(row) {
  return {
    id: Number(row.id),
    nickname: clean(row.nickname),
    phone: maskPhone(row.phone),
    hasOpenid: !!clean(row.openid),
    openid: clean(row.openid),
    unionid: clean(row.unionid),
    realUnionid: realUnionid(row),
    qywxUserId: clean(row.qywxUserId) || null,
    adminId: row.adminId == null ? null : Number(row.adminId),
    personId: row.personId == null ? null : Number(row.personId),
    status: Number(row.status ?? 1),
    isDeleted: Number(row.isDeleted ?? 0),
  };
}

function serializePerson(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    name: clean(row.name),
    phone: maskPhone(row.phone),
    phoneKind: clean(row.phoneKind) || 'unknown',
    status: Number(row.status ?? 1),
    mergedIntoId:
      row.mergedIntoId == null || Number(row.mergedIntoId) <= 0
        ? null
        : Number(row.mergedIntoId),
    remark: clean(row.remark),
  };
}

/** 读库（仅 SELECT） */
async function loadSnapshot(conn) {
  const [staffRows] = await conn.query(
    `SELECT id, openid, unionid, phone, qywxUserId, adminId, personId, status,
            isDeleted, nickname
       FROM staff_staff
      ORDER BY id ASC`
  );
  const [personRows] = await conn.query(
    `SELECT id, name, phone, phoneKind, status, mergedIntoId, remark
       FROM base_person
      ORDER BY id ASC`
  );
  const [identityRows] = await conn.query(
    `SELECT id, personId, identityType, identityValue, sourceTable, sourceId,
            isShared, verified
       FROM base_person_identity
      ORDER BY id ASC`
  );
  const sourceRefCounts = {};
  const sourceTables = [
    'base_sys_user',
    'user_guide',
    'user_expert',
    'user_info',
  ];
  for (const table of sourceTables) {
    try {
      const [rows] = await conn.query(
        `SELECT personId, COUNT(*) AS cnt FROM \`${table}\`
          WHERE personId IS NOT NULL AND personId > 0
          GROUP BY personId`
      );
      for (const r of rows || []) {
        const pid = Number(r.personId);
        if (!Number.isFinite(pid) || pid <= 0) continue;
        if (!sourceRefCounts[pid]) sourceRefCounts[pid] = {};
        sourceRefCounts[pid][table] = Number(r.cnt) || 0;
      }
    } catch {
      // 表/列不存在时跳过该来源引用统计（保持只读容错）
    }
  }
  return {
    staffRows: staffRows || [],
    personRows: personRows || [],
    identityRows: identityRows || [],
    sourceRefCounts,
  };
}

/**
 * 判断 person 是否为「空主档候选」：
 * - 在职未合并、无手机号（phone 为空且 phoneKind 为 unknown/空）；
 * - 无业务来源引用（base_sys_user / user_guide / user_expert / user_info）；
 * - 身份行仅允许本组内 employee 的 staff_staff 非 phone 行；
 * - remark 为自动建 或 无任何身份键。
 */
function isEmptyPersonCandidate(person, groupStaffIds, identitiesByPerson, sourceRefCounts) {
  if (!person) return false;
  if (Number(person.status ?? 1) !== 1) return false;
  if (person.mergedIntoId != null && Number(person.mergedIntoId) > 0) return false;
  if (normalizePhone(person.phone) || clean(person.phone)) return false;
  const kind = clean(person.phoneKind);
  if (kind && kind !== 'unknown') return false;
  const pid = Number(person.id);
  const refs = sourceRefCounts[pid] || {};
  for (const table of ['base_sys_user', 'user_guide', 'user_expert', 'user_info']) {
    if (Number(refs[table] || 0) > 0) return false;
  }
  const identities = identitiesByPerson.get(pid) || [];
  const others = identities.filter(it => {
    if (it.sourceTable === 'staff_staff' && groupStaffIds.has(Number(it.sourceId))) {
      return it.identityType === 'phone';
    }
    return true;
  });
  if (others.length > 0) return false;
  return true;
}

/** 为一条重复组生成人工合并建议 */
function buildManualAction(dimension, key, rows, persons, emptyCandidates) {
  const personIds = Array.from(
    new Set(
      rows
        .map(r => (r.personId == null ? null : Number(r.personId)))
        .filter(id => Number.isFinite(id) && id > 0)
    )
  );
  const actions = [];
  if (personIds.length > 1) {
    const candidates = persons.filter(p => personIds.includes(Number(p.id)));
    // 目标主档：优先非空、id 较小（或空主档之外唯一主档）
    const nonEmpty = candidates.filter(
      p => !emptyCandidates.some(e => Number(e.id) === Number(p.id))
    );
    const target = (nonEmpty.length ? nonEmpty : candidates).sort(
      (a, b) => Number(a.id) - Number(b.id)
    )[0];
    for (const source of candidates) {
      if (!target || Number(source.id) === Number(target.id)) continue;
      if (emptyCandidates.some(e => Number(e.id) === Number(source.id))) {
        actions.push({
          type: 'mergePersons',
          params: {
            sourcePersonId: Number(source.id),
            targetPersonId: Number(target.id),
          },
          reason: `空主档 person#${source.id} 合并到 person#${target.id}（${dimension}=${key} 重复员工行）`,
        });
      }
    }
  }
  return actions;
}

function groupBy(staffRows, keyFn, dimension) {
  const groups = new Map();
  for (const row of staffRows) {
    const key = keyFn(row);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return Array.from(groups.entries())
    .filter(([, rows]) => rows.length > 1)
    .map(([key, rows]) => ({ dimension, key, rows }));
}

function analyze(snapshot, dbName) {
  const { staffRows, personRows, identityRows, sourceRefCounts } = snapshot;
  const personById = new Map(personRows.map(p => [Number(p.id), p]));
  const identitiesByPerson = new Map();
  for (const it of identityRows) {
    const pid = Number(it.personId);
    if (!Number.isFinite(pid) || pid <= 0) continue;
    if (!identitiesByPerson.has(pid)) identitiesByPerson.set(pid, []);
    identitiesByPerson.get(pid).push(it);
  }

  const rawGroups = [
    ...groupBy(staffRows, row => clean(row.openid), 'openid'),
    ...groupBy(staffRows, row => realUnionid(row), 'unionid'),
    ...groupBy(staffRows, row => normalizePhone(row.phone), 'phone'),
  ];

  const duplicateGroups = {
    openid: [],
    unionid: [],
    phone: [],
  };
  const emptyPersonCandidates = new Map();
  const manualActions = [];
  const seenStaffIds = new Set();

  for (const g of rawGroups) {
    const groupStaffIds = new Set(g.rows.map(r => Number(r.id)));
    g.rows.forEach(r => seenStaffIds.add(Number(r.id)));
    const staffSummaries = g.rows.map(serializeStaff);
    const personIds = Array.from(
      new Set(
        g.rows
          .map(r => (r.personId == null ? null : Number(r.personId)))
          .filter(id => Number.isFinite(id) && id > 0)
      )
    );
    const persons = personIds
      .map(pid => personById.get(pid))
      .filter(Boolean)
      .map(serializePerson);
    const groupEmpty = [];
    for (const pid of personIds) {
      const person = personById.get(pid);
      if (isEmptyPersonCandidate(person, groupStaffIds, identitiesByPerson, sourceRefCounts)) {
        const summary = serializePerson(person);
        groupEmpty.push(summary);
        if (!emptyPersonCandidates.has(pid)) {
          emptyPersonCandidates.set(pid, {
            ...summary,
            staffIds: Array.from(groupStaffIds),
            reason: `自动建空主档候选（来源 ${g.dimension}=${g.key} 重复组）`,
          });
        }
      }
    }
    const identities = personIds.flatMap(pid =>
      (identitiesByPerson.get(pid) || []).map(it => ({
        id: Number(it.id),
        personId: Number(it.personId),
        identityType: clean(it.identityType),
        identityValue: clean(it.identityValue),
        sourceTable: clean(it.sourceTable),
        sourceId: Number(it.sourceId),
        isShared: Number(it.isShared ?? 0),
        verified: Number(it.verified ?? 0),
      }))
    );
    const actions = buildManualAction(
      g.dimension,
      g.dimension === 'phone' ? maskPhone(g.key) : g.key,
      g.rows,
      persons,
      groupEmpty.map(p => ({ id: p.id }))
    );
    // 同维度同 key 的 row personId 不一致时给出 moveSourceRow 建议
    if (personIds.length === 1) {
      const targetPersonId = personIds[0];
      for (const r of g.rows) {
        if (r.personId == null || Number(r.personId) <= 0) {
          actions.push({
            type: 'moveSourceRow',
            params: {
              sourceTable: 'staff_staff',
              sourceId: Number(r.id),
              personId: targetPersonId,
            },
            reason: `员工行 staff_staff#${r.id} 未挂人员主档，改挂到同组 person#${targetPersonId}`,
          });
        }
      }
    }
    manualActions.push(...actions);

    duplicateGroups[g.dimension].push({
      key: g.dimension === 'phone' ? maskPhone(g.key) : g.key,
      rawKey: g.key,
      staffCount: g.rows.length,
      staffRows: staffSummaries,
      persons,
      emptyPersonCandidates: groupEmpty,
      identities,
      suggestedActions: actions,
    });
  }

  return {
    generatedAt: now(),
    database: dbName,
    readOnly: true,
    note:
      '本清单仅 SELECT 只读生成，未修改任何数据；请在后台人员主档管理端用 mergePersons / moveSourceRow 人工合并。',
    summary: {
      staffTotal: staffRows.length,
      duplicateGroups: {
        openid: duplicateGroups.openid.length,
        unionid: duplicateGroups.unionid.length,
        phone: duplicateGroups.phone.length,
      },
      duplicateStaffRows: seenStaffIds.size,
      personTotal: personRows.length,
      emptyPersonCandidateCount: emptyPersonCandidates.size,
      suggestedActionCount: manualActions.length,
    },
    duplicates: duplicateGroups,
    emptyPersonCandidates: Array.from(emptyPersonCandidates.values()),
    manualActions,
  };
}

function printReport(report) {
  const s = report.summary;
  console.log(`员工身份存量分叉只读审计  ${report.generatedAt}  database=${report.database}`);
  console.log(
    `员工行 ${s.staffTotal} 条；重复组 openid=${s.duplicateGroups.openid} unionid=${s.duplicateGroups.unionid} phone=${s.duplicateGroups.phone}；涉及重复员工行 ${s.duplicateStaffRows} 条；主档 ${s.personTotal} 个；空主档候选 ${s.emptyPersonCandidateCount} 个；建议动作 ${s.suggestedActionCount} 条`
  );
  for (const dimension of ['openid', 'unionid', 'phone']) {
    const groups = report.duplicates[dimension];
    if (!groups.length) continue;
    console.log(`\n== 按 ${dimension} 重复（${groups.length} 组） ==`);
    for (const g of groups) {
      console.log(
        `- ${dimension}=${g.key} → staff ${g.staffRows
          .map(r => `#${r.id}(person=${r.personId ?? '-'},status=${r.status},del=${r.isDeleted})`)
          .join(', ')}`
      );
      console.log(
        `  persons: ${g.persons.map(p => `#${p.id}(${p.name || '-'},phone=${p.phone || '-'},status=${p.status})`).join(', ') || '-'}`
      );
      if (g.emptyPersonCandidates.length) {
        console.log(
          `  空主档候选: ${g.emptyPersonCandidates.map(p => `#${p.id}`).join(', ')}`
        );
      }
      for (const a of g.suggestedActions) {
        console.log(`  建议: ${a.type} ${JSON.stringify(a.params)} — ${a.reason}`);
      }
    }
  }
  if (report.emptyPersonCandidates.length) {
    console.log(`\n== 空主档候选（${report.emptyPersonCandidates.length}） ==`);
    for (const p of report.emptyPersonCandidates) {
      console.log(`- person#${p.id} ${p.name || '-'} staff=${p.staffIds.join(',')} ${p.reason}`);
    }
  }
  if (!report.manualActions.length) {
    console.log('\n未发现需要人工处理的重复组。');
  }
}

async function main() {
  let conn;
  try {
    conn = await mysql.createConnection({
      host: dbConf.host,
      port: dbConf.port,
      user: dbConf.user,
      password: dbConf.password,
      database: dbConf.database,
      multipleStatements: false,
    });
    const snapshot = await loadSnapshot(conn);
    const report = analyze(snapshot, dbConf.database);
    if (JSON_OUTPUT) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      printReport(report);
    }
  } catch (err) {
    console.error('审计失败：', err?.message || err);
    process.exitCode = 1;
  } finally {
    if (conn) {
      try {
        await conn.end();
      } catch {
        // ignore
      }
    }
  }
}

main();
