/**
 * 企微通讯录组织模型（mono 真理源 → 部门树 + 成员归并 + 问题清单）
 *
 * 规则与一次性脚本 server/scripts/export-wecom-org.mjs 逐条一致：
 * - 部门来自 dealer_dealer（isDeleted=0 AND status=1），总部(level0)为根，
 *   经销商挂总部，门店(isStore=1)挂经销商；名称特殊字符清洗、全局重名加
 *   `-<dealerCode>` 后缀、超 32 字符截断、防御孤儿/循环节点。
 * - 成员归并三类启用身份：后台 base_sys_user、美容师 user_expert、美导 user_guide，
 *   按规范手机号合并为一人一行；同手机号不同姓名整体不入表；确定性 userid：
 *   `u<最小adminId>` / `e<最小expertId>` / `g<guideId>`。
 * - staff_staff 仅作辅助对照，不单独入表。
 *
 * 本文件只包含纯逻辑（不依赖 TypeORM / Midway），便于单测与与脚本对拍；
 * 数据库读取在 service/model_service.ts。
 */

export const PHONE_RE = /^1[0-9]{10}$/;
// 企微模板须知：部门字段长度不能超过 32 个字符（按每个部门名称段与完整路径分别提示）
export const DEPT_NAME_MAX = 32;
export const DEPT_PATH_TIP_MAX = 32;

export const orgTrimStr = (v: any): string =>
  v === null || v === undefined ? '' : String(v).trim();

export function orgNormalizePhone(v: any): string {
  return orgTrimStr(v);
}

export function isValidPhone(p: string): boolean {
  return PHONE_RE.test(p);
}

/**
 * 部门名清洗（避免破坏企微模板的路径分隔符和禁忌字符）：
 * - `/` → 全角 `／`（层级分隔符）
 * - `，` → `、`（模板禁止字段值含中文逗号）
 * - `;` / `；` → `-`（多部门分隔符）
 * - 换行/制表符 → 空格
 */
export function cleanDeptName(raw: any): {
  original: string;
  cleaned: string;
  changed: boolean;
} {
  const original = orgTrimStr(raw);
  const cleaned = original
    .replace(/\//g, '／')
    .replace(/，/g, '、')
    .replace(/[;；]/g, '-')
    .replace(/[\r\n\t]+/g, ' ')
    .trim();
  return { original, cleaned, changed: cleaned !== original };
}

/** 截断原名保后缀：保证 原名+后缀 长度 <= max */
export function fitDeptName(
  name: string,
  suffix: string,
  max: number = DEPT_NAME_MAX
): { name: string; truncated: boolean } {
  const full = `${name}${suffix}`;
  if (full.length <= max) return { name: full, truncated: false };
  // 后缀本身过长时也截断
  const safeSuffix = suffix.length >= max ? suffix.slice(0, max) : suffix;
  const keep = Math.max(0, max - safeSuffix.length);
  return { name: `${name.slice(0, keep)}${safeSuffix}`, truncated: true };
}

/** 角色名展示映射 */
const ROLE_DISPLAY: Record<string, string> = {
  self_expert: '美容师',
  self_guide: '美导',
};
export const roleDisplayName = (roleName: string): string =>
  ROLE_DISPLAY[roleName] || roleName;

/** 业务身份类型 → 默认职务名（身份行无角色名/标签时兜底） */
const IDENTITY_DEFAULT_TITLE: Record<string, string> = {
  HQ: '总部管理员',
  DEALER: '经销商管理员',
  STORE: '门店店长',
  GUIDE: '美导',
  EXPERT: '美容师',
};

/** 同义角色名（避免身份派生职务与既有角色名重复，如 店长 / 门店店长） */
const TITLE_ALIAS_GROUPS: string[][] = [
  ['门店店长', '店长'],
  ['经销商管理员', '经销商负责人'],
  ['总部管理员', '总部'],
];
export function sameRoleTitle(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  return TITLE_ALIAS_GROUPS.some(g => g.includes(a) && g.includes(b));
}

/** 从一条启用身份行派生职务名（角色名优先，其次标签尾段，最后身份类型默认名） */
export function identityTitleOf(
  identity: any,
  roleNameById?: Map<number, string>
): string {
  const type = orgTrimStr(identity?.identityType).toUpperCase();
  if (type === 'GUIDE') return '美导';
  if (type === 'EXPERT') return '美容师';
  const roleId = Number(identity?.roleId || 0);
  const roleName =
    roleId > 0 && roleNameById
      ? orgTrimStr(roleNameById.get(roleId))
      : '';
  if (roleName) return roleDisplayName(roleName);
  const label = orgTrimStr(identity?.label);
  if (label) {
    const idx = label.lastIndexOf('·');
    const tail = (idx >= 0 ? label.slice(idx + 1) : label).trim();
    if (tail && tail.length <= 20) return tail;
  }
  return IDENTITY_DEFAULT_TITLE[type] || '';
}

export interface IssueItem {
  type: string;
  name: string;
  phone: string;
  source: string;
  detail: string;
}

/** 问题清单收集器 */
export class IssueList {
  items: IssueItem[] = [];

  add(
    type: string,
    { name = '', phone = '', source = '', detail = '' }: Partial<IssueItem> = {}
  ): void {
    this.items.push({
      type,
      name: orgTrimStr(name),
      phone: orgTrimStr(phone),
      source: orgTrimStr(source),
      detail: orgTrimStr(detail),
    });
  }

  /** 按问题类型稳定排序（保留添加顺序） */
  sorted(): IssueItem[] {
    const order: string[] = [];
    const map = new Map<string, IssueItem[]>();
    for (const it of this.items) {
      if (!map.has(it.type)) {
        map.set(it.type, []);
        order.push(it.type);
      }
      map.get(it.type).push(it);
    }
    return order.flatMap(t => map.get(t) as IssueItem[]);
  }

  /** 按问题类型统计数量 */
  countByType(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const it of this.sorted()) {
      out[it.type] = (out[it.type] || 0) + 1;
    }
    return out;
  }
}

