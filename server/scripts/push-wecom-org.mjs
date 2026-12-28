/**
 * 通过企业微信通讯录 API 推送组织架构与成员（一次性工具，只读 mono DB，不写库）。
 *
 * 复用 export-wecom-org.mjs 的组织树+成员归并模型（部门重名消歧、特殊字符清洗、
 * 确定性 userid、按手机号合并、问题清单规则完全一致），直接调用企微 API 建部门/成员。
 *
 * 使用的企微 API（需要「通讯录同步」Secret）：
 *   - GET  /cgi-bin/gettoken                         获取 access_token（缓存）
 *   - GET  /cgi-bin/department/list                  读取现有部门树
 *   - GET  /cgi-bin/user/list                        读取现有全量成员
 *   - POST /cgi-bin/department/create                创建部门
 *   - GET  /cgi-bin/department/delete?id=            删除部门（企微无批量删部门 API，只能逐个删）
 *   - POST /cgi-bin/user/create                      创建成员
 *   - POST /cgi-bin/user/update                      更新成员（仅 name/mobile/department/position）
 *   - POST /cgi-bin/user/batchdelete                 批量删除成员（每批 <= 100）
 *
 * 模式：
 *   - 默认 dry-run：只读企微与 mono DB，打印计划/差异/清理候选，不做任何写操作；
 *   - --apply：真实创建/更新部门与成员（幂等：同 (parentid,name) 部门复用，账号已存在则按差异更新）；
 *   - --cleanup-flat：清理上次 Excel 错导的扁平部门/成员（清理模式，不与建部门/成员同跑）。
 *     该模式是破坏性的，必须同时给 --apply --yes 才真正删除；只给 --apply 不给 --yes 会报错退出；
 *     单给 --apply --yes 不会触发清理。
 *
 * 推荐执行顺序：
 *   1) node scripts/push-wecom-org.mjs --cleanup-flat            # dry-run 核对将删除的成员/部门
 *   2) node scripts/push-wecom-org.mjs --cleanup-flat --apply --yes
 *   3) node scripts/push-wecom-org.mjs --apply                  # 建部门 + 建/更新成员
 *
 * 企微配置：管理后台 → 安全与管理 → 管理工具 → 通讯录同步 → 获取 Secret；
 * 同页把执行机出口 IP 加入企业可信 IP。通过 --corp-id/--secret 或环境变量
 * WX_WORK_CORP_ID / WX_WORK_SECRET 传入。
 *
 * 用法：
 *   node scripts/push-wecom-org.mjs --corp-id <corpid> --secret <通讯录同步secret> \
 *     [--base-url https://qyapi.weixin.qq.com] [--root-parent-id 1] \
 *     [--sleep-ms 200] [--apply | --cleanup-flat [--apply --yes]] \
 *     [--host/--port/--user/--password/--database 或 MYSQL_* 或 server/.env]
 */
import path from 'path';
import { fileURLToPath } from 'url';
import {
  loadEnvFile,
  parseDbConf,
  openDbConnection,
  buildWecomOrgModel,
} from './export-wecom-org.mjs';

const __filename = fileURLToPath(import.meta.url);

// ==================== 常量与工具 ====================

const MODEL_USERID_RE = /^[ueg]\d+$/;
const BATCH_DELETE_SIZE = 100;
const FREQ_RETRY_BASE_MS = 500;
const FREQ_RETRY_MAX_ATTEMPTS = 4;
const TOKEN_CACHE_MARGIN_SEC = 300;

const trimStr = v => (v === null || v === undefined ? '' : String(v).trim());

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** 企微 API 错误（errcode 非 0 或网络错误） */
class WecomApiError extends Error {
  constructor(message, { errcode = null, errmsg = '', api = '', httpStatus = null } = {}) {
    super(message);
    this.name = 'WecomApiError';
    this.errcode = errcode;
    this.errmsg = errmsg;
    this.api = api;
    this.httpStatus = httpStatus;
  }
}

function errorDetail(err) {
  if (err instanceof WecomApiError) {
    return {
      errcode: err.errcode === null || err.errcode === undefined ? 'ERROR' : err.errcode,
      errmsg: err.errmsg || err.message,
    };
  }
  return { errcode: 'ERROR', errmsg: err && err.message ? err.message : String(err) };
}

