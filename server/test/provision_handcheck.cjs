/**
 * 员工账号自动供给本地验证:命中建号/幂等/禁用不建/多档案取最小/guide 优先/人工指认不覆盖/指认校验
 * 运行:cd server && pnpm build && node test/provision_handcheck.cjs
 * 说明:加载 dist 编译产物,TypeORM DataSource 直连后手动装配 service(Node 22 原生 TS 剥离
 * 会干扰 @midwayjs/mock 加载 src,见 load-env.ts 注释);测试行带 prov-hc- 前缀并清理
 */
const { DataSource } = require('typeorm');
const mysql = require('mysql2/promise');
const { UserExpertEntity } = require('../dist/modules/user/entity/expert');
const { UserGuideEntity } = require('../dist/modules/user/entity/guide');
const { BaseSysUserEntity } = require('../dist/modules/base/entity/sys/user');
const { BaseSysRoleEntity } = require('../dist/modules/base/entity/sys/role');
const { BaseSysUserRoleEntity } = require('../dist/modules/base/entity/sys/user_role');
const { StaffScopeService } = require('../dist/modules/staff/service/scope');
const { StaffProvisionService } = require('../dist/modules/staff/service/provision');
const { UserExpertService } = require('../dist/modules/user/service/expert');
const { StaffStaffEntity } = require('../dist/modules/staff/entity/staff');
const { DealerDealerEntity } = require('../dist/modules/dealer/entity/dealer');

const TAG = 'prov-hc-';
const PHONE_BASE = '13990' + String(Date.now()).slice(-5); // 测试手机号基座(10 位),批内加尾号凑 11 位

// 数据库连接从环境变量来(server/.env 或外部注入),不再硬编码密码
try {
  process.loadEnvFile(require('path').join(__dirname, '..', '.env'));
} catch {
  // .env 不存在或加载失败时用外部环境变量/默认值
}
const DB_CONF = {
  host: process.env.MYSQL_HOST || '127.0.0.1',
  port: Number(process.env.MYSQL_PORT) || 3306,
  user: process.env.MYSQL_USERNAME || 'root',
  password: process.env.MYSQL_PASSWORD ?? '',
  database: process.env.MYSQL_DATABASE || 'lily-dev',
};

let conn;
let ds;
let passed = 0;
let failed = 0;

function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`  ✅ ${name}`);
  } else {
    failed++;
    console.log(`  ❌ ${name}${detail ? ' —— ' + JSON.stringify(detail) : ''}`);
  }
}

// 原生 SQL 用 mysql2(支持 IN 数组展开);service 内部走 ds
async function q(sql, params) {
  const [rows] = await conn.query(sql, params);
  return rows;
}

async function insertExpert(phone, opts = {}) {
  const r = await q(
    `INSERT INTO user_expert (name, phone, salerCode, dealerId, dealerName, storeName,
       status, createType, isDeleted, createTime, updateTime)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'handcheck', ?, NOW(), NOW())`,
    [
      opts.name || TAG + '测试美容师',
      phone,
      opts.salerCode || TAG + Math.random().toString(36).slice(2, 8).toUpperCase(),
      opts.dealerId ?? 1,
      opts.dealerName ?? '总部',
      opts.storeName ?? '',
      opts.status ?? 1,
      'isDeleted' in opts ? opts.isDeleted : null, // 默认 NULL,验证存量口径
    ]
  );
  return r.insertId;
}

async function insertGuide(phone, opts = {}) {
  const r = await q(
    `INSERT INTO user_guide (name, phone, guideCode, dealerId, dealerName, status,
       createType, createTime, updateTime)
     VALUES (?, ?, ?, ?, ?, ?, 'handcheck', NOW(), NOW())`,
    [
      opts.name || TAG + '测试美导',
      phone,
      opts.guideCode || TAG + Math.random().toString(36).slice(2, 8).toUpperCase(),
      opts.dealerId ?? 1,
      opts.dealerName ?? '总部',
      opts.status ?? 1,
    ]
  );
  return r.insertId;
}

async function cleanup() {
  // 删测试档案
  await q(`DELETE FROM user_expert WHERE phone LIKE ?`, [PHONE_BASE + '%']);
  await q(`DELETE FROM user_guide WHERE phone LIKE ?`, [PHONE_BASE + '%']);
  // 删供给产生的管理员账号与角色关联(remark 来源标记是审计锚,按它定位)
  const admins = await q(`SELECT id FROM base_sys_user WHERE remark LIKE ?`, [
    '员工端自动建号 来源:user_%#' + TAG + '%',
  ]);
  const ids = admins.map(r => r.id);
  if (ids.length > 0) {
    await q(`DELETE FROM base_sys_user_role WHERE userId IN (?)`, [ids]);
    await q(`DELETE FROM base_sys_user WHERE id IN (?)`, [ids]);
  }
}

