/**
 * 导出企微通讯录导入表（一次性脚本，只读数据库）。
 *
 * 严格对齐企业微信官方「通讯录批量导入」模板：
 * - 导入文件（--out）只有一个 sheet「成员列表」：第 1-9 行填写须知，第 10 行 12 列表头
 *   （姓名 | 账号 | 别名 | 职务 | 部门 | 性别 | 手机 | 座机 | 邮箱 | 地址 | 企业邮箱 | 视频号），
 *   第 11 行起写成员数据；「部门」列写从最上级部门开始的完整路径，层级用 `/` 分隔，
 *   多个部门用中文分号 `；` 分隔且第一个为主部门。
 * - 审计文件（--audit-out）另存：部门（完整路径）、问题清单、对照表、说明，
 *   不放进导入文件，避免企微校验失败。
 *
 * 正确的导入方式：
 *   1. 先在企微管理后台清理之前导错的扁平部门/成员；
 *   2. 管理后台「通讯录 → 批量导入 → 成员」上传本脚本的 --out 文件（成员列表）；
 *      部门由成员模板的完整路径指定，企微会按路径建立层级；若企微要求部门先存在，
 *      则后续走 API 方案（本脚本不调用企微 API）。
 *
 * 规则概要：
 * - 部门来自 dealer_dealer（isDeleted=0 AND status=1），总部(level0) 为根，
 *   地区经销商(level1) 挂总部，门店(isStore=1) 挂经销商；重名节点统一改名为
 *   `<原名>-<dealerCode>`，名称中的 `/`→`／`、`，`→`、`、`;；`→`-`，保证路径可解析。
 * - 成员归并三类启用身份：后台管理人员 base_sys_user、美容师 user_expert、
 *   美导 user_guide；按手机号合并为一人一行，同手机号不同姓名整体不入表。
 * - 确定性 userid：有后台身份 `u<最小adminId>`，否则美容师 `e<最小expertId>`，
 *   否则美导 `g<guideId>`。
 * - staff_staff 仅作辅助对照（按手机号或 adminId 匹配已入表成员），不单独入表。
 * - 未入表/需人工确认的人与部门全部写入审计文件「问题清单」。
 * - 只执行 SELECT，绝不写库。
 *
 * 用法：
 *   node scripts/export-wecom-org.mjs \
 *     --host 127.0.0.1 --port 3306 --user root --password *** --database yima-dev \
 *     --template /path/to/通讯录批量导入模板.xlsx \
 *     --out ./wecom-contacts-20261228.xlsx \
 *     --audit-out ./wecom-org-audit-20261228.xlsx \
 *     [--emit-backfill-sql ./qywx-backfill.sql] [--dry-run]
 *
 * --template 可选：传入官方模板时保留其第 1-10 行（须知+表头+样式）原样不动，
 * 从第 11 行起写入成员数据；未传时自建同结构的单 sheet「成员列表」工作簿。
 * --audit-out 可选：默认 `<out 去掉扩展名>-audit.xlsx`。
 * 连接参数也支持环境变量 MYSQL_HOST / MYSQL_PORT / MYSQL_USERNAME /
 * MYSQL_PASSWORD / MYSQL_DATABASE（未传时尝试加载 server/.env）。
 *
 * 本文件的组织树+成员归并模型（loadData/buildDepartments/buildMembers/
 * buildWecomOrgModel）同时被 push-wecom-org.mjs（企微 API 推送脚本）复用；
 * 仅在作为 CLI 直接运行时才解析参数、连接数据库并导出文件。
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const require = createRequire(import.meta.url);

/** 尝试加载 server/.env（不覆盖已有环境变量） */
export function loadEnvFile() {
  try {
    process.loadEnvFile(path.join(__dirname, '..', '.env'));
  } catch {
    // .env 不存在时用外部环境变量/参数
  }
}

/** 解析连接参数：--host --port --user --password --database，或 MYSQL_* 环境变量 */
export function parseDbConf(argv) {
  const argOf = name => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  return {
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
}

/** 创建只读用途的 MySQL 连接（脚本只执行 SELECT） */
export async function openDbConnection(dbConf) {
  const mysql = require('mysql2/promise');
  return mysql.createConnection({
    host: dbConf.host,
    port: dbConf.port,
    user: dbConf.user,
    password: dbConf.password,
    database: dbConf.database,
    // 本脚本只执行 SELECT，不写库；禁用多语句进一步降低误执行风险
    multipleStatements: false,
  });
}

function defaultAuditOutPath(outPath) {
  const ext = path.extname(outPath);
  const base = ext ? outPath.slice(0, -ext.length) : outPath;
  return `${base}-audit.xlsx`;
}

function defaultOutPath() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `./wecom-org-export-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}.xlsx`;
}

const ExcelJS = require('exceljs');

// ==================== 工具函数 ====================

const PHONE_RE = /^1[0-9]{10}$/;
// 模板须知：部门字段长度不能超过 32 个字符（按每个部门名称段与完整路径分别提示）
const DEPT_NAME_MAX = 32;
const DEPT_PATH_TIP_MAX = 32;

const trimStr = v => (v === null || v === undefined ? '' : String(v).trim());

function normalizePhone(v) {
  return trimStr(v);
}

function isValidPhone(p) {
  return PHONE_RE.test(p);
}

/**
 * 部门名清洗（避免破坏企微模板的路径分隔符和禁忌字符）：
 * - `/` → 全角 `／`（层级分隔符）
 * - `，` → `、`（模板禁止字段值含中文逗号）
 * - `;` / `；` → `-`（多部门分隔符）
 * - 换行/制表符 → 空格
 */