/** 失败与冲突收集器 */
class Report {
  constructor() {
    this.failures = [];
    this.conflicts = [];
    this.skips = [];
  }
  fail(scope, target, err, detail) {
    const { errcode, errmsg } = errorDetail(err);
    this.failures.push({
      scope,
      target: trimStr(target),
      errcode,
      errmsg: detail ? `${errmsg}；${detail}` : errmsg,
    });
  }
  conflict(entry) {
    this.conflicts.push(entry);
  }
  skip(scope, target, reason) {
    this.skips.push({ scope, target: trimStr(target), reason: trimStr(reason) });
  }
  print() {
    console.log('\n失败与冲突清单：');
    if (!this.failures.length && !this.conflicts.length && !this.skips.length) {
      console.log('  无');
      return;
    }
    for (const f of this.failures) {
      console.log(`  [失败][${f.scope}] ${f.target} → errcode=${f.errcode} errmsg=${f.errmsg}`);
    }
    for (const c of this.conflicts) {
      console.log(
        `  [冲突] 模型成员 userid=${c.userid} 姓名=${c.name} 手机=${c.mobile} 与企微现有成员 userid=${c.existing} 手机号冲突，已跳过不建`
      );
    }
    for (const s of this.skips) {
      console.log(`  [跳过][${s.scope}] ${s.target} → ${s.reason}`);
    }
  }
}

// ==================== 企微 API 客户端 ====================

class WecomClient {
  constructor({ baseUrl, corpId, secret, sleepMs }) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.corpId = corpId;
    this.secret = secret;
    this.sleepMs = sleepMs;
    this.token = null;
    this.tokenExpiresAt = 0;
    this.lastRequestAt = 0;
    this.requestCount = 0;
  }

  /** 请求节流（保证相邻请求间隔至少 sleepMs） */
  async throttle() {
    if (this.sleepMs <= 0) return;
    const waitUntil = this.lastRequestAt + this.sleepMs;
    const wait = waitUntil - Date.now();
    if (wait > 0) await sleep(wait);
    this.lastRequestAt = Date.now();
  }

  async fetchJson(url, options = {}) {
    await this.throttle();
    this.requestCount++;
    let res;
    try {
      res = await fetch(url, options);
    } catch (e) {
      throw new WecomApiError(`网络请求失败：${e.message}`, {
        errcode: 'NETWORK',
        errmsg: e.message,
      });
    }
    let json;
    try {
      json = await res.json();
    } catch {
      throw new WecomApiError(`响应非 JSON（HTTP ${res.status}）`, {
        errcode: `HTTP_${res.status}`,
        errmsg: `HTTP ${res.status}`,
      });
    }
    if (!res.ok && json && json.errcode === undefined) {
      throw new WecomApiError(`HTTP ${res.status}`, {
        errcode: `HTTP_${res.status}`,
        errmsg: `HTTP ${res.status}`,
        httpStatus: res.status,
      });
    }
    return json;
  }

  async getToken(forceRefresh = false) {
    if (!forceRefresh && this.token && Date.now() < this.tokenExpiresAt) {
      return this.token;
    }
    const url = new URL(`${this.baseUrl}/cgi-bin/gettoken`);
    url.searchParams.set('corpid', this.corpId);
    url.searchParams.set('corpsecret', this.secret);
    const json = await this.fetchJson(url.toString());
    if (Number(json.errcode) !== 0) {
      throw new WecomApiError(
        `获取 access_token 失败：errcode=${json.errcode} errmsg=${json.errmsg}`,
        {
          errcode: json.errcode,
          errmsg: json.errmsg || '',
          api: 'gettoken',
        }
      );
    }
    this.token = json.access_token;
    const expiresIn = Number(json.expires_in) || 7200;
    const cacheSec = Math.max(60, expiresIn - TOKEN_CACHE_MARGIN_SEC);
    this.tokenExpiresAt = Date.now() + cacheSec * 1000;
    return this.token;
  }

  /**
   * 调用需要 access_token 的业务 API。
   * errcode 40014/42001：刷新 token 后重试一次；
   * 45009/45033：指数退避重试（最多 FREQ_RETRY_MAX_ATTEMPTS 次）；
   * 其余 errcode 抛出 WecomApiError。
   */
  async api(method, apiPath, { query = {}, body } = {}) {
    let tokenRetries = 0;
    let freqRetries = 0;
    for (;;) {
      const token = await this.getToken();
      const url = new URL(`${this.baseUrl}${apiPath}`);
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
      }
      url.searchParams.set('access_token', token);
      const options = { method };
      if (body !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(body);
      }
      const json = await this.fetchJson(url.toString(), options);
      const errcode = Number(json.errcode);
      if (errcode === 0) return json;

      if (errcode === 40014 || errcode === 42001) {
        // token 失效/过期：清缓存刷新后重试一次
        this.token = null;
        this.tokenExpiresAt = 0;
        if (tokenRetries < 1) {
          tokenRetries++;
          console.warn(`  [刷新 token 重试] ${apiPath} errcode=${errcode} errmsg=${json.errmsg}`);
          continue;
        }
        throw new WecomApiError(
          `企微 API 失败（token 重试后仍失败）：${apiPath} errcode=${errcode} errmsg=${json.errmsg}`,
          { errcode, errmsg: json.errmsg || '', api: apiPath }
        );
      }

      if (errcode === 45009 || errcode === 45033) {
        // 频率限制/并发限制：退避重试
        if (freqRetries < FREQ_RETRY_MAX_ATTEMPTS - 1) {
          const backoff = FREQ_RETRY_BASE_MS * 2 ** freqRetries;
          freqRetries++;
          console.warn(
            `  [限流退避] ${apiPath} errcode=${errcode} errmsg=${json.errmsg}，${backoff}ms 后第 ${freqRetries} 次重试`
          );
          await sleep(backoff);
          continue;
        }
        throw new WecomApiError(
          `企微 API 限流重试耗尽：${apiPath} errcode=${errcode} errmsg=${json.errmsg}`,
          { errcode, errmsg: json.errmsg || '', api: apiPath }
        );
      }

      throw new WecomApiError(
        `企微 API 失败：${apiPath} errcode=${errcode} errmsg=${json.errmsg}`,
        { errcode, errmsg: json.errmsg || '', api: apiPath }
      );
    }
  }

  async listDepartments() {
    const json = await this.api('GET', '/cgi-bin/department/list');
    return Array.isArray(json.department) ? json.department : [];
  }

  async listUsers() {
    // 从企业根部门(1)递归拉取全量成员；mock 与真实企微均支持
    const json = await this.api('GET', '/cgi-bin/user/list', {
      query: { department_id: 1, fetch_child: 1 },
    });
    return Array.isArray(json.userlist) ? json.userlist : [];
  }

  async createDepartment({ name, parentid, order }) {
    return this.api('POST', '/cgi-bin/department/create', {
      body: { name, parentid, order },
    });
  }

  async deleteDepartment(id) {
    return this.api('GET', '/cgi-bin/department/delete', { query: { id } });
  }

  async createUser(payload) {
    return this.api('POST', '/cgi-bin/user/create', { body: payload });
  }

  async updateUser(payload) {
    return this.api('POST', '/cgi-bin/user/update', { body: payload });
  }

  async batchDeleteUsers(useridlist) {
    return this.api('POST', '/cgi-bin/user/batchdelete', { body: { useridlist } });
  }
}