/** 数据库读取的原始数据（字段与脚本 loadData 一致） */
export interface OrgSourceData {
  dealers: any[];
  admins: any[];
  adminRoles: any[];
  experts: any[];
  guides: any[];
  staffs: any[];
  /**
   * 业务身份行（base_user_identity，统一身份 P2）：按 userId 关联后台账号；
   * 缺省为空数组（旧数据/旧单测口径保持不变）。
   */
  userIdentities?: any[];
}

export interface DeptNode {
  id: number;
  name: string;
  level: number;
  status: number;
  isStore: number;
  parentId: number | null;
  dealerCode: string | null;
  isDeleted: number;
  originalName?: string;
  baseName?: string;
  finalName?: string;
  parentPath?: string;
  path?: string;
}

export interface DeptInfo {
  exported: Map<number, DeptNode>;
  orderedNodes: { node: DeptNode; depth: number; sort: number }[];
  preorderIndex: Map<number, number>;
}

export interface OrgMember {
  name: string;
  phone: string;
  userid: string;
  deptIds: number[];
  primaryDeptId: number;
  titles: string[];
  title: string;
  adminIds: number[];
  expertIds: number[];
  guideIds: number[];
  staffIds: number[];
  identityDetailParts: string[];
  deptNames: string[];
  deptPaths: string[];
  preorder: number;
}

export interface OrgModel {
  data: OrgSourceData;
  deptInfo: DeptInfo;
  members: OrgMember[];
  issues: IssueList;
  /** 按品牌筛选时使用的品牌 id（null 表示未按品牌筛选，全部品牌） */
  brandId?: number | null;
  /** 按品牌筛选时命中 brandId 的部门数（用于判断无命中） */
  brandMatchedCount?: number;
}

/** 解析经销商 brandIds：兼容 simple-array 字符串数组、逗号分隔字符串与数字数组 */
export function parseBrandIds(v: any): number[] {
  const raw: any[] = Array.isArray(v)
    ? v
    : v === null || v === undefined
    ? []
    : String(v).split(',');
  const out: number[] = [];
  for (const item of raw) {
    const n = Number(String(item).trim());
    if (Number.isInteger(n) && n > 0 && !out.includes(n)) out.push(n);
  }
  return out;
}