function cleanDeptName(raw) {
  const original = trimStr(raw);
  const cleaned = original
    .replace(/\//g, '／')
    .replace(/，/g, '、')
    .replace(/[;；]/g, '-')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  return { original, cleaned, changed: cleaned !== original };
}

/** 截断原名保后缀：保证 原名+后缀 长度 <= max */
function fitDeptName(name, suffix, max = DEPT_NAME_MAX) {
  const full = `${name}${suffix}`;
  if (full.length <= max) return { name: full, truncated: false };
  // 后缀本身过长时也截断
  const safeSuffix = suffix.length >= max ? suffix.slice(0, max) : suffix;
  const keep = Math.max(0, max - safeSuffix.length);
  return { name: `${name.slice(0, keep)}${safeSuffix}`, truncated: true };
}

/** 角色名展示映射 */
const ROLE_DISPLAY = {
  self_expert: '美容师',
  self_guide: '美导',
};
const roleDisplayName = roleName => ROLE_DISPLAY[roleName] || roleName;

/** 问题清单收集器 */
export class IssueList {
  constructor() {
    this.items = [];
  }
  add(type, { name = '', phone = '', source = '', detail = '' } = {}) {
    this.items.push({
      type,
      name: trimStr(name),
      phone: trimStr(phone),
      source: trimStr(source),
      detail: trimStr(detail),
    });
  }
  sorted() {
    // 按问题类型稳定排序（保留添加顺序）
    const order = [];
    const map = new Map();
    for (const it of this.items) {
      if (!map.has(it.type)) {
        map.set(it.type, []);
        order.push(it.type);
      }
      map.get(it.type).push(it);
    }
    return order.flatMap(t => map.get(t));
  }
}

// ==================== 数据读取（只读 SELECT） ====================

export async function loadData(conn) {
  const [dealers] = await conn.query(
    `SELECT id, name, level, status, isStore, parentId, dealerCode, isDeleted
     FROM dealer_dealer
     WHERE isDeleted = 0 AND status = 1
     ORDER BY id ASC`
  );

  const [admins] = await conn.query(
    `SELECT id, name, phone, dealerId, status, isDeleted
     FROM base_sys_user
     WHERE isDeleted = 0
     ORDER BY id ASC`
  );

  const [adminRoles] = await conn.query(
    `SELECT ur.userId AS userId, r.id AS roleId, r.name AS roleName
     FROM base_sys_user_role ur
     JOIN base_sys_role r ON r.id = ur.roleId
     ORDER BY ur.userId ASC, r.id ASC`
  );

  const [experts] = await conn.query(
    `SELECT id, name, phone, storeId, dealerId, adminUserId, status, isDeleted
     FROM user_expert
     WHERE (isDeleted = 0 OR isDeleted IS NULL)
     ORDER BY id ASC`
  );

  const [guides] = await conn.query(
    `SELECT id, name, phone, dealerId, adminUserId, status, isDeleted
     FROM user_guide
     WHERE isDeleted = 0
     ORDER BY id ASC`
  );

  const [staffs] = await conn.query(
    `SELECT id, phone, adminId, nickname, status, isDeleted
     FROM staff_staff
     WHERE isDeleted = 0 OR isDeleted IS NULL
     ORDER BY id ASC`
  );

  return { dealers, admins, adminRoles, experts, guides, staffs };
}

// ==================== 部门构建 ====================

export function buildDepartments(dealers, issues) {
  // 1. 清洗名称
  const cleaned = dealers.map(d => {
    const { original, cleaned: name, changed } = cleanDeptName(d.name);
    if (changed) {
      issues.add('部门名含特殊字符已替换', {
        name: original || name,
        source: `dealer#${d.id}`,
        detail: `原名称「${original}」替换特殊字符后为「${name}」（/→／、，→、、;；→-）`,
      });
    }
    return { ...d, originalName: original, baseName: name };
  });

  // 2. 全局重名统计（基于清洗后的名称）
  const nameCount = new Map();
  for (const d of cleaned) {
    nameCount.set(d.baseName, (nameCount.get(d.baseName) || 0) + 1);
  }

  // 3. 重名消歧 + 长度限制 + 全局唯一兜底
  const usedNames = new Set();
  for (const d of cleaned) {
    let finalName = d.baseName;
    if (nameCount.get(d.baseName) > 1) {
      const code = trimStr(d.dealerCode) || `id${d.id}`;
      const suffix = `-${code}`;
      const fit = fitDeptName(d.baseName, suffix);
      finalName = fit.name;
      if (fit.truncated) {
        issues.add('部门名过长已截断', {
          name: d.baseName,
          source: `dealer#${d.id}`,
          detail: `原名称+编号超过 ${DEPT_NAME_MAX} 字符，最终名称「${finalName}」`,
        });
      }
      issues.add('部门重名已改名', {
        name: d.baseName,
        source: `dealer#${d.id}`,
        detail: `原名「${d.baseName}」改为「${finalName}」`,
      });
    } else if (finalName.length > DEPT_NAME_MAX) {
      const fit = fitDeptName(finalName, '', DEPT_NAME_MAX);
      finalName = fit.name;
      issues.add('部门名过长已截断', {
        name: d.baseName,
        source: `dealer#${d.id}`,
        detail: `名称超过 ${DEPT_NAME_MAX} 字符，最终名称「${finalName}」`,
      });
    }
    // 兜底：与已占用名称冲突时追加 -<id>
    if (usedNames.has(finalName)) {
      const fallbackSuffix = `-${d.id}`;
      const fit = fitDeptName(finalName, fallbackSuffix);
      finalName = fit.name;
      issues.add('部门名冲突已追加ID', {
        name: d.baseName,
        source: `dealer#${d.id}`,
        detail: `最终名称冲突，改为「${finalName}」`,
      });
    }
    usedNames.add(finalName);
    d.finalName = finalName;
  }

  // 4. 建立节点映射并校验父子关系
  const byId = new Map(cleaned.map(d => [d.id, d]));
  const exported = new Map(); // id -> node
  const rejected = new Map(); // id -> reason

  function validateNode(node, stack = new Set()) {
    if (exported.has(node.id)) return { ok: true, node };
    if (rejected.has(node.id)) return { ok: false, reason: rejected.get(node.id) };
    if (stack.has(node.id)) {
      rejected.set(node.id, '部门父子关系存在循环');
      return { ok: false, reason: rejected.get(node.id) };
    }
    stack.add(node.id);

    const isRoot = Number(node.level) === 0;
    const noParent = node.parentId === null || node.parentId === undefined;
    if (isRoot) {
      if (!noParent) {
        const reason = '总部节点不应有上级部门';
        rejected.set(node.id, reason);
        return { ok: false, reason };
      }
      exported.set(node.id, node);
      return { ok: true, node };
    }
    if (noParent) {
      const reason = '非总部节点缺少上级部门';
      rejected.set(node.id, reason);
      return { ok: false, reason };
    }
    const parent = byId.get(Number(node.parentId));
    if (!parent) {
      const reason = '上级部门已停用或不存在';
      rejected.set(node.id, reason);
      return { ok: false, reason };
    }
    const pv = validateNode(parent, stack);
    if (!pv.ok) {
      const reason = `上级部门无效：${pv.reason}（上级 dealer#${parent.id}）`;
      rejected.set(node.id, reason);
      return { ok: false, reason };
    }
    exported.set(node.id, node);
    return { ok: true, node };
  }

  for (const d of cleaned) {
    const r = validateNode(d);
    if (!r.ok) {
      issues.add('部门未导出', {
        name: d.finalName,
        source: `dealer#${d.id}`,
        detail: r.reason,
      });
    }
  }

  // 5. 部门树有序输出（先序遍历，兄弟节点按 id 升序）与排序号
  const childrenMap = new Map();
  const roots = [];
  for (const node of exported.values()) {
    if (node.level === 0 && (node.parentId === null || node.parentId === undefined)) {
      roots.push(node);
    } else {
      const pid = Number(node.parentId);
      if (!childrenMap.has(pid)) childrenMap.set(pid, []);
      childrenMap.get(pid).push(node);
    }
  }
  const byIdAsc = (a, b) => a.id - b.id;
  roots.sort(byIdAsc);
  for (const arr of childrenMap.values()) arr.sort(byIdAsc);

  const preorderIndex = new Map();
  const sortByNode = new Map();
  const orderedNodes = [];
  function walk(node, depth) {
    preorderIndex.set(node.id, orderedNodes.length);
    orderedNodes.push({ node, depth, sort: sortByNode.get(node.id) });
    const kids = childrenMap.get(node.id) || [];
    kids.forEach((k, idx) => {
      sortByNode.set(k.id, idx + 1);
    });
    for (const k of kids) walk(k, depth + 1);
  }
  roots.forEach((r, idx) => {
    sortByNode.set(r.id, idx + 1);
    r.parentPath = '';
    r.path = r.finalName;
  });
  for (const r of roots) walk(r, 0);

  // 完整路径：父路径 + / + 部门名称（在 walk 前已给根节点赋值；这里补齐子节点）
  // walk 中插入顺序为先序，父节点一定先于子节点处理
  function computePaths(node) {
    if (node.path) return node.path;
    const parent = byId.get(Number(node.parentId));
    node.parentPath = parent ? computePaths(parent) : '';
    node.path = node.parentPath ? `${node.parentPath}/${node.finalName}` : node.finalName;
    return node.path;
  }
  for (const { node } of orderedNodes) computePaths(node);

  // 模板须知：部门字段长度不能超过 32 个字符；超长路径仍正常导出，仅记录问题清单
  for (const { node } of orderedNodes) {
    if (node.path.length > DEPT_PATH_TIP_MAX) {
      issues.add('部门路径超过32字符（模板提示上限）', {
        name: node.finalName,
        source: `dealer#${node.id}`,
        detail: `部门路径「${node.path}」长度 ${node.path.length} 字符（模板提示上限 ${DEPT_PATH_TIP_MAX}）`,
      });
    }
  }

  return { exported, orderedNodes, preorderIndex };
}

// ==================== 成员归并 ====================

export function buildMembers(data, deptInfo, issues) {
  const { exported: deptById, preorderIndex } = deptInfo;

  const rolesByUser = new Map();
  for (const r of data.adminRoles) {
    const uid = Number(r.userId);
    if (!rolesByUser.has(uid)) rolesByUser.set(uid, []);
    rolesByUser.get(uid).push({ id: Number(r.roleId), name: trimStr(r.roleName) });
  }

  // 收集启用身份 + 非删除但停用的身份（用于问题清单）
  const identities = []; // { kind, id, name, phone, deptId, title, adminUserId? }
  const inactiveIdentities = [];

  // 后台
  for (const u of data.admins) {
    const status = Number(u.status);
    if (status !== 1) {
      inactiveIdentities.push({
        kind: 'admin',
        id: Number(u.id),
        name: trimStr(u.name),
        phone: normalizePhone(u.phone),
        deptId: Number(u.dealerId),
        detail: `后台账号已禁用（status=${u.status}）`,
      });
      continue;
    }
    const roles = rolesByUser.get(Number(u.id)) || [];
    identities.push({
      kind: 'admin',
      id: Number(u.id),
      roles,
      name: trimStr(u.name),
      phone: normalizePhone(u.phone),
      deptId: Number(u.dealerId),
    });
  }

  // 美容师
  for (const e of data.experts) {
    if (Number(e.status) !== 1) {
      inactiveIdentities.push({
        kind: 'expert',
        id: Number(e.id),
        name: trimStr(e.name),
        phone: normalizePhone(e.phone),
        deptId: Number(e.storeId),
        detail: `美容师身份已停用（status=${e.status}）`,
      });
      continue;
    }
    identities.push({
      kind: 'expert',
      id: Number(e.id),
      name: trimStr(e.name),
      phone: normalizePhone(e.phone),
      deptId: Number(e.storeId),
      dealerId: Number(e.dealerId),
      adminUserId: e.adminUserId == null ? null : Number(e.adminUserId),
    });
  }

  // 美导
  for (const g of data.guides) {
    if (Number(g.status) !== 1) {
      inactiveIdentities.push({
        kind: 'guide',
        id: Number(g.id),
        name: trimStr(g.name),
        phone: normalizePhone(g.phone),
        deptId: Number(g.dealerId),
        detail: `美导身份已停用（status=${g.status}）`,
      });
      continue;
    }
    identities.push({
      kind: 'guide',
      id: Number(g.id),
      name: trimStr(g.name),
      phone: normalizePhone(g.phone),
      deptId: Number(g.dealerId),
      dealerId: Number(g.dealerId),
      adminUserId: g.adminUserId == null ? null : Number(g.adminUserId),
    });
  }

  const kindLabel = { admin: '后台', expert: '美容师', guide: '美导' };
  const deptNameOf = deptId => {
    const node = deptById.get(deptId);
    return node ? node.finalName : `dealer#${deptId}（无效）`;
  };

  // 1. 手机号非法/缺失的身份 → 问题清单
  const validIdentities = [];
  for (const idt of identities) {
    if (!isValidPhone(idt.phone)) {
      issues.add('手机号缺失或格式非法', {
        name: idt.name,
        phone: idt.phone,
        source: `${idt.kind}#${idt.id}`,
        detail: `${kindLabel[idt.kind]}身份手机号「${idt.phone}」为空或格式非法，未入表`,
      });
      continue;
    }
    validIdentities.push(idt);
  }

  // 2. 停用身份（非软删但 status!=1）：列入问题清单；同手机号已有启用身份时注明
  const activePhones = new Set(validIdentities.map(i => i.phone));
  // 同一手机号的停用身份合并成一条
  const inactiveByPhone = new Map();
  for (const idt of inactiveIdentities) {
    const key = isValidPhone(idt.phone) ? idt.phone : `__invalid_${idt.kind}_${idt.id}`;
    if (!inactiveByPhone.has(key)) inactiveByPhone.set(key, []);
    inactiveByPhone.get(key).push(idt);
  }
  for (const [key, list] of inactiveByPhone) {
    const phone = list[0].phone;
    const hasActive = isValidPhone(phone) && activePhones.has(phone);
    const desc = list
      .map(i => `${i.kind}#${i.id} ${i.name || '(无姓名)'} ${i.detail}`)
      .join('；');
    issues.add('已停用/禁用，未导入', {
      name: list.map(i => i.name).find(Boolean) || '',
      phone,
      source: list.map(i => `${i.kind}#${i.id}`).join(','),
      detail: hasActive
        ? `该身份已停用/禁用未入表；同手机号另有启用身份已按启用身份入表。${desc}`
        : `该手机号仅有停用/禁用身份，未入表：${desc}`,
    });
  }

  // 3. 按手机号分组
  const byPhone = new Map();
  for (const idt of validIdentities) {
    if (!byPhone.has(idt.phone)) byPhone.set(idt.phone, []);
    byPhone.get(idt.phone).push(idt);
  }

  const members = [];
  for (const [phone, list] of byPhone) {
    // 姓名一致性校验
    const names = [...new Set(list.map(i => i.name).filter(Boolean))];
    if (names.length > 1) {
      // 同手机号不同姓名：整体不入表
      // 按 后台 → 美容师 → 美导、id 升序整理详情
      const kindOrder = { admin: 0, expert: 1, guide: 2 };
      const sortedList = [...list].sort(
        (a, b) => kindOrder[a.kind] - kindOrder[b.kind] || a.id - b.id
      );
      const detail = sortedList
        .map(i => {
          const roleText =
            i.kind === 'admin' && i.roles && i.roles.length
              ? ` 角色:${i.roles.map(r => roleDisplayName(r.name)).join('/')}`
              : '';
          return `${i.kind}#${i.id} ${i.name || '(无姓名)'} ${deptNameOf(i.deptId)}${roleText}`;
        })
        .join('；');
      issues.add('同手机号姓名不一致', {
        name: names.join('/'),
        phone,
        source: sortedList.map(i => `${i.kind}#${i.id}`).join(','),
        detail: `同一手机号存在多个不同姓名，需人工确认：${detail}`,
      });
      continue;
    }

    // 合并姓名：admin → expert → guide 优先
    const adminIds = [...new Set(list.filter(i => i.kind === 'admin').map(i => i.id))];
    const expertIds = [...new Set(list.filter(i => i.kind === 'expert').map(i => i.id))];
    const guideIds = [...new Set(list.filter(i => i.kind === 'guide').map(i => i.id))];

    const pickName = kind => list.filter(i => i.kind === kind).map(i => i.name).find(Boolean) || '';
    const name = pickName('admin') || pickName('expert') || pickName('guide') || '';

    // 部门归属：美容师 storeId → 后台 dealerId → 美导 dealerId
    const deptIds = [];
    const pushDept = deptId => {
      if (!Number.isFinite(deptId)) return;
      if (!deptById.has(deptId)) return;
      if (!deptIds.includes(deptId)) deptIds.push(deptId);
    };
    // 按优先级顺序：expert → admin → guide
    const orderedForDept = [
      ...list.filter(i => i.kind === 'expert').sort((a, b) => a.id - b.id),
      ...list.filter(i => i.kind === 'admin').sort((a, b) => a.id - b.id),
      ...list.filter(i => i.kind === 'guide').sort((a, b) => a.id - b.id),
    ];
    for (const idt of orderedForDept) pushDept(idt.deptId);

    if (deptIds.length === 0) {
      issues.add('归属部门已停用或不存在', {
        name,
        phone,
        source: list
          .map(i => `${i.kind}#${i.id}(${kindLabel[i.kind]},dealer#${i.deptId})`)
          .join(','),
        detail: '该人没有任何有效归属部门，未入表',
      });
      continue;
    }

    // 职务：美容师/美导 + 后台角色名，去重
    const titles = [];
    const addTitle = t => {
      if (t && !titles.includes(t)) titles.push(t);
    };
    if (expertIds.length) addTitle('美容师');
    if (guideIds.length) addTitle('美导');
    // 后台角色按 roleId 排序后取显示名
    const adminRolePairs = list
      .filter(i => i.kind === 'admin' && i.roles && i.roles.length)
      .flatMap(i => i.roles.map(r => ({ roleId: r.id, name: roleDisplayName(r.name) })))
      .sort((a, b) => a.roleId - b.roleId);
    for (const r of adminRolePairs) addTitle(r.name);

    // 确定性 userid
    let userid;
    if (adminIds.length) userid = `u${Math.min(...adminIds)}`;
    else if (expertIds.length) userid = `e${Math.min(...expertIds)}`;
    else userid = `g${Math.min(...guideIds)}`;

    members.push({
      name,
      phone,
      userid,
      deptIds,
      primaryDeptId: deptIds[0],
      titles,
      title: titles.join('/'),
      adminIds,
      expertIds,
      guideIds,
      staffIds: [],
      identityDetailParts: [
        ...adminIds.map(id => `admin#${id}`),
        ...expertIds.map(id => `expert#${id}`),
        ...guideIds.map(id => `guide#${id}`),
      ],
      deptNames: deptIds.map(id => deptById.get(id).finalName),
      deptPaths: deptIds.map(id => deptById.get(id).path),
      preorder: preorderIndex.get(deptIds[0]) ?? Number.MAX_SAFE_INTEGER,
    });
  }

  // 4. userid 全局唯一校验
  const seenUserids = new Map();
  const uniqueMembers = [];
  for (const m of members) {
    if (seenUserids.has(m.userid)) {
      issues.add('账号 userid 冲突', {
        name: m.name,
        phone: m.phone,
        source: m.identityDetailParts.join(','),
        detail: `userid「${m.userid}」与 ${seenUserids.get(m.userid).name}(${seenUserids.get(m.userid).phone}) 冲突，未入表`,
      });
      continue;
    }
    seenUserids.set(m.userid, m);
    uniqueMembers.push(m);
  }

  // 5. staff_staff 辅助对照
  const memberByPhone = new Map();
  const memberByAdminId = new Map();
  for (const m of uniqueMembers) {
    memberByPhone.set(m.phone, m);
    for (const id of m.adminIds) memberByAdminId.set(id, m);
  }
  for (const s of data.staffs) {
    if (Number(s.status) !== 1) continue;
    const sid = Number(s.id);
    const phone = normalizePhone(s.phone);
    const adminId = s.adminId == null ? null : Number(s.adminId);
    let target = null;
    if (isValidPhone(phone) && memberByPhone.has(phone)) {
      target = memberByPhone.get(phone);
    } else if (adminId != null && memberByAdminId.has(adminId)) {
      target = memberByAdminId.get(adminId);
    }
    if (target) {
      if (!target.staffIds.includes(sid)) {
        target.staffIds.push(sid);
        target.identityDetailParts.push(`staff#${sid}`);
      }
    } else {
      issues.add('员工端账号未匹配到美容师/美导/后台账号', {
        name: trimStr(s.nickname),
        phone,
        source: `staff#${sid}`,
        detail: !phone
          ? `员工端账号无手机号，adminId=${adminId ?? '空'}，未入表`
          : `手机号=${phone}，adminId=${adminId ?? '空'}，未匹配到已入表的有效身份，未入表`,
      });
    }
  }

  // 6. 排序：部门树先序 + 部门内姓名/userid 稳定排序
  uniqueMembers.sort((a, b) => {
    if (a.preorder !== b.preorder) return a.preorder - b.preorder;
    if (a.name !== b.name) return a.name.localeCompare(b.name, 'zh-Hans-CN');
    return a.userid.localeCompare(b.userid);
  });

  return { members: uniqueMembers };
}

// ==================== 输出 ====================

const SHEET_MEMBER = '成员列表';
// 企微官方「通讯录批量导入」模板第 10 行表头（固定 12 列）
const MEMBER_HEADERS = [
  '姓名',
  '账号',
  '别名',
  '职务',
  '部门',
  '性别',
  '手机',
  '座机',
  '邮箱',
  '地址',
  '企业邮箱',
  '视频号',
];
const SHEET_DEPT_HEADERS = ['部门路径', '部门名称', '上级部门路径', '类型', 'dealerId', 'dealerCode'];
const SHEET_ISSUE_HEADERS = ['序号', '问题类型', '姓名', '手机号', '来源与ID', '详情'];
const SHEET_MAP_HEADERS = ['账号', '姓名', '手机号', '身份明细', '主部门', '全部部门', '职务'];

// 未传 --template 时自建的填写须知（精简版，与官方模板第 1-9 行内容一致）
const TEMPLATE_NOTE_LINES = [
  '填写须知：',
  '1、不能在该Excel表中对成员信息类别进行增加、删除或修改；',
  '2、Excel中红色字段为必填字段,黑色字段为选填字段（手机和邮箱需选其一填写），字段值里请不要填入“，”字符；',
  '3、账号：成员的唯一标识，由1-64个字母、数字、点(.)、减号(-)或下划线(_)组成，账号相同会进行覆盖导入【账号初始设定后则不支持修改】；',
  '4、部门：上下级部门间用‘/’隔开，且从最上级部门开始，例如"腾讯公司/微信事业群/广州研发部"。若存在属于多个部门的情况，不同部门之间用“；”隔开。第一个填写的部门默认为成员的主部门。部门若为空，则自动将成员添加到选择的目录下。部门字段长度不能超过32个字符；',
  '5、支持国内、国际手机号（国内手机号直接输入手机号即可；国际手机号必须包含加号以及国家地区码）；',
  '6、网页类型字段：网页名称与网页地址之间用‘；’隔开，并且网页地址以http://或https://开头；',
  '7、企业邮箱：成员加入企业后直接可用。邮箱名由1-32个字母、数字、点(.)、减号(-)或下划线(_)组成，后缀必须填写当前企业的域名；',
  '8、视频号：填写视频号名字，对应的视频号必须已绑定到企业微信；',
];

function styleHeader(ws) {
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: 'frozen', ySplit: 1 }];
}