// ==================== 清理上次错导的扁平数据 ====================

/** 收集模型可匹配名称：全部导出部门最终名 ∪ 各节点原始名（未消歧/未清洗前） */
function buildCleanupNameSet(model) {
  const names = new Set();
  for (const { node } of model.deptInfo.orderedNodes) {
    names.add(node.finalName);
    if (node.originalName) names.add(node.originalName);
    if (node.baseName) names.add(node.baseName);
  }
  return names;
}

function buildModelMemberSets(model) {
  const userIds = new Set(model.members.map(m => m.userid));
  const phoneToNames = new Map();
  for (const m of model.members) {
    if (!phoneToNames.has(m.phone)) phoneToNames.set(m.phone, new Set());
    phoneToNames.get(m.phone).add(m.name);
  }
  return { userIds, phoneToNames };
}

function memberCleanupReason(user, memberSets) {
  const userid = trimStr(user.userid);
  if (MODEL_USERID_RE.test(userid) && memberSets.userIds.has(userid)) {
    return `userid ${userid} 属于模型生成账号集合`;
  }
  const mobile = trimStr(user.mobile);
  const name = trimStr(user.name);
  if (mobile && memberSets.phoneToNames.has(mobile) && memberSets.phoneToNames.get(mobile).has(name)) {
    return `mobile=${mobile} 且姓名与模型成员一致`;
  }
  return null;
}

function deptCleanupReason(dept, cleanupNames, rootParentId) {
  const id = Number(dept.id);
  const parentId = Number(dept.parentid);
  // 根部门本身、非 top-level 部门一律不动
  if (id === rootParentId) return null;
  if (parentId !== rootParentId) return null;
  const name = trimStr(dept.name);
  if (cleanupNames.has(name)) {
    return `top-level 部门名称属于模型部门名（${name}）`;
  }
  return null;
}

function computeDeptDepths(depts) {
  const byId = new Map(depts.map(d => [Number(d.id), d]));
  const cache = new Map();
  const depthOf = (id, seen = new Set()) => {
    if (cache.has(id)) return cache.get(id);
    if (seen.has(id)) return 0;
    seen.add(id);
    const d = byId.get(id);
    if (!d) return 0;
    const parentId = Number(d.parentid);
    const depth = parentId === 0 || !byId.has(parentId) ? 1 : depthOf(parentId, seen) + 1;
    cache.set(id, depth);
    return depth;
  };
  for (const id of byId.keys()) depthOf(id);
  return cache;
}

