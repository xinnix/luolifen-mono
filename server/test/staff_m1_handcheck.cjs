/**
 * M1 本地验证脚本(临时,不入库):签票/验签/只读查询/发件箱投递退避死信
 * 运行:cd server && MIDWAY_HTTP_PORT=8031 NODE_ENV=local node local-verify.cjs
 */
const { createApp, close } = require('@midwayjs/mock');
const { join } = require('path');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const mysql = require('mysql2/promise');

const PORT = process.env.MIDWAY_HTTP_PORT || '8031';
const BASE = `http://127.0.0.1:${PORT}`;
const TEST_APPID = 'meiliclub-local-test';
const TEST_SECRET = 'lkv-' + crypto.randomBytes(12).toString('hex');
// 测试行前缀(避免与任何模板语法冲突)
const TAG = 'lv-';

// 本地库连接:从环境变量来(server/.env 或外部注入),不再硬编码密码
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

function signHeaders(secret, appId, rawBody) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomUUID().replace(/-/g, '');
  const bodyHash = crypto
    .createHash('sha256')
    .update(rawBody || '', 'utf8')
    .digest('hex');
  const payload = `${appId}\n${timestamp}\n${nonce}\n${bodyHash}`;
  const sign = crypto
    .createHmac('sha256', secret)
    .update(payload, 'utf8')
    .digest('hex');
  return {
    'X-App-Id': appId,
    'X-Timestamp': timestamp,
    'X-Nonce': nonce,
    'X-Sign': sign,
  };
}

async function httpGet(path, headers = {}) {
  const res = await fetch(`${BASE}${path}`, { headers });
  let body;
  try {
    body = await res.json();
  } catch (e) {
    body = null;
  }
  return { status: res.status, body };
}

async function httpPost(path, data, headers = {}) {
  const rawBody = JSON.stringify(data);
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: rawBody,
  });
  let body;
  try {
    body = await res.json();
  } catch (e) {
    body = null;
  }
  return { status: res.status, body };
}

let passed = 0;
let failed = 0;
function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`  OK ${name}`);
  } else {
    failed++;
    console.log(`  FAIL ${name}${detail ? ' —— ' + JSON.stringify(detail).slice(0, 300) : ''}`);
  }
}