function setCellText(cell, value) {
  cell.value = value === null || value === undefined ? '' : String(value);
  cell.numFmt = '@';
}

function deptTypeLabel(node) {
  if (Number(node.level) === 0) return '总部';
  if (Number(node.level) === 1) return '经销商';
  if (Number(node.isStore) === 1) return '门店';
  return `level${node.level}`;
}

/** 写入一行成员（按模板 12 列映射；部门列为完整路径，多部门用中文分号 ；分隔） */
function writeMemberRow(row, m) {
  const values = [
    m.name, // 姓名
    m.userid, // 账号
    '', // 别名
    m.title, // 职务
    m.deptPaths.join('；'), // 部门（完整路径；主部门在前）
    '', // 性别
    m.phone, // 手机（文本）
    '', // 座机
    '', // 邮箱
    '', // 地址
    '', // 企业邮箱
    '', // 视频号
  ];
  values.forEach((v, idx) => {
    setCellText(row.getCell(idx + 1), v);
  });
}

function writeMemberRows(ws, members) {
  for (let i = 0; i < members.length; i++) {
    // 第 1-10 行为须知+表头（或保留模板原样），成员从第 11 行开始
    writeMemberRow(ws.getRow(11 + i), members[i]);
  }
}

/**
 * 生成导入文件：唯一 sheet「成员列表」，严格对齐企微官方通讯录批量导入模板。
 * 传入 --template 时保留模板第 1-10 行（须知+表头+样式）原样不动，
 * 删除模板示例数据行后从第 11 行起写入成员。
 */