async function runCleanup({ client, model, rootParentId, apply, yes }) {
  const cleanupNames = buildCleanupNameSet(model);
  const memberSets = buildModelMemberSets(model);

  const depts = await client.listDepartments();
  const users = await client.listUsers();

  const candUsers = [];
  const protectedUsers = [];
  for (const u of users) {
    const reason = memberCleanupReason(u, memberSets);
    if (reason) candUsers.push({ user: u, reason });
    else protectedUsers.push(u);
  }

  const candDepts = [];
  const protectedDepts = [];
  for (const d of depts) {
    const reason = deptCleanupReason(d, cleanupNames, rootParentId);
    if (reason) candDepts.push({ dept: d, reason });
    else protectedDepts.push(d);
  }

  const willDelete = apply && yes;

  console.log('===== 清理上次错导的扁平数据 计划 =====');
  console.log(`模式: ${willDelete ? 'APPLY（将真实删除）' : 'DRY-RUN（只读预览，不删除）'}`);
  console.log(`企微现有部门: ${depts.length}，成员: ${users.length}`);
  console.log(`将删除的成员: ${candUsers.length}（以下为前 20 个样例）`);
  for (const { user, reason } of candUsers.slice(0, 20)) {
    console.log(`  - userid=${user.userid} 姓名=${trimStr(user.name)} 手机=${trimStr(user.mobile)} [${reason}]`);
  }
  if (candUsers.length > 20) console.log(`  ... 其余 ${candUsers.length - 20} 个省略`);
  console.log(`受保护/不匹配成员: ${protectedUsers.length}`);
  for (const u of protectedUsers.slice(0, 10)) {
    console.log(`  - userid=${u.userid} 姓名=${trimStr(u.name)} 手机=${trimStr(u.mobile)} [保护]`);
  }
  if (protectedUsers.length > 10) console.log(`  ... 其余 ${protectedUsers.length - 10} 个省略`);

  console.log(`将删除的部门（仅 top-level 且名称匹配，parentid=${rootParentId}）: ${candDepts.length}（以下为前 20 个样例）`);
  for (const { dept, reason } of candDepts.slice(0, 20)) {
    console.log(`  - id=${dept.id} 名称=${trimStr(dept.name)} parentid=${dept.parentid} [${reason}]`);
  }
  if (candDepts.length > 20) console.log(`  ... 其余 ${candDepts.length - 20} 个省略`);
  console.log(`受保护/不匹配部门: ${protectedDepts.length}`);
  for (const d of protectedDepts.slice(0, 10)) {
    console.log(`  - id=${d.id} 名称=${trimStr(d.name)} parentid=${d.parentid} [保护]`);
  }
  if (protectedDepts.length > 10) console.log(`  ... 其余 ${protectedDepts.length - 10} 个省略`);

  const stats = {
    deletedUsers: 0,
    deletedDepts: 0,
    skippedDepts: 0,
    failed: 0,
    candidateUsers: candUsers.length,
    candidateDepts: candDepts.length,
    protectedUsers: protectedUsers.length,
    protectedDepts: protectedDepts.length,
  };
  const report = new Report();

  if (!willDelete) {
    return { stats, report, dryRun: true };
  }

  // 1. 删除候选成员：user/batchdelete 每批 <= 100
  const candUserIds = candUsers.map(x => trimStr(x.user.userid)).filter(Boolean);
  for (let i = 0; i < candUserIds.length; i += BATCH_DELETE_SIZE) {
    const batch = candUserIds.slice(i, i + BATCH_DELETE_SIZE);
    try {
      await client.batchDeleteUsers(batch);
      stats.deletedUsers += batch.length;
    } catch (e) {
      stats.failed++;
      report.fail('cleanup user/batchdelete', `userids=${batch.join(',')}`, e);
    }
  }
  console.log(`\n已删除成员: ${stats.deletedUsers}（失败批次见失败清单）`);

  // 2. 删除候选部门：重新拉取最新部门树/成员，按深度从深到浅逐个删除
  //    企微没有部门批量删除 API，只能逐个 department/delete；先确认无子部门、无残留成员
  const latestDepts = await client.listDepartments();
  const latestUsers = await client.listUsers();
  const latestCandDepts = latestDepts.filter(d => deptCleanupReason(d, cleanupNames, rootParentId));
  const depths = computeDeptDepths(latestDepts);
  latestCandDepts.sort((a, b) => {
    const dd = (depths.get(Number(b.id)) || 0) - (depths.get(Number(a.id)) || 0);
    return dd !== 0 ? dd : Number(a.id) - Number(b.id);
  });

  const childrenByParent = new Map();
  for (const d of latestDepts) {
    const pid = Number(d.parentid);
    if (!childrenByParent.has(pid)) childrenByParent.set(pid, []);
    childrenByParent.get(pid).push(d);
  }

  for (const dept of latestCandDepts) {
    const id = Number(dept.id);
    const name = trimStr(dept.name);
    const children = childrenByParent.get(id) || [];
    if (children.length > 0) {
      stats.skippedDepts++;
      report.skip(
        'cleanup department/delete',
        `部门 ${name}(id=${id})`,
        `存在 ${children.length} 个子部门（${children
          .slice(0, 5)
          .map(c => `${c.name}#${c.id}`)
          .join('、')}${children.length > 5 ? ' 等' : ''}），跳过不删`
      );
      continue;
    }
    const residualUsers = latestUsers.filter(u =>
      Array.isArray(u.department) && u.department.map(Number).includes(id)
    );
    if (residualUsers.length > 0) {
      stats.skippedDepts++;
      report.skip(
        'cleanup department/delete',
        `部门 ${name}(id=${id})`,
        `残留 ${residualUsers.length} 个成员（${residualUsers
          .slice(0, 5)
          .map(u => `${u.userid}`)
          .join(',')}${residualUsers.length > 5 ? ' 等' : ''}），跳过不删`
      );
      continue;
    }
    try {
      await client.deleteDepartment(id);
      stats.deletedDepts++;
    } catch (e) {
      stats.failed++;
      report.fail('cleanup department/delete', `部门 ${name}(id=${id})`, e);
    }
  }
  console.log(`已删除部门: ${stats.deletedDepts}（跳过 ${stats.skippedDepts}，失败见清单）`);

  return { stats, report, dryRun: false };
}

// ==================== 建部门 / 建成员 ====================

function sameDepartmentAssignment(expectedIds, existingUser) {
  const existingIds = Array.isArray(existingUser.department)
    ? existingUser.department.map(Number)
    : [];
  if (existingIds.length !== expectedIds.length) return false;
  const a = [...expectedIds].map(Number).sort((x, y) => x - y);
  const b = [...existingIds].sort((x, y) => x - y);
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  const existingMain =
    existingUser.main_department !== null && existingUser.main_department !== undefined
      ? Number(existingUser.main_department)
      : existingIds.length
        ? existingIds[0]
        : null;
  return existingMain === Number(expectedIds[0]);
}

function diffUserFields(member, existingUser) {
  const diffs = [];
  if (trimStr(existingUser.name) !== member.name) diffs.push('name');
  if (trimStr(existingUser.mobile) !== member.phone) diffs.push('mobile');
  if (trimStr(existingUser.position) !== trimStr(member.title)) diffs.push('position');
  return diffs;
}

async function runPush({ client, model, rootParentId, apply }) {
  const report = new Report();
  const depts = await client.listDepartments();
  const users = await client.listUsers();

  const deptStats = { created: 0, wouldCreate: 0, reused: 0, failed: 0 };
  const memberStats = {
    created: 0,
    wouldCreate: 0,
    updated: 0,
    wouldUpdate: 0,
    skipped: 0,
    unchanged: 0,
    conflicts: 0,
    failed: 0,
  };

  console.log('===== 企微组织推送 计划 =====');
  console.log(`模式: ${apply ? 'APPLY（真实创建/更新）' : 'DRY-RUN（只读预览）'}`);
  console.log(
    `企微现有: 部门 ${depts.length} / 成员 ${users.length}；模型: 部门 ${model.deptInfo.orderedNodes.length} / 成员 ${model.members.length}`
  );

  // ---------- 1. 部门（先序：总部→经销商→门店） ----------
  const byParentName = new Map();
  for (const d of [...depts].sort((a, b) => Number(a.id) - Number(b.id))) {
    const key = `${Number(d.parentid)}\u0000${trimStr(d.name)}`;
    if (!byParentName.has(key)) byParentName.set(key, d);
  }
  const dealerPlan = new Map(); // dealerId -> { wecomId:number|null, status:'reuse'|'created'|'planned'|'failed' }
  const deptCreateSamples = [];
  const deptReuseSamples = [];

  for (const { node } of model.deptInfo.orderedNodes) {
    const nodeId = Number(node.id);
    const parentModelId =
      node.parentId === null || node.parentId === undefined ? null : Number(node.parentId);

    let parentWecomId = null;
    if (parentModelId === null) {
      parentWecomId = rootParentId;
    } else {
      const pp = dealerPlan.get(parentModelId);
      if (!pp || pp.status === 'failed' || pp.wecomId === null) {
        if (pp && pp.status === 'planned') {
          // dry-run 下父部门为计划新建：子部门同样必然新建
          dealerPlan.set(nodeId, { wecomId: null, status: 'planned' });
          deptStats.wouldCreate++;
          if (deptCreateSamples.length < 20) deptCreateSamples.push(`${node.path} (parent=新部门)`);
          continue;
        }
        const err = new WecomApiError('父部门未创建或找不到，跳过建部门', {
          errcode: 'PARENT_MISSING',
          errmsg: '父部门未创建或找不到',
        });
        deptStats.failed++;
        report.fail('department/create', `${node.path} (dealer#${nodeId})`, err);
        dealerPlan.set(nodeId, { wecomId: null, status: 'failed' });
        continue;
      }
      parentWecomId = pp.wecomId;
    }

    const existing = byParentName.get(`${Number(parentWecomId)}\u0000${node.finalName}`);
    if (existing) {
      const wid = Number(existing.id);
      dealerPlan.set(nodeId, { wecomId: wid, status: 'reuse' });
      deptStats.reused++;
      if (deptReuseSamples.length < 5) deptReuseSamples.push(`${node.path} → 复用 id=${wid}`);
      continue;
    }

    if (!apply) {
      dealerPlan.set(nodeId, { wecomId: null, status: 'planned' });
      deptStats.wouldCreate++;
      if (deptCreateSamples.length < 20) {
        deptCreateSamples.push(`${node.path} (parentid=${parentWecomId}, order=${nodeId})`);
      }
      continue;
    }

    try {
      const res = await client.createDepartment({
        name: node.finalName,
        parentid: parentWecomId,
        order: nodeId,
      });
      const wid = Number(res.id);
      dealerPlan.set(nodeId, { wecomId: wid, status: 'created' });
      byParentName.set(`${Number(parentWecomId)}\u0000${node.finalName}`, {
        id: wid,
        name: node.finalName,
        parentid: parentWecomId,
      });
      deptStats.created++;
      if (deptCreateSamples.length < 20) {
        deptCreateSamples.push(`${node.path} → 新建 id=${wid} (parentid=${parentWecomId})`);
      }
    } catch (e) {
      deptStats.failed++;
      report.fail('department/create', `${node.path} (dealer#${nodeId})`, e);
      dealerPlan.set(nodeId, { wecomId: null, status: 'failed' });
    }
  }

  console.log(
    `部门: ${apply ? '新建' : '将新建'} ${apply ? deptStats.created : deptStats.wouldCreate} / 复用 ${deptStats.reused}${
      deptStats.failed ? ` / 失败 ${deptStats.failed}` : ''
    }`
  );
  for (const line of deptCreateSamples) {
    console.log(`  [${apply ? '新建' : '将新建'}] ${line}`);
  }
  for (const line of deptReuseSamples) {
    console.log(`  [复用] ${line}`);
  }

  // ---------- 2. 成员 ----------
  const userByUserid = new Map();
  const usersByMobile = new Map();
  for (const u of users) {
    const uid = trimStr(u.userid);
    userByUserid.set(uid, u);
    const mobile = trimStr(u.mobile);
    if (mobile) {
      if (!usersByMobile.has(mobile)) usersByMobile.set(mobile, []);
      usersByMobile.get(mobile).push(u);
    }
  }

  const createSamples = [];
  const updateSamples = [];
  for (const m of model.members) {
    const mappedDepts = m.deptIds.map(id => {
      const plan = dealerPlan.get(Number(id));
      return plan && plan.wecomId !== null && plan.wecomId !== undefined
        ? plan.wecomId
        : null;
    });
    const hasMissingDept = mappedDepts.some(id => id === null);
    const existing = userByUserid.get(m.userid);

    if (existing) {
      const diffs = diffUserFields(m, existing);
      const deptsSame = hasMissingDept ? false : sameDepartmentAssignment(mappedDepts, existing);
      if (!deptsSame) diffs.push('department');
      if (diffs.length === 0) {
        memberStats.skipped++;
        memberStats.unchanged++;
        continue;
      }
      if (!apply) {
        memberStats.wouldUpdate++;
        if (updateSamples.length < 20) {
          updateSamples.push(`${m.userid} ${m.name} 差异字段=${diffs.join('/')}`);
        }
        continue;
      }
      if (hasMissingDept) {
        memberStats.skipped++;
        memberStats.failed++;
        report.fail(
          'user/update',
          `${m.userid} ${m.name}`,
          new WecomApiError('归属部门未成功创建，跳过更新', {
            errcode: 'DEPT_MISSING',
            errmsg: '归属部门未成功创建',
          })
        );
        continue;
      }
      try {
        await client.updateUser({
          userid: m.userid,
          name: m.name,
          mobile: m.phone,
          department: mappedDepts,
          position: m.title,
        });
        memberStats.updated++;
        if (updateSamples.length < 20) {
          updateSamples.push(`${m.userid} ${m.name} 差异字段=${diffs.join('/')}`);
        }
      } catch (e) {
        memberStats.failed++;
        report.fail('user/update', `${m.userid} ${m.name}`, e);
      }
      continue;
    }

    // userid 不存在：先检查手机号是否被企微里其他 userid 占用
    const sameMobileUsers = usersByMobile.get(m.phone) || [];
    const conflictUsers = sameMobileUsers.filter(u => trimStr(u.userid) !== m.userid);
    if (conflictUsers.length > 0) {
      memberStats.skipped++;
      memberStats.conflicts++;
      report.conflict({
        userid: m.userid,
        name: m.name,
        mobile: m.phone,
        existing: conflictUsers.map(u => trimStr(u.userid)).join(','),
      });
      continue;
    }

    if (!apply) {
      memberStats.wouldCreate++;
      if (hasMissingDept) {
        if (createSamples.length < 20) {
          createSamples.push(`${m.userid} ${m.name} 部门=${m.deptPaths.join('；')} (部门计划新建)`);
        }
      } else if (createSamples.length < 20) {
        createSamples.push(
          `${m.userid} ${m.name} 部门id=[${mappedDepts.join(',')}] 职务=${m.title} 手机=${m.phone}`
        );
      }
      continue;
    }

    if (hasMissingDept) {
      memberStats.skipped++;
      memberStats.failed++;
      report.fail(
        'user/create',
        `${m.userid} ${m.name}`,
        new WecomApiError('归属部门未成功创建，跳过建成员', {
          errcode: 'DEPT_MISSING',
          errmsg: '归属部门未成功创建',
        })
      );
      continue;
    }

    try {
      await client.createUser({
        userid: m.userid,
        name: m.name,
        mobile: m.phone,
        department: mappedDepts,
        position: m.title,
      });
      memberStats.created++;
      if (createSamples.length < 20) {
        createSamples.push(
          `${m.userid} ${m.name} 部门id=[${mappedDepts.join(',')}] 职务=${m.title}`
        );
      }
    } catch (e) {
      memberStats.failed++;
      report.fail('user/create', `${m.userid} ${m.name}`, e);
    }
  }

  console.log(
    `成员: ${apply ? '新建' : '将新建'} ${apply ? memberStats.created : memberStats.wouldCreate} / ${
      apply ? '更新' : '将更新'
    } ${apply ? memberStats.updated : memberStats.wouldUpdate} / 跳过 ${memberStats.skipped}（无变化 ${
      memberStats.unchanged
    } / 冲突 ${memberStats.conflicts} / 失败 ${memberStats.failed}）`
  );
  for (const line of createSamples) console.log(`  [${apply ? '新建' : '将新建'}] ${line}`);
  for (const line of updateSamples) console.log(`  [${apply ? '更新' : '将更新'}] ${line}`);

  return { deptStats, memberStats, report, dryRun: !apply };
}