(async () => {
  process.env.MIDWAY_TS_MODE = 'false';
  process.env.NODE_ENV = 'local';
  process.env.MIDWAY_HTTP_PORT = PORT;
  const app = await createApp({
    appDir: process.cwd(),
    baseDir: join(process.cwd(), 'dist'),
  });
  console.log(`server ready at ${BASE}`);

  // mysql2 直连本地库做数据准备与断言
  const conn = await mysql.createConnection(DB_CONF);
  const dataSource = {
    query: (sql, params) => conn.query(sql, params).then(([rows]) => rows),
  };

  // ============ 数据准备 ============
  console.log('\n== 数据准备 ==');
  // 1. 账号映射回填(生产 SQL 的幂等回填段)
  await dataSource.query(`UPDATE user_guide g JOIN (SELECT u.phone, u.id AS admin_id FROM base_sys_user u JOIN (SELECT phone, MIN(id) AS id FROM base_sys_user WHERE phone IS NOT NULL AND phone <> '' GROUP BY phone) m ON m.id = u.id) a ON a.phone = g.phone SET g.adminUserId = a.admin_id WHERE (g.adminUserId IS NULL OR g.adminUserId = 0) AND g.phone IS NOT NULL AND g.phone <> ''`);
  await dataSource.query(`UPDATE user_expert e JOIN (SELECT u.phone, u.id AS admin_id FROM base_sys_user u JOIN (SELECT phone, MIN(id) AS id FROM base_sys_user WHERE phone IS NOT NULL AND phone <> '' GROUP BY phone) m ON m.id = u.id) a ON a.phone = e.phone SET e.adminUserId = a.admin_id WHERE (e.adminUserId IS NULL OR e.adminUserId = 0) AND e.phone IS NOT NULL AND e.phone <> ''`);
  const mappedGuide = await dataSource.query(`SELECT id, adminUserId, phone FROM user_guide WHERE adminUserId IS NOT NULL LIMIT 1`);
  console.log(`映射好的美导: ${JSON.stringify(mappedGuide)}`);

  // 2. 找一个 staff_staff→admin→dealer 链路完好的小程序用户
  let staffRows = await dataSource.query(`SELECT s.id AS staffId, s.adminId FROM staff_staff s WHERE s.status = 1 AND s.adminId IS NOT NULL LIMIT 5`);
  if (staffRows.length === 0) {
    // 造一个:取总部管理员(dealer level=0)关联的 staff 用户或新建
    const hqAdmin = await dataSource.query(`SELECT u.id, u.dealerId, u.status FROM base_sys_user u JOIN dealer_dealer d ON d.id = u.dealerId WHERE d.level = 0 AND u.status = 1 LIMIT 1`);
    check('存在总部管理员', hqAdmin.length > 0, hqAdmin);
    if (hqAdmin.length === 0) throw new Error('无总部管理员');
    const ins = await dataSource.query(
      `INSERT INTO staff_staff (openid, nickname, phone, adminId, status, createTime, updateTime) VALUES (?, '本地验证', '13800000000', ?, 1, NOW(), NOW())`,
      [TAG + 'openid-' + Date.now(), hqAdmin[0].id]
    );
    staffRows = [{ staffId: ins.insertId, adminId: hqAdmin[0].id }];
    console.log(`新建 staff_staff: ${ins.insertId}`);
  }
  // 取一个链路完好(→启用管理员→启用经销商)的
  let target = null;
  for (const row of staffRows) {
    const chain = await dataSource.query(`SELECT u.id, u.dealerId, d.level, d.isStore, d.name AS dealerName, d.brandIds FROM base_sys_user u JOIN dealer_dealer d ON d.id = u.dealerId WHERE u.id = ? AND u.status = 1`, [row.adminId]);
    if (chain.length > 0) {
      target = { staffId: row.staffId, adminId: row.adminId, ...chain[0] };
      break;
    }
  }
  check('存在链路完好的员工', !!target, staffRows);
  console.log(`测试员工: ${JSON.stringify(target)}`);

  // 3. 品牌与 mallBaseUrl
  const brands = await dataSource.query(`SELECT id, name FROM brand_brand ORDER BY id LIMIT 3`);
  console.log(`品牌: ${JSON.stringify(brands)}`);
  const brandId = target.brandIds ? parseInt(String(target.brandIds).split(',')[0], 10) || brands[0]?.id : brands[0]?.id;
  // 记录原值,结束时还原(脚本对共享开发库只做临时改动)
  const origConf = (await dataSource.query(`SELECT mallBaseUrl FROM brand_conf WHERE brandId = ?`, [brandId]))[0];
  const origMallBaseUrl = origConf ? origConf.mallBaseUrl : undefined;
  await dataSource.query(`UPDATE brand_conf SET mallBaseUrl = 'http://127.0.0.1:18099' WHERE brandId = ?`, [brandId]);
  console.log(`使用品牌 ${brandId},mallBaseUrl 指向不可达地址(测发件箱退避),结束时还原为 ${origMallBaseUrl}`);

  // 4. 测试凭据
  await dataSource.query(`DELETE FROM open_app_credential WHERE appId IN (?, 'meiliclub-local-noscope')`, [TEST_APPID]);
  await dataSource.query(
    `INSERT INTO open_app_credential (appId, appSecret, brandIds, scopes, status, remark, createTime, updateTime) VALUES (?, ?, '*', 'dict:read,code:claim,query:inventory,query:transfers,query:performance,query:overview,query:products,query:customer_activity,staff:ticket', 1, '美丽俱乐部本地验证凭据', NOW(), NOW())`,
    [TEST_APPID, TEST_SECRET]
  );
  // 无查询作用域的凭据(测 403)
  await dataSource.query(
    `INSERT INTO open_app_credential (appId, appSecret, brandIds, scopes, status, remark, createTime, updateTime) VALUES ('meiliclub-local-noscope', 'noscope-secret', '*', 'dict:read', 1, '美丽俱乐部无查询作用域', NOW(), NOW())`
  );

  // 5. 员工 token(cool staff JWT: {isRefresh:false, id, adminId})
  const staffSecret = process.env.JWT_SECRET_STAFF || 'luolifen-staff-jwt-secret';
  const staffToken = jwt.sign({ isRefresh: false, id: target.staffId, adminId: target.adminId }, staffSecret, { expiresIn: 600 });
  const staffHeaders = { AuthorizationStaff: staffToken };

  // open 通道 GET 辅助:每次请求独立签名(nonce 不可复用)
  const openGet = (path) => httpGet(path, signHeaders(TEST_SECRET, TEST_APPID, ''));

  try {
    // ============ 签票 ============
    console.log('\n== 签票 ==');
    const issue = await httpPost('/app/staff/ticket/issue', {}, staffHeaders);
    check('签票成功(code 1000)', issue.status === 200 && issue.body?.code === 1000, issue);
    const ticket = issue.body?.data;
    check('票含 mallBaseUrl', !!ticket?.mallBaseUrl, ticket);
    check('票含 brand', !!ticket?.brand?.id, ticket);

    if (ticket?.ticket) {
      // 验签正例:secret + 前缀域分离
      const payloadOk = jwt.verify(ticket.ticket, TEST_SECRET + '|staff-ticket:v1');
      check('票可用域分离密钥验出', payloadOk?.scope && payloadOk?.staff?.extId === target.staffId, payloadOk);
      // 反例:无前缀密钥验不出(域分离生效)
      let reversed = false;
      try {
        jwt.verify(ticket.ticket, TEST_SECRET);
      } catch (e) {
        reversed = true;
      }
      check('无前缀密钥验票失败(域分离)', reversed);
      check('票 120 秒有效', payloadOk.exp - payloadOk.iat === 120, { exp: payloadOk.exp, iat: payloadOk.iat });
      check('票含 jti', !!payloadOk.jti);
      check('roles 为数组', Array.isArray(payloadOk.roles));
    }

    // 无登录态签票 → 拒绝
    const noAuth = await httpPost('/app/staff/ticket/issue', {});
    check('无员工 token 签票被拒', noAuth.status === 401 || noAuth.body?.code !== 1000, noAuth);

    // ============ 只读查询 ============
    // open controller 的成功响应直接是数据体(不经 cool {code,data} 包装);错误体 {error:{code,message}}
    console.log('\n== 只读查询 ==');
    const ov = await openGet(`/open/mall/query/overview?staffUserId=${target.staffId}`);
    check('overview 成功且聚合字段齐', ov.status === 200 && ov.body && 'stockTotal' in ov.body && 'warningCount' in ov.body && 'transfersInFlight' in ov.body && 'soldToday' in ov.body, ov);

    const inv = await openGet(`/open/mall/query/inventory?staffUserId=${target.staffId}&size=5`);
    check('inventory 成功且分页字段齐', inv.status === 200 && inv.body && 'rows' in inv.body && 'total' in inv.body, inv);
    if (inv.body?.rows?.length > 0) {
      check('inventory 行含品牌与库存字段', 'brandId' in inv.body.rows[0] && 'currentStockQuantity' in inv.body.rows[0], inv.body.rows[0]);
      check('raw 行无 a_ 前缀冗余', !Object.keys(inv.body.rows[0]).some(k => k.startsWith('a_')), Object.keys(inv.body.rows[0]));
    }

    const tr = await openGet(`/open/mall/query/transfers?staffUserId=${target.staffId}&size=5`);
    check('transfers 成功', tr.status === 200 && tr.body && 'rows' in tr.body, { total: tr.body?.total, keys: Object.keys(tr.body?.rows?.[0] || {}) });

    const pf = await openGet(`/open/mall/query/performance?staffUserId=${target.staffId}&size=5`);
    check('performance 成功', pf.status === 200 && pf.body && 'rows' in pf.body, { total: pf.body?.total, keys: Object.keys(pf.body?.rows?.[0] || {}) });

    const pr = await openGet(`/open/mall/query/products?staffUserId=${target.staffId}&size=5`);
    check('products 成功', pr.status === 200 && pr.body && 'rows' in pr.body, pr);

    // SCOPE_NOT_FOUND
    const nf = await openGet(`/open/mall/query/overview?staffUserId=99999999`);
    check('不存在操作人 → 404 SCOPE_NOT_FOUND', nf.status === 404 && nf.body?.error?.code === 'SCOPE_NOT_FOUND', nf);

    // 越权:门店员工指定范围外 dealerId(临时造数据:两个平级门店+管理员+小程序用户,测完删)
    const tmpDealerA = await dataSource.query(
      `INSERT INTO dealer_dealer (name, parentId, level, isStore, status, brandIds, createTime, updateTime) VALUES (?, 1, 2, 1, 1, '11', NOW(), NOW())`,
      [TAG + '门店A-' + Date.now()]
    );
    const tmpDealerB = await dataSource.query(
      `INSERT INTO dealer_dealer (name, parentId, level, isStore, status, brandIds, createTime, updateTime) VALUES (?, 1, 2, 1, 1, '11', NOW(), NOW())`,
      [TAG + '门店B-' + Date.now()]
    );
    const tmpAdmin = await dataSource.query(
      `INSERT INTO base_sys_user (username, name, password, dealerId, status, createTime, updateTime) VALUES (?, ?, ?, ?, 1, NOW(), NOW())`,
      [TAG + 'storeadmin', TAG + '店长', 'not-a-real-hash', tmpDealerA.insertId]
    );
    const tmpStaff = await dataSource.query(
      `INSERT INTO staff_staff (openid, unionid, nickname, phone, adminId, status, createTime, updateTime) VALUES (?, ?, ?, ?, ?, 1, NOW(), NOW())`,
      [TAG + 'openid-store-' + Date.now(), TAG + 'unionid-store-' + Date.now(), TAG + '店员', '13900000000', tmpAdmin.insertId]
    );
    const forbid = await openGet(`/open/mall/query/inventory?staffUserId=${tmpStaff.insertId}&dealerId=${tmpDealerB.insertId}`);
    check('越权指定经销商 → 403 SCOPE_DENIED', forbid.status === 403 && forbid.body?.error?.code === 'SCOPE_DENIED', forbid);
    // 控制组:指定自己门店 → 放行
    const selfOk = await openGet(`/open/mall/query/inventory?staffUserId=${tmpStaff.insertId}&dealerId=${tmpDealerA.insertId}`);
    check('门店员工指定自己门店 → 放行', selfOk.status === 200 && selfOk.body && 'rows' in selfOk.body, selfOk);
    // 临时数据清理
    await dataSource.query(`DELETE FROM staff_staff WHERE id = ?`, [tmpStaff.insertId]);
    await dataSource.query(`DELETE FROM base_sys_user WHERE id = ?`, [tmpAdmin.insertId]);
    await dataSource.query(`DELETE FROM dealer_dealer WHERE id IN (?, ?)`, [tmpDealerA.insertId, tmpDealerB.insertId]);

    // 作用域未授权 → 403 SCOPE_DENIED
    const noscopeHeaders = signHeaders('noscope-secret', 'meiliclub-local-noscope', '');
    const denied = await httpGet(`/open/mall/query/overview?staffUserId=${target.staffId}`, noscopeHeaders);
    check('无 query 作用域 → 403 SCOPE_DENIED', denied.status === 403 && denied.body?.error?.code === 'SCOPE_DENIED', denied);

    // 签名错误 → 401
    const badHeaders = signHeaders('wrong-secret', TEST_APPID, '');
    const badSign = await httpGet(`/open/mall/query/overview?staffUserId=${target.staffId}`, badHeaders);
    check('签名错误 → 401', badSign.status === 401, badSign);

    // ============ 审计 ============
    console.log('\n== 查询审计 ==');
    const logs = await dataSource.query(`SELECT queryType, result, rowCount FROM open_mall_query_log WHERE appId = ? ORDER BY id DESC LIMIT 8`, [TEST_APPID]);
    check('审计行已落库(含失败记录)', logs.length >= 6, logs);

    // ============ 发件箱 ============
    console.log('\n== 发件箱 ==');
    await dataSource.query(`DELETE FROM mall_event_outbox WHERE eventId LIKE ?`, [TAG + '%']);
    await dataSource.query(
      `INSERT INTO mall_event_outbox (eventId, type, payload, targetAppId, status, retryCount, nextRetryTime, createTime, updateTime) VALUES (?, 'transfer.dispatched', ?, ?, 0, 0, NOW() - INTERVAL 1 HOUR, NOW(), NOW())`,
      [TAG + 'ev1', JSON.stringify({ brandId, transferOrderNumber: 'TEST-1' }), TEST_APPID]
    );
    const svc = await app.getApplicationContext().getAsync('mallOutboxService');
    const r1 = await svc.deliverPending();
    check('不可达目标投递失败 1 次', r1.failed >= 1, r1);
    const row1 = (await dataSource.query(`SELECT retryCount, status, nextRetryTime, lastError FROM mall_event_outbox WHERE eventId = ?`, [TAG + 'ev1']))[0];
    check('retryCount=1', row1.retryCount === 1, row1);
    const backoffSec = (new Date(row1.nextRetryTime) - new Date()) / 1000;
    check('退避≈1-2 分钟(第 1 次失败)', backoffSec > 0 && backoffSec < 130, { backoffSec });

    // 拨到第 7 次失败 → 死信
    await dataSource.query(`UPDATE mall_event_outbox SET retryCount = 6, nextRetryTime = NOW() - INTERVAL 1 HOUR WHERE eventId = ?`, [TAG + 'ev1']);
    await svc.deliverPending();
    const row2 = (await dataSource.query(`SELECT status, retryCount FROM mall_event_outbox WHERE eventId = ?`, [TAG + 'ev1']))[0];
    check('第 7 次失败置死信', row2.status === 2 && row2.retryCount === 7, row2);

    // 死信不再自动投递
    await svc.deliverPending();
    const row3 = (await dataSource.query(`SELECT status FROM mall_event_outbox WHERE eventId = ?`, [TAG + 'ev1']))[0];
    check('死信不再自动投递', row3.status === 2, row3);

    // 死信重发
    await svc.redeliver(TAG + 'ev1');
    const row4 = (await dataSource.query(`SELECT status, retryCount FROM mall_event_outbox WHERE eventId = ?`, [TAG + 'ev1']))[0];
    check('死信重发回待投递且计数清零', row4.status === 0 && row4.retryCount === 0, row4);

    // emit 幂等(同 dedupeKey 两次只一行)——在删凭据前测
    await svc.emit({ type: 'stock.warning_created', payload: { test: 2 }, brandId, dedupeKey: TAG + 'dup' });
    await svc.emit({ type: 'stock.warning_created', payload: { test: 2 }, brandId, dedupeKey: TAG + 'dup' });
    const dupRows = await dataSource.query(`SELECT id FROM mall_event_outbox WHERE eventId = ?`, [TAG + 'dup']);
    check('同 dedupeKey 只落一行', dupRows.length === 1, dupRows);

    // emit 埋点(无事务路径):品牌不在凭据白名单 → 不建行(路由逻辑实测:
    // 存在启用凭据但不覆盖该品牌;先删 '*' 通配凭据避免干扰,再造一个仅限品牌 99998 的凭据)
    await dataSource.query(`DELETE FROM open_app_credential WHERE appId IN (?, 'meiliclub-local-noscope')`, [TEST_APPID]);
    await dataSource.query(
      `INSERT INTO open_app_credential (appId, appSecret, brandIds, scopes, status, remark, createTime, updateTime) VALUES ('meiliclub-local-other', 'other-secret', '99998', 'dict:read', 1, '美丽俱乐部其他品牌凭据', NOW(), NOW())`
    );
    // 凭据路由有 60s 缓存,先清掉再测
    svc.brandTargetCache.clear();
    await svc.emit({ type: 'transfer.dispatched', payload: { test: 1 }, brandId: 88888, dedupeKey: TAG + 'no-target' });
    const noTarget = await dataSource.query(`SELECT id FROM mall_event_outbox WHERE eventId = ?`, [TAG + 'no-target']);
    check('品牌不在凭据白名单不建行', noTarget.length === 0, noTarget);
    // 对照组:白名单内品牌 → 建行
    svc.brandTargetCache.clear();
    await svc.emit({ type: 'transfer.dispatched', payload: { test: 3 }, brandId: 99998, dedupeKey: TAG + 'with-target' });
    const withTarget = await dataSource.query(`SELECT id, targetAppId FROM mall_event_outbox WHERE eventId = ?`, [TAG + 'with-target']);
    check('白名单内品牌建行且路由到目标凭据', withTarget.length === 1 && withTarget[0].targetAppId === 'meiliclub-local-other', withTarget);
    await dataSource.query(`DELETE FROM open_app_credential WHERE appId = 'meiliclub-local-other'`);

    // emit 事务联动:业务事务回滚 → 事件行一并消失(spec:业务回滚不发事件)
    // 用应用自身的 typeorm 连接开 SERIALIZABLE 事务,emit 传 queryRunner,回滚后断言无行
    try {
      const { TypeORMDataSourceManager } = require('@midwayjs/typeorm');
      // 前面用例已删凭据:补回一个(路由需要),并清路由缓存
      await dataSource.query(
        `INSERT INTO open_app_credential (appId, appSecret, brandIds, scopes, status, remark, createTime, updateTime) VALUES (?, ?, '*', 'dict:read', 1, '美丽俱乐部事务验证', NOW(), NOW())`,
        [TEST_APPID, TEST_SECRET]
      );
      svc.brandTargetCache.clear();
      const mgr = await app.getApplicationContext().getAsync(TypeORMDataSourceManager);
      const ormConn = mgr.getDataSource('default');
      const qr = ormConn.createQueryRunner();
      await qr.startTransaction('SERIALIZABLE');
      try {
        await svc.emit({
          type: 'transfer.dispatched',
          payload: { test: 4, brandId },
          brandId,
          dedupeKey: TAG + 'tx',
          queryRunner: qr,
        });
        const inTx = await qr.manager.query(`SELECT id FROM mall_event_outbox WHERE eventId = ?`, [TAG + 'tx']);
        check('事务内 emit 行可见', inTx.length === 1, inTx);
      } finally {
        await qr.rollbackTransaction();
        await qr.release();
      }
      const afterRollback = await dataSource.query(`SELECT id FROM mall_event_outbox WHERE eventId = ?`, [TAG + 'tx']);
      check('业务回滚则事件行不存在', afterRollback.length === 0, afterRollback);
    } catch (e) {
      check('事务联动验证(typeorm 连接不可用时跳过)', false, { err: String(e?.message || e).slice(0, 200) });
    }
  } finally {
    // ============ 清理 ============
    console.log('\n== 清理 ==');
    await dataSource.query(`DELETE FROM open_app_credential WHERE appId IN (?, 'meiliclub-local-noscope', 'meiliclub-local-other')`, [TEST_APPID]);
    await dataSource.query(`DELETE FROM mall_event_outbox WHERE eventId LIKE ?`, [TAG + '%']);
    await dataSource.query(`DELETE FROM open_mall_query_log WHERE appId IN (?, 'meiliclub-local-noscope', 'meiliclub-local-test', 'meiliclub-local-other')`, [TEST_APPID]);
    await dataSource.query(`DELETE FROM staff_staff WHERE openid LIKE ?`, [TAG + '%']);
    // 越权用例临时造的门店/管理员兜底清理(正常路径已在用例内删除)
    await dataSource.query(`DELETE FROM base_sys_user WHERE username LIKE ?`, [TAG + '%']);
    await dataSource.query(`DELETE FROM dealer_dealer WHERE name LIKE ?`, [TAG + '%']);
    // 还原脚本改过的 brand_conf.mallBaseUrl(脚本前记录的原始值)
    if (origMallBaseUrl !== undefined) {
      await dataSource.query(`UPDATE brand_conf SET mallBaseUrl = ? WHERE brandId = ?`, [origMallBaseUrl, brandId]);
    }
    await conn.end();
    console.log('测试数据已清理');
  }

  console.log(`\n===== 结果: ${passed} 通过, ${failed} 失败 =====`);
  await close(app);
  process.exit(failed > 0 ? 1 : 0);
})().catch((e) => {
  console.error('脚本异常:', e);
  process.exit(2);
});