async function writeImportXlsx(outPath, templatePath, members) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'luolifen-mono export-wecom-org';
  wb.created = new Date();

  let ws;
  if (templatePath) {
    await wb.xlsx.readFile(templatePath);
    ws = wb.getWorksheet(SHEET_MEMBER);
    if (!ws) {
      throw new Error(
        `模板缺少「${SHEET_MEMBER}」sheet（实际：${wb.worksheets.map(w => w.name).join(', ')}）：${templatePath}`
      );
    }
    // 校验第 10 行 12 列表头与预期一致
    const headerRow = ws.getRow(10);
    for (let c = 1; c <= MEMBER_HEADERS.length; c++) {
      const actual = trimStr(headerRow.getCell(c).value);
      if (actual !== MEMBER_HEADERS[c - 1]) {
        throw new Error(
          `模板第 10 行第 ${c} 列表头为「${actual}」，与预期「${MEMBER_HEADERS[c - 1]}」不一致：${templatePath}`
        );
      }
    }
    // 导入文件只保留「成员列表」这一个 sheet
    for (const other of [...wb.worksheets]) {
      if (other.name !== SHEET_MEMBER) wb.removeWorksheet(other.id);
    }
    // 删除模板自带的示例数据行（第 11 行起），保留第 1-10 行原样
    if (ws.rowCount >= 11) {
      ws.spliceRows(11, ws.rowCount - 10);
    }
    writeMemberRows(ws, members);
  } else {
    ws = wb.addWorksheet(SHEET_MEMBER);
    // 第 1-9 行：填写须知 + 合并单元格 A1:L1 ... A9:L9
    TEMPLATE_NOTE_LINES.forEach((line, idx) => {
      const r = idx + 1;
      const row = ws.getRow(r);
      setCellText(row.getCell(1), line);
      row.getCell(1).alignment = { wrapText: true, vertical: 'top' };
      ws.mergeCells(`A${r}:L${r}`);
    });
    // 第 10 行：12 列表头
    const headerRow = ws.getRow(10);
    MEMBER_HEADERS.forEach((h, idx) => {
      const cell = headerRow.getCell(idx + 1);
      setCellText(cell, h);
      cell.font = { bold: true, size: 16, name: '宋体' };
    });
    // 列宽对齐官方模板
    [20, 18, 18, 18, 28, undefined, 20, 20, 28, 20, 28, 20].forEach((w, idx) => {
      if (w) ws.getColumn(idx + 1).width = w;
    });
    // 第 11 行起：成员数据
    writeMemberRows(ws, members);
  }

  await fs.promises.mkdir(path.dirname(path.resolve(outPath)), { recursive: true });
  await wb.xlsx.writeFile(outPath);
}