// ==================== CLI ====================

function printHelp() {
  console.log(`用法：
  node scripts/push-wecom-org.mjs --corp-id <corpid> --secret <通讯录同步secret> [选项]

必填（或环境变量 WX_WORK_CORP_ID / WX_WORK_SECRET）：
  --corp-id <id>            企业 ID（corpid）
  --secret <secret>         「通讯录同步」Secret
                            （企微管理后台 → 安全与管理 → 管理工具 → 通讯录同步；
                              同页把执行机出口 IP 加入企业可信 IP）

企微与模式：
  --base-url <url>          企微 API 基址，默认 https://qyapi.weixin.qq.com（可指向 mock）
  --root-parent-id <id>     罗丽芬集团挂载的企业根部门 id，默认 1
  --apply                   真实执行（默认 dry-run 只读预览：打印计划与差异）
  --cleanup-flat            清理上次 Excel 错导的扁平部门/成员（清理模式，不与建部门/成员同跑）；
                            破坏性操作，必须同时给 --apply --yes 才真正删除；
                            单给 --apply --yes 不会触发清理
  --yes                     与 --apply --cleanup-flat 同时使用，确认执行删除
  --dry-run                 显式指定只读预览（默认即 dry-run，与 --apply 互斥）
  --sleep-ms <n>            请求间隔毫秒，默认 200

数据库（只读 mono DB，支持 --host/--port/--user/--password/--database
或 MYSQL_HOST/MYSQL_PORT/MYSQL_USERNAME/MYSQL_PASSWORD/MYSQL_DATABASE，
未传时尝试加载 server/.env）：
  --host <host> --port <port> --user <user> --password <pwd> --database <db>

推荐执行顺序：
  1) node scripts/push-wecom-org.mjs --cleanup-flat                  # 只读核对将删除的扁平数据
  2) node scripts/push-wecom-org.mjs --cleanup-flat --apply --yes    # 删除候选成员与 top-level 候选部门
  3) node scripts/push-wecom-org.mjs --apply                         # 按模型建部门/成员（幂等）
  --help, -h                                                        显示本帮助`);
}