async function main() {
  conn = await mysql.createConnection(DB_CONF);
  ds = new DataSource({
    type: 'mysql',
    ...DB_CONF,
    username: DB_CONF.user,
    synchronize: false,
    entities: [
      UserExpertEntity,
      UserGuideEntity,
      BaseSysUserEntity,
      BaseSysRoleEntity,
      BaseSysUserRoleEntity,
      StaffStaffEntity,
      DealerDealerEntity,
    ],
  });
  await ds.initialize();

  await cleanup(); // 先清一次,防上次残留

  // 手动装配(逻辑全为 repo 操作,容器注入等价)
  const scopeStub = { clearCache() {} };
  const svc = new StaffProvisionService();
  svc.baseSysUserEntity = ds.getRepository(BaseSysUserEntity);
  svc.baseSysRoleEntity = ds.getRepository(BaseSysRoleEntity);
  svc.baseSysUserRoleEntity = ds.getRepository(BaseSysUserRoleEntity);
  svc.guideEntity = ds.getRepository(UserGuideEntity);
  svc.expertEntity = ds.getRepository(UserExpertEntity);
  svc.staffScopeService = scopeStub;

  const exp = new UserExpertService();
  exp.userExpertEntity = ds.getRepository(UserExpertEntity);
  exp.baseSysUserEntity = ds.getRepository(BaseSysUserEntity);
  exp.staffScopeService = scopeStub;

  const p1 = PHONE_BASE + '1';

  try {
    console.log('\n== 用例 1:命中建号(角色/回填/挂店/随机密码) ==');
    const eid1 = await insertExpert(p1, { dealerId: 305, dealerName: '测试区域' });
    const r1 = await svc.provisionByPhone(p1);
    check('返回 created=true 且带 source', r1 && r1.created === true && r1.source === 'expert', r1);
    const admin1 = (await q(`SELECT * FROM base_sys_user WHERE id=?`, [r1.adminId]))[0];
    check('账号已创建且启用', admin1 && admin1.status === 1);
    check('挂在档案经销商', Number(admin1.dealerId) === 305, admin1.dealerId);
    check('随机密码为 32 位 md5', (admin1.password || '').length === 32);
    check('remark 标记来源', /user_expert#\d+/.test(admin1.remark || ''), admin1.remark);
    const roles = await q(
      `SELECT r.name FROM base_sys_user_role ur JOIN base_sys_role r ON r.id=ur.roleId WHERE ur.userId=?`,
      [r1.adminId]
    );
    check('绑定 self_expert 角色', roles.some(r => r.name === 'self_expert'), roles);
    const roleRow = (await q(`SELECT menuIdList FROM base_sys_role WHERE name='self_expert'`))[0];
    check('角色无后台菜单权限', JSON.stringify(roleRow.menuIdList || []) === '[]');
    const expertRow = (await q(`SELECT adminUserId FROM user_expert WHERE id=?`, [eid1]))[0];
    check('档案回填 adminUserId', Number(expertRow.adminUserId) === Number(r1.adminId));

    console.log('\n== 用例 2:幂等(重复供给不重建) ==');
    const r2 = await svc.provisionByPhone(p1);
    check('第二次 created=false 且同一账号', r2 && r2.created === false && Number(r2.adminId) === Number(r1.adminId), r2);

    console.log('\n== 用例 3:禁用档案不建号 ==');
    const p3 = PHONE_BASE + '3';
    await insertExpert(p3, { status: 0 });
    const r3 = await svc.provisionByPhone(p3);
    check('返回 null', r3 === null, r3);

    console.log('\n== 用例 4:同手机号多档案只回填一条(id 最小) ==');
    const p4 = PHONE_BASE + '4';
    const e4a = await insertExpert(p4, { name: TAG + '先建' });
    const e4b = await insertExpert(p4, { name: TAG + '后建' });
    const r4 = await svc.provisionByPhone(p4);
    check('正常建号', r4 && r4.created === true, r4);
    const rows4 = await q(`SELECT id, adminUserId FROM user_expert WHERE id IN (?)`, [
      [e4a, e4b],
    ]);
    const bound4 = rows4.filter(r => r.adminUserId);
    check('只有一条档案被回填', bound4.length === 1, rows4);
    check(
      '回填落在新 id 较小档案',
      bound4.length === 1 && Number(bound4[0].id) === Math.min(e4a, e4b),
      { e4a, e4b, bound4 }
    );

    console.log('\n== 用例 5:guide 优先于 expert ==');
    const p5 = PHONE_BASE + '5';
    await insertExpert(p5);
    const g5 = await insertGuide(p5);
    const r5 = await svc.provisionByPhone(p5);
    check('source=guide', r5 && r5.source === 'guide', r5);
    const gRow = (await q(`SELECT adminUserId FROM user_guide WHERE id=?`, [g5]))[0];
    check('回填到 guide', Number(gRow.adminUserId) === Number(r5.adminId));

    console.log('\n== 用例 6:人工指认不被自动供给覆盖 ==');
    const p6 = PHONE_BASE + '6';
    const eid6 = await insertExpert(p6);
    const anyAdmin = (
      await q(`SELECT id FROM base_sys_user WHERE isDeleted=0 ORDER BY id ASC LIMIT 1`)
    )[0];
    await q(`UPDATE user_expert SET adminUserId=? WHERE id=?`, [anyAdmin.id, eid6]);
    const r6 = await svc.provisionByPhone(p6);
    check('正常建号', r6 && r6.created === true, r6);
    const row6 = (await q(`SELECT adminUserId FROM user_expert WHERE id=?`, [eid6]))[0];
    check('adminUserId 保持人工指认值', Number(row6.adminUserId) === Number(anyAdmin.id));

    console.log('\n== 用例 7:指认接口手机号校验与解绑 ==');
    const p7 = PHONE_BASE + '7';
    const eid7 = await insertExpert(p7);
    const mismatch = (
      await q(
        `SELECT u.id FROM base_sys_user u
         WHERE u.isDeleted=0 AND (u.phone IS NULL OR u.phone<>?) LIMIT 1`,
        [p7]
      )
    )[0];
    if (mismatch) {
      let rejected = false;
      try {
        await exp.bindAdminUser(eid7, mismatch.id);
      } catch (err) {
        rejected = /不一致/.test(err.message || '');
      }
      check('手机号不一致指认被拒', rejected);
    } else {
      console.log('  ⚠️ 库内无可用于不一致用例的管理账号,跳过');
    }
    // 同手机号:用例 1 的账号(p1)指认给 eid1(手机号同为 p1)
    const r7 = await svc.provisionByPhone(p1); // 已有账号,created=false
    await exp.bindAdminUser(eid1, r7.adminId);
    const row1 = (await q(`SELECT adminUserId FROM user_expert WHERE id=?`, [eid1]))[0];
    check('同手机号人工指认成功', Number(row1.adminUserId) === Number(r7.adminId));
    await exp.unbindAdminUser(eid1);
    const row1b = (await q(`SELECT adminUserId FROM user_expert WHERE id=?`, [eid1]))[0];
    check('解绑置 0', Number(row1b.adminUserId) === 0);

    console.log('\n== 用例 8:禁用档案后 scope 不再解析 SELF ==');
    // 完整链:staff_staff + admin(挂门店 305)+ expert(adminUserId 指向该 admin)
    const p8 = PHONE_BASE + '8';
    const eid8 = await insertExpert(p8, { dealerId: 305, dealerName: '测试门店' });
    const admin8 = await svc.provisionByPhone(p8);
    const sysUser8 = (
      await q(`SELECT * FROM base_sys_user WHERE id=?`, [admin8.adminId])
    )[0];
    const staffRow = await q(
      `INSERT INTO staff_staff (openid, unionid, nickname, phone, adminId, status, isDeleted, createTime, updateTime)
       VALUES (?, ?, ?, ?, ?, 1, 0, NOW(), NOW())`,
      [TAG + 'op8', TAG + 'un8', TAG + '员工8', p8, admin8.adminId]
    );
    const scopeSvc = new StaffScopeService();
    scopeSvc.staffEntity = ds.getRepository(StaffStaffEntity);
    scopeSvc.sysUserEntity = ds.getRepository(BaseSysUserEntity);
    scopeSvc.sysUserRoleEntity = ds.getRepository(BaseSysUserRoleEntity);
    scopeSvc.sysRoleEntity = ds.getRepository(BaseSysRoleEntity);
    scopeSvc.dealerEntity = ds.getRepository(DealerDealerEntity);
    scopeSvc.guideEntity = ds.getRepository(UserGuideEntity);
    scopeSvc.expertEntity = ds.getRepository(UserExpertEntity);
    const before = await scopeSvc.resolveByStaffUserId(staffRow.insertId);    check('启用档案解析为 SELF_EXPERT', before && before.scopeType === 'SELF_EXPERT' && before.expertId === eid8, before);
    // 禁用档案 → 不再 SELF,落门店兜底(dealer 305 为门店)
    await q(`UPDATE user_expert SET status=0 WHERE id=?`, [eid8]);
    scopeSvc.clearCache();
    const after = await scopeSvc.resolveByStaffUserId(staffRow.insertId);
    check('禁用后不再 SELF_EXPERT', after && after.scopeType !== 'SELF_EXPERT', after);
    check('禁用后落门店兜底 STORE', after && after.scopeType === 'STORE', after);
    // 清理 staff_staff 测试行
    await q(`DELETE FROM staff_staff WHERE unionid=?`, [TAG + 'un8']);
    await q(`UPDATE user_expert SET status=1 WHERE id=?`, [eid8]); // 保持 cleanup 口径无残留状态

    console.log(`\n===== 结果:${passed} 通过,${failed} 失败 =====`);
  } finally {
    await cleanup();
    if (ds.isInitialized) {
      await ds.destroy();
    }
    await conn.end();
  }
  process.exit(failed > 0 ? 1 : 0);
}

main().catch(e => {
  console.error('脚本异常:', e);
  process.exit(1);
});