/** 生成审计文件：部门 / 问题清单 / 对照表 / 说明（不进导入文件） */
async function writeAuditXlsx(auditPath, deptInfo, members, issues) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'luolifen-mono export-wecom-org';
  wb.created = new Date();

  // Sheet 部门：完整路径
  const wsDept = wb.addWorksheet('部门');
  wsDept.columns = SHEET_DEPT_HEADERS.map((h, i) => ({
    header: h,
    key: h,
    width: [70, 34, 60, 10, 10, 18][i],
  }));
  styleHeader(wsDept);
  for (const { node } of deptInfo.orderedNodes) {
    const row = wsDept.addRow([]);
    setCellText(row.getCell(1), node.path);
    setCellText(row.getCell(2), node.finalName);
    setCellText(row.getCell(3), node.parentPath || '');
    setCellText(row.getCell(4), deptTypeLabel(node));
    setCellText(row.getCell(5), String(node.id));
    setCellText(row.getCell(6), node.dealerCode || '');
  }

  // Sheet 问题清单
  const wsIssue = wb.addWorksheet('问题清单');
  wsIssue.columns = SHEET_ISSUE_HEADERS.map((h, i) => ({
    header: h,
    key: h,
    width: [8, 36, 16, 16, 34, 80][i],
  }));
  styleHeader(wsIssue);
  issues.sorted().forEach((it, idx) => {
    const row = wsIssue.addRow([]);
    setCellText(row.getCell(1), String(idx + 1));
    setCellText(row.getCell(2), it.type);
    setCellText(row.getCell(3), it.name);
    setCellText(row.getCell(4), it.phone);
    setCellText(row.getCell(5), it.source);
    setCellText(row.getCell(6), it.detail);
  });

  // Sheet 对照表
  const wsMap = wb.addWorksheet('对照表');
  wsMap.columns = SHEET_MAP_HEADERS.map((h, i) => ({
    header: h,
    key: h,
    width: [14, 16, 16, 40, 70, 90, 24][i],
  }));
  styleHeader(wsMap);
  for (const m of members) {
    const row = wsMap.addRow([]);
    setCellText(row.getCell(1), m.userid);
    setCellText(row.getCell(2), m.name);
    setCellText(row.getCell(3), m.phone);
    setCellText(row.getCell(4), m.identityDetailParts.join(', '));
    setCellText(row.getCell(5), m.deptPaths[0] || '');
    setCellText(row.getCell(6), m.deptPaths.join('；'));
    setCellText(row.getCell(7), m.title);
  }

  // Sheet 说明
  const wsNote = wb.addWorksheet('说明');
  wsNote.columns = [{ header: '说明', key: 'note', width: 120 }];
  styleHeader(wsNote);
  const notes = [
    '1. 本文件是审计文件，不用于导入企微；导入文件为 --out（只含唯一 sheet「成员列表」，对齐企微官方「通讯录批量导入」模板）。',
    '2. 正确导入方式：先在企业微信管理后台清理之前导错的扁平部门/成员，再在「通讯录 → 批量导入 → 成员」上传 --out 文件；成员「部门」列写的是从最上级部门开始的完整路径（层级用 / 分隔，如 罗丽芬集团/长春佳人洁品化妆品有限公司/金泽堂），多个部门用中文分号 ； 分隔且第一个为主部门。若企微要求部门先存在，则后续走 API 方案。',
    '3. 「部门」sheet 列出全部导出部门：部门路径、部门名称、上级部门路径、类型（总部/经销商/门店）、dealerId、dealerCode；可用于核对路径与排查。',
    '4. 成员「账号」即预定企业微信 userid（后台身份 u<最小adminId>，否则美容师 e<最小expertId>，否则美导 g<guideId>）；账号相同会覆盖导入，初始设定后不可修改。若生成了回写 SQL，请先按「对照表」核对企微实际 userid 再手工执行。',
    '5. 部门名称清洗：`/`→`／`、`，`→`、`、`;`/`；`→`-`；全局重名统一加 `-<dealerCode>` 后缀，所有部门名与路径全局唯一，改名记录见「问题清单」。',
    '6. 企微模板提示部门字段长度不能超过 32 个字符；超长部门路径仍正常写入成员，仅在「问题清单」列出便于企微拒收时定位。',
    '7. 手机号以文本格式写入；性别、别名、座机、邮箱、地址、企业邮箱、视频号本次留空。',
    '8. 未入表或需要人工确认的人员与部门全部列在「问题清单」（如：部门名含特殊字符已替换、部门重名已改名、部门路径超过32字符、同手机号姓名不一致、手机号缺失或格式非法、归属部门无效、已停用/禁用、员工端账号未匹配等）。',
    '9. 「对照表」含账号、姓名、手机号、身份明细（如 admin#8730, expert#101, staff#99）、主部门、全部部门（完整路径）与职务，用于导入后核对与回写 qywxUserId。',
    '10. 导出时间：' + new Date().toLocaleString('zh-CN', { hour12: false }),
  ];
  for (const line of notes) {
    const row = wsNote.addRow([]);
    setCellText(row.getCell(1), line);
    row.getCell(1).alignment = { wrapText: true, vertical: 'top' };
  }

  await fs.promises.mkdir(path.dirname(path.resolve(auditPath)), { recursive: true });
  await wb.xlsx.writeFile(auditPath);
}

