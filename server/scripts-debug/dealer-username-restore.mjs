/**
 * 经销商/门店管理账号用户名规范化脚本
 *
 * 背景：经销商/门店管理账号的用户名规则已改为「手机号优先」——
 * 用户名优先纯手机号，仅当手机号已被占用时才加品牌 codePrefix 前缀
 * （见 server/src/modules/dealer/service/dealer.ts 的 buildDealerUsername）。
 * 本脚本把历史遗留的「品牌前缀+手机号」账号恢复到新规则口径。
 *
 * 规则（与新代码 buildDealerUsername 完全一致）：
 *  - 范围：base_sys_user 中 isDeleted=0 且 dealerId 非空，
 *          且 username === 某品牌 codePrefix + 该账号 phone
 *  - 目标用户名 = phone（须为 11 位数字）
 *  - 目标用户名已被其他未删除账号占用 → 保持前缀不动（即新规则下的冲突分支）
 *  - 同一手机号存在多个前缀账号 → 按 id 升序只有第一个能占用纯手机号，其余保持
 *  - 不在上述范围的账号一律不动
 *
 * 用法：
 *   # 预览（默认 dry-run，只打印清单，不写库）
 *   node scripts-debug/dealer-username-restore.mjs \
 *     --host <host> --port 3306 --user <user> --password <pwd> --database <db>
 *
 *   # 执行（自动备份到 JSON，事务内逐条复查+更新）
 *   node scripts-debug/dealer-username-restore.mjs --execute ...同上连接参数
 *
 *   # 执行后复核（应报告「可恢复 0 条」）
 *   node scripts-debug/dealer-username-restore.mjs --verify ...同上连接参数
 *
 * 也可用环境变量 DB_HOST / DB_PORT / DB_USER / DB_PASSWORD / DB_NAME 代替连接参数。
 */

import fs from 'fs';
import path from 'path';
import mysql from 'mysql2/promise';

// ---------- 参数解析 ----------
const args = process.argv.slice(2);
function argOf(name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}
const EXECUTE = args.includes('--execute');
const VERIFY = args.includes('--verify');

const dbConf = {
  host: argOf('--host') || process.env.DB_HOST || '127.0.0.1',
  port: Number(argOf('--port') || process.env.DB_PORT || 3306),
  user: argOf('--user') || process.env.DB_USER || 'root',
  password: argOf('--password') || process.env.DB_PASSWORD || '',
  database: argOf('--database') || process.env.DB_NAME || 'lily-dev',
};