/**
 * 按品牌筛选经销商/门店部门：
 * - 保留 brandIds 含 brandId 的经销商/门店；
 * - 连同其祖先链路（parentId 向上）与总部(level 0) 一起保留；
 * - matchedCount 为命中 brandId 的部门数（0 表示无命中，调用方不应静默同步全部）。
 */
export function filterDealersByBrand(
  dealers: any[],
  brandId: number
): { dealers: any[]; matchedCount: number } {
  const byId = new Map<number, any>();
  for (const d of dealers) byId.set(Number(d.id), d);
  const keep = new Set<number>();
  let matchedCount = 0;
  for (const d of dealers) {
    if (!parseBrandIds(d.brandIds).includes(brandId)) continue;
    matchedCount++;
    let cur: any = d;
    const seen = new Set<number>();
    while (cur) {
      const cid = Number(cur.id);
      if (seen.has(cid) || keep.has(cid)) break;
      seen.add(cid);
      keep.add(cid);
      const pid =
        cur.parentId === null || cur.parentId === undefined
          ? null
          : Number(cur.parentId);
      cur = pid === null ? null : byId.get(pid) || null;
    }
  }
  if (matchedCount === 0) return { dealers: [], matchedCount: 0 };
  for (const d of dealers) {
    if (Number(d.level) === 0) keep.add(Number(d.id));
  }
  return { dealers: dealers.filter(d => keep.has(Number(d.id))), matchedCount };
}

// ==================== 部门构建 ====================