function buildBackfillSql(members) {
  const lines = [];
  lines.push('-- 企微通讯录导入回写 SQL（由 server/scripts/export-wecom-org.mjs 生成，只生成不执行）');
  lines.push('-- 说明：');
  lines.push('--   1. 请先在企业微信管理后台完成通讯录导入，并按「对照表」核对实际 userid 与以下账号一致后再手工执行。');
  lines.push('--   2. 只更新 qywxUserId 为空（NULL 或空字符串）的行，可重复执行（幂等）；每条语句按主键更新 1 行。');
  lines.push('--   3. 建议先备份相关表，或按需将 START TRANSACTION / COMMIT 改为逐条执行。');
  lines.push('');
  lines.push('START TRANSACTION;');
  lines.push('');

  const quoteUserid = v => {
    if (!/^[a-z0-9]+$/.test(v)) throw new Error(`非法 userid：${v}`);
    return v;
  };
  const safeId = v => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0) throw new Error(`非法 id：${v}`);
    return n;
  };
  const emit = (table, id, userid) => {
    lines.push(
      `UPDATE ${table} SET qywxUserId='${quoteUserid(userid)}' WHERE id=${safeId(id)} AND (qywxUserId IS NULL OR qywxUserId='');`
    );
  };

  const sections = [
    { table: 'base_sys_user', idsOf: m => m.adminIds },
    { table: 'user_expert', idsOf: m => m.expertIds },
    { table: 'user_guide', idsOf: m => m.guideIds },
    { table: 'staff_staff', idsOf: m => m.staffIds },
  ];
  for (const sec of sections) {
    const rows = members.flatMap(m => sec.idsOf(m).map(id => ({ id, userid: m.userid })));
    if (!rows.length) continue;
    lines.push(`-- ${sec.table}（${rows.length} 行）`);
    for (const r of rows) emit(sec.table, r.id, r.userid);
    lines.push('');
  }
  lines.push('COMMIT;');
  lines.push('');
  return lines.join('\n');
}