function fmtNow() {
  // 与应用层 updateTime 格式一致（YYYY-MM-DD HH:mm:ss）
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// ---------- 主流程 ----------
const conn = await mysql.createConnection(dbConf);
console.log(
  `已连接 ${dbConf.host}:${dbConf.port}/${dbConf.database}  模式: ${EXECUTE ? 'EXECUTE(写库)' : VERIFY ? 'VERIFY(复核)' : 'DRY-RUN(预览)'}`
);

// 1. 品牌前缀
const [brands] = await conn.query(
  'SELECT id, name, codePrefix FROM brand_brand WHERE isDeleted=0 AND codePrefix IS NOT NULL AND codePrefix != ""'
);
const prefixes = brands.map(b => b.codePrefix);
if (prefixes.length === 0) {
  console.error('品牌表无可用 codePrefix，退出');
  process.exit(1);
}
console.log(
  '品牌前缀:',
  brands.map(b => `${b.name}(${b.codePrefix})`).join(' ')
);

// 2. 全量未删除账号（占用判定用）
const [allUsers] = await conn.query(
  'SELECT id, username, phone, name, dealerId FROM base_sys_user WHERE isDeleted = 0'
);
const ownersByUsername = new Map();
for (const u of allUsers) {
  if (!ownersByUsername.has(u.username)) ownersByUsername.set(u.username, []);
  ownersByUsername.get(u.username).push(u.id);
}

// 3. 识别「品牌前缀+手机号」格式的 dealer 账号（全等比较，无正则，前缀无需转义）
const dealerUsers = allUsers.filter(u => u.dealerId !== null && u.dealerId !== undefined);
function matchPrefixed(username, phone) {
  if (!phone || !/^\d{11}$/.test(phone)) return null;
  for (const p of prefixes) {
    if (username === `${p}${phone}`) return p;
  }
  return null;
}


const byPhone = new Map();
const notPrefixedCount = { valid: 0, badPhone: [] };
for (const u of dealerUsers) {
  if (matchPrefixed(u.username, u.phone) === null) {
    if (u.phone && /^\d{11}$/.test(u.phone)) notPrefixedCount.valid++;
    else notPrefixedCount.badPhone.push(u);
    continue;
  }
  if (!byPhone.has(u.phone)) byPhone.set(u.phone, []);
  byPhone.get(u.phone).push(u);
}

// 4. 分类
const toRestore = []; // {id, from, to, ...}
const conflict = [];
for (const group of byPhone.values()) {
  group.sort((a, b) => a.id - b.id);
  for (let i = 0; i < group.length; i++) {
    const u = group[i];
    const owners = ownersByUsername.get(u.phone) || [];
    const occupiedByOther = owners.some(id => id !== u.id);
    if (occupiedByOther || i > 0) {
      conflict.push(u);
    } else {
      toRestore.push({ ...u, from: u.username, to: u.phone });
    }
  }
}

// 范围外提示：dealerId 为空但呈前缀格式的账号（不处理，仅报告）
const outOfScope = allUsers.filter(
  u =>
    (u.dealerId === null || u.dealerId === undefined) &&
    matchPrefixed(u.username, u.phone) !== null
);

console.log('\n===== 扫描结果 =====');
console.log(`dealer 关联账号          : ${dealerUsers.length}`);
console.log(`将改为纯手机号 (toRestore): ${toRestore.length}`);
console.log(`冲突保持不动   (conflict) : ${conflict.length}`);
console.log(`非前缀格式(跳过)          : ${notPrefixedCount.valid}`);
console.log(`phone 非法(报告)          : ${notPrefixedCount.badPhone.length}`);
if (outOfScope.length) {
  console.log(`⚠ dealerId 为空但呈前缀格式(不在范围): ${outOfScope.length} 条 ——`, outOfScope.slice(0, 5).map(u => `#${u.id} ${u.username}`).join(', '));
}
if (notPrefixedCount.badPhone.length) {
  console.log('phone 非法明细:', notPrefixedCount.badPhone.map(u => `#${u.id} ${u.username} phone=${JSON.stringify(u.phone)}`).join(' | '));
}

const row = u => `  #${u.id}  ${u.from || u.username} → ${u.to || '-'}  ${u.name || ''} dealerId=${u.dealerId}`;
console.log('\n-- 将改名 --');
toRestore.forEach(u => console.log(row(u)));
console.log('-- 冲突保持 --');
conflict.forEach(u => console.log(row(u)));

// ---------- 模式分支 ----------
if (EXECUTE) {
  if (toRestore.length === 0) {
    console.log('\n无可恢复条目，无需执行');
    await conn.end();
    process.exit(0);
  }

  // 备份（改名条目 + 冲突条目一并留档）
  const stamp = fmtNow().replace(/[- :]/g, '');
  const backupFile = path.resolve(
    `scripts-debug/username-restore-backup-${dbConf.database}-${stamp}.json`
  );
  fs.writeFileSync(
    backupFile,
    JSON.stringify(
      {
        database: dbConf.database,
        time: fmtNow(),
        toRestore,
        conflict,
        outOfScope,
      },
      null,
      2
    )
  );
  console.log(`\n已备份 ${toRestore.length + conflict.length} 条 → ${backupFile}`);

  // 事务内执行：逐条复查目标用户名占用情况后更新（占用了就跳过）
  await conn.beginTransaction();
  try {
    const now = fmtNow();
    let updated = 0;
    let skipped = 0;
    for (const u of toRestore) {
      // 事务内复查：目标名是否被其他未删除账号新占用
      const [dup] = await conn.query(
        'SELECT id FROM base_sys_user WHERE username = ? AND isDeleted = 0 AND id != ? LIMIT 1',
        [u.to, u.id]
      );
      if (dup.length > 0) {
        console.log(`  跳过 #${u.id} ${u.from} → ${u.to} （目标用户名已被 #${dup[0].id} 占用）`);
        skipped++;
        continue;
      }
      const [ret] = await conn.query(
        'UPDATE base_sys_user SET username = ?, updateTime = ? WHERE id = ? AND username = ?',
        [u.to, now, u.id, u.from]
      );
      if (ret.affectedRows === 1) {
        updated++;
        console.log(`  已改  #${u.id} ${u.from} → ${u.to}`);
      } else {
        console.log(`  异常  #${u.id} ${u.from} 未命中（username 已变化？）`);
        skipped++;
      }
    }
    await conn.commit();
    console.log(`\n完成：更新 ${updated} 条，跳过 ${skipped} 条，事务已提交`);
  } catch (e) {
    await conn.rollback();
    console.error('\n执行失败，已回滚：', e.message);
    process.exit(1);
  }

  // 执行后自动复核（重新读取最新数据构建占用表，不用执行前的旧状态）
  console.log('\n===== 复核 =====');
  const [latest] = await conn.query(
    'SELECT id, username, phone, name, dealerId FROM base_sys_user WHERE isDeleted = 0'
  );
  const latestOwners = new Map();
  for (const u of latest) {
    if (!latestOwners.has(u.username)) latestOwners.set(u.username, []);
    latestOwners.get(u.username).push(u.id);
  }
  const still = latest.filter(
    u =>
      (u.dealerId !== null && u.dealerId !== undefined) &&
      matchPrefixed(u.username, u.phone) !== null
  );
  const fixable = still.filter(u => {
    const owners = latestOwners.get(u.phone) || [];
    return !owners.some(id => id !== u.id);
  });
  console.log(`剩余前缀格式账号 ${still.length} 条（其中按规则须保持的冲突账号 ${still.length - fixable.length} 条）`);
  console.log(fixable.length === 0 ? '✅ 校验通过：无遗漏可恢复账号' : `❌ 仍有 ${fixable.length} 条可恢复未处理`, fixable.map(u => `#${u.id} ${u.username}`).join(', '));
} else if (VERIFY) {
  // 独立复核：不应存在「可恢复但未恢复」的账号
  const fixable = toRestore;
  console.log(
    fixable.length === 0
      ? '\n✅ 校验通过：所有 dealer 账号均符合新规则（可恢复 0 条）'
      : `\n❌ 仍有 ${fixable.length} 条可恢复未处理：\n` + fixable.map(row).join('\n')
  );
  process.exit(fixable.length === 0 ? 0 : 1);
} else {
  console.log(
    `\n以上为 DRY-RUN 预览，未写库。确认无误后加 --execute 执行（自动备份）。`
  );
}

await conn.end();