export function buildDepartments(dealers: any[], issues: IssueList): DeptInfo {
  // 1. 清洗名称
  const cleaned: DeptNode[] = dealers.map((d: any) => {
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
  const nameCount = new Map<string, number>();
  for (const d of cleaned) {
    const key = d.baseName as string;
    nameCount.set(key, (nameCount.get(key) || 0) + 1);
  }

  // 3. 重名消歧 + 长度限制 + 全局唯一兜底
  const usedNames = new Set<string>();
  for (const d of cleaned) {
    const baseName = d.baseName as string;
    let finalName = baseName;
    if ((nameCount.get(baseName) || 0) > 1) {
      const code = orgTrimStr(d.dealerCode) || `id${d.id}`;
      const suffix = `-${code}`;
      const fit = fitDeptName(baseName, suffix);
      finalName = fit.name;
      if (fit.truncated) {
        issues.add('部门名过长已截断', {
          name: baseName,
          source: `dealer#${d.id}`,
          detail: `原名称+编号超过 ${DEPT_NAME_MAX} 字符，最终名称「${finalName}」`,
        });
      }
      issues.add('部门重名已改名', {
        name: baseName,
        source: `dealer#${d.id}`,
        detail: `原名「${baseName}」改为「${finalName}」`,
      });
    } else if (finalName.length > DEPT_NAME_MAX) {
      const fit = fitDeptName(finalName, '', DEPT_NAME_MAX);
      finalName = fit.name;
      issues.add('部门名过长已截断', {
        name: baseName,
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
        name: baseName,
        source: `dealer#${d.id}`,
        detail: `最终名称冲突，改为「${finalName}」`,
      });
    }
    usedNames.add(finalName);
    d.finalName = finalName;
  }

  // 4. 建立节点映射并校验父子关系
  const byId = new Map<number, DeptNode>(cleaned.map(d => [Number(d.id), d]));
  const exported = new Map<number, DeptNode>(); // id -> node
  const rejected = new Map<number, string>(); // id -> reason

  function validateNode(
    node: DeptNode,
    stack: Set<number> = new Set()
  ): { ok: boolean; node?: DeptNode; reason?: string } {
    const nodeId = Number(node.id);
    if (exported.has(nodeId)) return { ok: true, node };
    if (rejected.has(nodeId)) {
      return { ok: false, reason: rejected.get(nodeId) as string };
    }
    if (stack.has(nodeId)) {
      rejected.set(nodeId, '部门父子关系存在循环');
      return { ok: false, reason: rejected.get(nodeId) as string };
    }
    stack.add(nodeId);

    const isRoot = Number(node.level) === 0;
    const noParent = node.parentId === null || node.parentId === undefined;
    if (isRoot) {
      if (!noParent) {
        const reason = '总部节点不应有上级部门';
        rejected.set(nodeId, reason);
        return { ok: false, reason };
      }
      exported.set(nodeId, node);
      return { ok: true, node };
    }
    if (noParent) {
      const reason = '非总部节点缺少上级部门';
      rejected.set(nodeId, reason);
      return { ok: false, reason };
    }
    const parent = byId.get(Number(node.parentId));
    if (!parent) {
      const reason = '上级部门已停用或不存在';
      rejected.set(nodeId, reason);
      return { ok: false, reason };
    }
    const pv = validateNode(parent, stack);
    if (!pv.ok) {
      const reason = `上级部门无效：${pv.reason || ''}（上级 dealer#${
        parent.id
      }）`;
      rejected.set(nodeId, reason);
      return { ok: false, reason };
    }
    exported.set(nodeId, node);
    return { ok: true, node };
  }

  for (const d of cleaned) {
    const r = validateNode(d);
    if (!r.ok) {
      issues.add('部门未导出', {
        name: d.finalName,
        source: `dealer#${d.id}`,
        detail: r.reason || '',
      });
    }
  }

  // 5. 部门树有序输出（先序遍历，兄弟节点按 id 升序）与排序号
  const childrenMap = new Map<number, DeptNode[]>();
  const roots: DeptNode[] = [];
  for (const node of exported.values()) {
    if (
      node.level === 0 &&
      (node.parentId === null || node.parentId === undefined)
    ) {
      roots.push(node);
    } else {
      const pid = Number(node.parentId);
      if (!childrenMap.has(pid)) childrenMap.set(pid, []);
      (childrenMap.get(pid) as DeptNode[]).push(node);
    }
  }
  const byIdAsc = (a: DeptNode, b: DeptNode) => Number(a.id) - Number(b.id);
  roots.sort(byIdAsc);
  for (const arr of childrenMap.values()) arr.sort(byIdAsc);

  const preorderIndex = new Map<number, number>();
  const sortByNode = new Map<number, number>();
  const orderedNodes: { node: DeptNode; depth: number; sort: number }[] = [];
  function walk(node: DeptNode, depth: number) {
    preorderIndex.set(Number(node.id), orderedNodes.length);
    orderedNodes.push({
      node,
      depth,
      sort: sortByNode.get(Number(node.id)) as number,
    });
    const kids = childrenMap.get(Number(node.id)) || [];
    kids.forEach((k, idx) => {
      sortByNode.set(Number(k.id), idx + 1);
    });
    for (const k of kids) walk(k, depth + 1);
  }
  roots.forEach((r, idx) => {
    sortByNode.set(Number(r.id), idx + 1);
    r.parentPath = '';
    r.path = r.finalName;
  });
  for (const r of roots) walk(r, 0);

  // 完整路径：父路径 + / + 部门名称（在 walk 前已给根节点赋值；这里补齐子节点）
  function computePaths(node: DeptNode): string {
    if (node.path) return node.path;
    const parent = byId.get(Number(node.parentId));
    node.parentPath = parent ? computePaths(parent) : '';
    node.path = node.parentPath
      ? `${node.parentPath}/${node.finalName}`
      : (node.finalName as string);
    return node.path;
  }
  for (const { node } of orderedNodes) computePaths(node);

  // 模板须知：部门字段长度不能超过 32 个字符；超长路径仍正常导出，仅记录问题清单
  for (const { node } of orderedNodes) {
    if ((node.path as string).length > DEPT_PATH_TIP_MAX) {
      issues.add('部门路径超过32字符（模板提示上限）', {
        name: node.finalName,
        source: `dealer#${node.id}`,
        detail: `部门路径「${node.path}」长度 ${
          (node.path as string).length
        } 字符（模板提示上限 ${DEPT_PATH_TIP_MAX}）`,
      });
    }
  }

  return { exported, orderedNodes, preorderIndex };
}

// ==================== 成员归并 ====================

export function buildMembers(
  data: OrgSourceData,
  deptInfo: DeptInfo,
  issues: IssueList,
  opts: { suppressInvalidDeptIssue?: boolean } = {}
): { members: OrgMember[] } {
  const { exported: deptById, preorderIndex } = deptInfo;

  const rolesByUser = new Map<number, { id: number; name: string }[]>();
  for (const r of data.adminRoles) {
    const uid = Number(r.userId);
    if (!rolesByUser.has(uid)) rolesByUser.set(uid, []);
    (rolesByUser.get(uid) as { id: number; name: string }[]).push({
      id: Number(r.roleId),
      name: orgTrimStr(r.roleName),
    });
  }

  // 统一身份 P2：启用业务身份行按 userId 归组（账号名下全部启用身份，按 sort/id 升序）
  const identitiesByUserId = new Map<number, any[]>();
  for (const it of data.userIdentities || []) {
    if (!it) continue;
    if (Number(it.status ?? 1) !== 1) continue;
    const uid = Number(it.userId || 0);
    if (!(uid > 0)) continue;
    if (!identitiesByUserId.has(uid)) identitiesByUserId.set(uid, []);
    (identitiesByUserId.get(uid) as any[]).push(it);
  }
  for (const list of identitiesByUserId.values()) {
    list.sort((a, b) => {
      const sa = Number(a.sort || 0);
      const sb = Number(b.sort || 0);
      if (sa !== sb) return sa - sb;
      return Number(a.id || 0) - Number(b.id || 0);
    });
  }
  // 角色 id → 角色名（身份行 roleId 优先取角色名）
  const roleNameById = new Map<number, string>();
  for (const r of data.adminRoles) {
    const rid = Number(r.roleId);
    if (!(rid > 0) || roleNameById.has(rid)) continue;
    const name = orgTrimStr(r.roleName);
    if (name) roleNameById.set(rid, name);
  }

  // 收集启用身份 + 非删除但停用的身份（用于问题清单）
  const identities: any[] = [];
  const inactiveIdentities: any[] = [];

  // 后台
  for (const u of data.admins) {
    const status = Number(u.status);
    if (status !== 1) {
      inactiveIdentities.push({
        kind: 'admin',
        id: Number(u.id),
        name: orgTrimStr(u.name),
        phone: orgNormalizePhone(u.phone),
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
      name: orgTrimStr(u.name),
      phone: orgNormalizePhone(u.phone),
      deptId: Number(u.dealerId),
      userIdentities: identitiesByUserId.get(Number(u.id)) || [],
    });
  }

  // 美容师
  for (const e of data.experts) {
    if (Number(e.status) !== 1) {
      inactiveIdentities.push({
        kind: 'expert',
        id: Number(e.id),
        name: orgTrimStr(e.name),
        phone: orgNormalizePhone(e.phone),
        deptId: Number(e.storeId),
        detail: `美容师身份已停用（status=${e.status}）`,
      });
      continue;
    }
    identities.push({
      kind: 'expert',
      id: Number(e.id),
      name: orgTrimStr(e.name),
      phone: orgNormalizePhone(e.phone),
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
        name: orgTrimStr(g.name),
        phone: orgNormalizePhone(g.phone),
        deptId: Number(g.dealerId),
        detail: `美导身份已停用（status=${g.status}）`,
      });
      continue;
    }
    identities.push({
      kind: 'guide',
      id: Number(g.id),
      name: orgTrimStr(g.name),
      phone: orgNormalizePhone(g.phone),
      deptId: Number(g.dealerId),
      dealerId: Number(g.dealerId),
      adminUserId: g.adminUserId == null ? null : Number(g.adminUserId),
    });
  }

  const kindLabel: Record<string, string> = {
    admin: '后台',
    expert: '美容师',
    guide: '美导',
  };
  const deptNameOf = (deptId: number) => {
    const node = deptById.get(deptId);
    return node ? node.finalName : `dealer#${deptId}（无效）`;
  };

  // 1. 手机号非法/缺失的身份 → 问题清单
  const validIdentities: any[] = [];
  for (const idt of identities) {
    if (!isValidPhone(idt.phone)) {
      issues.add('手机号缺失或格式非法', {
        name: idt.name,
        phone: idt.phone,
        source: `${idt.kind}#${idt.id}`,
        detail: `${kindLabel[idt.kind]}身份手机号「${
          idt.phone
        }」为空或格式非法，未入表`,
      });
      continue;
    }
    validIdentities.push(idt);
  }

  // 2. 停用身份（非软删但 status!=1）：列入问题清单；同手机号已有启用身份时注明
  const activePhones = new Set(validIdentities.map(i => i.phone));
  // 同一手机号的停用身份合并成一条
  const inactiveByPhone = new Map<string, any[]>();
  for (const idt of inactiveIdentities) {
    const key = isValidPhone(idt.phone)
      ? idt.phone
      : `__invalid_${idt.kind}_${idt.id}`;
    if (!inactiveByPhone.has(key)) inactiveByPhone.set(key, []);
    (inactiveByPhone.get(key) as any[]).push(idt);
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
    void key;
  }

  // 3. 按手机号分组
  const byPhone = new Map<string, any[]>();
  for (const idt of validIdentities) {
    if (!byPhone.has(idt.phone)) byPhone.set(idt.phone, []);
    (byPhone.get(idt.phone) as any[]).push(idt);
  }

  const members: OrgMember[] = [];
  for (const [phone, list] of byPhone) {
    // 姓名一致性校验
    const names = [...new Set(list.map(i => i.name).filter(Boolean))];
    if (names.length > 1) {
      // 同手机号不同姓名：整体不入表
      // 按 后台 → 美容师 → 美导、id 升序整理详情
      const kindOrder: Record<string, number> = {
        admin: 0,
        expert: 1,
        guide: 2,
      };
      const sortedList = [...list].sort(
        (a, b) => kindOrder[a.kind] - kindOrder[b.kind] || a.id - b.id
      );
      const detail = sortedList
        .map(i => {
          const roleText =
            i.kind === 'admin' && i.roles && i.roles.length
              ? ` 角色:${i.roles
                  .map((r: any) => roleDisplayName(r.name))
                  .join('/')}`
              : '';
          return `${i.kind}#${i.id} ${i.name || '(无姓名)'} ${deptNameOf(
            i.deptId
          )}${roleText}`;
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
    const adminIds = [
      ...new Set(list.filter(i => i.kind === 'admin').map(i => i.id)),
    ] as number[];
    const expertIds = [
      ...new Set(list.filter(i => i.kind === 'expert').map(i => i.id)),
    ] as number[];
    const guideIds = [
      ...new Set(list.filter(i => i.kind === 'guide').map(i => i.id)),
    ] as number[];

    const pickName = (kind: string) =>
      list
        .filter(i => i.kind === kind)
        .map(i => i.name)
        .find(Boolean) || '';
    const name =
      pickName('admin') || pickName('expert') || pickName('guide') || '';

    // 部门归属：美容师 storeId → 后台 dealerId → 美导 dealerId
    const deptIds: number[] = [];
    const pushDept = (deptId: number) => {
      if (!Number.isFinite(deptId) || !(deptId > 0)) return;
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
    // 统一身份 P2：汇总账号名下全部启用 base_user_identity 的 dealerId 映射部门（去重；旧来源兜底保留）
    for (const idt of orderedForDept) {
      if (idt.kind !== 'admin') continue;
      for (const ui of idt.userIdentities || []) {
        pushDept(Number(ui?.dealerId || 0));
      }
    }

    if (deptIds.length === 0) {
      // 品牌筛选场景：归属部门不在本次筛选范围内的人员静默跳过，不写入问题清单
      if (!opts.suppressInvalidDeptIssue) {
        issues.add('归属部门已停用或不存在', {
          name,
          phone,
          source: list
            .map(
              i => `${i.kind}#${i.id}(${kindLabel[i.kind]},dealer#${i.deptId})`
            )
            .join(','),
          detail: '该人没有任何有效归属部门，未入表',
        });
      }
      continue;
    }

    // 职务：美容师/美导 + 后台角色名 + 启用业务身份派生，去重（同义角色名不重复）
    const titles: string[] = [];
    const addTitle = (t: string) => {
      if (!t) return;
      if (!titles.some(x => sameRoleTitle(x, t))) titles.push(t);
    };
    if (expertIds.length) addTitle('美容师');
    if (guideIds.length) addTitle('美导');
    // 后台角色按 roleId 排序后取显示名
    const adminRolePairs = list
      .filter(i => i.kind === 'admin' && i.roles && i.roles.length)
      .flatMap(i =>
        i.roles.map((r: any) => ({
          roleId: r.id,
          name: roleDisplayName(r.name),
        }))
      )
      .sort((a: any, b: any) => a.roleId - b.roleId);
    for (const r of adminRolePairs) addTitle(r.name);
    // 统一身份 P2：启用业务身份行派生职务（角色名 > 标签尾段 > 身份类型默认名）
    for (const idt of orderedForDept) {
      if (idt.kind !== 'admin') continue;
      for (const ui of idt.userIdentities || []) {
        addTitle(identityTitleOf(ui, roleNameById));
      }
    }

    // 确定性 userid
    let userid: string;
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
      deptNames: deptIds.map(
        id => (deptById.get(id) as DeptNode).finalName as string
      ),
      deptPaths: deptIds.map(
        id => (deptById.get(id) as DeptNode).path as string
      ),
      preorder: preorderIndex.get(deptIds[0]) ?? Number.MAX_SAFE_INTEGER,
    });
  }

  // 4. userid 全局唯一校验
  const seenUserids = new Map<string, OrgMember>();
  const uniqueMembers: OrgMember[] = [];
  for (const m of members) {
    if (seenUserids.has(m.userid)) {
      const prev = seenUserids.get(m.userid) as OrgMember;
      issues.add('账号 userid 冲突', {
        name: m.name,
        phone: m.phone,
        source: m.identityDetailParts.join(','),
        detail: `userid「${m.userid}」与 ${prev.name}(${prev.phone}) 冲突，未入表`,
      });
      continue;
    }
    seenUserids.set(m.userid, m);
    uniqueMembers.push(m);
  }

  // 5. staff_staff 辅助对照
  const memberByPhone = new Map<string, OrgMember>();
  const memberByAdminId = new Map<number, OrgMember>();
  for (const m of uniqueMembers) {
    memberByPhone.set(m.phone, m);
    for (const id of m.adminIds) memberByAdminId.set(id, m);
  }
  for (const s of data.staffs) {
    if (Number(s.status) !== 1) continue;
    const sid = Number(s.id);
    const phone = orgNormalizePhone(s.phone);
    const adminId = s.adminId == null ? null : Number(s.adminId);
    let target: OrgMember | null = null;
    if (isValidPhone(phone) && memberByPhone.has(phone)) {
      target = memberByPhone.get(phone) as OrgMember;
    } else if (adminId != null && memberByAdminId.has(adminId)) {
      target = memberByAdminId.get(adminId) as OrgMember;
    }
    if (target) {
      if (!target.staffIds.includes(sid)) {
        target.staffIds.push(sid);
        target.identityDetailParts.push(`staff#${sid}`);
      }
    } else {
      issues.add('员工端账号未匹配到美容师/美导/后台账号', {
        name: orgTrimStr(s.nickname),
        phone,
        source: `staff#${sid}`,
        detail: !phone
          ? `员工端账号无手机号，adminId=${adminId ?? '空'}，未入表`
          : `手机号=${phone}，adminId=${
              adminId ?? '空'
            }，未匹配到已入表的有效身份，未入表`,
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

// ==================== 模型装配 ====================

/**
 * 从已加载的数据构建完整模型（纯函数）
 * - options.brandId 传入时按品牌筛选经销商/门店（连同祖先链路与总部），
 *   部门重名统计/同名消歧基于过滤后的集合，成员只保留归属部门在过滤结果内的人员。
 */
export function buildWecomOrgModelFromData(
  data: OrgSourceData,
  options: { brandId?: number | null } = {}
): OrgModel {
  const issues = new IssueList();
  const brandId =
    options.brandId === null || options.brandId === undefined
      ? null
      : Number(options.brandId);
  let dealers = data.dealers;
  let brandMatchedCount: number | undefined;
  if (brandId && Number.isInteger(brandId) && brandId > 0) {
    const filtered = filterDealersByBrand(data.dealers, brandId);
    dealers = filtered.dealers;
    brandMatchedCount = filtered.matchedCount;
  }
  const scopedData: OrgSourceData = { ...data, dealers };
  const deptInfo = buildDepartments(dealers, issues);
  const { members } = buildMembers(scopedData, deptInfo, issues, {
    suppressInvalidDeptIssue: Boolean(brandId),
  });
  return {
    data: scopedData,
    deptInfo,
    members,
    issues,
    brandId: brandId || null,
    brandMatchedCount,
  };
}

/** 收集部门改名/截断明细（原名 → 最终名），供预览/同步结果展示 */
export function collectDeptRenames(deptInfo: DeptInfo): {
  id: number;
  original: string;
  finalName: string;
  path: string;
  reason: string;
}[] {
  const out: {
    id: number;
    original: string;
    finalName: string;
    path: string;
    reason: string;
  }[] = [];
  for (const { node } of deptInfo.orderedNodes) {
    const original = node.originalName ?? node.baseName ?? '';
    const finalName = node.finalName ?? '';
    if (!finalName || finalName === original) continue;
    const reasons: string[] = [];
    if (original !== (node.baseName ?? original)) reasons.push('特殊字符已替换');
    const base = node.baseName ?? '';
    if (base !== finalName) {
      if (base.length > 0 && finalName !== base) reasons.push('重名加编号/超长截断');
    }
    out.push({
      id: Number(node.id),
      original,
      finalName,
      path: node.path || finalName,
      reason: reasons.join('、') || '已改名',
    });
  }
  return out;
}

/** 问题清单分类统计（概览用） */
export function summarizeIssues(issues: IssueList): {
  total: number;
  byType: Record<string, number>;
  categories: Record<string, number>;
} {
  const byType = issues.countByType();
  const categories = {
    // 同手机号姓名不一致
    samePhoneDiffName: byType['同手机号姓名不一致'] || 0,
    // 手机号缺失或格式非法
    invalidPhone: byType['手机号缺失或格式非法'] || 0,
    // 已停用/禁用未导入
    inactive: byType['已停用/禁用，未导入'] || 0,
    // 员工端账号未匹配
    unmatchedStaff: byType['员工端账号未匹配到美容师/美导/后台账号'] || 0,
    // 归属部门无效
    invalidDept: byType['归属部门已停用或不存在'] || 0,
    // 部门名特殊字符替换
    deptSpecialChar: byType['部门名含特殊字符已替换'] || 0,
    // 部门重名改名 / 冲突追加 ID
    deptRenamed:
      (byType['部门重名已改名'] || 0) + (byType['部门名冲突已追加ID'] || 0),
    // 部门名过长截断
    deptTruncated: byType['部门名过长已截断'] || 0,
    // 部门未导出（父子关系/上级无效）
    deptUnexported: byType['部门未导出'] || 0,
    // 部门路径超过 32 字符
    deptPathTooLong: byType['部门路径超过32字符（模板提示上限）'] || 0,
    // 账号 userid 冲突
    useridConflict: byType['账号 userid 冲突'] || 0,
  };
  return { total: issues.items.length, byType, categories };
}

/** 部门类型统计（概览用） */
export function summarizeDepartments(deptInfo: DeptInfo): {
  total: number;
  headquarter: number;
  dealer: number;
  store: number;
} {
  let headquarter = 0;
  let dealer = 0;
  let store = 0;
  for (const { node } of deptInfo.orderedNodes) {
    if (Number(node.level) === 0) headquarter++;
    if (Number(node.level) === 1) dealer++;
    if (Number(node.isStore) === 1) store++;
  }
  return {
    total: deptInfo.orderedNodes.length,
    headquarter,
    dealer,
    store,
  };
}
