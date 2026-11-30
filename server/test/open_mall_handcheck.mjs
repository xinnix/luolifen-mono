#!/usr/bin/env node
/**
 * 商城开放通道联调冒烟脚本（P3 出口标准，契约 §3）
 *
 * 覆盖：真签名握手、篡改 body、重放 nonce、过期时间戳、未知 appId、
 *       字典游标翻页与品牌隔离、inspect、verify、claim 幂等与冲突、claim.get
 *
 * 用法：
 *   BASE=http://127.0.0.1:8001 \
 *   APP_ID=mall_xxxx APP_SECRET=xxxx BRAND_ID=1 \
 *   [CODE=已加密产品码 CODE_OTHER_BRAND=他品牌已加密产品码] \
 *   node test/open_mall_handcheck.mjs
 *
 * 凭据先经后台 /admin/mall/credential/add（或 SQL）签发。
 * 注意：传 CODE 时会真实核销该码（幂等重试安全），请使用联调测试码。
 */
import crypto from 'node:crypto';

const BASE = (process.env.BASE || 'http://127.0.0.1:8001').replace(/\/$/, '');
let APP_ID = process.env.APP_ID;
let APP_SECRET = process.env.APP_SECRET;
const BRAND_ID = Number(process.env.BRAND_ID || 1);
const CODE = process.env.CODE || '';
const CODE_OTHER_BRAND = process.env.CODE_OTHER_BRAND || '';

if (!APP_ID || !APP_SECRET) {
  console.error('缺少 APP_ID / APP_SECRET 环境变量');
  process.exit(1);
}

const sha256 = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
const makeSign = (appId, ts, nonce, rawBody) =>
  crypto
    .createHmac('sha256', APP_SECRET)
    .update(`${appId}\n${ts}\n${nonce}\n${sha256(rawBody)}`, 'utf8')
    .digest('hex');

/** 按契约生成签名头（JSON.stringify 只做一次，同一字符串既签名又作为 body） */
function signHeaders(rawBody = '', override = {}) {
  const ts = String(Math.floor(Date.now() / 1000));
  const nonce = crypto.randomUUID();
  const h = {
    'content-type': 'application/json',
    'x-app-id': APP_ID,
    'x-timestamp': ts,
    'x-nonce': nonce,
    'x-sign': makeSign(APP_ID, ts, nonce, rawBody),
    'x-request-id': `handcheck-${crypto.randomUUID()}`,
    ...override,
  };
  if (override.__signBody !== undefined) {
    // 用另一份 body 计算签名（篡改用例）
    h['x-sign'] = makeSign(APP_ID, ts, nonce, override.__signBody);
    delete h.__signBody;
  }
  return h;
}