function requireArgValue(argv, name) {
  const i = argv.indexOf(name);
  const v = i >= 0 ? argv[i + 1] : undefined;
  if (!v || v.startsWith('--')) {
    console.error(`${name} 需要提供参数值`);
    process.exit(1);
  }
  return v;
}

function argValue(argv, name) {
  const i = argv.indexOf(name);
  if (i < 0) return undefined;
  return requireArgValue(argv, name);
}

async function main(argv) {
  loadEnvFile();

  if (argv.includes('--help') || argv.includes('-h')) {
    printHelp();
    return;
  }

  const apply = argv.includes('--apply');
  const dryRunFlag = argv.includes('--dry-run');
  const cleanupFlat = argv.includes('--cleanup-flat');
  const yes = argv.includes('--yes');

  if (apply && dryRunFlag) {
    console.error('--apply 与 --dry-run 不能同时使用');
    process.exit(1);
  }
  if (cleanupFlat && apply && !yes) {
    console.error('--cleanup-flat 是破坏性操作，必须同时提供 --apply --yes 才执行；请先不加 --apply 做 dry-run 核对');
    process.exit(1);
  }
  if (cleanupFlat && !apply && yes) {
    console.error('--cleanup-flat 搭配 --yes 时必须同时给 --apply 才会删除');
    process.exit(1);
  }

  const corpId = argValue(argv, '--corp-id') || process.env.WX_WORK_CORP_ID;
  const secret = argValue(argv, '--secret') || process.env.WX_WORK_SECRET;
  if (!corpId || !secret) {
    console.error('缺少 --corp-id / --secret（或环境变量 WX_WORK_CORP_ID / WX_WORK_SECRET）');
    process.exit(1);
  }

  const baseUrl = argValue(argv, '--base-url') || 'https://qyapi.weixin.qq.com';
  const rootParentIdRaw = argValue(argv, '--root-parent-id') || '1';
  const rootParentId = Number(rootParentIdRaw);
  if (!Number.isInteger(rootParentId) || rootParentId <= 0) {
    console.error(`--root-parent-id 非法：${rootParentIdRaw}`);
    process.exit(1);
  }
  const sleepRaw = argValue(argv, '--sleep-ms');
  const sleepMs = sleepRaw === undefined ? 200 : Number(sleepRaw);
  if (!Number.isFinite(sleepMs) || sleepMs < 0) {
    console.error(`--sleep-ms 非法：${sleepRaw}`);
    process.exit(1);
  }

  const dbConf = parseDbConf(argv);

  // 1. 只读 mono DB，构建组织模型
  const conn = await openDbConnection(dbConf);
  let model;
  try {
    model = await buildWecomOrgModel(conn);
  } finally {
    await conn.end();
  }
  console.log(
    `mono 模型: 数据库 ${dbConf.user}@${dbConf.host}:${dbConf.port}/${dbConf.database}；部门 ${
      model.deptInfo.orderedNodes.length
    } / 成员 ${model.members.length} / 问题清单 ${model.issues.items.length}`
  );

  // 2. 企微客户端
  const client = new WecomClient({ baseUrl, corpId, secret, sleepMs });

  if (cleanupFlat) {
    const { stats, report, dryRun } = await runCleanup({
      client,
      model,
      rootParentId,
      apply,
      yes,
    });

    console.log('\n===== 汇总 =====');
    console.log(`清理模式: ${dryRun ? 'dry-run（未做任何删除）' : 'apply（已执行删除）'}`);
    console.log(
      `清理: 删成员 ${stats.deletedUsers} / 删部门 ${stats.deletedDepts} / 跳过部门 ${stats.skippedDepts} / 失败 ${stats.failed}`
    );
    console.log(
      `候选: 成员 ${stats.candidateUsers}（受保护 ${stats.protectedUsers}）/ 部门 ${stats.candidateDepts}（受保护 ${stats.protectedDepts}）`
    );
    report.print();
    console.log(`企微请求次数: ${client.requestCount}`);
    return;
  }

  const { deptStats, memberStats, report, dryRun } = await runPush({
    client,
    model,
    rootParentId,
    apply,
  });

  console.log('\n===== 汇总 =====');
  console.log(`模式: ${dryRun ? 'dry-run（未修改企微）' : 'apply（已执行）'}`);
  console.log(
    `部门: ${dryRun ? '将新建' : '新建'} ${dryRun ? deptStats.wouldCreate : deptStats.created} / 复用 ${
      deptStats.reused
    } / 失败 ${deptStats.failed}`
  );
  console.log(
    `成员: ${dryRun ? '将新建' : '新建'} ${dryRun ? memberStats.wouldCreate : memberStats.created} / ${
      dryRun ? '将更新' : '更新'
    } ${dryRun ? memberStats.wouldUpdate : memberStats.updated} / 跳过 ${memberStats.skipped}（无变化 ${
      memberStats.unchanged
    } / 冲突 ${memberStats.conflicts} / 失败 ${memberStats.failed}）`
  );
  report.print();
  console.log(`企微请求次数: ${client.requestCount}`);
  console.log(
    `DB 只读模型问题清单 ${model.issues.items.length} 条（同手机号姓名不一致等未入表人员不会推送，详见 export-wecom-org.mjs --dry-run）`
  );
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  if (typeof fetch !== 'function') {
    console.error('需要 Node 18+（内置 fetch）');
    process.exit(1);
  }
  main(process.argv.slice(2)).catch(err => {
    console.error(err && err.message ? err.message : err);
    process.exit(1);
  });
}