// ==================== 统计报告 ====================

function printReport(data, deptInfo, members, issues, dbConf) {
  const byType = new Map();
  for (const it of issues.sorted()) {
    byType.set(it.type, (byType.get(it.type) || 0) + 1);
  }
  console.log('===== 导出企微通讯录 统计 =====');
  console.log(`数据库: ${dbConf.user}@${dbConf.host}:${dbConf.port}/${dbConf.database}`);
  console.log(`部门原始有效(dealer isDeleted=0 status=1): ${data.dealers.length}`);
  console.log(`部门导出: ${deptInfo.orderedNodes.length}`);
  console.log(`  - 总部(level0): ${deptInfo.orderedNodes.filter(d => d.node.level === 0).length}`);
  console.log(`  - 经销商(level1): ${deptInfo.orderedNodes.filter(d => d.node.level === 1).length}`);
  console.log(`  - 门店(isStore=1): ${deptInfo.orderedNodes.filter(d => d.node.isStore === 1).length}`);
  console.log(`后台启用账号: ${data.admins.filter(a => Number(a.status) === 1).length}`);
  console.log(`美容师启用: ${data.experts.filter(e => Number(e.status) === 1).length}`);
  console.log(`美导启用: ${data.guides.filter(g => Number(g.status) === 1).length}`);
  console.log(`员工端 staff 有效行: ${data.staffs.filter(s => Number(s.status) === 1).length}`);
  const longPaths = deptInfo.orderedNodes.filter(d => d.node.path.length > DEPT_PATH_TIP_MAX);
  console.log(
    `部门完整路径超过${DEPT_PATH_TIP_MAX}字符: ${longPaths.length}${
      longPaths.length ? `（最长 ${Math.max(...longPaths.map(d => d.node.path.length))}）` : ''
    }`
  );
  console.log(`成员导出: ${members.length}`);
  console.log(`问题清单: ${issues.items.length}`);
  for (const [type, count] of byType) {
    console.log(`  - ${type}: ${count}`);
  }
  // 校验：userid 唯一、成员部门均存在
  const userIds = new Set(members.map(m => m.userid));
  console.log(`校验 userid 唯一: ${userIds.size === members.length ? 'OK' : 'FAIL'}`);
  const missingDept = members.filter(m => m.deptIds.some(id => !deptInfo.exported.has(id)));
  console.log(`校验 成员部门均存在: ${missingDept.length === 0 ? 'OK' : `FAIL(${missingDept.length})`}`);
}