async function call(method, path, bodyObj, override = {}) {
  const rawBody = bodyObj === undefined ? '' : JSON.stringify(bodyObj);
  const res = await fetch(BASE + path, {
    method,
    headers: signHeaders(rawBody, override),
    body: bodyObj === undefined ? undefined : rawBody,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, text };
}

let pass = 0;
let fail = 0;
function check(name, cond, detail) {
  if (cond) {
    pass++;
    console.log(`✅ ${name}`);
  } else {
    fail++;
    console.log(`❌ ${name}${detail ? ' — ' + detail : ''}`);
  }
}
const errCodeOf = r => r.json?.error?.code;
const TIME_RE = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

// ============================================ 1. 字典

{
  const r = await call('GET', '/open/mall/dict/products?pageSize=3');
  check(
    'dict.products 握手（真签名）',
    r.status === 200 && Array.isArray(r.json?.items) && typeof r.json?.hasMore === 'boolean',
    `status=${r.status} body=${r.text.slice(0, 200)}`
  );
  const badBrand = (r.json?.items || []).find(it => it.brandId !== BRAND_ID);
  check('dict.products 品牌隔离', !badBrand, JSON.stringify(badBrand)?.slice(0, 120));
  const shapeBad = (r.json?.items || []).find(
    it =>
      !it.externalId ||
      typeof it.name !== 'string' ||
      !TIME_RE.test(it.updateTime || '')
  );
  check('dict.products 条目符合契约形状', !shapeBad, JSON.stringify(shapeBad)?.slice(0, 120));
}

{
  // 游标翻页：旧 updatedSince = 全量遍历；以最后一行推进游标，两页不得重叠
  const since = '2000-01-01 00:00:00';
  const p1 = await call(
    'GET',
    `/open/mall/dict/products?updatedSince=${encodeURIComponent(since)}&pageSize=2`
  );
  const items1 = p1.json?.items || [];
  const last = items1[items1.length - 1];
  const p2 = last
    ? await call(
        'GET',
        `/open/mall/dict/products?updatedSince=${encodeURIComponent(last.updateTime)}&cursorId=${last.externalId}&pageSize=2`
      )
    : { json: { items: [] } };
  const items2 = p2.json?.items || [];
  const overlap = items2.find(it =>
    items1.some(
      x => x.externalId === it.externalId
    )
  );
  check('dict 游标翻页无重复', items1.length > 0 && !overlap, JSON.stringify({ items1: items1.map(i => i.externalId), items2: items2.map(i => i.externalId) }));
  const ordered = items1.every(
    (it, i) =>
      i === 0 ||
      items1[i - 1].updateTime < it.updateTime ||
      (items1[i - 1].updateTime === it.updateTime &&
        items1[i - 1].externalId < it.externalId)
  );
  check('dict 排序恒为 (updateTime,id) 升序', ordered);
}

{
  const r = await call('GET', '/open/mall/dict/dealers?pageSize=3');
  check(
    'dict.dealers 握手 + isStore/坐标字段',
    r.status === 200 &&
      (r.json?.items || []).every(
        it => typeof it.isStore === 'boolean' && Array.isArray(it.brandIds)
      ),
    `status=${r.status} body=${r.text.slice(0, 200)}`
  );
  const r2 = await call('GET', '/open/mall/dict/experts?pageSize=3');
  check('dict.experts 握手', r2.status === 200 && Array.isArray(r2.json?.items), `status=${r2.status} body=${r2.text.slice(0, 200)}`);
}

// ============================================ 2. 签名防护

{
  // 篡改 body：签名按原文计算，body 被换 → SIGN_INVALID
  const r = await call('POST', '/open/mall/code/inspect', { code: 'x' }, {
    __signBody: '{"code":"tampered"}',
  });
  check('篡改 body 被拒 SIGN_INVALID', r.status === 401 && errCodeOf(r) === 'SIGN_INVALID', `status=${r.status} code=${errCodeOf(r)}`);
}

{
  // 重放 nonce：同头重发 → NONCE_REUSED（第一次必须成功）
  const rawBody = JSON.stringify({ code: 'handcheck-nonce-probe' });
  const h = signHeaders(rawBody);
  const res1 = await fetch(BASE + '/open/mall/code/inspect', {
    method: 'POST',
    headers: h,
    body: rawBody,
  });
  await res1.text();
  const res2 = await fetch(BASE + '/open/mall/code/inspect', {
    method: 'POST',
    headers: h,
    body: rawBody,
  });
  const t2 = await res2.text();
  let j2 = null;
  try { j2 = JSON.parse(t2); } catch {}
  check(
    '首次请求到达业务层（未知码 404 = 签名已通过）',
    res1.status === 404,
    `status=${res1.status}`
  );
  check('重放 nonce 被拒 NONCE_REUSED', res2.status === 401 && j2?.error?.code === 'NONCE_REUSED', `status=${res2.status} body=${t2.slice(0, 200)}`);
}

{
  const r = await call(
    'GET',
    '/open/mall/dict/products?pageSize=1',
    undefined,
    { 'x-timestamp': String(Math.floor(Date.now() / 1000) - 400) }
  );
  check('过期时间戳被拒 SIGN_EXPIRED', r.status === 401 && errCodeOf(r) === 'SIGN_EXPIRED', `status=${r.status} code=${errCodeOf(r)}`);
}

{
  const r = await call('GET', '/open/mall/dict/products?pageSize=1', undefined, {
    'x-app-id': 'mall_notexist',
  });
  check('未知 appId 被拒 UNKNOWN_APP_ID', r.status === 401 && errCodeOf(r) === 'UNKNOWN_APP_ID', `status=${r.status} code=${errCodeOf(r)}`);
}

// ============================================ 3. 码服务（可选，传 CODE 才跑）

if (CODE) {
  {
    const r = await call('POST', '/open/mall/code/inspect', { code: CODE });
    check(
      'code.inspect 返回品牌',
      r.status === 200 &&
        r.json?.brandId === BRAND_ID &&
        typeof r.json?.brandName === 'string',
      `status=${r.status} body=${r.text.slice(0, 200)}`
    );
  }

  {
    const r = await call('POST', '/open/mall/code/verify', {
      code: CODE,
      latitude: 30.2,
      longitude: 120.2,
    });
    const okShape =
      r.status === 200 &&
      typeof r.json?.canClaim === 'boolean' &&
      Array.isArray(r.json?.inspectionReports) &&
      TIME_RE.test(r.json?.verifyTime || '');
    check('code.verify 契约形状', okShape, `status=${r.status} body=${r.text.slice(0, 300)}`);
  }

  {
    // 幂等核销：同 claimRequestId 重复请求返回同一 claimId
    const claimRequestId = crypto.randomUUID();
    const body = {
      code: CODE,
      claimRequestId,
      memberRef: `handcheck_${crypto.randomUUID().slice(0, 8)}`,
      phone: '13800000000',
    };
    const r1 = await call('POST', '/open/mall/code/claim', body);
    const r2 = await call('POST', '/open/mall/code/claim', body);
    const ok1 =
      r1.status === 200 &&
      typeof r1.json?.claimId === 'string' &&
      r1.json?.brandId === BRAND_ID &&
      Number.isInteger(r1.json?.points) &&
      TIME_RE.test(r1.json?.soldAt || '');
    check('code.claim 核销成功且形状合规', ok1, `status=${r1.status} body=${r1.text.slice(0, 300)}`);
    check(
      'code.claim 幂等重试同 claimId',
      r2.status === 200 &&
        r2.json?.claimId === r1.json?.claimId &&
        (r2.json?.expertBonus?.voucherId ?? null) ===
          (r1.json?.expertBonus?.voucherId ?? null),
      `status=${r2.status} body=${r2.text.slice(0, 200)}`
    );

    {
      const g = await call(
        'GET',
        `/open/mall/code/claim.get?claimRequestId=${claimRequestId}`
      );
      check(
        'code.claim.get 按幂等键查',
        g.status === 200 &&
          g.json?.claimId === r1.json?.claimId &&
          g.json?.status === 'CLAIMED',
        `status=${g.status} body=${g.text.slice(0, 200)}`
      );
      const g2 = await call('GET', `/open/mall/code/claim.get?claimId=${r1.json?.claimId}`);
      check('code.claim.get 按 claimId 查', g2.status === 200 && g2.json?.claimId === r1.json?.claimId, `status=${g2.status}`);
    }

    {
      // 换幂等键再领 → 冲突
      const r3 = await call('POST', '/open/mall/code/claim', {
        ...body,
        claimRequestId: crypto.randomUUID(),
      });
      check(
        '同码异幂等键 → 409 冲突',
        r3.status === 409 &&
          ['ALREADY_SOLD', 'CLAIMED_BY_OTHER'].includes(errCodeOf(r3)),
        `status=${r3.status} code=${errCodeOf(r3)}`
      );
    }
  }

  // 并发核销：同码 5 并发（异幂等键），恰好一笔成功
  {
    // 需要一个未核销的码：并发打 CODE 会全部 409（上面已核销），改用 CODE_FRESH
    const fresh = process.env.CODE_FRESH;
    if (fresh) {
      const rs = await Promise.all(
        Array.from({ length: 5 }, () =>
          call('POST', '/open/mall/code/claim', {
            code: fresh,
            claimRequestId: crypto.randomUUID(),
            memberRef: 'handcheck_concurrent',
            phone: '13800000000',
          })
        )
      );
      const okCount = rs.filter(r => r.status === 200).length;
      const conflictCount = rs.filter(
        r => r.status === 409 && ['ALREADY_SOLD', 'CLAIMED_BY_OTHER'].includes(errCodeOf(r))
      ).length;
      check(
        '同码并发核销只成一笔',
        okCount === 1 && conflictCount === 4,
        `ok=${okCount} conflict=${conflictCount}`
      );
    } else {
      console.log('ℹ️ 跳过并发核销用例（未提供 CODE_FRESH=未核销的码）');
    }
  }
} else {
  console.log('ℹ️ 跳过码服务用例（未提供 CODE=已加密产品码）');
}

if (CODE_OTHER_BRAND) {
  const r = await call('POST', '/open/mall/code/claim', {
    code: CODE_OTHER_BRAND,
    claimRequestId: crypto.randomUUID(),
    memberRef: 'handcheck_other',
    phone: '13800000000',
  });
  check('跨品牌核销被拒 BRAND_MISMATCH', r.status === 403 && errCodeOf(r) === 'BRAND_MISMATCH', `status=${r.status} code=${errCodeOf(r)}`);
}

// ============================================ 4. 接口作用域（可选，传 SCOPE_APP_ID/SCOPE_APP_SECRET 才跑）
// SCOPE_APP_*：只授权 dict:read 的第二凭据 → code.inspect 应 403 SCOPE_DENIED

if (process.env.SCOPE_APP_ID && process.env.SCOPE_APP_SECRET) {
  const saved = { id: APP_ID, secret: APP_SECRET };
  APP_ID = process.env.SCOPE_APP_ID;
  APP_SECRET = process.env.SCOPE_APP_SECRET;
  {
    const r = await call('GET', '/open/mall/dict/products?pageSize=1');
    check('受限凭据：授权接口正常返回', r.status === 200, `status=${r.status}`);
    const r2 = await call('POST', '/open/mall/code/inspect', { code: 'x' });
    check(
      '受限凭据：未授权接口 SCOPE_DENIED',
      r2.status === 403 && errCodeOf(r2) === 'SCOPE_DENIED',
      `status=${r2.status} code=${errCodeOf(r2)}`
    );
  }
  APP_ID = saved.id;
  APP_SECRET = saved.secret;
} else {
  console.log('ℹ️ 跳过接口作用域用例（未提供 SCOPE_APP_ID/SCOPE_APP_SECRET=仅 dict:read 的凭据）');
}

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
process.exit(fail > 0 ? 1 : 0);