// ==================== 可复用模型 ====================

/**
 * 从数据库读取并构建完整的企微组织模型（只读 SELECT）。
 * 供 push-wecom-org.mjs 复用，规则与导出完全一致。
 * @returns {{data: object, deptInfo: object, members: object[], issues: IssueList}}
 */
export async function buildWecomOrgModel(conn) {
  const data = await loadData(conn);
  const issues = new IssueList();
  const deptInfo = buildDepartments(data.dealers, issues);
  const { members } = buildMembers(data, deptInfo, issues);
  return { data, deptInfo, members, issues };
}

// ==================== 主流程 ====================

async function main(argv) {
  loadEnvFile();
  const argOf = name => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const hasFlag = name => argv.includes(name);

  if (hasFlag('--help') || hasFlag('-h')) {
    console.log(`用法：
  node scripts/export-wecom-org.mjs [连接参数] [--template <模板.xlsx>] [--out <path.xlsx>] \
    [--audit-out <path.xlsx>] [--emit-backfill-sql <path.sql>] [--dry-run]

选项：
  --host <host>                   MySQL 主机，默认 MYSQL_HOST 或 127.0.0.1
  --port <port>                   MySQL 端口，默认 MYSQL_PORT 或 3306
  --user <user>                   MySQL 用户，默认 MYSQL_USERNAME 或 root
  --password <pwd>              MySQL 密码，默认 MYSQL_PASSWORD
  --database <db>                 数据库名，默认 MYSQL_DATABASE 或 lily-dev
  --template <path.xlsx>          企微官方「通讯录批量导入模板」路径（只读参考）；保留其
                                  第 1-10 行须知/表头/样式，从第 11 行起写入成员；未传时
                                  自建同结构的单 sheet「成员列表」工作簿
  --out <path.xlsx>               导入文件路径（仅含「成员列表」sheet），
                                  默认 ./wecom-org-export-<YYYYMMDD>.xlsx
  --audit-out <path.xlsx>         审计文件路径（部门/问题清单/对照表/说明），
                                  默认 <out 去掉扩展名>-audit.xlsx
  --emit-backfill-sql <path.sql>  额外生成幂等回写 qywxUserId 的 SQL（只生成不执行）
  --dry-run                       只打印统计/校验报告，不写文件
  --help, -h                      显示本帮助

导入方式：先在企微管理后台清理之前导错的扁平部门，再在「通讯录 → 批量导入 → 成员」
上传 --out 文件；部门层级由成员「部门」列的完整路径（如 罗丽芬集团/经销商/门店）指定。`);
    return;
  }

  function requireArgValue(name) {
    const v = argOf(name);
    if (!v || v.startsWith('--')) {
      console.error(`${name} 需要提供参数值`);
      process.exit(1);
    }
    return v;
  }

  const DRY_RUN = hasFlag('--dry-run');
  const OUT_PATH = hasFlag('--out') ? requireArgValue('--out') : defaultOutPath();
  const TEMPLATE_PATH = hasFlag('--template') ? requireArgValue('--template') : undefined;
  const AUDIT_OUT_PATH = hasFlag('--audit-out')
    ? requireArgValue('--audit-out')
    : defaultAuditOutPath(OUT_PATH);
  const BACKFILL_SQL_PATH = hasFlag('--emit-backfill-sql')
    ? requireArgValue('--emit-backfill-sql')
    : undefined;

  if (TEMPLATE_PATH && !fs.existsSync(TEMPLATE_PATH)) {
    console.error(`模板文件不存在：${TEMPLATE_PATH}`);
    process.exit(1);
  }

  const dbConf = parseDbConf(argv);

  const conn = await openDbConnection(dbConf);
  try {
    const { data, deptInfo, members, issues } = await buildWecomOrgModel(conn);

    printReport(data, deptInfo, members, issues, dbConf);

    if (DRY_RUN) {
      console.log('\n--dry-run：不写文件');
      const sorted = issues.sorted();
      console.log(`\n问题清单明细（共 ${sorted.length} 条）:`);
      for (const it of sorted) {
        console.log(`  [${it.type}] 姓名=${it.name} 手机=${it.phone} 来源=${it.source} 详情=${it.detail}`);
      }
      return;
    }

    await writeImportXlsx(OUT_PATH, TEMPLATE_PATH, members);
    console.log(`\n已导出导入文件（成员列表）: ${path.resolve(OUT_PATH)}`);
    await writeAuditXlsx(AUDIT_OUT_PATH, deptInfo, members, issues);
    console.log(`已导出审计文件: ${path.resolve(AUDIT_OUT_PATH)}`);

    if (BACKFILL_SQL_PATH) {
      const sql = buildBackfillSql(members);
      await fs.promises.mkdir(path.dirname(path.resolve(BACKFILL_SQL_PATH)), { recursive: true });
      await fs.promises.writeFile(BACKFILL_SQL_PATH, sql, 'utf8');
      console.log(`已生成回写 SQL: ${path.resolve(BACKFILL_SQL_PATH)}（未执行）`);
    }
  } finally {
    await conn.end();
  }
}

// 仅作为 CLI 直接运行时执行；被其他脚本 import 时不执行
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectRun) {
  main(process.argv.slice(2)).catch(err => {
    console.error(err);
    process.exit(1);
  });
}
